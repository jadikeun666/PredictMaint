export function throttleTrailing(fn: () => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  return {
    call() { t ??= setTimeout(() => { t = undefined; fn(); }, ms); },
    cancel() { clearTimeout(t); t = undefined; },
  };
}

// Mengumpulkan item unik selama satu jendela, lalu memanggil flush sekali di ujung jendela.
export function batchTrailing<T>(flush: (items: T[]) => void, ms: number) {
  const pending = new Set<T>();
  const t = throttleTrailing(() => { const items = [...pending]; pending.clear(); flush(items); }, ms);
  return { add(x: T) { pending.add(x); t.call(); }, cancel() { t.cancel(); pending.clear(); } };
}
