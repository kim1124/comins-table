import { createPath, NavigationType, type Location, type Navigator, type To } from "react-router";

export function createDocsHistory(view: Window) {
  const browserHistory = view.history;

  function readLocation(): Location {
    const { pathname, search, hash } = view.location;
    const entry = browserHistory.state;
    return {
      pathname,
      search,
      hash,
      key: entry?.cominsDocsKey ?? entry?.key ?? "default",
      state: entry?.cominsDocsState ?? entry?.usr ?? null,
    };
  }

  let snapshot = { action: NavigationType.Pop, location: readLocation() };
  let listener: (() => void) | undefined;

  function publish(action: NavigationType) {
    snapshot = { action, location: readLocation() };
    listener?.();
  }

  function onPop() {
    publish(NavigationType.Pop);
  }

  function subscribe(onChange: () => void) {
    listener = onChange;
    view.addEventListener("popstate", onPop);
    const location = readLocation();
    if (createPath(location) !== createPath(snapshot.location) || location.key !== snapshot.location.key) {
      publish(NavigationType.Pop);
    }
    return () => {
      if (listener !== onChange) return;
      view.removeEventListener("popstate", onPop);
      listener = undefined;
    };
  }

  function createHref(to: To) {
    return typeof to === "string" ? to : createPath(to);
  }

  function updateHistory(to: To, state: unknown, replace: boolean) {
    const href = createHref(to);
    const entry = { cominsDocsKey: Math.random().toString(36).slice(2, 10), cominsDocsState: state };
    if (replace) {
      browserHistory.replaceState(entry, "", href);
    } else {
      try {
        browserHistory.pushState(entry, "", href);
      } catch (error) {
        if (error instanceof DOMException && error.name === "DataCloneError") throw error;
        view.location.assign(href);
        return;
      }
    }
    publish(replace ? NavigationType.Replace : NavigationType.Push);
  }

  const navigator: Navigator = {
    createHref,
    encodeLocation(to) {
      const { pathname, search, hash } = new URL(createHref(to), view.location.href);
      return { pathname, search, hash };
    },
    go: delta => browserHistory.go(delta),
    push: (to, state) => updateHistory(to, state, false),
    replace: (to, state) => updateHistory(to, state, true),
  };

  return {
    getSnapshot: () => snapshot,
    subscribe,
    navigator,
    navigate: (path: string, { replace }: { replace: boolean }) => updateHistory(path, undefined, replace),
    navigateSearch: (path: string) => {
      if (path !== snapshot.location.pathname) updateHistory(path, undefined, false);
    },
  };
}
