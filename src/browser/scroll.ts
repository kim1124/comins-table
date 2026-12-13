export function setCominsScrollTop(element: HTMLElement, top: number) {
  element.scrollTop = top;
}

export function setCominsScrollLeft(element: HTMLElement, left: number) {
  element.scrollLeft = left;
}

export function scrollCominsRowIntoView(viewport: HTMLElement, index: number) {
  viewport.querySelector<HTMLElement>(`[data-comins-row-data-index="${index}"]`)?.scrollIntoView?.({ block: "nearest" });
}

export function focusCominsElement(element: HTMLElement | null | undefined, options?: FocusOptions) {
  element?.focus(options);
}

export function createCominsDetailFocusRestorer() {
  const pendingFrames = new Set<() => void>();
  return {
    restore(element: HTMLElement | null, getToggle: () => HTMLButtonElement | null) {
      if (!element) return;
      const { ownerDocument } = element;
      if (!element.contains(ownerDocument.activeElement)) return;

      const restoreFocus = () => {
        const toggle = getToggle();
        if (toggle?.isConnected && ownerDocument.activeElement !== toggle) toggle.focus();
      };

      const view = ownerDocument.defaultView;
      if (view) {
        // Keep the retry cancellable even when focusing the disclosure triggers an unmount.
        const frame = view.requestAnimationFrame(() => {
          if (!pendingFrames.delete(cancelFrame)) return;

          const { activeElement, body, documentElement } = ownerDocument;
          // Retry only while focus is still in the detail or has fallen back to the document.
          if (
            activeElement?.isConnected &&
            activeElement !== body &&
            activeElement !== documentElement &&
            !element.contains(activeElement)
          ) return;

          restoreFocus();
        });
        const cancelFrame = () => view.cancelAnimationFrame(frame);
        pendingFrames.add(cancelFrame);
      }
      restoreFocus();
    },
    dispose() {
      for (const cancelFrame of pendingFrames) cancelFrame();
      pendingFrames.clear();
    },
  };
}
