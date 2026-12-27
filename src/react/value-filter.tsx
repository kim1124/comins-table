import { useEffect, useInsertionEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type Ref, type SyntheticEvent } from "react";
import { getCominsColumnFilterOptions, proposeCominsColumnFilterValues, type CominsColumnFilterOptionsInput, type CominsColumnFilterRule, type CominsColumnFilterOption, type CominsColumnFilterValuesAction } from "../filtering";
import { searchFilterOptions } from "../core/rows/values-filter";
import { useCominsLayoutEffect } from "./layout-effect";
import type { CominsTableRuntimeColumn } from "../react-types";
import type { CominsFilterButtonGetter, CominsFilterCheckboxGetter, CominsFilterCustomOptions, CominsFilterNativeOptions, CominsValueFilterPanelRenderParams, CominsValueFilterPart, CominsValueFilterTriggerRenderParams } from "./value-filter-types";

function bindRef<E extends HTMLElement>(user: Ref<E> | undefined, install?: (node: E | null) => void) {
  let cleanup: (() => void) | undefined;
  return (node: E | null) => {
    install?.(node);
    if (cleanup) { cleanup(); cleanup = undefined; if (!node) return; }
    if (typeof user === "function") { const next = user(node); if (typeof next === "function") cleanup = next; }
    else if (user) user.current = node;
  };
}
// ref 콜백이 필터 render context의 actions와 portalContainer를 함께 보유하지 않도록 분리한다.
function createSearchRefInstaller(ref: { current: HTMLInputElement | null }) {
  return (node: HTMLInputElement | null) => { ref.current = node; };
}
// React가 종료된 Fiber.ref를 잠시 유지해도 변경 콜백과 원본 행을 함께 잡지 않는다.
function createIndeterminateInstaller(indeterminate: boolean) {
  return (node: HTMLInputElement | null) => { if (node) node.indeterminate = indeterminate; };
}
// 의존성이 없는 effect는 첫 렌더의 함수를 계속 잡으므로 원본 행이 있는 렌더 밖에서 만든다. Activity가 숨기면 layout effect만 정리한다.
function createHiddenEffect(hiddenRef: { current: boolean }) {
  return () => {
    hiddenRef.current = false;
    return () => { hiddenRef.current = true; };
  };
}
type LatestValueFilter<TData> = {
  source: CominsColumnFilterOptionsInput<TData>; query: string; result: ReturnType<typeof getCominsColumnFilterOptions> | null;
  close: () => void; onChangeModel?: (model: CominsColumnFilterRule[]) => void;
};
/** 앱이 보관한 이전 actions도 최신 필터 모델과 행에 적용하고, 이전 렌더의 행은 잡지 않는다. */
function createValueFilterActions<TData>(
  latestRef: { readonly current: LatestValueFilter<TData> | null }, hiddenRef: { readonly current: boolean }, updateQuery: (query: string) => void,
): CominsValueFilterPanelRenderParams<TData>["actions"] {
  const getLatest = () => hiddenRef.current ? null : latestRef.current;
  // 닫힌 동안에는 result가 없다. 그때의 검색어는 다음에 열 때 남는다.
  const setQuery = (query: string) => { if (getLatest()?.result) updateQuery(query); };
  const apply = (action: CominsColumnFilterValuesAction) => {
    const current = getLatest();
    if (!current?.onChangeModel) return;
    const { source, query, result, onChangeModel } = current;
    const next = proposeCominsColumnFilterValues({ ...source, query, action }, result ?? getCominsColumnFilterOptions({ ...source, query }));
    if (next !== source.model) onChangeModel([...next]);
  };
  return {
    setQuery,
    setOptionSelected: (id, checked) => apply({ type: "setOption", id, checked }),
    setVisibleSelected: checked => apply({ type: "setVisible", checked }),
    clear: () => { if (getLatest()?.onChangeModel) { apply({ type: "clear" }); setQuery(""); } },
    close: () => getLatest()?.close(),
  };
}
function eventHandler<E extends SyntheticEvent>(user: ((event: E) => void) | undefined, internal: (event: E) => void) {
  return (event: E) => { user?.(event); if (!event.defaultPrevented) internal(event); };
}
function visual<P extends { className?: string; style?: React.CSSProperties }, Q extends { className?: string; style?: React.CSSProperties }>(base: P, extra?: Q) {
  return { ...base, ...extra, className: [base.className, extra?.className].filter(Boolean).join(" "), style: { ...base.style, ...extra?.style } };
}
function partProps<P>(part: CominsValueFilterPart<P> | undefined, params: P) {
  return typeof part?.props === "function" ? part.props(params) : part?.props;
}

