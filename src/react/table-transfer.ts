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

function createTransferRegistration<TData, TGroup>(
  snapshot: { current: Omit<CominsTableTransferRegistrationSnapshot<TData, TGroup>, "root" | "viewport"> | null },
  root: TransferElementRef,
  viewport: TransferElementRef,
): CominsTableTransferRegistration<TData, TGroup> {
  return {
    getSnapshot: () => {
      const current = snapshot.current;
      return current ? { ...current, root: root.current, viewport: viewport.current } : null;
    },
  };
}

export function CominsTableTransferRegistrationEffects<TData, TGroup>({
  config, endpoint, instanceId, root, viewport,
}: {
  config: CominsTableTransferConfig<TData, TGroup>;
  endpoint: CominsTableTransferEndpoint<TData, TGroup>;
  instanceId: string;
  root: TransferElementRef;
  viewport: TransferElementRef;
}) {
  const snapshot = useRef<Omit<CominsTableTransferRegistrationSnapshot<TData, TGroup>, "root" | "viewport"> | null>(null);
  useCominsLayoutEffect(() => {
    snapshot.current = { config, endpoint, instanceId };
    return () => { snapshot.current = null; };
  }, [config, endpoint, instanceId]);

  const { coordinator, scope, tableId } = config;
  useCominsLayoutEffect(() => CominsLifetime.registerCominsTableTransfer(
    coordinator, scope, tableId, CominsLifetime.createTransferRegistration(snapshot, root, viewport),
  ), [coordinator, scope, tableId, root, viewport]);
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
