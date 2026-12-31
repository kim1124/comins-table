import { useEffect } from "react";
import type { DocsPage } from "../../docs/types";
import { defineLocalizedText, usePlaygroundLocale } from "../../i18n/playground-locale";
import { CodeExample } from "./CodeExample";
import { FeatureApiTable } from "./FeatureApiTable";
import { LiveExampleSection } from "./LiveExampleSection";
import { PaneResizer, PaneToggle } from "./PaneShell";

const paneMessages = {
  resize: defineLocalizedText("예제 패널 너비 조절", "Resize example panel"),
  title: defineLocalizedText("예제 · 코드", "Example · Code"),
  toggle: defineLocalizedText("예제 패널 접기/펼치기", "Toggle example panel"),
} as const;

const examplePaneId = "docs-example-pane";

interface DocsArticleProps {
  page: DocsPage;
}

export function DocsArticle({ page }: DocsArticleProps) {
  const { featureId, path: routePath } = page;
  const { text } = usePlaygroundLocale();
  useEffect(() => {
    window.__cominsTableActiveRoute = routePath;

    return () => {
      window.__cominsTableLastRouteUnmount = {
        featureId,
        routePath,
        unmountedAt: Date.now(),
      };
    };
  }, [featureId, routePath]);

  const hasAside = Boolean(page.featureId) || page.codeSamples.length > 0;

  // The center column keeps the explanation and API. The example pane keeps the
  // existing code and live example in their original DOM order; below the wide
  // breakpoint both wrappers use `display: contents`, so the stacked flow is unchanged.
  return (
    <article className={hasAside ? "docs-article docs-article--with-aside" : "docs-article"}>
      <div className="docs-article__main">
        {[
          <header className="docs-article__header" key="header">
            <p className="docs-article__eyebrow">{page.category}</p>
            <h1>{page.title}</h1>
            <p>{page.summary}</p>
          </header>,
          <section className="docs-article__body" key="body">{page.body}</section>,
          <FeatureApiTable featureId={page.featureId} key="api" />,
        ]}
      </div>
      {hasAside ? (
        <aside aria-label={text(paneMessages.title)} className="docs-article__aside cx-pg-aside" data-cx-pg-pane="aside" id={examplePaneId}>
          <div className="cx-pg-aside__bar">
            <span className="cx-pg-aside__title">{text(paneMessages.title)}</span>
            <PaneToggle controls={examplePaneId} label={text(paneMessages.toggle)} pane="aside" />
          </div>
          <PaneResizer controls={examplePaneId} label={text(paneMessages.resize)} pane="aside" />
          <div className="cx-pg-aside__body">
            {[
              ...page.codeSamples.map((sample) => (
                <CodeExample key={`${page.path}-${sample.title}`} sample={sample} />
              )),
              page.featureId ? <LiveExampleSection key="example" page={page} /> : null,
            ]}
          </div>
        </aside>
      ) : null}
    </article>
  );
}
