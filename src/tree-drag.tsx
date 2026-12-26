import { useCominsLayoutEffect } from "./react/layout-effect";
import { useInsertionEffect, useRef, useState } from "react";
import type React from "react";
import type { CominsRowId } from "./core";
import type { CominsEventRow, CominsRowDragReason, CominsRowDragResult, CominsRowDragTarget, CominsTableRowProps } from "./index";
import { createCoreTreeDropResolver, resolveCoreTreePointerPosition } from "./core/selection/navigation";
import { applyCominsDragScroll, focusCominsPointerTarget, registerCominsPointerListeners, startCominsPointerFrames } from "./browser/pointer";
import { prepareCominsTreeMove, type CominsTreeDropContext, type CominsTreeDropPosition, type CominsTreeNode, type CominsTreeRowDragConfig, type CominsVisibleTreeRow } from "./tree";

export type CominsBeforeTreeRowDragPayload<T> = {
  event: React.PointerEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>;
  row: CominsEventRow<T>;
};
export type CominsTreeRowDragPayload<T> = {
  event: PointerEvent | KeyboardEvent;
  row: CominsEventRow<T>;
  target: CominsRowDragTarget;
};
export type CominsAfterTreeRowDragPayload<T> = {
  event: PointerEvent | KeyboardEvent | null;
  row: CominsEventRow<T>;
  target?: CominsRowDragTarget;
  reason: CominsRowDragReason;
  result: CominsRowDragResult;
};

type Options<T> = {
  data: readonly CominsTreeNode<T>[];
  entries: readonly CominsVisibleTreeRow<T>[];
  getRowId: (row: T, index: number) => CominsRowId;
  config?: CominsTreeRowDragConfig<T>;
  sorted: boolean;
  rowProps?: CominsTableRowProps<T>;
  onChangeData?: (data: CominsTreeNode<T>[]) => void;
  onBeforeRowDrag?: (payload: CominsBeforeTreeRowDragPayload<T>) => boolean | void;
  onRowDrag?: (payload: CominsTreeRowDragPayload<T>) => void;
  onAfterDragRow?: (payload: CominsAfterTreeRowDragPayload<T>) => void;
};
type Preview<T> = { context: CominsTreeDropContext<T>; valid: boolean };
type Gesture<T> = {
  root: HTMLElement;
  source: CominsEventRow<T>;
  target: Preview<T> | null;
  keyboard: boolean;
  preparedMove?: ReturnType<typeof prepareCominsTreeMove<T>>;
  dropResolver?: { entries: Options<T>["entries"]; resolve: ReturnType<typeof createCoreTreeDropResolver<CominsVisibleTreeRow<T>>> };
  cleanup: () => void;
};
const pathKey = (path: readonly number[]) => path.join(".");
const treeHandleTokens = new WeakMap<Element, symbol>();
const isSameTreeRowId = (left: CominsRowId | undefined, right: CominsRowId) =>
  left === right || Object.is(left, right);

function getTreeHandleRowIndex(handle: HTMLElement, root: HTMLElement) {
  if (handle.closest("[data-comins-table-instance-id]") !== root) return -1;
  const index = handle.closest<HTMLElement>("[data-comins-row-data-index]")?.dataset.cominsRowDataIndex;
  return index === undefined ? -1 : Number(index);
}

function treeDragInputsChanged<T>(previous: Options<T>, next: Options<T>) {
  return previous.data !== next.data ||
    previous.config?.allowReparent !== next.config?.allowReparent ||
    previous.config?.canDrop !== next.config?.canDrop ||
    Boolean(previous.config) !== Boolean(next.config) ||
    previous.rowProps?.disabled !== next.rowProps?.disabled ||
    previous.rowProps?.draggable !== next.rowProps?.draggable ||
    previous.sorted !== next.sorted ||
    previous.getRowId !== next.getRowId ||
    Boolean(previous.onChangeData) !== Boolean(next.onChangeData);
}

type FinishTreeDrag = (commit: boolean, event: PointerEvent | KeyboardEvent | null, reason: CominsRowDragReason) => void;

function createTreeDragLifetimeEffect(
  mounted: React.MutableRefObject<boolean>,
  mountVersion: React.MutableRefObject<number>,
  finishRef: React.MutableRefObject<FinishTreeDrag | null>,
) {
  return () => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      mountVersion.current++;
      const finish = finishRef.current;
      finishRef.current = null;
      finish?.(false, null, "pointer-cancel");
    };
  };
}

