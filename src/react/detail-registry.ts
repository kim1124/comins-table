import { hasCominsResizeObserver, type createMeasurementObserver } from "../browser/measurements";
import type { CominsRowId } from "../model";

type RegistryRef<T> = { current: T };
type DetailIndexKind = "row" | "detail";
type DetailIndexEntry = { element: HTMLElement; token: object };

export type CominsObservedDetailElement = { element: HTMLElement; rowId: CominsRowId; kind?: "row" };
/** Map keys use SameValueZero, so NaN row IDs and +0/-0 resolve to one entry. */
export type CominsDetailElementIndex = Map<DetailIndexKind, Map<CominsRowId, DetailIndexEntry>>;
export type CominsDetailElementRelease = () => void;
export type CominsDetailElementRegister = (
  rowId: CominsRowId,
  mode: "auto" | "fixed",
  element: HTMLElement,
  kind?: "row",
) => CominsDetailElementRelease;

export type CominsDetailElementRegistryResources = {
  detailObserverRef: RegistryRef<ReturnType<typeof createMeasurementObserver> | null>;
  detailElementsRef: RegistryRef<Map<Element, CominsObservedDetailElement>>;
  detailElementIndexRef: RegistryRef<CominsDetailElementIndex>;
  fallbackMeasuredDetailElementsRef: RegistryRef<Set<Element>>;
  committedDetailRegistrationRef: RegistryRef<object | null>;
};

const releaseNothing: CominsDetailElementRelease = () => undefined;

export function disconnectDetailObserverIfIdle(
  detailObserverRef: CominsDetailElementRegistryResources["detailObserverRef"],
  detailElementsRef: CominsDetailElementRegistryResources["detailElementsRef"],
) {
  if (detailElementsRef.current.size === 0) {
    detailObserverRef.current?.dispose();
    detailObserverRef.current = null;
  }
}

/**
 * Registers each element under (kind, rowId) without scanning other registrations.
 * Each registration returns its own release, which is ignored once a newer registration owns the key.
 */
export function createCominsDetailElementRegistrar(
  resources: CominsDetailElementRegistryResources,
  registrationToken: object,
  connectObserver: () => void,
): CominsDetailElementRegister {
  const { detailObserverRef, detailElementsRef, detailElementIndexRef, fallbackMeasuredDetailElementsRef, committedDetailRegistrationRef } = resources;

  const retire = (element: HTMLElement) => {
    detailObserverRef.current?.unobserve(element);
    detailElementsRef.current.delete(element);
    fallbackMeasuredDetailElementsRef.current.delete(element);
  };
  const deleteIndexEntry = (kind: DetailIndexKind, rowId: CominsRowId) => {
    const entries = detailElementIndexRef.current.get(kind);
    if (!entries) return;
    entries.delete(rowId);
    if (entries.size === 0) detailElementIndexRef.current.delete(kind);
  };

  return (rowId, mode, element, kind) => {
    const indexKind: DetailIndexKind = kind === "row" ? "row" : "detail";
    const current = detailElementIndexRef.current.get(indexKind)?.get(rowId);
    if (current) {
      deleteIndexEntry(indexKind, rowId);
      if (current.element !== element || mode === "fixed") retire(current.element);
    }

    // The same element moving to another key drops its previous key and measurement state.
    const owner = detailElementsRef.current.get(element);
    if (owner && (mode === "fixed" || current?.element !== element)) {
      const ownerKind: DetailIndexKind = owner.kind === "row" ? "row" : "detail";
      if (detailElementIndexRef.current.get(ownerKind)?.get(owner.rowId)?.element === element) deleteIndexEntry(ownerKind, owner.rowId);
      retire(element);
    }

    if (mode === "fixed") {
      disconnectDetailObserverIfIdle(detailObserverRef, detailElementsRef);
      return releaseNothing;
    }

    const token = {};
    let entries = detailElementIndexRef.current.get(indexKind);
    if (!entries) {
      entries = new Map();
      detailElementIndexRef.current.set(indexKind, entries);
    }
    entries.set(rowId, { element, token });
    detailElementsRef.current.set(element, { element, rowId, kind });

    // A child layout effect can reconnect after the parent has committed.
    // Registrations before the parent commit still wait for its new snapshot.
    if (committedDetailRegistrationRef.current === registrationToken && hasCominsResizeObserver()) {
      const observer = detailObserverRef.current;
      if (observer) {
        observer.observe(element);
      } else {
        connectObserver();
      }
    }

    return () => {
      const entry = detailElementIndexRef.current.get(indexKind)?.get(rowId);
      if (entry?.token !== token) return;
      deleteIndexEntry(indexKind, rowId);
      retire(entry.element);
      disconnectDetailObserverIfIdle(detailObserverRef, detailElementsRef);
    };
  };
}
