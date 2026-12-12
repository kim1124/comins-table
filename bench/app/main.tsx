import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../styles.css";
import "./bench.css";
import { ColumnGroupsPage } from "./column-groups";
import { installProbe } from "./probe";

// 한 문서 안에서 history로만 이동한다. 전체 새로고침은 없다.
function App() {
  const [path, setPath] = useState(location.pathname);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const pop = () => setPath(location.pathname);
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, []);
  const go = (next: string) => { history.replaceState(null, "", next); setPath(next); };
  return (
    <>
      <nav>
        <button data-nav="empty" onClick={() => go("/empty")} type="button">empty</button>
        <button data-nav="column-groups" onClick={() => go("/column-groups")} type="button">column groups</button>
        {/* React는 직전 트리를 alternate로 한 세대 보관하므로, 빈 화면에서 한 번 더 commit한다. */}
        <button data-nav="tick" data-tick={tick} onClick={() => setTick(value => (value + 1) % 10)} type="button">tick</button>
      </nav>
      {path === "/column-groups" ? <ColumnGroupsPage /> : <main data-page="empty">No table</main>}
    </>
  );
}

installProbe();
createRoot(document.getElementById("root")!).render(<App />);