export function createFilterButtonGetter(input: { label: string; disabled: boolean; click: () => void; className?: string; style?: React.CSSProperties; open?: boolean; controls?: string; install?: (node: HTMLElement | null) => void }): CominsFilterButtonGetter {
  function getProps(options?: CominsFilterNativeOptions<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>): React.ButtonHTMLAttributes<HTMLButtonElement> & { ref: React.RefCallback<HTMLButtonElement> };
  function getProps<E extends HTMLElement = HTMLElement>(options: CominsFilterCustomOptions<E>): HTMLAttributes<E> & { ref: React.RefCallback<E> };
  function getProps<E extends HTMLElement = HTMLElement>(options: CominsFilterNativeOptions<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>> | CominsFilterCustomOptions<E> = {}) {
    const shared = { className: input.className, style: input.style };
    const aria = { "aria-label": input.label, "aria-expanded": input.open, "aria-controls": input.controls, "aria-disabled": input.disabled || undefined };
    if (options.element === "custom") {
      const props = options.props;
      return { ...visual(shared, props), ...aria, role: "button", tabIndex: input.disabled ? -1 : 0,
        ref: CominsLifetime.bindRef(options.ref, input.install),
        onClick: eventHandler(props?.onClick, () => { if (!input.disabled) input.click(); }),
        onKeyDown: eventHandler(props?.onKeyDown, event => {
          if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (!event.repeat && !input.disabled) input.click(); }
        }) };
    }
    const props = options.props;
    return { ...visual(shared, props), ...aria, type: "button" as const, disabled: input.disabled,
      ref: CominsLifetime.bindRef(options.ref, input.install), onClick: eventHandler(props?.onClick, () => { if (!input.disabled) input.click(); }) };
  }
  return getProps;
}

function createCheckboxGetter(input: { id: string; label: string; checked: boolean | "mixed"; disabled: boolean; change: (checked: boolean) => void }): CominsFilterCheckboxGetter {
  function getProps(options?: CominsFilterNativeOptions<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>): InputHTMLAttributes<HTMLInputElement> & { ref: React.RefCallback<HTMLInputElement> };
  function getProps<E extends HTMLElement = HTMLElement>(options: CominsFilterCustomOptions<E>): HTMLAttributes<E> & { ref: React.RefCallback<E> };
  function getProps<E extends HTMLElement = HTMLElement>(options: CominsFilterNativeOptions<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>> | CominsFilterCustomOptions<E> = {}) {
    if (options.element === "custom") {
      const props = options.props;
      return { ...props, id: input.id, role: "checkbox", tabIndex: input.disabled ? -1 : 0,
        "aria-label": input.label, "aria-checked": input.checked, "aria-disabled": input.disabled || undefined,
        ref: CominsLifetime.bindRef(options.ref), onClick: eventHandler(props?.onClick, () => { if (!input.disabled) input.change(input.checked !== true); }),
        onKeyDown: eventHandler(props?.onKeyDown, event => { if (event.key === " ") { event.preventDefault(); if (!event.repeat && !input.disabled) input.change(input.checked !== true); } }) };
    }
    const props = options.props;
    return { ...props, id: input.id, type: "checkbox" as const, "aria-label": input.label,
      checked: input.checked === true, disabled: input.disabled,
      ref: CominsLifetime.bindRef(options.ref, CominsLifetime.createIndeterminateInstaller(input.checked === "mixed")),
      onChange: eventHandler(props?.onChange, event => { if (!input.disabled) input.change(event.currentTarget.checked); }) };
  }
  return getProps;
}