/** 표보다 먼저 두어, 표 안에서 이 커밋의 layout cleanup이 드롭해도 이전 트리를 쓰지 않게 한다. */
export function CominsTreeDragInputs<T>({ committed, options, pendingRef }: {
  committed: { current: Options<T> };
  options: Options<T>;
  pendingRef: { current: boolean };
}) {
  useInsertionEffect(() => {
    pendingRef.current = treeDragInputsChanged(committed.current, options);
    // 같은 트리면 앞선 형제의 layout effect도 이 커밋의 콜백을 쓴다.
    if (!pendingRef.current) committed.current = options;
  });
  return null;
}

export function useCominsTreeDrag<T>(options: Options<T>) {
  const mounted = useRef(true);
  const gestureVersion = useRef(0);
  const mountVersion = useRef(0);
  const finishRef = useRef<FinishTreeDrag | null>(null);
  const committed = useRef(options);
  // Only a flag: keeping the received options here would hold on to another tree.
  const inputsPending = useRef(false);
  const gesture = useRef<Gesture<T> | null>(null);
  const navigateRef = useRef<((id: CominsRowId) => void) | null>(null);
  const pendingFocus = useRef<{
    root: HTMLElement; id: CominsRowId; keyboard: boolean; releasedOnSource: boolean;
  } | null>(null);
  const pendingScrollTop = useRef<number | null>(null);
  const [preview, setPreview] = useState<Preview<T> | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const targetPayload = (target: Preview<T>): CominsRowDragTarget => ({
    rowId: target.context.target.rowId,
    dataIndex: committed.current.entries.indexOf(target.context.target),
    valid: target.valid,
    tree: { ...target.context.destination, position: target.context.position },
  });
  const finish = (commit: boolean, event: PointerEvent | KeyboardEvent | null, reason: CominsRowDragReason, pointerToken?: symbol) => {
    const current = gesture.current;
    if (!current) return;
    // An earlier sibling's layout effect can drop before this commit's layout effect cancels the drag.
    if (commit && inputsPending.current) {
      commit = false;
      reason = "stale-target";
    }
    gesture.current = null;
    current.cleanup();
    setPreview(null);
    const props = committed.current;
    const version = gestureVersion.current;
    const mount = mountVersion.current;
    let result: CominsRowDragResult = commit ? "rejected" : "cancelled";
    let completionReason = reason;
    if (commit && current.target?.valid && props.onChangeData) {
      const target = current.target.context;
      const ownsCommit = () => mounted.current && mountVersion.current === mount && gestureVersion.current === version;
      const canCommit = () => {
        if (!ownsCommit()) return false;
        const latest = committed.current;
        return (props === latest || !treeDragInputsChanged(props, latest)) &&
          latest === committed.current && ownsCommit();
      };
      const approved = props.config?.canDrop?.(target) !== false;
      const next = approved && canCommit()
        ? current.preparedMove?.move(target.destination) ?? props.data
        : props.data;
      if (!canCommit()) {
        result = "cancelled";
        completionReason = "stale-target";
      } else if (next !== props.data) {
        result = "moved";
        if (!current.keyboard) {
          pendingScrollTop.current = current.root.querySelector<HTMLElement>(".comins-table__body-viewport")?.scrollTop ?? null;
        }
        props.onChangeData([...next]);
      }
    }
    const focusId = result === "moved" && current.target?.context.position === "inside"
      ? current.target.context.target.rowId : current.source.id;
    const releaseHandle = pointerToken && result === "rejected" && event?.target instanceof Element
      ? event.target.closest<HTMLElement>("[data-comins-tree-drag-handle]")
      : null;
    const releasedOnSource = releaseHandle !== null && treeHandleTokens.get(releaseHandle) === pointerToken &&
      isSameTreeRowId(props.entries[getTreeHandleRowIndex(releaseHandle, current.root)]?.rowId, current.source.id);
    if (gestureVersion.current === version) {
      if (mounted.current || result === "moved") {
        pendingFocus.current = { root: current.root, id: focusId, keyboard: current.keyboard, releasedOnSource };
      } else {
        pendingFocus.current = null;
        pendingScrollTop.current = null;
      }
      setAnnouncement(result === "moved" ? `Moved ${String(current.source.id)}` : `Move ${result}`);
    }
    props.onAfterDragRow?.({
      event, row: current.source, result,
      reason: commit && result === "rejected" ? "invalid-target" : completionReason,
      ...(current.target ? { target: targetPayload(current.target) } : {}),
    });
  };

  const restoreFocus = (rowIds: readonly CominsRowId[], renderedRows: readonly T[], requestedRows: readonly T[]) => {
    const focus = pendingFocus.current;
    if (!focus) return;
    const rowsChanged = renderedRows !== requestedRows;
    if (rowsChanged && !focus.releasedOnSource) return;

    const handle = Array.from(focus.root.querySelectorAll<HTMLElement>("[data-comins-tree-drag-handle]"))
      .find(element => isSameTreeRowId(rowIds[getTreeHandleRowIndex(element, focus.root)], focus.id));
    if (rowsChanged) {
      if (!handle) return;
      const rowIndex = getTreeHandleRowIndex(handle, focus.root);
      // A rejected click on this handle can hand focus to the keyboard if its row has not changed.
      if (!isSameTreeRowId(options.entries[rowIndex]?.rowId, focus.id) || renderedRows[rowIndex] !== requestedRows[rowIndex]) return;
    }

    if (!handle) {
      // 사라진 행을 기다리면 나중에 같은 ID가 돌아왔을 때 사용자가 옮긴 포커스를 가져온다.
      if (!rowIds.some(id => isSameTreeRowId(id, focus.id))) {
        pendingFocus.current = null;
        pendingScrollTop.current = null;
        return;
      }
      navigateRef.current?.(focus.id);
      return;
    }

    pendingFocus.current = null;
    pendingScrollTop.current = null;
    // Overscan DOM에 있어도 키보드 복구 대상은 화면 밖일 수 있다.
    if (focus.keyboard) handle.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    focusCominsPointerTarget(handle);
  };

  useCominsLayoutEffect(() => {
    finishRef.current = finish;
    if (gesture.current && treeDragInputsChanged(committed.current, options)) {
      finish(false, null, "stale-target");
    }
    committed.current = options;
    inputsPending.current = false;
  });
  // Keep the mount cleanup independent of the first render's drag inputs.
  useCominsLayoutEffect(CominsLifetime.createTreeDragLifetimeEffect(mounted, mountVersion, finishRef), []);

  const choose = (targetId: CominsRowId, position: CominsTreeDropPosition, event: PointerEvent | KeyboardEvent) => {
    const current = gesture.current;
    const props = committed.current;
    if (!current) return;
    const previous = current.target?.context;
    if (current.dropResolver?.entries === props.entries && previous?.target.rowId === targetId && previous.position === position) return;
    if (!current.dropResolver || current.dropResolver.entries !== props.entries) {
      current.dropResolver = { entries: props.entries, resolve: createCoreTreeDropResolver(props.entries) };
    }
    const context = current.dropResolver.resolve(current.source.id, targetId, position);
    if (!context) return;
    let valid = !props.sorted && Boolean(props.config && props.onChangeData) && props.config?.canDrop?.(context) !== false;
    if (gesture.current !== current) return;
    if (valid) {
      const preparedMove = current.preparedMove ?? prepareCominsTreeMove(props.data, current.source.id, props.getRowId, props.config);
      // Both structural passes may invoke the consumer's getRowId.
      if (gesture.current !== current) return;
      current.preparedMove = preparedMove;
      valid = preparedMove.canMove(context.destination);
      if (gesture.current !== current) return;
    }
    if (previous?.source === context.source && previous?.target === context.target && previous.position === position && current.target?.valid === valid) return;
    current.target = { context, valid };
    setPreview(current.target);
    setAnnouncement(`${position} ${String(targetId)}${valid ? "" : ", unavailable"}`);
    props.onRowDrag?.({ event, row: current.source, target: targetPayload(current.target) });
  };

  const begin = (event: React.PointerEvent<HTMLElement> | React.KeyboardEvent<HTMLElement>, row: CominsEventRow<T>, keyboard: boolean) => {
    const props = committed.current;
    const disabled = props.rowProps?.disabled;
    const draggable = props.rowProps?.draggable;
    if (!props.config || props.sorted || !props.onChangeData || gesture.current ||
      (typeof disabled === "function" ? disabled(row.data, row.dataIndex) : disabled) ||
      (typeof draggable === "function" ? draggable(row.data, row.dataIndex) : draggable) === false) return false;
    const handle = event.currentTarget;
    const root = handle.closest<HTMLElement>("[data-comins-table-instance-id]");
    if (!root || props.onBeforeRowDrag?.({ event, row }) === false) return false;
    event.preventDefault();
    event.stopPropagation();
    // The callback may have invalidated the handle while this event was dispatching.
    if (!mounted.current || !root.isConnected || !root.contains(handle) || gesture.current ||
      treeDragInputsChanged(props, committed.current)) return false;
    gestureVersion.current++;
    gesture.current = { root, source: row, keyboard, target: null, cleanup: () => {} };
    setAnnouncement(`Moving ${String(row.id)}. Use arrow keys to choose a destination, Enter to drop, Escape to cancel.`);
    return true;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLElement>, row: CominsEventRow<T>) => {
    if (event.button !== 0 || !begin(event, row, false)) return;
    const current = gesture.current!;
    const viewport = current.root.querySelector<HTMLElement>(".comins-table__body-viewport");
    let lastEvent = event.nativeEvent;
    let lastTime = performance.now();
    const update = (pointer: PointerEvent) => {
      const element = document.elementFromPoint(pointer.clientX, pointer.clientY)?.closest<HTMLElement>("[data-comins-row-data-index]");
      if (!element || element.closest("[data-comins-table-instance-id]") !== current.root) {
        current.target = null;
        setPreview(null);
        return;
      }
      const entry = committed.current.entries[Number(element.dataset.cominsRowDataIndex)];
      if (!entry || element.dataset.testid !== `row-${String(entry.rowId)}`) return;
      const rect = element.getBoundingClientRect();
      const fraction = (pointer.clientY - rect.top) / Math.max(1, rect.height);
      choose(entry.rowId, resolveCoreTreePointerPosition(fraction, committed.current.config?.allowReparent), pointer);
    };
    const tick = (now: number) => {
      if (viewport) {
        const rect = viewport.getBoundingClientRect();
        const insideX = lastEvent.clientX >= rect.left && lastEvent.clientX <= rect.right;
        applyCominsDragScroll(viewport, { clientY: lastEvent.clientY, top: Math.max(0, rect.top), bottom: Math.min(window.innerHeight, rect.bottom), deltaMs: now - lastTime, enabled: insideX, onlyIfChanged: true });
      }
      update(lastEvent);
      lastTime = now;
    };
    const pointerId = event.pointerId;
    const pointerToken = Symbol();
    treeHandleTokens.set(event.currentTarget, pointerToken);
    const move = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pointerId) return;
      lastEvent = pointer;
      update(pointer);
    };
    const up = (pointer: PointerEvent) => {
      if (pointer.pointerId !== pointerId) return;
      update(pointer);
      if (gesture.current === current) finish(true, pointer, "drop", pointerToken);
    };
    const cancel = (pointer: PointerEvent) => {
      if (pointer.pointerId === pointerId) finish(false, pointer, "pointer-cancel");
    };
    const blur = () => finish(false, null, "blur");
    const key = (keyboard: KeyboardEvent) => { if (keyboard.key === "Escape") { keyboard.preventDefault(); finish(false, keyboard, "escape"); } };
    const removeListeners = registerCominsPointerListeners({ move, up, cancel, blur, key });
    const stopFrames = startCominsPointerFrames(tick);
    current.cleanup = () => { stopFrames(); removeListeners(); };
  };

  const moveByKeyboard = (event: KeyboardEvent) => {
    const current = gesture.current;
    if (!current?.keyboard || !["Escape", "Enter", " ", "ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape") return finish(false, event, "escape");
    if (event.key === "Enter") return finish(true, event, "drop");
    const entries = committed.current.entries;
    const currentIndex = entries.findIndex(entry => entry.rowId === (current.target?.context.target.rowId ?? current.source.id));
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const target = entries[Math.max(0, Math.min(entries.length - 1, currentIndex + (event.key === "ArrowDown" ? 1 : -1)))];
      if (target) {
        choose(target.rowId, event.key === "ArrowDown" ? "after" : "before", event);
        if (gesture.current === current) navigateRef.current?.(target.rowId);
      }
    } else if (event.key === "ArrowRight" && committed.current.config?.allowReparent) {
      const target = entries[currentIndex];
      if (target) choose(target.rowId, "inside", event);
    } else if (event.key === "ArrowLeft" && committed.current.config?.allowReparent) {
      const source = entries.find(entry => entry.rowId === current.source.id);
      const parent = source && entries.find(entry => pathKey(entry.path) === pathKey(source.path.slice(0, -1)));
      if (parent) {
        choose(parent.rowId, "after", event);
        if (gesture.current === current) navigateRef.current?.(parent.rowId);
      }
    }
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>, row: CominsEventRow<T>) => {
    if (!gesture.current && event.key === " " && begin(event, row, true)) {
      const blur = () => finish(false, null, "blur");
      // The source handle can unmount while navigating a virtualized tree.
      window.addEventListener("keydown", moveByKeyboard, true);
      window.addEventListener("blur", blur);
      gesture.current!.cleanup = () => {
        window.removeEventListener("keydown", moveByKeyboard, true);
        window.removeEventListener("blur", blur);
      };
    }
  };

  const inputs = <CominsTreeDragInputs committed={committed} options={options} pendingRef={inputsPending} />;
  return { announcement, inputs, navigateRef, pendingScrollTop, restoreFocus, onPointerDown, onKeyDown, preview };
}

// Minifiers inline single-use functions into render, so their closures would retain its data.
// Object.freeze keeps these calls opaque. See docs/maintenance/memory-validation-contract.md.
const CominsLifetime = Object.freeze({
  createTreeDragLifetimeEffect,
});
