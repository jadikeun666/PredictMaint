"""Event 'created' lewat post_save (create saja; update cooldown last_seen_at sengaja tidak dipancarkan)."""
from django.db.models.signals import post_save
from django.dispatch import receiver

from apps.alerting.models import Alert
from apps.ml_inference.models import Prediction
from apps.scheduling.models import WorkOrder

from .emitter import emit_event


@receiver(post_save, sender=Alert, dispatch_uid="realtime_alert_created")
def _alert_saved(sender, instance, created, raw=False, **kwargs):
    if created and not raw:
        emit_event("alert.created", "alert", instance.pk)


@receiver(post_save, sender=Prediction, dispatch_uid="realtime_prediction_created")
def _prediction_saved(sender, instance, created, raw=False, **kwargs):
    if created and not raw:
        emit_event("prediction.created", "prediction", instance.pk)


@receiver(post_save, sender=WorkOrder, dispatch_uid="realtime_work_order_created")
def _work_order_saved(sender, instance, created, raw=False, **kwargs):
    if created and not raw:
        emit_event("work_order.created", "work_order", instance.pk)