export function useValueFilter<TData>(input: {
  column: CominsTableRuntimeColumn<TData>; source: CominsColumnFilterOptionsInput<TData>; enabled: boolean;
  open: boolean; onChangeModel?: (model: CominsColumnFilterRule[]) => void; close: () => void; id: string;
}) {
  const { column, source, open, enabled, onChangeModel, close, id } = input;
  const [query, setQuery] = useState("");
  const searchRef = useRef<HTMLInputElement | null>(null);
  const readOnly = !onChangeModel;
  useEffect(() => { if (!open || !enabled) setQuery(""); }, [open, enabled]);
  const base = useMemo(() => open && enabled ? getCominsColumnFilterOptions({ ...source, query: "" }) : null,
    [open, enabled, source.columnId, source.columns, source.rows, source.model]);
  const result = useMemo(() => base ? searchFilterOptions(base, query) : null, [base, query]);
  // 조건 필터로 바뀌었으면 보관한 actions를 모두 무시한다.
  const latest = enabled ? { source, query, result, close, onChangeModel } : null;
  const latestRef = useRef<LatestValueFilter<TData> | null>(latest);
  useInsertionEffect(() => {
    latestRef.current = latest;
    return () => { latestRef.current = null; };
  });
  const hiddenRef = useRef(false);
  useCominsLayoutEffect(CominsLifetime.createHiddenEffect(hiddenRef), []);
  if (!result) return { params: null, searchRef };
  const actions = CominsLifetime.createValueFilterActions(latestRef, hiddenRef, setQuery);
  const getOptionProps: CominsValueFilterPanelRenderParams<TData>["getOptionProps"] = (option: CominsColumnFilterOption, options?: CominsFilterNativeOptions<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>> | CominsFilterCustomOptions<HTMLElement>) => {
    const getter = createCheckboxGetter({ id: `${id}-option-${encodeURIComponent(option.id)}`, label: option.label, checked: option.selected, disabled: readOnly, change: checked => actions.setOptionSelected(option.id, checked) });
    return options?.element === "custom" ? getter(options) : getter(options);
  };
  const params: CominsValueFilterPanelRenderParams<TData> = { ...result, column, query, readOnly, actions,
    getSearchInputProps: (options = {}) => ({ ...options.props, type: "search", value: query, "aria-label": "Search filter values", className: ["comins-column-filter__search", options.props?.className].filter(Boolean).join(" "),
      ref: CominsLifetime.bindRef(options.ref, CominsLifetime.createSearchRefInstaller(searchRef)), onChange: eventHandler(options.props?.onChange, event => actions.setQuery(event.currentTarget.value)) }),
    getOptionProps,
    getOptionContainerProps: (option, options) => ({ ...visual(visual({ className: "comins-column-filter__option" }, partProps(column.filter?.option, { column, option, query, readOnly })), options?.props), "data-selected": option.selected ? "true" : undefined, "data-present": option.present ? "true" : "false" }),
    getSelectAllProps: createCheckboxGetter({ id: `${id}-all`, label: "Select all matching values", checked: result.visibleSelection, disabled: readOnly || !result.visibleOptionCount, change: actions.setVisibleSelected }),
    getClearProps: createFilterButtonGetter({ label: "Clear filter", disabled: readOnly || result.selectionMode === "all", click: () => { const search = searchRef.current; if (search?.isConnected) search.focus({ preventScroll: true }); actions.clear(); }, className: "comins-column-filter__clear" }),
    getCloseProps: createFilterButtonGetter({ label: "Close filter", disabled: false, click: actions.close, className: "comins-column-filter__clear" }),
    renderOption: option => {
      const custom = column.filter?.option?.render?.({ column, option, query, readOnly });
      return custom !== undefined ? custom : <><span>{option.label}</span><small className="comins-column-filter__count">{option.count}</small></>;
    },
  };
  return { params, searchRef };
}

