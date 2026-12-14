import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue';
import type { CominsTableProps } from './types';
/** The application appends data; this adapter owns request lifetime, not rows. */
export function useVueLoading<T extends object, TGroup = unknown>(props: CominsTableProps<T, TGroup>, viewport: Ref<HTMLElement | undefined>) {
  const error = ref<Error | null>(null), pending = ref(false);
  let controller: AbortController | undefined, requestedOffset = -1, disposed = false, mounted = false;
  const batchSize = () => Math.max(1, Math.floor(props.lazyLoadBatchSize ?? 30));
  function abort() { controller?.abort(); controller = undefined; pending.value = false; }
  function request(reason: 'initial' | 'scroll' | 'refresh' = 'scroll') {
    if (disposed || pending.value || props.rowGrouping || props.columnFiltering) return;
    if (props.lazyLoad) {
      const handler = props.onLazyLoad;
      if (!handler || reason === 'scroll' && (!props.hasMoreRows || props.loading || props.loadingMore)) return;
      const offset = reason === 'scroll' ? props.data.length : 0;
      if (reason === 'scroll' && (requestedOffset === offset || error.value)) return;
      requestedOffset = offset; error.value = null; controller = new AbortController();
      const current = controller; pending.value = true;
      if (reason !== 'scroll' && viewport.value) {
        viewport.value.scrollTop = 0; viewport.value.dispatchEvent(new Event('scroll'));
      }
      const limit = batchSize();
      void Promise.resolve().then(() => current.signal.aborted ? undefined : handler({ offset, limit, reason, signal: current.signal }))
        .catch(cause => { if (!current.signal.aborted) error.value = cause instanceof Error ? cause : new Error('Lazy load failed'); })
        .finally(() => { if (controller === current) { controller = undefined; pending.value = false; } });
      return;
    }
    if (!props.infiniteScroll || !props.hasMoreRows || props.loading || props.loadingMore || !props.onLoadMore) return;
    const offset = props.data.length;
    if (requestedOffset === offset) return;
    requestedOffset = offset; props.onLoadMore();
  }
  function scroll() {
    const element = viewport.value;
    const threshold = props.lazyLoad ? Math.max(0, Math.floor(props.lazyLoadThreshold ?? props.infiniteScrollThreshold ?? 160)) : Math.max(0, props.infiniteScrollThreshold ?? 160);
    if (element && element.scrollHeight - element.scrollTop - element.clientHeight <= threshold) request();
  }
  // Initial effects follow handler availability, not callback identity or seeded
  // row count. Only a changed effect contract aborts and restarts the request.
  watch([() => props.lazyLoad, () => Boolean(props.onLazyLoad), batchSize, () => Boolean(props.rowGrouping), () => Boolean(props.columnFiltering)], () => {
    abort(); requestedOffset = -1; error.value = null;
    if (mounted && props.lazyLoad && props.onLazyLoad) void nextTick(() => request('initial'));
  });
  watch([() => props.data.length, () => props.infiniteScroll], () => { requestedOffset = -1; });
  onMounted(() => { mounted = true; if (props.lazyLoad) request('initial'); });
  onBeforeUnmount(() => { disposed = true; abort(); });
  return { error, pending, scroll, retry: () => request('refresh') };
}
