import type { DocsPage } from "../../docs/types";
import { defineLocalizedText, usePlaygroundLocale } from "../../i18n/playground-locale";
import { FeatureContent } from "../FeatureContent";

const messages = {
  title: defineLocalizedText("예제", "Example"),
} as const;

interface LiveExampleSectionProps {
  page: DocsPage;
}

export function LiveExampleSection({ page }: LiveExampleSectionProps) {
  const { text } = usePlaygroundLocale();

  if (!page.featureId) {
    return null;
  }

  return (
    <section aria-label={text(messages.title)} className="docs-live">
      <div className="docs-live__header">
        <h2>{text(messages.title)}</h2>
      </div>
      <FeatureContent featureId={page.featureId} key={`${page.path}-${page.featureId}`} />
    </section>
  );
}
