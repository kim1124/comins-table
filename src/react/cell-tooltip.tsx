import { useCominsLayoutEffect } from "./layout-effect";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ActiveCell = { key: string; anchor: HTMLElement; ready: boolean };
type DismissedCell =
  | { anchor: WeakRef<HTMLElement>; keys: WeakMap<HTMLElement, string> }
  | { anchors: WeakSet<HTMLElement>; key: string };
type TooltipInteraction = {
  current: ActiveCell | null;
  hovered: boolean;
  focused: boolean;
  dismissed: DismissedCell | null;
  leaveTimer?: ReturnType<typeof setTimeout>;
  focusTimer?: ReturnType<typeof setTimeout>;
};

function dismissCell({ anchor, key }: ActiveCell): DismissedCell {
  if (typeof WeakRef !== "function") return { anchors: new WeakSet([anchor]), key };
  // A leave can come from a different slot, but only the original anchor keeps the key alive.
  return { anchor: new WeakRef(anchor), keys: new WeakMap([[anchor, key]]) };
}

function getDismissedKey(dismissed: DismissedCell | null, anchor?: HTMLElement): string | undefined {
  if (!dismissed) return undefined;
  if ("key" in dismissed) return anchor === undefined || dismissed.anchors.has(anchor) ? dismissed.key : undefined;
  const target = anchor ?? dismissed.anchor.deref();
  return target === undefined ? undefined : dismissed.keys.get(target);
}

function clearLeave(owner: TooltipInteraction) {
  if (owner.leaveTimer !== undefined) clearTimeout(owner.leaveTimer);
  owner.leaveTimer = undefined;
}

function clearFocus(owner: TooltipInteraction) {
  if (owner.focusTimer !== undefined) clearTimeout(owner.focusTimer);
  owner.focusTimer = undefined;
}

export function hasCellTooltipContent(content: ReactNode): boolean {
  return content !== undefined && content !== null && typeof content !== "boolean" && content !== "";
}

/** Table-local controller; owns no cell data or framework-neutral state. */
export function useCominsCellTooltip(tableInstanceId: string) {
  const [active, setActive] = useState<ActiveCell | null>(null);
  const interactionRef = useRef<TooltipInteraction | null>(null);
  // Child autoFocus can run before the parent layout effect is installed.
  const mounted = useRef(true);

  const close = (dismiss = false) => {
    const owner = interactionRef.current;
    if (owner) {
      clearLeave(owner); clearFocus(owner); owner.hovered = false; owner.focused = false;
      const current = owner.current;
      owner.dismissed = dismiss && current ? dismissCell(current) : null;
      owner.current = null;
    }
    if (mounted.current) setActive(null);
  };
  const settleFocus = (owner: TooltipInteraction) => {
    if (!mounted.current) return;
    clearFocus(owner);
    // Let browser focus scrolling settle before showing keyboard information.
    owner.focusTimer = setTimeout(() => {
      owner.focusTimer = undefined;
      if (!mounted.current || interactionRef.current !== owner) return;
      const current = owner.current;
      if (!current || !owner.focused || !current.anchor.isConnected || !current.anchor.contains(current.anchor.ownerDocument.activeElement)) {
        close(); return;
      }
      owner.current = { ...current, ready: true }; setActive(owner.current);
    }, 50);
  };
  const enter = (key: string, anchor: HTMLElement, kind: "hover" | "focus") => {
    if (!mounted.current) return;
    const owner = interactionRef.current ??= { current: null, hovered: false, focused: false, dismissed: null };
    if (getDismissedKey(owner.dismissed, anchor) === key) return;
    clearLeave(owner);
    if (owner.current?.key !== key || owner.current?.anchor !== anchor) {
      owner.hovered = false; owner.focused = false;
      clearFocus(owner);
      owner.current = { key, anchor, ready: kind === "hover" }; setActive(owner.current);
    }
    if (kind === "hover") {
      owner.hovered = true;
      if (owner.current && !owner.current.ready) {
        owner.current = { ...owner.current, ready: true }; setActive(owner.current);
      }
    } else {
      owner.focused = true;
      if (!owner.current?.ready) settleFocus(owner);
    }
  };
  const leave = (key: string, kind: "hover" | "focus") => {
    const owner = interactionRef.current;
    if (!mounted.current || !owner) return;
    if (getDismissedKey(owner.dismissed) === key) owner.dismissed = null;
    if (owner.current?.key !== key) return;
    if (kind === "hover") owner.hovered = false; else { owner.focused = false; clearFocus(owner); }
    clearLeave(owner);
    if (!owner.hovered && !owner.focused) owner.leaveTimer = setTimeout(() => {
      owner.leaveTimer = undefined;
      if (!mounted.current || interactionRef.current !== owner) return;
      owner.current = null; setActive(null);
    }, 80);
  };

  useCominsLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const owner = interactionRef.current;
      interactionRef.current = null;
      if (owner) { clearLeave(owner); clearFocus(owner); owner.current = null; }
    };
  }, []);
  useCominsLayoutEffect(() => {
    if (!active) return;
    const { anchor, key } = active;
    if (!anchor.isConnected || anchor.dataset.cominsTooltipKey !== key) {
      close();
    } else if (!interactionRef.current) {
      // Effect reconnection can replay the rendered state after disposing its interaction.
      if (anchor.contains(anchor.ownerDocument.activeElement)) enter(key, anchor, "focus");
      else close();
    }
  });
  useEffect(() => {
    if (!active) return;
    const doc = active.anchor.ownerDocument;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") close(true); };
    const onScroll = () => {
      const owner = interactionRef.current;
      if (owner?.current && !owner.current.ready && owner.focused) settleFocus(owner);
      else close();
    };
    const onResize = () => close();
    doc.addEventListener("keydown", onKeyDown, true);
    doc.addEventListener("scroll", onScroll, true);
    doc.defaultView?.addEventListener("resize", onResize);
    return () => {
      doc.removeEventListener("keydown", onKeyDown, true);
      doc.removeEventListener("scroll", onScroll, true);
      doc.defaultView?.removeEventListener("resize", onResize);
    };
  }, [active]);
  return { active, id: `comins-cell-tooltip-${tableInstanceId}`, enter, leave };
}

