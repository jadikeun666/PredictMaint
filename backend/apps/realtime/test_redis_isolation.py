"""
Sesi H (H2): channel layer memakai Redis DB 1, terpisah dari Celery (DB 0). Tanpa flush(); hanya kunci
berawalan unik milik tes ini yang dibersihkan.
"""
import copy
import uuid

import redis
from asgiref.sync import async_to_sync
from channels_redis.core import RedisChannelLayer
from django.conf import settings
from django.test import SimpleTestCase


class RedisIsolationTests(SimpleTestCase):
    def setUp(self):
        if "InMemory" in settings.CHANNEL_LAYERS["default"]["BACKEND"]:
            self.skipTest("channel layer bukan Redis")
        try:
            redis.Redis.from_url(settings.REDIS_URL + "/0", socket_connect_timeout=2).ping()
        except Exception as exc:
            self.skipTest("Redis tidak terjangkau: %s" % type(exc).__name__)

    def test_channel_layer_keys_live_in_db1_not_celery_db0(self):
        cfg = copy.deepcopy(settings.CHANNEL_LAYERS["default"]["CONFIG"])
        prefix = "iso-" + uuid.uuid4().hex[:8]
        cfg["prefix"] = prefix
        layer = RedisChannelLayer(**cfg)

        async def go():
            ch = await layer.new_channel()
            await layer.group_add("g-" + prefix, ch)
            await layer.group_send("g-" + prefix, {"type": "x.y", "v": 1})

        async_to_sync(go)()
        r0 = redis.Redis.from_url(settings.REDIS_URL + "/0")
        r1 = redis.Redis.from_url(settings.REDIS_URL + "/1")
        k0, k1 = r0.keys(prefix + "*"), r1.keys(prefix + "*")
        for k in k0:
            r0.delete(k)
        for k in k1:
            r1.delete(k)
        self.assertEqual(k0, [], "kunci channel layer tidak boleh ada di DB 0 (Celery)")
        self.assertTrue(k1, "kunci channel layer harus ada di DB 1")
