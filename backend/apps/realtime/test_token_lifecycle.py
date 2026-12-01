"""
Sesi H (H1): validasi ulang token/user pada koneksi WebSocket panjang, dan pembaruan token di tempat.
Layer in-memory (logika consumer); jalur Redis nyata diuji terpisah di test_redis_layer.py.
"""
from datetime import timedelta
from unittest import mock

from channels.db import database_sync_to_async
from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.contrib.auth import get_user_model
from django.test import TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import AccessToken

from apps.realtime import emitter
from apps.realtime.consumers import LiveConsumer

LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}


def _make_user(username):
    return get_user_model().objects.create_user(username=username, password="x", role="VIEWER", is_active=True)


def _deactivate(user_id):
    get_user_model().objects.filter(pk=user_id).update(is_active=False)


def _token(user, seconds=None):
    t = AccessToken.for_user(user)
    if seconds is not None:
        t.set_exp(lifetime=timedelta(seconds=seconds))
    return str(t)


@override_settings(CHANNEL_LAYERS=LAYERS)
class TokenLifecycleTests(TransactionTestCase):
    def _comm(self):
        from config.asgi import application
        return WebsocketCommunicator(application, "/ws/live/", headers=[(b"origin", b"http://localhost")])

    async def _auth(self, comm, token):
        await comm.connect()
        await comm.send_json_to({"type": "auth", "token": token})
        self.assertEqual(await comm.receive_json_from(3), {"type": "auth_ok"})

    async def _expect_closed(self, comm, reason=None):
        if reason is not None:
            self.assertEqual(await comm.receive_json_from(5), {"type": "auth_required", "reason": reason})
        out = await comm.receive_output(5)
        self.assertEqual(out["type"], "websocket.close")
        self.assertEqual(out["code"], 4401)

    async def test_expired_token_closes_connection(self):
        user = await database_sync_to_async(_make_user)("lc1")
        with mock.patch.object(LiveConsumer, "RECHECK_INTERVAL_S", 0.2):
            comm = self._comm()
            await self._auth(comm, _token(user, seconds=2))
            await self._expect_closed(comm, "token_expired")

    async def test_deactivated_user_closed_on_recheck(self):
        user = await database_sync_to_async(_make_user)("lc2")
        with mock.patch.object(LiveConsumer, "RECHECK_INTERVAL_S", 0.2):
            comm = self._comm()
            await self._auth(comm, _token(user))
            await database_sync_to_async(_deactivate)(user.pk)
            await self._expect_closed(comm, "user_inactive")

    async def test_in_place_renewal_keeps_connection_and_events(self):
        user = await database_sync_to_async(_make_user)("lc3")
        with mock.patch.object(LiveConsumer, "RECHECK_INTERVAL_S", 0.2):
            comm = self._comm()
            await self._auth(comm, _token(user, seconds=2))
            await comm.send_json_to({"type": "auth", "token": _token(user)})
            self.assertEqual(await comm.receive_json_from(3), {"type": "auth_ok"})
            self.assertTrue(await comm.receive_nothing(3.5), "koneksi harus tetap terbuka setelah token lama kedaluwarsa")
            await get_channel_layer().group_send(
                emitter.GROUP, {"type": "live.event", "channel": "alert.created", "payload": {"id": "x"}})
            self.assertEqual(await comm.receive_json_from(3), {"channel": "alert.created", "payload": {"id": "x"}})
            await comm.disconnect()

    async def test_renewal_with_other_users_token_closes(self):
        u1 = await database_sync_to_async(_make_user)("lc4a")
        u2 = await database_sync_to_async(_make_user)("lc4b")
        comm = self._comm()
        await self._auth(comm, _token(u1))
        await comm.send_json_to({"type": "auth", "token": _token(u2)})
        await self._expect_closed(comm)

    async def test_renewal_with_invalid_token_closes(self):
        user = await database_sync_to_async(_make_user)("lc5")
        comm = self._comm()
        await self._auth(comm, _token(user))
        await comm.send_json_to({"type": "auth", "token": "bukan-jwt"})
        await self._expect_closed(comm)
