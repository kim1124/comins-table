import type React from "react";
import { useRef } from "react";
import { useCominsLayoutEffect } from "./layout-effect";
import { createTableTransferRegistry, getRegisteredTransferSnapshot as getBrowserSnapshot } from "../browser/table-transfer";
import type { CominsTableTransferConflictResolver, CominsTableTransferIntent, CominsTableTransferRejection, CominsTableTransferResult, CominsTableTransferEndpoint } from "../core/transfer/policy";
export * from "../core/transfer/policy";

export type CominsTableTransferRejectionFeedback<TData, TGroup = never> = {
  duration?: number;
  tooltip?: { render?: (rejection: CominsTableTransferRejection<TData, TGroup>) => React.ReactNode };
  /** @deprecated Use tooltip.render. Retained throughout 0.x; removal target: 1.0.0. */
  renderTooltip?: (
    rejection: CominsTableTransferRejection<TData, TGroup>,
  ) => React.ReactNode;
};

declare const cominsTableTransferCoordinatorBrand: unique symbol;

export type CominsTableTransferCoordinator<TData, TGroup = never> = {
  readonly [cominsTableTransferCoordinatorBrand]: (
    data: TData,
    group: TGroup,
  ) => [TData, TGroup];
};

export type CominsTableTransferCoordinatorOptions<TData, TGroup = never> = {
  onTransfer: (result: CominsTableTransferResult<TData, TGroup>) => void;
  onTransferRejected?: (
    rejection: CominsTableTransferRejection<TData, TGroup>,
  ) => void;
};

export type CominsTableTransferConfig<TData, TGroup = never> = {
  canTransfer?: (intent: CominsTableTransferIntent<TData, TGroup>) => boolean;
  coordinator: CominsTableTransferCoordinator<TData, TGroup>;
  rejectionFeedback?: false | CominsTableTransferRejectionFeedback<TData, TGroup>;
  resolveConflict?: CominsTableTransferConflictResolver<TData, TGroup>;
  scope: string;
  tableId: string;
};

export type CominsTableTransferRegistrationSnapshot<TData, TGroup> = {
  config: CominsTableTransferConfig<TData, TGroup>;
  endpoint: CominsTableTransferEndpoint<TData, TGroup>;
  instanceId: string;
  root: HTMLElement | null;
  /** 새 행을 받았지만 아직 그리지 않아 endpoint가 이전 행이다. 이때 옮긴 결과는 새 행을 덮어쓴다. */
  updating: boolean;
  viewport: HTMLElement | null;
};

export type CominsTableTransferRegistration<TData, TGroup> = {
  getSnapshot: () => CominsTableTransferRegistrationSnapshot<TData, TGroup> | null;
};

type CominsTableTransferCoordinatorState<TData, TGroup> = {
  options: CominsTableTransferCoordinatorOptions<TData, TGroup>;
  registry: ReturnType<typeof createTableTransferRegistry<CominsTableTransferRegistrationSnapshot<TData, TGroup>>>;
};

const coordinatorStates = new WeakMap<
  object,
  CominsTableTransferCoordinatorState<unknown, unknown>
>();

function getCoordinatorState<TData, TGroup>(
  coordinator: CominsTableTransferCoordinator<TData, TGroup>,
) {
  return coordinatorStates.get(coordinator) as
    | CominsTableTransferCoordinatorState<TData, TGroup>
    | undefined;
}

export function createCominsTableTransferCoordinator<TData, TGroup = never>(
  options: CominsTableTransferCoordinatorOptions<TData, TGroup>,
): CominsTableTransferCoordinator<TData, TGroup> {
  const coordinator = Object.freeze({}) as CominsTableTransferCoordinator<TData, TGroup>;

  coordinatorStates.set(
    coordinator,
    {
      options,
      registry: CominsLifetime.createTableTransferRegistry<CominsTableTransferRegistrationSnapshot<TData, TGroup>>(),
    } as CominsTableTransferCoordinatorState<unknown, unknown>,
  );

  return coordinator;
}

export function isCominsTableTransferCoordinator<TData, TGroup>(
  coordinator: unknown,
): coordinator is CominsTableTransferCoordinator<TData, TGroup> {
  return typeof coordinator === "object" && coordinator !== null && coordinatorStates.has(coordinator);
}

export function registerCominsTableTransfer<TData, TGroup>(coordinator: CominsTableTransferCoordinator<TData, TGroup>, scope: string, tableId: string, registration: CominsTableTransferRegistration<TData, TGroup>) {
  return getCoordinatorState(coordinator)?.registry.register(scope, tableId, registration) ?? (() => undefined);
}

export function getCominsTableTransferRegistration<TData, TGroup>(coordinator: CominsTableTransferCoordinator<TData, TGroup>, scope: string, tableId: string) {
  return getCoordinatorState(coordinator)?.registry.get(scope, tableId) ?? null;
}

export function getRegisteredTransferSnapshot<TData, TGroup>(coordinator: CominsTableTransferCoordinator<TData, TGroup>, scope: string, tableId: string) {
  const state = getCoordinatorState(coordinator);
  return state ? getBrowserSnapshot(state.registry, coordinator, scope, tableId) : null;
}

