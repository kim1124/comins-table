/** Internal logical identities drive control replacement, never native radio names. */
export type RadioIdentity = readonly [area: 'cell' | 'header', rowKey: string | null, columnId: string,
  componentKind: 'id' | 'index', componentId: string | number];
export type RadioContext = { scope: RadioScope; area: 'cell' | 'header'; rowKey: string | null; columnId: string };
export type RadioLease = { readonly name: string; release: () => void };
const activeNamespaces = new Set<number>();
function acquireNamespace() {
  let slot = 0;
  while (activeNamespaces.has(slot)) slot++;
  activeNamespaces.add(slot);
  return slot;
}
export function createRadioScope() {
  let namespace: number | undefined, disposed = false;
  const active = new Set<number>();
  const finish = () => {
    if (disposed && active.size === 0 && namespace !== undefined) {
      activeNamespaces.delete(namespace); namespace = undefined;
    }
  };
  return {
    acquire(_identity: RadioIdentity): RadioLease {
      if (disposed) throw new Error('Cannot acquire a disposed radio scope');
      namespace ??= acquireNamespace();
      // Chromium retains empty native groups by name. Recycle live-control slots:
      // new names follow peak outstanding slots, not distinct logical identities.
      let slot = 0;
      while (active.has(slot)) slot++;
      active.add(slot);
      let released = false;
      return { name: `comins-radio-${JSON.stringify([namespace, slot])}`,
        release() {
          if (released) return;
          released = true; active.delete(slot);
          finish();
        } };
    },
    dispose() { disposed = true; finish(); },
    // Internal deterministic diagnostics; these are not public package exports.
    get activeCount() { return active.size; },
  };
}
export type RadioScope = ReturnType<typeof createRadioScope>;

/** Vue unmounted hooks may run before a leave transition removes native inputs. */
export function releaseRadioAfterDOM(lease: RadioLease, elements: ReadonlySet<HTMLInputElement>) {
  const remaining = () => [...elements].filter(element => element.isConnected && element.name === lease.name);
  let inputs = remaining();
  if (!inputs.length) { lease.release(); return; }
  const observers: MutationObserver[] = [];
  const observe = () => {
    observers.splice(0).forEach(observer => observer.disconnect());
    inputs = remaining();
    if (!inputs.length) { lease.release(); return; }
    // A shadow host can leave its parent tree without mutating its own ShadowRoot.
    // Observe every ancestor root as well as the actual Teleport/input root.
    const roots = new Set<Node>();
    for (const input of inputs) {
      let root = input.getRootNode();
      while (!roots.has(root)) {
        roots.add(root);
        if (!('host' in root)) break;
        root = (root as ShadowRoot).host.getRootNode();
      }
    }
    for (const root of roots) {
      const Observer = inputs[0]!.ownerDocument.defaultView!.MutationObserver;
      const observer = new Observer(observe);
      observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['name'] });
      observers.push(observer);
    }
  };
  observe();
}
