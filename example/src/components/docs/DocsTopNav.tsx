import { MagnifyingGlassIcon } from "@radix-ui/react-icons";
import { memo, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { searchDataTableDocs, type DataTableSearchItem } from "../../docs/search";
import type { DocsPage } from "../../docs/types";
import { playgroundMessages } from "../../i18n/messages";
import { defineLocalizedText, usePlaygroundLocale } from "../../i18n/playground-locale";
import { PaneToggle } from "./PaneShell";

const navToggleLabel = defineLocalizedText("탐색 패널 접기/펼치기", "Toggle navigation panel");

interface DocsTopNavProps {
  pages: DocsPage[];
  navigateToResult?: (path: string) => void;
}

export const DocsTopNav = memo(function DocsTopNav({ pages, navigateToResult }: DocsTopNavProps) {
  const { locale, setLocale, text } = usePlaygroundLocale();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  const [completedSearches, setCompletedSearches] = useState(0);
  const searchRef = useRef<HTMLDivElement>(null);
  const results = useMemo(() => searchDataTableDocs(query, pages), [pages, query]);
  const showResults = focused && query.trim().length > 0;
  const SearchResults = navigateToResult ? DocsSearchResults : RouterDocsSearchResults;

  const closeSearchResults = () => {
    setQuery("");
    setFocused(false);
    // A completed search discards its edit history. Typing and blur keep the active input.
    setCompletedSearches(count => count + 1);
  };

  return (
    <header className="docs-top-nav">
      <div className="docs-top-nav__brand">
        <PaneToggle controls="docs-navigation-pane" label={text(navToggleLabel)} pane="nav" />
        <img src="/comins-symbol.svg" width="32" height="32" alt="" style={{ flexShrink: 0, alignSelf: "center" }} />
        <div style={{ display: "grid", gap: 2 }}>
          <strong>{"comins-table"}</strong>
          <span>{text(defineLocalizedText("문서 Playground", "Docs Playground"))}</span>
        </div>
      </div>
      <div className="docs-top-nav__tools">
        <div
          aria-label={text(playgroundMessages.localeToggle)}
          className="playground-locale-toggle"
          data-testid="playground-locale-toggle"
          role="group"
        >
          <button aria-pressed={locale === "ko"} onClick={() => setLocale("ko")} type="button">
            {text(defineLocalizedText("한", "한"))}
          </button>
          <button aria-pressed={locale === "en"} onClick={() => setLocale("en")} type="button">
            EN
          </button>
        </div>
        <div className="global-data-table-search" ref={searchRef}>
        <label className="example-search">
          <MagnifyingGlassIcon
            aria-hidden="true"
            className="example-search__icon"
            data-example-icon="docs-search"
            focusable="false"
          />
          <input
            key={completedSearches}
            aria-label={text(playgroundMessages.searchLabel)}
            onBlur={(event) => {
              if (event.relatedTarget instanceof Node && searchRef.current?.contains(event.relatedTarget)) {
                return;
              }
              setFocused(false);
            }}
            onChange={(event) => setQuery(event.target.value)}
            onFocus={() => setFocused(true)}
            placeholder={text(playgroundMessages.searchPlaceholder)}
            type="search"
            value={query}
          />
        </label>
        {showResults ? (
          <SearchResults
            noResultsText={text(playgroundMessages.noSearchResults)}
            onSelect={closeSearchResults}
            results={results}
            navigateToResult={navigateToResult}
          />
        ) : null}
        </div>
      </div>
    </header>
  );
});

interface DocsSearchResultsProps {
  noResultsText: string;
  onSelect: () => void;
  results: DataTableSearchItem[];
  navigateToResult?: (path: string) => void;
}

// 경로 변경 구독은 검색 결과가 표시되는 동안에만 필요하다.
// 상단 본체는 언어·검색 입력·문서 목록이 바뀔 때 갱신한다.
function RouterDocsSearchResults(props: DocsSearchResultsProps) {
  const navigate = useNavigate();
  const location = useLocation();
  return <DocsSearchResults {...props} navigateToResult={path => {
    if (path !== location.pathname) navigate(path);
  }} />;
}

function DocsSearchResults({ noResultsText, onSelect, results, navigateToResult }: DocsSearchResultsProps) {
  const selectResult = (item: DataTableSearchItem) => {
    onSelect();
    navigateToResult?.(item.path);
  };

  return (
  <div className="global-search-popup" role="listbox">
    {results.length > 0 ? (
      results.map((item) => (
        <button
          aria-selected="false"
          className="global-search-popup__item"
          key={item.id}
          onClick={() => selectResult(item)}
          role="option"
          type="button"
        >
          <strong>{item.title}</strong>
          <span>{item.category}</span>
        </button>
      ))
    ) : (
      <p className="global-search-popup__empty">{noResultsText}</p>
    )}
  </div>
  );
}
