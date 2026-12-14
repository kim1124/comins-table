import { CominsViewportHeightIndex } from '../core/layout/viewport';
import { computed, onBeforeUnmount, onMounted, onUpdated, ref, shallowRef, watch, type Ref } from 'vue';
import { CominsHeightIndex, captureCominsScrollAnchor, getCominsMixedVirtualRange, getCominsPhysicalScrollTop,
  normalizeCominsDetailEstimate, normalizeCominsDetailHeight, resolveCominsAnchorLogicalScrollTop } from '../core/layout/virtual';
import { resolveCominsRowHeight, type CominsRowMeasurement } from '../core/layout/row-height';
import { createMeasurementObserver, measureCominsElement, observeCominsFontChanges, observeCominsViewport } from '../browser/measurements';
import type { CominsTableProps } from './types';

type RowEntry<TData extends object, TGroup = unknown> = ReturnType<typeof import('./structured').projectVueEntries<TData, TGroup>>[number];

/** Vue owns subscriptions; geometry, typed keys and anchor fallback stay in Core. */
export function useVueVirtualization<TData extends object, TGroup = unknown>(input: {
  props: CominsTableProps<TData, TGroup>;
  rows: Ref<RowEntry<TData, TGroup>[]>;
  viewport: Ref<HTMLElement | undefined>;
  header: Ref<HTMLElement | undefined>;
  columnWidths?: Ref<number[]>;
}) {
  const { props, rows, viewport, header } = input;
  const scrollTop = ref(0);
  const width = ref(0);
  const viewportHeight = ref(props.body?.height ?? 360);
  const revision = shallowRef(0);
  type Measurement = CominsRowMeasurement<TData> & { resolver: CominsTableProps<TData, TGroup>['getRowHeight'] };
  const detailMeasurements = new Map<string, CominsRowMeasurement<TData>>();
  const measurements = new Map<string, Measurement>();
  const targets = new Map<Element, string>();
  const fontRevision = ref(0);
  const layoutKey = computed(() => `${width.value}:${input.columnWidths?.value.join(',') ?? ''}:${props.rowHeight ?? 36}:${props.estimatedRowHeight ?? 36}:${fontRevision.value}`);
  function resolveEntry(row: RowEntry<TData, TGroup>) {
      if (row.group) return { ...row, height: props.rowHeight ?? 36, baseHeight: props.rowHeight ?? 36, auto: false, detailHeight: 0, detailAuto: false };
      const measurement = measurements.get(row.key);
      const resolved = resolveCominsRowHeight({
        value: props.getRowHeight?.({ row: { data: row.row, dataIndex: row.dataIndex, id: row.rowId, index: row.visibleIndex } }),
        rowHeight: props.rowHeight ?? 36, estimate: props.estimatedRowHeight,
        row: row.row, layoutKey: layoutKey.value, contentRevision: props.columns,
        measurement: measurement?.resolver === props.getRowHeight ? measurement : undefined,
      });
      const params = { row: { data: row.row, dataIndex: row.dataIndex, id: row.rowId, index: row.visibleIndex } };
      const disabled=props.rowProps?.disabled;
      const expanded=props.renderRowDetail && props.expandedRowIds?.includes(row.rowId) && (props.isRowExpandable?.(params)??true) && !(typeof disabled==='function'?disabled(row.row,row.dataIndex):disabled);
      // 비활성 Detail의 콜백은 평가하지 않고, 높이 의미는 React와 같은 Core 정책을 쓴다.
      const normalized = expanded ? normalizeCominsDetailHeight(typeof props.rowDetailHeight === 'function'
        ? props.rowDetailHeight(params) : props.rowDetailHeight) : undefined;
      const detailAuto = normalized?.mode === 'auto';
      const detail = detailMeasurements.get(row.key);
      const detailHeight = !normalized ? 0 : normalized.mode === 'fixed' ? normalized.height
        : detail?.row === row.row && detail.layoutKey === layoutKey.value && detail.contentRevision === props.columns
          ? detail.height : normalizeCominsDetailEstimate(props.estimatedRowDetailHeight, props.rowHeight ?? 36);
      return { ...row, height: resolved.height + detailHeight, baseHeight: resolved.height, auto: resolved.auto, detailHeight, detailAuto };
  }
  type SparseSnapshot = { key: readonly unknown[]; index: CominsViewportHeightIndex };
  let sparseSnapshot: SparseSnapshot | undefined;
  const model = computed(() => {
    // Structural projection and typed-key maps survive measurement-only batches.
    const entries = rows.value.map(resolveEntry);
    const data = props.viewportDatasource?.data;
    const sourceKey = data ? [data.revision, data.rowCount, data.blockSize] : undefined;
    let sparse: CominsViewportHeightIndex | undefined;
    if (data) {
      const key = [...sourceKey!, layoutKey.value, props.columns, props.getRowHeight];
      sparse = sparseSnapshot && key.every((value, index) => value === sparseSnapshot!.key[index])
        ? sparseSnapshot.index.clone()
        : new CominsViewportHeightIndex(data.rowCount, props.estimatedRowHeight ?? props.rowHeight ?? 36, data.blockSize, 64);
      for (const row of entries) if (row.absoluteIndex !== undefined) sparse.updateHeight(row.absoluteIndex, row.height);
      sparse.retain(data.retainRange);
      sparseSnapshot = { key, index: sparse };
    } else sparseSnapshot = undefined;
    return { entries, keys: entries.map(row => row.key), index: CominsHeightIndex.from(entries.map(row => row.height)), sparse, sourceKey,
      byKey: new Map(entries.map(row => [row.key, row])), indexByKey: new Map(entries.map((row, index) => [row.key, index])),
      byAbsoluteIndex: new Map(entries.map(row => [row.absoluteIndex, row])) };
  });
  type Model = typeof model.value;
  const transaction = shallowRef<{ actualPhysical: number; requestedPhysical: number; targetLogical: number }>();
  const range = computed(() => {
    void revision.value;
    const active = transaction.value && Math.abs(scrollTop.value - transaction.value.actualPhysical) <= .5 ? transaction.value : undefined;
    const next = rangeFor(model.value.sparse ?? model.value.index, active?.requestedPhysical);
    return active ? { ...next, logicalScrollTop: active.targetLogical,
      renderOffset: active.actualPhysical - (active.targetLogical - next.logicalStartOffset) } : next;
  });
  const visibleRows = computed(() => {
    void revision.value;
    if(props.viewportDatasource){const entries:typeof model.value.entries=[];for(let index=range.value.startIndex;index<Math.min(props.viewportDatasource.data.rowCount,range.value.endIndex);index++){const height=model.value.sparse!.getHeight(index);entries.push(model.value.byAbsoluteIndex.get(index) ?? {kind:'data',key:`viewport:${index}`,row:undefined as unknown as TData,rowId:`viewport:${index}`,dataIndex:-1,visibleIndex:index,visibleLeafIndex:index,absoluteIndex:index,placeholder:true,height,baseHeight:height,auto:false,detailHeight:0,detailAuto:false});}return entries;}
    return props.virtualized ? model.value.entries.slice(range.value.startIndex, range.value.endIndex) : model.value.entries;
  });
  const tableWidth = computed(() => Math.max(width.value,
    input.columnWidths?.value.reduce((sum, value) => sum + value, 0) ?? props.columns.reduce((sum, column) => sum + Math.min(column.maxWidth ?? Infinity,
      Math.max(column.minWidth ?? 0, column.width ?? 160)), 0)));

  function writeScroll(top: number) {
    transaction.value = undefined;
    if (viewport.value) viewport.value.scrollTop = top;
    scrollTop.value = viewport.value?.scrollTop ?? top;
  }
  function writeLogicalScroll(logical: number, index: CominsHeightIndex | CominsViewportHeightIndex) {
    const targetLogical = Math.min(Math.max(0, logical), Math.max(0, index.getTotalHeight() - viewportHeight.value));
    const requestedPhysical = getCominsPhysicalScrollTop(targetLogical, index.getTotalHeight(), viewportHeight.value);
    if (viewport.value) viewport.value.scrollTop = requestedPhysical;
    const actualPhysical = viewport.value?.scrollTop ?? requestedPhysical;
    transaction.value = { actualPhysical, requestedPhysical, targetLogical };
    scrollTop.value = actualPhysical;
  }
  function captureAnchor(previous: Model) {
    const index = previous.sparse ?? previous.index;
    const active = transaction.value;
    const logical = active && Math.abs(scrollTop.value - active.actualPhysical) <= .5 ? active.targetLogical : rangeFor(index).logicalScrollTop;
    if (previous.sparse) {
      const absoluteIndex = index.findIndexAtOffset(logical);
      return { absoluteIndex, offset: logical - index.getPrefixHeight(absoluteIndex) };
    }
    return captureCominsScrollAnchor({ heightIndex: previous.index, keys: previous.keys, logicalScrollTop: logical });
  }
  function restoreAnchor(anchor: ReturnType<typeof captureAnchor>, next: Model, previous = next) {
    const index = next.sparse ?? next.index;
    const logical = !anchor ? 0 : 'absoluteIndex' in anchor
      ? index.getPrefixHeight(anchor.absoluteIndex) + Math.min(anchor.offset, index.getHeight(anchor.absoluteIndex))
      : resolveCominsAnchorLogicalScrollTop({ anchor, nextHeightIndex: next.index, nextKeys: next.keys, previousKeys: previous.keys });
    writeLogicalScroll(logical, index);
  }
  // Preserve row identity across replacement/sort/measurement, with the shared
  // predecessor/successor fallback when the anchored row disappears.
  watch(model, (next, previous) => {
    if (!props.virtualized) return;
    if (next.sourceKey && (!previous.sourceKey || next.sourceKey.some((value, index) => value !== previous.sourceKey![index]))) { writeScroll(0); return; }
    restoreAnchor(captureAnchor(previous), next, previous);
  }, { flush: 'sync' });
  function rangeFor(index: CominsHeightIndex | CominsViewportHeightIndex, physicalScrollTop = scrollTop.value) {
    return getCominsMixedVirtualRange({ heightIndex: index, physicalScrollTop,
      viewportHeight: viewportHeight.value, overscan: props.bufferSize ?? 10 });
  }
  watch(() => [props.body?.height, props.virtualized] as const, () => {
    viewportHeight.value = viewport.value?.clientHeight || props.body?.height || 360;
    writeScroll(Math.min(scrollTop.value, Math.max(0, range.value.physicalScrollHeight - viewportHeight.value)));
  });
  watch(() => [props.data, props.getRowId] as const, () => {
    // Replacement data cannot leave strong references to removed row objects.
    const active = new Map(rows.value.map(row => [row.key, row.row]));
    for (const [key, value] of measurements) if (active.get(key) !== value.row) measurements.delete(key);
    for (const [key, value] of detailMeasurements) if (active.get(key) !== value.row) detailMeasurements.delete(key);
  }, { flush: 'post' });

  const dirtyKeys = new Set<string>();
  let frame: number | undefined;
  let pendingViewport: { height: number; viewportWidth: number } | undefined;
  const nativeFrame = typeof window.requestAnimationFrame === 'function';
  function schedule() {
    if (frame !== undefined) return;
    const flush = () => {
      frame = undefined;
      if (pendingViewport) {
        if (pendingViewport.height > 0) viewportHeight.value = pendingViewport.height;
        if (pendingViewport.viewportWidth > 0) width.value = pendingViewport.viewportWidth;
        pendingViewport = undefined;
      }
      if (dirtyKeys.size) {
        const current = model.value;
        const anchor = props.virtualized ? captureAnchor(current) : undefined;
        for (const key of dirtyKeys) {
          const row = current.byKey.get(key), index = current.indexByKey.get(key);
          if (!row || index === undefined) continue;
          Object.assign(row, resolveEntry(row));
          current.index.updateHeight(index, row.height);
          if (row.absoluteIndex !== undefined) current.sparse?.updateHeight(row.absoluteIndex, row.height);
        }
        if (props.viewportDatasource) current.sparse?.retain(props.viewportDatasource.data.retainRange);
        dirtyKeys.clear();
        if (props.virtualized) restoreAnchor(anchor, current);
        revision.value++;
      }
    };
    frame = nativeFrame ? window.requestAnimationFrame(flush) : window.setTimeout(flush, 0);
  }
  function recordMeasurement(measurement: ReturnType<typeof measureCominsElement>) {
      const detailKey = (measurement.element as HTMLElement).dataset.cominsDetailKey;
      if (detailKey) {
        const height = measurement.height || measurement.rectHeight;
        const row = model.value.byKey.get(detailKey), previous = detailMeasurements.get(detailKey);
        if (row?.detailAuto && height > 0 && (previous?.row !== row.row || previous.layoutKey !== layoutKey.value || previous.contentRevision !== props.columns || Math.abs(previous.height - height) > .5)) {
          detailMeasurements.set(detailKey, { row: row.row, height, layoutKey: layoutKey.value, contentRevision: props.columns });
          while (detailMeasurements.size > 2048) detailMeasurements.delete(detailMeasurements.keys().next().value!);
          dirtyKeys.add(detailKey);
        }
        return;
      }
      const key = targets.get(measurement.element);
      const row = key ? model.value.byKey.get(key) : undefined;
      if (!key || !row?.auto) return;
      const height = measurement.height > 0 ? measurement.height : measurement.rectHeight;
      if (!Number.isFinite(height) || height <= 0) return;
      const previous = measurements.get(key);
      if (previous?.row === row.row && previous.layoutKey === layoutKey.value
        && previous.contentRevision === props.columns && previous.resolver === props.getRowHeight && Math.abs(previous.height - height) < .5) return;
      measurements.delete(key);
      measurements.set(key, { row: row.row, height, layoutKey: layoutKey.value, contentRevision: props.columns, resolver: props.getRowHeight });
      // Flat mode's height tree is dense, but retained DOM measurements are bounded.
      while (measurements.size > 2048) measurements.delete(measurements.keys().next().value!);
      dirtyKeys.add(key);
  }
  const observer = createMeasurementObserver({ onMeasure: recordMeasurement, onBatchComplete: schedule });
  function syncTargets() {
    const live = new Set<Element>();
    for (const element of viewport.value?.querySelectorAll<HTMLElement>('[data-comins-row-auto-height="true"], [data-comins-detail-key]') ?? []) {
      const key = element.dataset.cominsRowKey ?? element.dataset.cominsDetailKey;
      if (!key) continue;
      live.add(element); targets.set(element, key); observer.observe(element);
      const cached = measurements.get(key);
      if (!cached || cached.row !== model.value.byKey.get(key)?.row || cached.layoutKey !== layoutKey.value
        || cached.contentRevision !== props.columns || cached.resolver !== props.getRowHeight || element.dataset.cominsDetailKey) recordMeasurement(measureCominsElement(element));
    }
    for (const element of targets.keys()) if (!live.has(element)) { observer.unobserve(element); targets.delete(element); }
    if (dirtyKeys.size) schedule();
  }
  function scroll() {
    const actual = viewport.value?.scrollTop ?? 0;
    if (transaction.value && Math.abs(actual - transaction.value.actualPhysical) > .5) transaction.value = undefined;
    scrollTop.value = actual;
    if (header.value && viewport.value) header.value.scrollLeft = viewport.value.scrollLeft;
  }
  let stopViewport = () => {};
  let stopFonts = () => {};
  onMounted(() => {
    if (viewport.value) {
      viewportHeight.value = viewport.value.clientHeight || props.body?.height || 360;
      width.value = viewport.value.clientWidth;
      stopViewport = observeCominsViewport(viewport.value, value => {
        pendingViewport = value;
        schedule();
      });
    }
    stopFonts = observeCominsFontChanges(() => { measurements.clear(); detailMeasurements.clear(); fontRevision.value++; });
    syncTargets();
  });
  onUpdated(syncTargets);
  onBeforeUnmount(() => {
    if (frame !== undefined) { if (nativeFrame) window.cancelAnimationFrame(frame); else window.clearTimeout(frame); }
    frame = undefined; pendingViewport = undefined; dirtyKeys.clear(); transaction.value = undefined;
    stopViewport(); stopFonts(); observer.dispose(); targets.clear(); measurements.clear(); detailMeasurements.clear();
  });
  function revealRow(key: string) {
    if (!props.virtualized || !viewport.value) return;
    const index = model.value.keys.indexOf(key);
    if (index < 0) return;
    const top = model.value.index.getPrefixHeight(index), bottom = top + model.value.entries[index]!.height;
    const current = scrollTop.value * range.value.scrollScale;
    const next = top < current ? top : bottom > current + viewportHeight.value ? bottom - viewportHeight.value : current;
    if (next !== current) writeScroll(getCominsPhysicalScrollTop(next, model.value.index.getTotalHeight(), viewportHeight.value));
  }
  return { rows: visibleRows, range, scroll, revealRow, tableWidth, viewportHeight, containerWidth: width };
}
