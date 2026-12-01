import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useNow } from "../src/lib/useNow";

function Clock() { return <p data-testid="t">{useNow(1000)}</p>; }
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(0); });
afterEach(() => vi.useRealTimers());

it("berdetak tiap interval dan membersihkan timer saat dilepas", () => {
  const { unmount } = render(<Clock />);
  expect(screen.getByTestId("t").textContent).toBe("0");
  act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByTestId("t").textContent).toBe("1000");
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
