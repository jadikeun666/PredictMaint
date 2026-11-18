export type LiveStatus = "connecting" | "online" | "offline";
export interface LiveOptions {
  url: string;
  getToken: () => string | null;
  refresh: () => Promise<string>;
  onEvent: (channel: string, payload: unknown) => void;
  onStatus: (s: LiveStatus) => void;
  onResync: () => void;
  WS?: typeof WebSocket;
  random?: () => number;
}

export function jwtExp(token: string): number | null {
  try {
    const p = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof p.exp === "number" ? p.exp : null;
  } catch { return null; }
}

export function createLive(o: LiveOptions) {
  const WS = o.WS ?? WebSocket;
  const rnd = o.random ?? Math.random;
  let ws: WebSocket | null = null;
  let stopped = true, renewing = false, attempt = 0;
  let ping: ReturnType<typeof setInterval> | undefined;
  let renew: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const clearTimers = () => { clearInterval(ping); clearTimeout(renew); };
  const sendAuth = (t: string) => ws?.send(JSON.stringify({ type: "auth", token: t }));

  async function renewToken() {
    try { const t = await o.refresh(); renewing = true; sendAuth(t); } catch { /* server menutup 4401 saat token habis */ }
  }

  function connect() {
    o.onStatus("connecting");
    const sock = new WS(o.url);
    ws = sock;
    sock.onopen = () => {
      const t = o.getToken();
      if (!t) { stop(); return; }
      sendAuth(t);
    };
    sock.onmessage = (e) => {
      let m: { type?: string; channel?: string; payload?: unknown };
      try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.type === "auth_ok") {
        o.onStatus("online");
        attempt = 0;
        if (renewing) renewing = false; else o.onResync();
        clearTimers();
        ping = setInterval(() => sock.send(JSON.stringify({ type: "ping" })), 25_000);
        const t = o.getToken(), exp = t ? jwtExp(t) : null;
        if (exp) renew = setTimeout(renewToken, Math.max(0, exp * 1000 - Date.now() - 5 * 60_000));
      } else if (m.channel) o.onEvent(m.channel, m.payload);
    };
    sock.onclose = async (e) => {
      clearTimers();
      if (ws === sock) ws = null;
      if (stopped) return;
      o.onStatus("offline");
      if (e.code === 4400) return; // klien mengirim JSON rusak: bug, jangan berputar
      if (e.code === 4401) { try { await o.refresh(); } catch { return; } if (stopped) return; }
      const delay = e.code === 4401 && attempt === 0 ? 0 : Math.min(30_000, 1000 * 2 ** attempt) * (0.5 + rnd() / 2);
      attempt++;
      retry = setTimeout(connect, delay);
    };
  }

  function stop() {
    stopped = true;
    clearTimers();
    clearTimeout(retry);
    const s = ws; ws = null; s?.close(1000);
    o.onStatus("offline");
  }
  return { start() { if (!stopped) return; stopped = false; attempt = 0; connect(); }, stop };
}
