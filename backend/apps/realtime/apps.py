from django.apps import AppConfig


class RealtimeConfig(AppConfig):
    name = "apps.realtime"

    def ready(self):
        from . import signals  # noqa: F401  (mendaftarkan receiver post_save)
