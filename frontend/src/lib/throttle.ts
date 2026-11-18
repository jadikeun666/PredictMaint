export function throttleTrailing(fn: () => void, ms: number) {
  let t: ReturnType<typeof setTimeout> | undefined;
  return {
    call() { t ??= setTimeout(() => { t = undefined; fn(); }, ms); },
    cancel() { clearTimeout(t); t = undefined; },
  };
}
