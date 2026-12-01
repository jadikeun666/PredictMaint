"""
Sesi G tahap 3: alert.resolved (resolve manual REST + resolve otomatis sistem) dan
work_order.status_changed (apply_transition). Penolakan (409/403) tidak boleh memancarkan apa pun.
"""
import json
from datetime import timedelta
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.renderers import JSONRenderer
from rest_framework.test import APIClient

from apps.alerting.models import Alert
from apps.alerting.serializers import AlertSerializer
from apps.inventory.models import SparePart
from apps.realtime import emitter
from apps.registry.models import Bearing, Machine, Sensor
from apps.scheduling.models import WorkOrder
from apps.scheduling.serializers import WorkOrderSerializer


def _norm(data):
    return json.loads(JSONRenderer().render(data))


def _user(username, role):
    return get_user_model().objects.create_user(username=username, password="x", role=role)


class ResolveEventTests(TestCase):
    def setUp(self):
        emitter._paused_until = 0.0
        p = mock.patch.object(emitter, "_group_send")
        self.sent = p.start()
        self.addCleanup(p.stop)
        m = Machine.objects.create(name="Rig RE", location="lab", machine_type="rig", criticality="MEDIUM")
        self.bearing = Bearing.objects.create(machine=m, position_label="drive-end", bearing_model="X", status="ACTIVE")
        self.client = APIClient()

    def _calls(self, channel=None):
        calls = [c.args for c in self.sent.call_args_list]
        return [c for c in calls if channel is None or c[0] == channel]

    def _alert(self, **kw):
        now = timezone.now()
        data = dict(bearing=self.bearing, alert_type="FAULT_DETECTED", severity="HIGH",
                    triggered_at=now, last_seen_at=now)
        data.update(kw)
        with self.captureOnCommitCallbacks(execute=True):
            alert = Alert.objects.create(**data)
        self.sent.reset_mock()
        return alert

    def _work_order(self, status, alert=None):
        now = timezone.now()
        with self.captureOnCommitCallbacks(execute=True):
            wo = WorkOrder.objects.create(
                bearing=self.bearing, alert=alert, status=status, priority="HIGH", notes="",
                scheduled_start=now, scheduled_end=now + timedelta(hours=4))
        self.sent.reset_mock()
        return wo

    def _post_transition(self, user, wo, to_status):
        self.client.force_authenticate(user)
        with self.captureOnCommitCallbacks(execute=True):
            return self.client.post(f"/api/v1/work-orders/{wo.pk}/transition/", {"to_status": to_status}, format="json")

    # --- alert.resolved ---
    def test_rest_resolve_emits_alert_resolved_equal_to_serializer(self):
        alert = self._alert()
        self.client.force_authenticate(_user("eng1", "ENGINEER"))
        with self.captureOnCommitCallbacks(execute=True):
            r = self.client.post(f"/api/v1/alerts/{alert.pk}/resolve/")
        self.assertEqual(r.status_code, 200)
        calls = self._calls("alert.resolved")
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][1], _norm(AlertSerializer(Alert.objects.get(pk=alert.pk)).data))
        self.assertIsNotNone(calls[0][1]["resolved_at"])

    def test_rest_resolve_twice_second_is_409_and_emits_nothing(self):
        alert = self._alert()
        self.client.force_authenticate(_user("eng2", "ENGINEER"))
        with self.captureOnCommitCallbacks(execute=True):
            self.client.post(f"/api/v1/alerts/{alert.pk}/resolve/")
        self.sent.reset_mock()
        with self.captureOnCommitCallbacks(execute=True):
            r = self.client.post(f"/api/v1/alerts/{alert.pk}/resolve/")
        self.assertEqual(r.status_code, 409)
        self.sent.assert_not_called()

    def test_helper_emits_only_for_rows_it_actually_resolved(self):
        from apps.realtime.helpers import resolve_alerts
        open_alert = self._alert()
        done_alert = self._alert(alert_type="SENSOR_OFFLINE", resolved_at=timezone.now())
        now = timezone.now()
        with self.captureOnCommitCallbacks(execute=True):
            n = resolve_alerts(Alert.objects.filter(pk__in=[open_alert.pk, done_alert.pk], resolved_at__isnull=True),
                               resolved_at=now, resolved_by=None)
        self.assertEqual(n, 1)
        calls = self._calls("alert.resolved")
        self.assertEqual([c[1]["id"] for c in calls], [str(open_alert.pk)])

    def test_system_resolve_low_stock_emits(self):
        from apps.inventory.services import resolve_low_stock_if_replenished
        sp = SparePart.objects.create(sku="SKU-RE", name="B", quantity_on_hand=5, reorder_point=2, reorder_quantity=4)
        alert = self._alert(bearing=None, spare_part=sp, alert_type="LOW_STOCK", severity="WARNING")
        with self.captureOnCommitCallbacks(execute=True):
            resolve_low_stock_if_replenished(sp, timezone.now())
        self.assertEqual([c[1]["id"] for c in self._calls("alert.resolved")], [str(alert.pk)])

    def test_system_resolve_sensor_offline_emits(self):
        from apps.ingestion.services import resolve_sensor_offline_alert
        sensor = Sensor.objects.create(bearing=self.bearing, sensor_type="ACCELEROMETER", axis="RADIAL",
                                       sample_rate_hz=12000, source="SIMULATED", mqtt_topic="factory/rig-re/drive-end/vibration")
        alert = self._alert(alert_type="SENSOR_OFFLINE")
        with self.captureOnCommitCallbacks(execute=True):
            n = resolve_sensor_offline_alert(sensor)
        self.assertEqual(n, 1)
        self.assertEqual([c[1]["id"] for c in self._calls("alert.resolved")], [str(alert.pk)])

    # --- work_order.status_changed ---
    def test_transition_emits_status_changed_equal_to_serializer(self):
        wo = self._work_order("SCHEDULED")
        r = self._post_transition(_user("tech1", "TECHNICIAN"), wo, "IN_PROGRESS")
        self.assertEqual(r.status_code, 200)
        calls = self._calls("work_order.status_changed")
        self.assertEqual(len(calls), 1)
        expected = WorkOrder.objects.prefetch_related("parts__spare_part").get(pk=wo.pk)
        self.assertEqual(calls[0][1], _norm(WorkOrderSerializer(expected).data))
        self.assertEqual(calls[0][1]["status"], "IN_PROGRESS")

    def test_rejected_transition_emits_nothing(self):
        wo = self._work_order("DRAFT")
        r = self._post_transition(_user("eng3", "ENGINEER"), wo, "COMPLETED")
        self.assertEqual(r.status_code, 409)
        self.sent.assert_not_called()

    def test_completion_emits_status_changed_and_alert_resolved(self):
        alert = self._alert()
        wo = self._work_order("IN_PROGRESS", alert=alert)
        r = self._post_transition(_user("tech2", "TECHNICIAN"), wo, "COMPLETED")
        self.assertEqual(r.status_code, 200)
        self.assertEqual({c[0] for c in self._calls()}, {"work_order.status_changed", "alert.resolved"})
        self.assertIsNotNone(Alert.objects.get(pk=alert.pk).resolved_at)
