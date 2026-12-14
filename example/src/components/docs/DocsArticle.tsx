import { getPlaygroundFramework } from "../../docs/playgroundFramework";
import { defineLocalizedText, usePlaygroundLocale } from "../../i18n/playground-locale";
import { vueCodeSample } from "../../../vue/documentation";
import type { DocsPage } from "../../docs/types";
import { CodeExample } from "./CodeExample";
import { FeatureApiTable } from "./FeatureApiTable";
import { LiveExampleSection } from "./LiveExampleSection";

interface DocsArticleProps {
  page: DocsPage;
}

export function DocsArticle({ page }: DocsArticleProps) {
  const { locale, text } = usePlaygroundLocale();
  const vue = getPlaygroundFramework() === "vue";
  const samples = vue ? page.codeSamples.map(sample => vueCodeSample(sample, page.featureId, locale)) : page.codeSamples;
  return (
    <article className="docs-article">
      <header className="docs-article__header">
        <p className="docs-article__eyebrow">{page.category}</p>
        <h1>{page.title}</h1>
        <p>{page.summary}</p>
      </header>

      {vue ? <p className="vue-parity-status" data-testid="vue-parity-incomplete" role="status">{text(defineLocalizedText(
        "Vue 전체 동작 동등성 미완료: 메뉴·문서 구성은 React와 공유합니다. 아래 설명과 API 목록은 React 기준이며 Vue 미구현 항목은 지원 완료로 해석하지 마십시오.",
        "Vue behavioral parity is incomplete. Menus and documentation structure are shared with React. Descriptions and API inventory are the React baseline; unimplemented Vue entries are not supported claims.",
      ))}</p> : null}
      <section className="docs-article__body">{page.body}</section>

      <FeatureApiTable featureId={page.featureId} />

      {samples.map((sample) => (
        <CodeExample key={`${page.path}-${sample.title}`} sample={sample} />
      ))}

      {page.featureId ? <LiveExampleSection page={page} /> : null}
    </article>
  );
}
