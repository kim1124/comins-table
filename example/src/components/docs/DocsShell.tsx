import { useLayoutEffect, useMemo, useRef } from "react";
import { createRoutesFromElements, Navigate, Route, Router, useLocation, useRoutes, type Location, type NavigationType, type Navigator, type RouteObject } from "react-router";

import { createDocsNavGroups, createDocsPages } from "../../docs/docsRoutes";
import { defineLocalizedText, usePlaygroundLocale } from "../../i18n/playground-locale";
import { ReadmeDemoPage } from "../../readme/ReadmeDemoPage";
import { DocsArticle } from "./DocsArticle";
import { DocsSidebar, DocsSidebarView } from "./DocsSidebar";
import { DocsTopNav } from "./DocsTopNav";
import { PaneResizer, PaneShellProvider, usePaneShell } from "./PaneShell";

const navResizeLabel = defineLocalizedText("탐색 패널 너비 조절", "Resize navigation panel");

function DocsRoutes({ routes }: { routes: RouteObject[] }) {
  return useRoutes(routes);
}

export function DocsShell() {
  return <DirectDocsShell location={useLocation()} />;
}

type DirectDocsNavigation = {
  navigationType: NavigationType;
  navigator: Navigator;
  rootHref: string;
  navigate: (path: string, options: { replace: boolean }) => void;
  navigateSearch: (path: string) => void;
};

export function DirectDocsShell({ location, navigation }: { location: Location; navigation?: DirectDocsNavigation }) {
  const contentRef = useRef<HTMLElement>(null);
  const [paneShell, shellRef] = usePaneShell();
  useLayoutEffect(() => {
    contentRef.current?.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [location.key, location.pathname]);
  const { locale, text } = usePlaygroundLocale();
  const docsPages = useMemo(() => createDocsPages(locale), [locale]);
  const docsNavGroups = useMemo(() => createDocsNavGroups(createDocsPages("en")), []);

  const { pagesByPath, getFallbackRoutes } = useMemo(() => {
    const pagesByPath = new Map(docsPages.map(page => [
      page.path,
      <DocsArticle key={page.path} page={page} />,
    ] as const));
    let fallbackRoutes: RouteObject[] | undefined;

    // Canonical paths render directly. Prepare Router definitions for the
    // uncommon paths only when its fallback matcher is needed.
    function getFallbackRoutes() {
      return fallbackRoutes ??= createRoutesFromElements(
        <>
          <Route element={<Navigate replace to="/docs/getting-started" />} path="/" />
          <Route element={<Navigate replace to="/docs/getting-started" />} path="/examples/basic" />
          <Route element={<Navigate replace to="/performance/virtualization" />} path="/examples/body" />
          <Route element={<Navigate replace to="/examples/column-groups" />} path="/examples/header-groups" />
          {Array.from(pagesByPath, ([path, element]) => (
            <Route element={element} key={path} path={path} />
          ))}
          <Route element={<Navigate replace to="/docs/getting-started" />} path="*" />
        </>,
      );
    }

    return { pagesByPath, getFallbackRoutes };
  }, [docsPages]);
  const page = pagesByPath.get(location.pathname);

  if (location.pathname === "/readme-demo") {
    return <div className="readme-demo-scroll"><ReadmeDemoPage /></div>;
  }

  const fallback = page ? null : <DocsRoutes key={location.pathname} routes={getFallbackRoutes()} />;

  return (
    <div className="docs-shell" ref={shellRef}>
      <PaneShellProvider shell={paneShell}>
      <DocsTopNav pages={docsPages} navigateToResult={navigation?.navigateSearch} />
      <div className="docs-shell__body">
        {navigation
          ? <DocsSidebarView groups={docsNavGroups} location={location} navigate={navigation.navigate} rootHref={navigation.rootHref} />
          : <DocsSidebar groups={docsNavGroups} />}
        <PaneResizer controls="docs-navigation-pane" label={text(navResizeLabel)} pane="nav" />
        <main className="docs-shell__content" ref={contentRef}>
          {page ?? (navigation
            ? <Router basename={navigation.rootHref} location={location} navigationType={navigation.navigationType} navigator={navigation.navigator} useTransitions={false}>
                {fallback}
              </Router>
            : fallback)}
        </main>
      </div>
      </PaneShellProvider>
    </div>
  );
}
