import { it, expect, vi } from "vitest";
import { debounce, throttle } from "@/lib/timing";
it("debounce emits only the latest search and can cancel after unmount", () => {
  vi.useFakeTimers();
  const fn = vi.fn(),
    run = debounce(fn, 300);
  run("a");
  vi.advanceTimersByTime(100);
  run("abc");
  vi.advanceTimersByTime(299);
  expect(fn).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(fn).toHaveBeenLastCalledWith("abc");
  run("cancelled");
  run.cancel();
  vi.advanceTimersByTime(300);
  expect(fn).toHaveBeenCalledOnce();
});
it("throttle prevents repeated requests inside the window", () => {
  vi.useFakeTimers();
  const fn = vi.fn(),
    run = throttle(fn, 1000);
  run();
  run();
  vi.advanceTimersByTime(999);
  run();
  expect(fn).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(1);
  run();
  expect(fn).toHaveBeenCalledTimes(2);
});
