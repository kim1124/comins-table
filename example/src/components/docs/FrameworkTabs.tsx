import { useRef, useState, type KeyboardEvent } from "react";

import {
  getPlaygroundFrameworkHref, getPlaygroundFrameworkTabId,
  playgroundFrameworkPanelId, playgroundFrameworks, type PlaygroundFramework,
} from "../../docs/playgroundFramework";

interface FrameworkTabsProps {
  framework: PlaygroundFramework;
  label: string;
  location: { pathname: string; search: string; hash: string };
}

/** Manual activation keeps a full adapter navigation separate from focus moves. */
export function FrameworkTabs({ framework, label, location }: FrameworkTabsProps) {
  const [focusIndex, setFocusIndex] = useState(() => playgroundFrameworks.indexOf(framework));
  const tabs = useRef<Array<HTMLAnchorElement | null>>([]);
  const onKeyDown = (event: KeyboardEvent<HTMLAnchorElement>, index: number) => {
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % playgroundFrameworks.length; break;
      case "ArrowLeft": next = (index + playgroundFrameworks.length - 1) % playgroundFrameworks.length; break;
      case "Home": next = 0; break;
      case "End": next = playgroundFrameworks.length - 1; break;
      case " ": event.preventDefault(); event.currentTarget.click(); return;
      default: return; // Enter retains native anchor activation.
    }
    event.preventDefault();
    setFocusIndex(next);
    tabs.current[next]?.focus();
  };

  return (
    <nav aria-label={label} className="playground-framework-nav">
      <div aria-label={label} aria-orientation="horizontal" className="playground-framework-tabs" role="tablist">
        {playgroundFrameworks.map((candidate, index) => (
          <a
            aria-controls={playgroundFrameworkPanelId}
            aria-selected={framework === candidate}
            className="playground-framework-tabs__tab"
            href={getPlaygroundFrameworkHref(candidate, location)}
            id={getPlaygroundFrameworkTabId(candidate)}
            key={candidate}
            onFocus={() => setFocusIndex(index)}
            onKeyDown={event => onKeyDown(event, index)}
            ref={element => { tabs.current[index] = element; }}
            role="tab"
            tabIndex={focusIndex === index ? 0 : -1}
          >
            {candidate === "vue" ? "Vue 3" : "React"}
          </a>
        ))}
      </div>
    </nav>
  );
}
