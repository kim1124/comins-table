import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";

import { DirectDocsShell } from "./components/docs/DocsShell";
import { createDocsHistory } from "./components/docs/docs-history";
import { PlaygroundLocaleProvider } from "./i18n/playground-locale";
import "./styles.css";
import "../../styles.css";

const history = createDocsHistory(window);
const root = createRoot(document.getElementById("root")!);
function navigateFromUi(path: string, options: { replace: boolean }) {
  flushSync(() => history.navigate(path, options));
}
function navigateSearchFromUi(path: string) {
  flushSync(() => history.navigateSearch(path));
}
let lastPathname = history.getSnapshot().location.pathname;
function renderLocation() {
  const { action, location } = history.getSnapshot();
  if (location.pathname !== lastPathname) {
    lastPathname = location.pathname;
    const focused = document.activeElement;
    // Dispatch focusout while the retiring editor is still mounted.
    if (focused instanceof HTMLElement && (
      focused.matches("[data-comins-column-filter-value-input]") ||
      (focused.closest(".docs-article") && (focused.matches("input, textarea") || focused.isContentEditable))
    )) {
      focused.blur();
    }
  }
  root.render(
    <PlaygroundLocaleProvider>
      <DirectDocsShell
        location={location}
        navigation={{
          navigationType: action,
          navigator: history.navigator,
          rootHref: "/",
          navigate: navigateFromUi,
          navigateSearch: navigateSearchFromUi,
        }}
      />
    </PlaygroundLocaleProvider>
  );
}
history.subscribe(renderLocation);
renderLocation();
