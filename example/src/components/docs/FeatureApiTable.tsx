import type { FeatureId } from "../../features/types";
import { findFeatureSource } from "../../features/featureRegistry";
import { defineLocalizedText, usePlaygroundLocale } from "../../i18n/playground-locale";

const messages = {
  title: defineLocalizedText("이벤트 및 메서드", "Events and methods"),
  name: defineLocalizedText("이벤트명 또는 메서드명", "Event or method"),
  description: defineLocalizedText("설명", "Description"),
  usage: defineLocalizedText("사용 방법", "Usage"),
} as const;

interface FeatureApiTableProps {
  featureId?: FeatureId;
}

export function FeatureApiTable({ featureId }: FeatureApiTableProps) {
  const { text } = usePlaygroundLocale();

  if (!featureId) {
    return null;
  }

  const items = findFeatureSource(featureId).options.filter((option) => option.apiKind);

  if (items.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby={`feature-api-table-${featureId}`}
      className="docs-api-table"
      data-testid="feature-api-table"
    >
      <h2 id={`feature-api-table-${featureId}`}>
        {text(messages.title)}
      </h2>
      <div className="docs-api-table__viewport">
        <table>
          <thead>
            <tr>
              <th scope="col">
                {text(messages.name)}
              </th>
              <th scope="col">{text(messages.description)}</th>
              <th scope="col">{text(messages.usage)}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={`${item.apiKind}-${item.name}`} data-api-kind={item.apiKind}>
                <th scope="row"><code>{item.name}</code></th>
                <td>{text(item.description)}</td>
                <td><code>{item.example}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
