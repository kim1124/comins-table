import { nextTick } from 'vue';

/** Vue's keyed DOM is measured around a Core commit; existing shared CSS owns the FLIP transition. */
export function createVueColumnMoveAnimation(root: () => HTMLElement | undefined) {
  let snapshot: Map<HTMLElement, number> | undefined;
  let cancelCurrent: (() => void) | undefined;
  let generation = 0;
  function cancel() { generation++; snapshot = undefined; cancelCurrent?.(); cancelCurrent = undefined; }
  function capture() {
    cancel();
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    snapshot = new Map(Array.from(root()?.querySelectorAll<HTMLElement>('[data-comins-column-id], [data-comins-cell-column-id], [data-comins-summary-column-id]') ?? [])
      .map(element => [element, element.getBoundingClientRect().left]));
  }
  function play() {
    const current = snapshot; snapshot = undefined;
    const token = generation;
    if (!current) return;
    void nextTick(() => {
      if (token !== generation) return;
      const elements: HTMLElement[] = [];
      for (const [element, left] of current) {
        if (!element.isConnected) continue;
        const offset = left - element.getBoundingClientRect().left;
        if (Math.abs(offset) < .5) continue;
        element.dataset.columnMoveAnimating = 'prepare';
        element.style.setProperty('--comins-column-move-offset', `${offset}px`);
        elements.push(element);
      }
      if (!elements.length) return;
      void elements[0]!.getBoundingClientRect();
      const nativeFrame = typeof window.requestAnimationFrame === 'function';
      const run = () => elements.forEach(element => { element.dataset.columnMoveAnimating = 'true'; element.style.setProperty('--comins-column-move-offset', '0px'); });
      const frame = nativeFrame ? window.requestAnimationFrame(run) : window.setTimeout(run, 16);
      const timeout = window.setTimeout(cleanup, 220);
      function cleanup() {
        if (nativeFrame) window.cancelAnimationFrame(frame); else window.clearTimeout(frame);
        window.clearTimeout(timeout);
        elements.forEach(element => { delete element.dataset.columnMoveAnimating; element.style.removeProperty('--comins-column-move-offset'); });
        if (cancelCurrent === cleanup) cancelCurrent = undefined;
      }
      cancelCurrent = cleanup;
    });
  }
  return { capture, play, cancel };
}
