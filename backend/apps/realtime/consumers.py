"""
WS /ws/live/ (api.md). Autentikasi lewat PESAN PERTAMA {"type":"auth","token":"<access JWT>"} dalam
AUTH_TIMEOUT_S detik (browser tidak bisa mengirim header Authorization pada WebSocket; token tidak
ditaruh di URL). Gagal/terlambat -> close 4401; JSON rusak -> 4400. Event hanya dikirim sesudah auth.
Semua role terautentikasi aktif boleh membaca (sama dengan REST untuk alerts/predictions/work-orders).
"""
import asyncio
import json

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
def _user_for_token(token):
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
    return user if user.is_active else None


class LiveConsumer(AsyncWebsocketConsumer):
    AUTH_TIMEOUT_S = 5.0

    async def connect(self):
        self.authed = False
        await self.accept()
        self._deadline = asyncio.ensure_future(self._auth_deadline())

    async def _auth_deadline(self):
        await asyncio.sleep(self.AUTH_TIMEOUT_S)
        if not self.authed:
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
            user = await _user_for_token(msg.get("token")) if msg.get("type") == "auth" else None
            if user is None:
                await self.close(code=CLOSE_UNAUTHORIZED)
                return
            self.authed = True
            await self.channel_layer.group_add(GROUP, self.channel_name)
            await self.send(text_data=json.dumps({"type": "auth_ok"}))
        elif msg.get("type") == "ping":
            await self.send(text_data=json.dumps({"type": "pong"}))

    async def live_event(self, event):
        await self.send(text_data=json.dumps({"channel": event["channel"], "payload": event["payload"]}))

    async def disconnect(self, code):
        task = getattr(self, "_deadline", None)
        if task is not None:
            task.cancel()
        if getattr(self, "authed", False):
            await self.channel_layer.group_discard(GROUP, self.channel_name)