// A new surface starts at the origin. The measurement effect owns later position updates.
const initialTooltipPosition = { left: 0, top: 0 };

export function CominsCellTooltip({ controller, content }: { controller: ReturnType<typeof useCominsCellTooltip>; content: ReactNode }) {
  const surface = useRef<HTMLDivElement | null>(null);
  const active = controller.active;
  const visible = Boolean(active?.ready && hasCellTooltipContent(content));

  useCominsLayoutEffect(() => {
    if (!visible || !active || !surface.current) return;
    const win = active.anchor.ownerDocument.defaultView;
    if (!win) return;
    const element = surface.current;
    const updatePosition = () => {
      const theme = win.getComputedStyle(active.anchor);
      for (const token of ["--comins-table-surface", "--comins-table-foreground", "--comins-table-border"]) {
        const value = theme.getPropertyValue(token);
        if (value) element.style.setProperty(token, value);
        else element.style.removeProperty(token);
      }
      element.style.fontFamily = theme.fontFamily;
      const anchor = active.anchor.getBoundingClientRect();
      const bounds = element.getBoundingClientRect();
      const margin = 8;
      const left = Math.max(margin, Math.min(anchor.left, win.innerWidth - bounds.width - margin));
      const below = anchor.bottom + 6;
      const top = below + bounds.height <= win.innerHeight - margin ? below : Math.max(margin, anchor.top - bounds.height - 6);
      element.style.left = `${left}px`;
      element.style.top = `${top}px`;
    };
    updatePosition();
    const observer = typeof win.ResizeObserver === "function" ? new win.ResizeObserver(updatePosition) : undefined;
    observer?.observe(element); observer?.observe(active.anchor);
    return () => observer?.disconnect();
  }, [active, content, visible]);
  useCominsLayoutEffect(() => {
    if (!visible || !active) return;
    const anchor = active.anchor;
    const ids = new Set((anchor.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean));
    ids.add(controller.id); anchor.setAttribute("aria-describedby", [...ids].join(" "));
    return () => {
      const current = (anchor.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(id => id && id !== controller.id);
      if (current.length) anchor.setAttribute("aria-describedby", current.join(" "));
      else anchor.removeAttribute("aria-describedby");
    };
  }, [active, controller.id, visible]);

  if (!visible || !active) return null;
  return createPortal(<div ref={surface} role="tooltip" id={controller.id} className="comins-cell-tooltip"
    style={initialTooltipPosition}
    onPointerEnter={() => controller.enter(active.key, active.anchor, "hover")}
    onPointerLeave={() => controller.leave(active.key, "hover")}>
    {content}
  </div>, active.anchor.ownerDocument.body);
}
