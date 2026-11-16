"""
WS /ws/live/ (api.md). Autentikasi lewat PESAN PERTAMA {"type":"auth","token":"<access JWT>"} dalam
AUTH_TIMEOUT_S detik (browser tidak bisa mengirim header Authorization pada WebSocket; token tidak
ditaruh di URL). Gagal/terlambat -> close 4401; JSON rusak -> 4400. Event hanya dikirim sesudah auth.
Semua role terautentikasi aktif boleh membaca (sama dengan REST untuk alerts/predictions/work-orders).

Sesi H: koneksi panjang divalidasi ulang. Tiap RECHECK_INTERVAL_S detik (atau tepat pada `exp`, bila lebih
dekat) consumer memeriksa token belum kedaluwarsa dan user masih aktif; gagal -> kirim
{"type":"auth_required","reason":"token_expired"|"user_inactive"} lalu close 4401. Klien memperpanjang tanpa
menyambung ulang dengan mengirim {"type":"auth","token":<token baru>} (harus milik user yang sama), dibalas auth_ok.
"""
import asyncio
import json
import time

from channels.db import database_sync_to_async
from channels.generic.websocket import AsyncWebsocketConsumer
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.tokens import AccessToken

from .emitter import GROUP

CLOSE_BAD_REQUEST = 4400
CLOSE_UNAUTHORIZED = 4401


@database_sync_to_async
def _authenticate(token):
    """(user, exp_epoch) bila token valid dan user aktif; selain itu None."""
    if not isinstance(token, str) or not token:
        return None
    try:
        validated = AccessToken(token)
    except TokenError:
        return None
    User = get_user_model()
    try:
        user = User.objects.get(**{api_settings.USER_ID_FIELD: validated[api_settings.USER_ID_CLAIM]})
    except (KeyError, User.DoesNotExist, ValueError, ValidationError):
        return None
    if not user.is_active:
        return None
    return user, float(validated["exp"])


async def _user_for_token(token):
    result = await _authenticate(token)
    return result[0] if result else None


@database_sync_to_async
def _user_still_active(user_id):
    return get_user_model().objects.filter(pk=user_id, is_active=True).exists()


class LiveConsumer(AsyncWebsocketConsumer):
    AUTH_TIMEOUT_S = 5.0
    RECHECK_INTERVAL_S = 60.0

    async def connect(self):
        self.authed = False
        self.user_id = None
        self.token_exp = 0.0
        self._recheck = None
        await self.accept()
        self._deadline = asyncio.ensure_future(self._auth_deadline())

    async def _auth_deadline(self):
        await asyncio.sleep(self.AUTH_TIMEOUT_S)
        if not self.authed:
            await self.close(code=CLOSE_UNAUTHORIZED)

    async def _recheck_loop(self):
        while True:
            remaining = self.token_exp - time.time()
            await asyncio.sleep(max(0.0, min(self.RECHECK_INTERVAL_S, remaining)))
            if time.time() >= self.token_exp:
                await self._reject("token_expired")
                return
            if not await _user_still_active(self.user_id):
                await self._reject("user_inactive")
                return

    async def _reject(self, reason):
        await self.send(text_data=json.dumps({"type": "auth_required", "reason": reason}))
        await self.close(code=CLOSE_UNAUTHORIZED)

    async def receive(self, text_data=None, bytes_data=None):
        try:
            msg = json.loads(text_data)
        except (TypeError, ValueError):
            await self.close(code=CLOSE_BAD_REQUEST)
            return
        if not isinstance(msg, dict):
            await self.close(code=CLOSE_BAD_REQUEST)
            return
        if not self.authed:
            result = await _authenticate(msg.get("token")) if msg.get("type") == "auth" else None
            if result is None:
                await self.close(code=CLOSE_UNAUTHORIZED)
                return
            user, exp = result
            self.authed = True
            self.user_id = user.pk
            self.token_exp = exp
            self._recheck = asyncio.ensure_future(self._recheck_loop())
            await self.channel_layer.group_add(GROUP, self.channel_name)
            await self.send(text_data=json.dumps({"type": "auth_ok"}))
        elif msg.get("type") == "auth":
            result = await _authenticate(msg.get("token"))
            if result is None or result[0].pk != self.user_id:
                await self.close(code=CLOSE_UNAUTHORIZED)
                return
            self.token_exp = result[1]
            await self.send(text_data=json.dumps({"type": "auth_ok"}))
        elif msg.get("type") == "ping":
            await self.send(text_data=json.dumps({"type": "pong"}))

    async def live_event(self, event):
        await self.send(text_data=json.dumps({"channel": event["channel"], "payload": event["payload"]}))

    async def disconnect(self, code):
        for task in (getattr(self, "_deadline", None), getattr(self, "_recheck", None)):
            if task is not None:
                task.cancel()
        if getattr(self, "authed", False):
            await self.channel_layer.group_discard(GROUP, self.channel_name)
