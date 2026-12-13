import { useEffect } from "react";
import type { DocsPage } from "../../docs/types";
import { CodeExample } from "./CodeExample";
import { FeatureApiTable } from "./FeatureApiTable";
import { LiveExampleSection } from "./LiveExampleSection";

interface DocsArticleProps {
  page: DocsPage;
}

export function DocsArticle({ page }: DocsArticleProps) {
  const { featureId, path: routePath } = page;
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

  return (
    <article className="docs-article">
      {[
        <header className="docs-article__header" key="header">
          <p className="docs-article__eyebrow">{page.category}</p>
          <h1>{page.title}</h1>
          <p>{page.summary}</p>
        </header>,
        <section className="docs-article__body" key="body">{page.body}</section>,
        <FeatureApiTable featureId={page.featureId} key="api" />,
        ...page.codeSamples.map((sample) => (
          <CodeExample key={`${page.path}-${sample.title}`} sample={sample} />
        )),
        page.featureId ? <LiveExampleSection key="example" page={page} /> : null,
      ]}
    </article>
  );
}
