"""
Sesi G: layer Redis SUNGGUHAN (bukan InMemory). Regresi bug: redis-py 8 memakai socket_timeout default 5 dtk,
sama dengan brpop_timeout channels_redis, sehingga receive() yang menganggur >5 dtk melempar
redis TimeoutError dan menutup WebSocket dengan 1011. Tanpa flush(); awalan kunci unik per tes.
"""
import asyncio
import copy
import uuid

from asgiref.sync import async_to_sync
from channels_redis.core import RedisChannelLayer
from django.conf import settings
from django.test import SimpleTestCase


def _layer():
    cfg = copy.deepcopy(settings.CHANNEL_LAYERS["default"]["CONFIG"])
    cfg["prefix"] = "t-" + uuid.uuid4().hex[:8]
    return RedisChannelLayer(**cfg)


class RedisLayerTests(SimpleTestCase):
    def setUp(self):
        if "InMemory" in settings.CHANNEL_LAYERS["default"]["BACKEND"]:
            self.skipTest("channel layer bukan Redis")
        layer = _layer()

        async def ping():
            ch = await layer.new_channel()
            await layer.group_add("ping-" + ch[-6:], ch)
            await layer.group_discard("ping-" + ch[-6:], ch)

        try:
            async_to_sync(ping)()
        except Exception as exc:
            self.skipTest("Redis tidak terjangkau: %s" % type(exc).__name__)

    def test_receive_idle_longer_than_5s_does_not_raise_redis_timeout(self):
        layer = _layer()

        async def go():
            ch = await layer.new_channel()
            group = "g-" + ch[-8:]
            await layer.group_add(group, ch)
            try:
                with self.assertRaises(asyncio.TimeoutError):
                    await asyncio.wait_for(layer.receive(ch), 6)
                await layer.group_send(group, {"type": "x.y", "v": 1})
                return await asyncio.wait_for(layer.receive(ch), 3)
            finally:
                await layer.group_discard(group, ch)

        self.assertEqual(async_to_sync(go)(), {"type": "x.y", "v": 1})

    def test_group_send_twice_from_sync_code(self):
        layer = _layer()
        group = "g-" + uuid.uuid4().hex[:8]
        for _ in range(2):
            async_to_sync(layer.group_send)(group, {"type": "x.y", "v": 1})