const FILTER_OPTIONS_PER_PAGE = 50;

export function useFilterOptionPage(query: string, count: number) {
  const [position, setPosition] = useState({ query, page: 0 });
  if (position.query !== query) setPosition({ query, page: 0 });
  const pageCount = Math.max(1, Math.ceil(count / FILTER_OPTIONS_PER_PAGE));
  const page = position.query === query ? Math.min(position.page, pageCount - 1) : 0;
  const start = page * FILTER_OPTIONS_PER_PAGE;
  return { page, pageCount, start, end: start + FILTER_OPTIONS_PER_PAGE,
    goTo: (next: number) => setPosition({ query, page: Math.min(pageCount - 1, Math.max(0, next)) }) };
}

export function FilterOptionPageControls({ page, pageCount, goTo }: ReturnType<typeof useFilterOptionPage>) {
  if (pageCount <= 1) return null;
  const atStart = page === 0;
  const atEnd = page === pageCount - 1;
  return <div className="comins-column-filter__actions" role="group" aria-label="Filter option pages">
    <button type="button" aria-disabled={atStart} onClick={() => { if (!atStart) goTo(page - 1); }}>Previous options</button>
    <span aria-live="polite">{page + 1} / {pageCount}</span>
    <button type="button" aria-disabled={atEnd} onClick={() => { if (!atEnd) goTo(page + 1); }}>Next options</button>
  </div>;
}

export function ValueFilterPanel<TData>({ params }: { params: CominsValueFilterPanelRenderParams<TData> }) {
  const custom = params.column.filter?.panel?.render?.(params);
  const pagination = useFilterOptionPage(params.query, params.visibleOptions.length);
  return <div {...visual({ className: "comins-column-filter__values" }, partProps(params.column.filter?.panel, params))} data-readonly={params.readOnly ? "true" : undefined}>
    {custom !== undefined ? custom : <>
      <input {...params.getSearchInputProps()} data-comins-column-filter-value-input="true" />
      <label className="comins-column-filter__select-all"><input {...params.getSelectAllProps()} />Select all matching values</label>
      <div className="comins-column-filter__options" data-total-options={params.visibleOptions.length}>
        {params.visibleOptions.slice(pagination.start, pagination.end).map(option => <label key={option.id} {...params.getOptionContainerProps(option)}><input {...params.getOptionProps(option)} />{params.renderOption(option)}</label>)}
        {!params.visibleOptions.length ? <span className="comins-column-filter__no-results">No matching values</span> : null}
      </div>
      <FilterOptionPageControls {...pagination} />
      <div className="comins-column-filter__actions"><button {...params.getClearProps()}>Clear</button><button {...params.getCloseProps()}>Close</button></div>
    </>}
  </div>;
}

export function renderFilterTrigger<TData>(params: CominsValueFilterTriggerRenderParams<TData>, fallback: React.ReactNode) {
  const custom = params.column.filter?.trigger?.render?.(params);
  return custom !== undefined ? custom : fallback;
}
export function getFilterTriggerVisual<TData>(params: CominsValueFilterTriggerRenderParams<TData>) {
  return visual({ className: "comins-column-filter__trigger" }, partProps(params.column.filter?.trigger, params));
}

// Minifiers inline single-use functions into render, so their closures would retain its data.
// Object.freeze keeps these calls opaque. See docs/maintenance/memory-validation-contract.md.
const CominsLifetime = Object.freeze({
  bindRef,
  createSearchRefInstaller,
  createIndeterminateInstaller,
  createHiddenEffect,
  createValueFilterActions,
});
