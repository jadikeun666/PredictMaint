"""
Resolve massal alert + event `alert.resolved` (Sesi G). `.update()` tidak memicu signal, jadi pemancaran
dilakukan di sini. Event hanya untuk baris yang BENAR-BENAR diubah oleh pemanggilan ini: id diambil dulu,
update dijaga `resolved_at__isnull=True`, lalu baris yang `resolved_at`-nya sama dengan nilai yang ditulis
dianggap milik kita (dua resolve serentak: hanya pemenang yang memancarkan).
Mengembalikan jumlah baris yang diubah (kompatibel dengan pemanggil lama yang memakai hasil .update()).
"""
from apps.alerting.models import Alert

from .emitter import emit_event


def resolve_alerts(queryset, **fields):
    resolved_at = fields["resolved_at"]
    ids = list(queryset.values_list("pk", flat=True))
    if not ids:
        return 0
    updated = Alert.objects.filter(pk__in=ids, resolved_at__isnull=True).update(**fields)
    if updated:
        for pk in Alert.objects.filter(pk__in=ids, resolved_at=resolved_at).values_list("pk", flat=True):
            emit_event("alert.resolved", "alert", pk)
    return updated
