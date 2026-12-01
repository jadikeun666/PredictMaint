"""
Pemancar event real-time (Sesi G; api.md WS /ws/live/, architecture.md Frontend Real-Time Channel).

Aturan:
- Payload = keluaran serializer REST resource yang sama (api.md), dibangun SESUDAH commit dari
  ambil-ulang objek (mis. Work Order baru punya `parts` hanya setelah transaksi selesai).
- Kegagalan pengiriman TIDAK PERNAH menggagalkan pemanggil (Alert/Work Order/Prediction tetap dibuat):
  ditelan + dicatat, dan pengiriman dijeda BREAKER_PAUSE_S detik agar Redis yang mati tidak
  memperlambat jalur real-time (timeout per pengiriman SEND_TIMEOUT_S).
- Saklar: settings.REALTIME_EMIT_ENABLED (default True).
"""
import asyncio
import json
import logging
import time

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from django.conf import settings
from django.db import transaction
from rest_framework.renderers import JSONRenderer

logger = logging.getLogger(__name__)

GROUP = "live"
SEND_TIMEOUT_S = 1.0
BREAKER_PAUSE_S = 30.0
_paused_until = 0.0


def _build_alert(pk):
    from apps.alerting.models import Alert
    from apps.alerting.serializers import AlertSerializer
    return AlertSerializer(Alert.objects.get(pk=pk)).data


def _build_prediction(pk):
    from apps.ml_inference.models import Prediction
    from apps.ml_inference.serializers import PredictionSerializer
    return PredictionSerializer(Prediction.objects.get(pk=pk)).data


def _build_work_order(pk):
    from apps.scheduling.models import WorkOrder
    from apps.scheduling.serializers import WorkOrderSerializer
    return WorkOrderSerializer(WorkOrder.objects.prefetch_related("parts__spare_part").get(pk=pk)).data


_BUILDERS = {"alert": _build_alert, "prediction": _build_prediction, "work_order": _build_work_order}


def emit_event(channel, kind, pk):
    """Jadwalkan pemancaran `channel` untuk objek `kind`/`pk` setelah transaksi saat ini commit."""
    if not getattr(settings, "REALTIME_EMIT_ENABLED", True):
        return
    transaction.on_commit(lambda: _emit_now(channel, kind, pk))


def _emit_now(channel, kind, pk):
    global _paused_until
    if time.monotonic() < _paused_until:
        return
    try:
        payload = json.loads(JSONRenderer().render(_BUILDERS[kind](pk)))
    except Exception:
        logger.warning("realtime: gagal membangun payload %s pk=%s", channel, pk, exc_info=True)
        return
    try:
        _group_send(channel, payload)
    except Exception:
        _paused_until = time.monotonic() + BREAKER_PAUSE_S
        logger.warning("realtime: gagal memancarkan %s pk=%s; pengiriman dijeda %ss",
                       channel, pk, BREAKER_PAUSE_S, exc_info=True)


def _group_send(channel, payload):
    layer = get_channel_layer()
    if layer is None:
        raise RuntimeError("CHANNEL_LAYERS tidak dikonfigurasi")

    async def _go():
        await asyncio.wait_for(
            layer.group_send(GROUP, {"type": "live.event", "channel": channel, "payload": payload}),
            SEND_TIMEOUT_S,
        )

    async_to_sync(_go)()
