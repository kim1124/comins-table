import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";

import { getPlaygroundFramework, legacyVueRoutes } from "./docs/playgroundFramework";
import { DocsShell } from "./components/docs/DocsShell";
import { PlaygroundLocaleProvider } from "./i18n/playground-locale";
import "./styles.css";
import "../../styles.css";

const framework = getPlaygroundFramework();
if (framework === "vue" && window.location.hash.startsWith("#/")) {
  const key = window.location.hash.slice(2);
  const route = Object.hasOwn(legacyVueRoutes, key) ? legacyVueRoutes[key] : undefined;
  if (route) window.history.replaceState(null, "", `/vue${route}`);
}

function App() {
  return (
    <PlaygroundLocaleProvider>
      <BrowserRouter basename={framework === "vue" ? "/vue" : undefined}>
        <DocsShell />
      </BrowserRouter>
    </PlaygroundLocaleProvider>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
