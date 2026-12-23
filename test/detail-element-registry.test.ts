import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CominsRowId } from "../src/model";
import { createCominsDetailElementRegistrar, type CominsDetailElementRegistryResources } from "../src/react/detail-registry";

type Observer = NonNullable<CominsDetailElementRegistryResources["detailObserverRef"]["current"]>;

const element = (name: string) => ({ name }) as unknown as HTMLElement;

function createObserver(observed: Set<Element>) {
  return {
    observe: vi.fn((target: Element) => { observed.add(target); }),
    unobserve: vi.fn((target: Element) => { observed.delete(target); }),
    dispose: vi.fn(() => { observed.clear(); }),
  } satisfies Observer;
}

function setup({ committed = true }: { committed?: boolean } = {}) {
  const token = {};
  const observed = new Set<Element>();
  const observer = createObserver(observed);
  const resources: CominsDetailElementRegistryResources = {
    detailObserverRef: { current: observer },
    detailElementsRef: { current: new Map() },
    detailElementIndexRef: { current: new Map() },
    fallbackMeasuredDetailElementsRef: { current: new Set() },
    committedDetailRegistrationRef: { current: committed ? token : null },
  };
  // Mirrors CominsLifetime.createDetailObserver: a new observer observes every registered element.
  const connect = vi.fn(() => {
    const next = createObserver(observed);
    resources.detailObserverRef.current = next;
    for (const entry of resources.detailElementsRef.current.values()) next.observe(entry.element);
  });
  const register = createCominsDetailElementRegistrar(resources, token, connect);
  return { resources, register, observed, observer, connect, token };
}

/** Forward (element → key) and reverse (key → element) maps must describe the same registrations. */
function expectConsistent(resources: CominsDetailElementRegistryResources) {
  const forward = resources.detailElementsRef.current;
  let indexed = 0;
  for (const [kind, entries] of resources.detailElementIndexRef.current) {
    expect(entries.size).toBeGreaterThan(0);
    for (const [rowId, entry] of entries) {
      indexed++;
      const owner = forward.get(entry.element);
      expect(owner).toBeDefined();
      expect(owner!.kind === "row" ? "row" : "detail").toBe(kind);
      expect(new Map([[owner!.rowId, true]]).has(rowId)).toBe(true);
    }
  }
  for (const [key, owner] of forward) {
    expect(owner.element).toBe(key);
    expect(resources.detailElementIndexRef.current.get(owner.kind === "row" ? "row" : "detail")?.get(owner.rowId)?.element).toBe(key);
  }
  expect(indexed).toBe(forward.size);
}

