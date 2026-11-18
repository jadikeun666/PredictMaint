import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLive, jwtExp, type LiveOptions } from "../src/ws/live";

class FakeWS {
  static all: FakeWS[] = [];
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) { FakeWS.all.push(this); }
  send(s: string) { this.sent.push(s); }
  close(code = 1000) { this.onclose?.({ code }); }
  open() { this.onopen?.(); }
  say(m: unknown) { this.onmessage?.({ data: JSON.stringify(m) }); }
}
const last = () => FakeWS.all[FakeWS.all.length - 1];
const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp })).replace(/=+$/, "")}.s`;

function setup(over: Partial<LiveOptions> = {}) {
  FakeWS.all = [];
  const o: LiveOptions = {
    url: "ws://x/ws/live/", getToken: () => "tok", refresh: vi.fn(async () => "tok2"),
    onEvent: vi.fn(), onStatus: vi.fn(), onResync: vi.fn(),
    WS: FakeWS as unknown as typeof WebSocket, random: () => 1, ...over,
  };
  return { o, live: createLive(o) };
}
const authed = () => { last().open(); last().say({ type: "auth_ok" }); };

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
afterEach(() => vi.useRealTimers());

describe("klien WebSocket", () => {
  it("mengirim auth sebagai pesan pertama", () => {
    const { live } = setup(); live.start(); last().open();
    expect(JSON.parse(last().sent[0])).toEqual({ type: "auth", token: "tok" });
  });

  it("auth_ok -> online dan resync sekali; event diteruskan", () => {
    const { live, o } = setup(); live.start(); authed();
    expect(o.onStatus).toHaveBeenLastCalledWith("online");
    expect(o.onResync).toHaveBeenCalledOnce();
    last().say({ channel: "alert.created", payload: { id: 1 } });
    expect(o.onEvent).toHaveBeenCalledWith("alert.created", { id: 1 });
  });

  it("ping tiap 25 detik", () => {
    const { live } = setup(); live.start(); authed();
    vi.advanceTimersByTime(25_000);
    expect(last().sent.map((s) => JSON.parse(s).type)).toEqual(["auth", "ping"]);
  });

  it("putus biasa -> backoff 1 detik lalu 2 detik; auth_ok mengatur ulang", () => {
    const { live } = setup(); live.start(); last().open();
    last().close(1006);
    vi.advanceTimersByTime(999); expect(FakeWS.all).toHaveLength(1);
    vi.advanceTimersByTime(1); expect(FakeWS.all).toHaveLength(2);
    last().close(1006);
    vi.advanceTimersByTime(1999); expect(FakeWS.all).toHaveLength(2);
    vi.advanceTimersByTime(1); expect(FakeWS.all).toHaveLength(3);
    authed(); last().close(1006);
    vi.advanceTimersByTime(1000); expect(FakeWS.all).toHaveLength(4);
  });

  it("4401 -> refresh -> sambung ulang segera", async () => {
    const { live, o } = setup(); live.start(); last().open();
    last().close(4401);
    await vi.advanceTimersByTimeAsync(0);
    expect(o.refresh).toHaveBeenCalledOnce();
    expect(FakeWS.all).toHaveLength(2);
  });

  it("4401 dan refresh gagal -> berhenti", async () => {
    const { live } = setup({ refresh: vi.fn(async () => { throw new Error("x"); }) }); live.start(); last().open();
    last().close(4401);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.all).toHaveLength(1);
  });

  it("4400 tidak disambung ulang", async () => {
    const { live } = setup(); live.start(); last().open(); last().close(4400);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.all).toHaveLength(1);
  });

  it("stop() menutup dan tidak menyambung ulang", async () => {
    const { live, o } = setup(); live.start(); authed(); live.stop();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(FakeWS.all).toHaveLength(1);
    expect(o.onStatus).toHaveBeenLastCalledWith("offline");
  });

  it("token diperbarui di tempat 5 menit sebelum kedaluwarsa, tanpa resync", async () => {
    const { live, o } = setup({ getToken: () => jwt(600) }); live.start(); authed();
    await vi.advanceTimersByTimeAsync(299_999); expect(o.refresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(o.refresh).toHaveBeenCalledOnce();
    const auths = last().sent.map((s) => JSON.parse(s)).filter((m) => m.type === "auth");
    expect(auths).toEqual([{ type: "auth", token: jwt(600) }, { type: "auth", token: "tok2" }]);
    last().say({ type: "auth_ok" });
    expect(o.onResync).toHaveBeenCalledOnce();
  });

  it("jwtExp membaca exp dan menolak token rusak", () => {
    expect(jwtExp(jwt(123))).toBe(123);
    expect(jwtExp("bukan-jwt")).toBeNull();
  });
});
