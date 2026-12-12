// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { FeatureContent } from "../example/src/components/FeatureContent";
import { FeatureApiTable } from "../example/src/components/docs/FeatureApiTable";
import * as types from "../example/src/features/types";
import { PLAYGROUND_LOCALE_STORAGE_KEY, PlaygroundLocaleProvider } from "../example/src/i18n/playground-locale";

it("renders the example and API table without projecting unused feature metadata", () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const previousLocale = localStorage.getItem(PLAYGROUND_LOCALE_STORAGE_KEY);
  const previousLang = document.documentElement.lang;
  localStorage.setItem(PLAYGROUND_LOCALE_STORAGE_KEY, "en");
  const resolve = vi.spyOn(types, "resolveFeatureDefinition");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    act(() => root.render(<PlaygroundLocaleProvider>
      <FeatureContent featureId="column-groups" />
      <FeatureApiTable featureId="column-groups" />
    </PlaygroundLocaleProvider>));
    expect(host.querySelectorAll("[data-comins-table-instance-id]")).toHaveLength(2);
    expect(host.querySelector('[data-testid="feature-api-table"] tbody')?.textContent).toContain("setColumnLayout");
    expect(resolve).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
    host.remove();
    resolve.mockRestore();
    if (previousLocale === null) localStorage.removeItem(PLAYGROUND_LOCALE_STORAGE_KEY);
    else localStorage.setItem(PLAYGROUND_LOCALE_STORAGE_KEY, previousLocale);
    document.documentElement.lang = previousLang;
  }
});