const registeredElements = (resources: CominsDetailElementRegistryResources) => [...resources.detailElementsRef.current.keys()];

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("detail element registry", () => {
  it("replaces and releases a NaN row id registration", () => {
    const { resources, register, observed, observer } = setup();
    const first = element("first"), second = element("second");
    const releaseFirst = register(NaN, "auto", first, "row");
    resources.fallbackMeasuredDetailElementsRef.current.add(first);
    expect(observed).toEqual(new Set([first]));

    const releaseSecond = register(NaN, "auto", second, "row");
    expect(observer.unobserve).toHaveBeenCalledWith(first);
    expect(observed).toEqual(new Set([second]));
    expect(registeredElements(resources)).toEqual([second]);
    expect(resources.fallbackMeasuredDetailElementsRef.current.has(first)).toBe(false);
    expectConsistent(resources);

    releaseFirst();
    expect(registeredElements(resources)).toEqual([second]);
    expect(observed).toEqual(new Set([second]));

    releaseSecond();
    expect(resources.detailElementsRef.current.size).toBe(0);
    expect(resources.detailElementIndexRef.current.size).toBe(0);
    expect(resources.fallbackMeasuredDetailElementsRef.current.size).toBe(0);
    expect(observer.dispose).toHaveBeenCalledTimes(1);
    expect(resources.detailObserverRef.current).toBeNull();
  });

  it("keeps the registration count fixed while one NaN row mounts and unmounts repeatedly", () => {
    const { resources, register, observed } = setup();
    for (let index = 0; index < 20; index++) {
      const current = element(`row-${index}`);
      const release = register(NaN, "auto", current, "row");
      expect(resources.detailElementsRef.current.size).toBe(1);
      expect(resources.detailElementIndexRef.current.get("row")?.size).toBe(1);
      expectConsistent(resources);
      release();
      expect(resources.detailElementsRef.current.size).toBe(0);
      expect(observed.size).toBe(0);
    }
    expect(resources.detailElementIndexRef.current.size).toBe(0);
  });

  it("does not let a late release remove a newer registration of the same key", () => {
    const { resources, register, observed } = setup();
    const previous = element("previous"), next = element("next");
    const releasePrevious = register(1, "auto", previous);
    const releaseNext = register(1, "auto", next);
    releasePrevious();
    releasePrevious();
    expect(registeredElements(resources)).toEqual([next]);
    expect(observed).toEqual(new Set([next]));
    expectConsistent(resources);
    releaseNext();
    expect(resources.detailElementsRef.current.size).toBe(0);
  });

  it("keeps the latest owner when two owners register the same element", () => {
    const { resources, register, observed, observer } = setup();
    const shared = element("shared");
    const releaseFirstOwner = register("a", "auto", shared);
    const releaseSecondOwner = register("a", "auto", shared);
    expect(observer.unobserve).not.toHaveBeenCalled();
    releaseFirstOwner();
    expect(registeredElements(resources)).toEqual([shared]);
    expect(observed).toEqual(new Set([shared]));
    expectConsistent(resources);
    releaseSecondOwner();
    expect(resources.detailElementsRef.current.size).toBe(0);
    expect(observed.size).toBe(0);
  });

  it("moves an element registered under a new key and drops the previous key", () => {
    const { resources, register, observed } = setup();
    const moved = element("moved");
    const releasePreviousKey = register(1, "auto", moved, "row");
    resources.fallbackMeasuredDetailElementsRef.current.add(moved);
    const releaseNextKey = register(2, "auto", moved, "row");
    expect(resources.detailElementIndexRef.current.get("row")?.has(1)).toBe(false);
    expect(resources.detailElementsRef.current.get(moved)?.rowId).toBe(2);
    expect(resources.fallbackMeasuredDetailElementsRef.current.has(moved)).toBe(false);
    expect(observed).toEqual(new Set([moved]));
    expectConsistent(resources);

    releasePreviousKey();
    expect(registeredElements(resources)).toEqual([moved]);
    releaseNextKey();
    expect(resources.detailElementsRef.current.size).toBe(0);
    expect(resources.detailElementIndexRef.current.size).toBe(0);
  });

  it("treats +0 and -0 as one key and keeps number 0 apart from string \"0\"", () => {
    const { resources, register } = setup();
    const positive = element("+0"), negative = element("-0"), text = element("text");
    register(0, "auto", positive);
    register(-0, "auto", negative);
    expect(registeredElements(resources)).toEqual([negative]);
    register("0", "auto", text);
    expect(registeredElements(resources)).toEqual([negative, text]);
    expect(resources.detailElementIndexRef.current.get("detail")?.size).toBe(2);
    expectConsistent(resources);
  });

  it("keeps a row and a Detail with the same id together", () => {
    const { resources, register, observed } = setup();
    const row = element("row"), detail = element("detail");
    const releaseRow = register(NaN, "auto", row, "row");
    const releaseDetail = register(NaN, "auto", detail);
    expect(observed).toEqual(new Set([row, detail]));
    expect(resources.detailElementsRef.current.get(detail)?.kind).toBeUndefined();
    expectConsistent(resources);
    releaseRow();
    expect(registeredElements(resources)).toEqual([detail]);
    releaseDetail();
    expect(resources.detailElementsRef.current.size).toBe(0);
  });

  it("clears the key when the same element switches from auto to fixed", () => {
    const { resources, register, observed, observer } = setup();
    const content = element("content");
    const releaseAuto = register(1, "auto", content);
    resources.fallbackMeasuredDetailElementsRef.current.add(content);
    const releaseFixed = register(1, "fixed", content);
    expect(observed.size).toBe(0);
    expect(resources.detailElementsRef.current.size).toBe(0);
    expect(resources.detailElementIndexRef.current.size).toBe(0);
    expect(resources.fallbackMeasuredDetailElementsRef.current.size).toBe(0);
    expect(observer.dispose).toHaveBeenCalledTimes(1);
    releaseAuto();
    releaseFixed();
    expect(resources.detailElementsRef.current.size).toBe(0);

    const other = element("other");
    register(2, "auto", other);
    register(2, "fixed", element("replacement"));
    expect(resources.detailElementsRef.current.size).toBe(0);
    expect(observed.size).toBe(0);
  });

  it("reconnects a StrictMode release and registration with a new observer", () => {
    const { resources, register, observed, connect } = setup();
    const content = element("content");
    const releaseFirst = register(1, "auto", content);
    releaseFirst();
    expect(resources.detailObserverRef.current).toBeNull();
    const releaseSecond = register(1, "auto", content);
    expect(connect).toHaveBeenCalledTimes(1);
    expect(observed).toEqual(new Set([content]));
    releaseFirst();
    expect(registeredElements(resources)).toEqual([content]);
    releaseSecond();
    expect(observed.size).toBe(0);
  });

  it("waits for the parent commit before observing a registration", () => {
    const { resources, register, observer, connect, token } = setup({ committed: false });
    const content = element("content");
    register(1, "auto", content);
    expect(observer.observe).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
    expect(registeredElements(resources)).toEqual([content]);
    resources.committedDetailRegistrationRef.current = token;
    register(2, "auto", element("committed"));
    expect(observer.observe).toHaveBeenCalledTimes(1);
  });

  it("registers 1,000 distinct ids without iterating existing registrations", () => {
    const { resources, register, observer } = setup();
    const targets = [
      [Map.prototype, Symbol.iterator], [Map.prototype, "entries"], [Map.prototype, "keys"], [Map.prototype, "values"], [Map.prototype, "forEach"],
      [Set.prototype, Symbol.iterator], [Set.prototype, "entries"], [Set.prototype, "keys"], [Set.prototype, "values"], [Set.prototype, "forEach"],
    ] as const;
    const originals = targets.map(([prototype, key]) => (prototype as unknown as Record<PropertyKey, (...args: unknown[]) => unknown>)[key]!);
    let iterations = 0;
    const releases: Array<() => void> = [];
    targets.forEach(([prototype, key], index) => {
      const original = originals[index]!;
      Object.defineProperty(prototype, key, {
        configurable: true,
        writable: true,
        value(this: unknown, ...args: unknown[]) {
          iterations++;
          return original.apply(this, args);
        },
      });
    });
    try {
      for (let id = 0; id < 1000; id++) releases.push(register(id as CominsRowId, "auto", element(`row-${id}`), "row"));
    } finally {
      targets.forEach(([prototype, key], index) => {
        Object.defineProperty(prototype, key, { configurable: true, writable: true, value: originals[index] });
      });
    }
    expect(iterations).toBe(0);
    expect(resources.detailElementsRef.current.size).toBe(1000);
    expect(resources.detailElementIndexRef.current.get("row")?.size).toBe(1000);
    expect(observer.observe).toHaveBeenCalledTimes(1000);
    expectConsistent(resources);

    for (const release of releases) release();
    expect(resources.detailElementsRef.current.size).toBe(0);
    expect(resources.detailElementIndexRef.current.size).toBe(0);
    expect(resources.detailObserverRef.current).toBeNull();
  });
});