export function watchCominsTableTransfer<TData, TGroup>(
  coordinator: CominsTableTransferCoordinator<TData, TGroup>,
  scope: string,
  sourceTableId: string,
  targetTableId: string,
  onInvalidate: () => void,
) {
  const registry = getCoordinatorState(coordinator)?.registry;
  const releaseSource = registry?.watch(scope, sourceTableId, onInvalidate);
  const releaseTarget = registry?.watch(scope, targetTableId, onInvalidate);
  if (!releaseSource || !releaseTarget) {
    releaseSource?.();
    releaseTarget?.();
    return null;
  }
  return () => {
    releaseSource();
    releaseTarget();
  };
}

type TransferElementRef = { current: HTMLElement | null };
/** inputRef는 표가 마지막으로 조정한 입력, tableRef는 아직 그리지 않았을 수 있는 최신 표 상태다. */
type TransferTableRefs<TData> = {
  /** 표가 행의 DOM을 바꾸는 동안 참이다. 이때 snapshot은 이전 커밋의 행과 그룹이다. */
  domUpdatingRef: { readonly current: boolean };
  inputRef: { readonly current: { data: readonly TData[] } };
  /** 새 행을 받은 커밋에서 표가 조정하기 전까지 참이다. */
  pendingRef: { readonly current: boolean };
  tableRef: { readonly current: { rows: readonly TData[] } };
};
/** data는 표가 받은 입력이다. 그룹 표는 받은 렌더의 endpoint에 바로 반영하고, 그룹 없는 표는 조정하고 다시 그려야 반영한다. */
type TransferCommit<TData, TGroup> =
  Omit<CominsTableTransferRegistrationSnapshot<TData, TGroup>, "root" | "updating" | "viewport"> & { data: readonly TData[]; grouped: boolean };

function createTransferRegistration<TData, TGroup>(
  snapshot: { current: TransferCommit<TData, TGroup> | null },
  { domUpdatingRef, inputRef, pendingRef, tableRef }: TransferTableRefs<TData>,
  root: TransferElementRef,
  viewport: TransferElementRef,
): CominsTableTransferRegistration<TData, TGroup> {
  return {
    getSnapshot: () => {
      if (!snapshot.current) return null;
      const { data, grouped, ...current } = snapshot.current;
      const pending = inputRef.current.data !== data;
      // 표 안에서 바꾼 행을 아직 그리지 않았으면 두 표 모두 이전 행을 보내지 않는다.
      const undisplayed = tableRef.current.rows !== current.endpoint.data;
      // 그룹 표는 받은 행을 조정하기 전에 그린다. 그 사이의 조정 전 행은 옮겨도 되지만, 조정한 뒤 바꾼 행은 옮기지 않는다.
      const unreconciled = grouped ? pending && tableRef.current.rows === inputRef.current.data : false;
      const updating =
        domUpdatingRef.current ||
        // 새 행을 받았지만 이 snapshot은 아직 이전 커밋의 것이다.
        (pendingRef.current && !pending) ||
        (!grouped && pending && tableRef.current.rows !== data) ||
        (undisplayed && !unreconciled);
      return { ...current, root: root.current, updating, viewport: viewport.current };
    },
  };
}

export function CominsTableTransferRegistrationEffects<TData, TGroup>({
  config, data, domUpdatingRef, endpoint, grouped, inputRef, instanceId, pendingRef, root, tableRef, viewport,
}: {
  config: CominsTableTransferConfig<TData, TGroup>;
  data: readonly TData[];
  endpoint: CominsTableTransferEndpoint<TData, TGroup>;
  grouped: boolean;
  instanceId: string;
  root: TransferElementRef;
  viewport: TransferElementRef;
} & TransferTableRefs<TData>) {
  const snapshot = useRef<TransferCommit<TData, TGroup> | null>(null);
  useCominsLayoutEffect(() => {
    snapshot.current = { config, data, endpoint, grouped, instanceId };
    return () => { snapshot.current = null; };
  }, [config, data, endpoint, grouped, instanceId]);

  const { coordinator, scope, tableId } = config;
  useCominsLayoutEffect(() => CominsLifetime.registerCominsTableTransfer(
    coordinator, scope, tableId, CominsLifetime.createTransferRegistration(snapshot, { domUpdatingRef, inputRef, pendingRef, tableRef }, root, viewport),
  ), [coordinator, scope, tableId, domUpdatingRef, inputRef, pendingRef, tableRef, root, viewport]);
  return null;
}

export function emitCominsTableTransfer<TData, TGroup>(
  coordinator: CominsTableTransferCoordinator<TData, TGroup>,
  result: CominsTableTransferResult<TData, TGroup>,
) {
  const state = getCoordinatorState(coordinator);

  if (!state) {
    return false;
  }

  state.options.onTransfer(result);
  return true;
}

export function emitCominsTableTransferRejected<TData, TGroup>(
  coordinator: CominsTableTransferCoordinator<TData, TGroup>,
  rejection: CominsTableTransferRejection<TData, TGroup>,
) {
  const state = getCoordinatorState(coordinator);

  if (!state) {
    return false;
  }

  state.options.onTransferRejected?.(rejection);
  return true;
}

// Minifiers inline single-use functions into render, so their closures would retain its data.
// Object.freeze keeps these calls opaque. See docs/maintenance/memory-validation-contract.md.
const CominsLifetime = Object.freeze({
  createTableTransferRegistry,
  createTransferRegistration,
  registerCominsTableTransfer,
});
