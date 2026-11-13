"""
Sesi G: event real-time (api.md WS /ws/live/). Pemancar: payload sama dengan serializer REST,
dibangun sesudah commit, kegagalan tidak merusak pipeline. Consumer: autentikasi pesan pertama.
"""
import json
from unittest import mock

from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.db import transaction
from django.test import TestCase, TransactionTestCase, override_settings
from django.utils import timezone
from rest_framework.renderers import JSONRenderer
from rest_framework_simplejwt.tokens import AccessToken

from apps.alerting.models import Alert
from apps.alerting.serializers import AlertSerializer
from apps.inventory.models import SparePart
from apps.ml_inference.models import Prediction
from apps.ml_inference.serializers import PredictionSerializer
from apps.realtime import emitter
from apps.realtime.consumers import LiveConsumer
from apps.registry.models import Bearing, Machine
from apps.scheduling.models import WorkOrder, WorkOrderPart
from apps.scheduling.serializers import WorkOrderSerializer

LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


def _norm(data):
    return json.loads(JSONRenderer().render(data))


def _make_user(username, active=True):
    return get_user_model().objects.create_user(
        username=username, password="x", role="VIEWER", is_active=active)


def _make_bearing():
    m = Machine.objects.create(name="Rig RT", location="lab", machine_type="rig", criticality="MEDIUM")
    return Bearing.objects.create(machine=m, position_label="drive-end", bearing_model="X", status="ACTIVE")


def _make_alert(bearing):
    now = timezone.now()
    return Alert.objects.create(
        bearing=bearing, alert_type="FAULT_DETECTED", severity="HIGH", triggered_at=now, last_seen_at=now)


@override_settings(CHANNEL_LAYERS=LAYERS)
class ConsumerTests(TransactionTestCase):
    def _comm(self):
        from config.asgi import application
        return WebsocketCommunicator(application, "/ws/live/", headers=[(b"origin", b"http://localhost")])

    async def _closed_with(self, comm, expect=4401):
        out = await comm.receive_output(2)
        self.assertEqual(out["type"], "websocket.close")
        self.assertEqual(out["code"], expect)

    async def test_valid_token_then_receives_events(self):
        user = await database_sync_to_async(_make_user)("u1")
        comm = self._comm()
        ok, _ = await comm.connect()
        self.assertTrue(ok)
        await comm.send_json_to({"type": "auth", "token": str(AccessToken.for_user(user))})
        self.assertEqual(await comm.receive_json_from(), {"type": "auth_ok"})
        await get_channel_layer().group_send(
            emitter.GROUP, {"type": "live.event", "channel": "alert.created", "payload": {"id": "x"}})
        self.assertEqual(await comm.receive_json_from(), {"channel": "alert.created", "payload": {"id": "x"}})
        await comm.disconnect()

    async def test_invalid_token_closes_4401(self):
        comm = self._comm()
        await comm.connect()
        await comm.send_json_to({"type": "auth", "token": "bukan-jwt"})
        await self._closed_with(comm)

    async def test_first_message_not_auth_closes_4401(self):
        comm = self._comm()
        await comm.connect()
        await comm.send_json_to({"type": "ping"})
        await self._closed_with(comm)

    async def test_inactive_user_closes_4401(self):
        user = await database_sync_to_async(_make_user)("u2", active=False)
        comm = self._comm()
        await comm.connect()
        await comm.send_json_to({"type": "auth", "token": str(AccessToken.for_user(user))})
        await self._closed_with(comm)

    async def test_auth_timeout_closes_4401(self):
        with mock.patch.object(LiveConsumer, "AUTH_TIMEOUT_S", 0.1):
            comm = self._comm()
            await comm.connect()
            await self._closed_with(comm)

    async def test_unauthenticated_client_receives_no_events(self):
        comm = self._comm()
        await comm.connect()
        await get_channel_layer().group_send(
            emitter.GROUP, {"type": "live.event", "channel": "alert.created", "payload": {"id": "x"}})
        self.assertTrue(await comm.receive_nothing(0.3))
        await comm.disconnect()


class EmitterTests(TestCase):
    def setUp(self):
        emitter._paused_until = 0.0
        p = mock.patch.object(emitter, "_group_send")
        self.sent = p.start()
        self.addCleanup(p.stop)
        self.bearing = _make_bearing()

    def test_alert_created_emits_payload_equal_to_rest_serializer(self):
        with self.captureOnCommitCallbacks(execute=True):
            alert = _make_alert(self.bearing)
        self.sent.assert_called_once()
        channel, payload = self.sent.call_args.args
        self.assertEqual(channel, "alert.created")
        self.assertEqual(payload, _norm(AlertSerializer(Alert.objects.get(pk=alert.pk)).data))

    def test_prediction_created_emits(self):
        with self.captureOnCommitCallbacks(execute=True):
            p = Prediction.objects.create(
                bearing=self.bearing, prediction_type="CLASSIFICATION", fault_class="HEALTHY",
                classification_confidence=0.95, model_version="m-test", predicted_at=timezone.now())
        channel, payload = self.sent.call_args.args
        self.assertEqual(channel, "prediction.created")
        self.assertEqual(payload, _norm(PredictionSerializer(Prediction.objects.get(pk=p.pk)).data))

    def test_work_order_payload_is_built_after_commit_and_includes_parts(self):
        sp = SparePart.objects.create(sku="SKU-RT", name="Bearing", quantity_on_hand=5,
                                      reorder_point=2, reorder_quantity=4)
        with self.captureOnCommitCallbacks(execute=True):
            with transaction.atomic():
                wo = WorkOrder.objects.create(bearing=self.bearing, status="DRAFT", priority="HIGH", notes="")
                WorkOrderPart.objects.create(work_order=wo, spare_part=sp, quantity_required=1, quantity_reserved=0)
        channel, payload = self.sent.call_args.args
        self.assertEqual(channel, "work_order.created")
        self.assertEqual(len(payload["parts"]), 1)
        expected = WorkOrder.objects.prefetch_related("parts__spare_part").get(pk=wo.pk)
        self.assertEqual(payload, _norm(WorkOrderSerializer(expected).data))

    def test_update_of_existing_alert_does_not_emit(self):
        with self.captureOnCommitCallbacks(execute=True):
            alert = _make_alert(self.bearing)
        self.sent.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            alert.last_seen_at = timezone.now()
            alert.save()
        self.sent.assert_not_called()

    def test_send_failure_does_not_break_creation_and_pauses_sending(self):
        self.sent.side_effect = RuntimeError("redis mati")
        with self.captureOnCommitCallbacks(execute=True):
            a1 = _make_alert(self.bearing)
        self.assertTrue(Alert.objects.filter(pk=a1.pk).exists())
        self.assertEqual(self.sent.call_count, 1)
        with self.captureOnCommitCallbacks(execute=True):
            _make_alert(self.bearing)
        self.assertEqual(self.sent.call_count, 1, "pengiriman harus dijeda setelah gagal")

    @override_settings(REALTIME_EMIT_ENABLED=False)
    def test_disabled_flag_emits_nothing(self):
        with self.captureOnCommitCallbacks(execute=True):
            _make_alert(self.bearing)
        self.sent.assert_not_called()
