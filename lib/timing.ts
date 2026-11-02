export function debounce<T extends (...args: any[]) => void>(
  fn: T,
  wait: number,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = (...args: Parameters<T>) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  run.cancel = () => clearTimeout(timer);
  return run;
}
export function throttle<T extends (...args: any[]) => void>(
  fn: T,
  wait: number,
) {
  let last = -Infinity;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - last < wait) return;
    last = now;
    fn(...args);
  };
}
