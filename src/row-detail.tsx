import { useCominsLayoutEffect } from "./react/layout-effect";
import { useInsertionEffect, useRef } from "react";
import type * as React from "react";
import type { CominsRowId } from "./model";
import type { createCominsDetailFocusRestorer } from "./browser/scroll";

import { CominsTableIconButton } from "./table-icons";

type RowDetailToggleSnapshot = {
  expandedIds: readonly CominsRowId[];
  expandedIdSet: ReadonlySet<CominsRowId>;
  onChange: (ids: CominsRowId[]) => void;
};

export type CominsRowDetailToggleOwner = { current: RowDetailToggleSnapshot | null };

export function useCominsRowDetailToggleOwner(
  expandedIds: readonly CominsRowId[],
  expandedIdSet: ReadonlySet<CominsRowId>,
  onChange: RowDetailToggleSnapshot["onChange"] | undefined,
): CominsRowDetailToggleOwner {
  const owner = useRef<RowDetailToggleSnapshot | null>(null);

  // A descendant layout effect can activate a newly committed disclosure.
  useInsertionEffect(() => {
    if (!onChange) return;
    owner.current = { expandedIds, expandedIdSet, onChange };
    return () => { owner.current = null; };
  }, [expandedIds, expandedIdSet, onChange]);

  return owner;
}

export function createCominsRowDetailToggleHandler(
  owner: CominsRowDetailToggleOwner,
  rowId: CominsRowId,
  expandable: boolean,
) {
  return () => {
    const snapshot = owner.current;
    if (!snapshot || !expandable) return;

    const { expandedIds, expandedIdSet, onChange } = snapshot;
    onChange(expandedIdSet.has(rowId) ? expandedIds.filter(id => id !== rowId) : [...expandedIds, rowId]);
  };
}

export function CominsRowDetailToggle(props: {
  controlsId?: string;
  disabled: boolean;
  expanded: boolean;
  id: string;
  label: string;
  onElement: (element: HTMLButtonElement | null) => void;
  onToggle: () => void;
  testId: string;
}) {
  return (
    <CominsTableIconButton
      aria-controls={props.expanded ? props.controlsId : undefined}
      aria-expanded={props.expanded}
      aria-label={props.label}
      className="comins-row-detail-expander"
      data-comins-row-leading-control="disclosure"
      data-testid={props.testId}
      disabled={props.disabled}
      icon={props.expanded ? "disclosureExpanded" : "disclosureCollapsed"}
      id={props.id}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        props.onToggle();
      }}
      onKeyDown={(event) => event.stopPropagation()}
      onMouseDown={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
      ref={props.onElement}
    />
  );
}

export function CominsRowDetailRow(props: {
  children: React.ReactNode;
  colSpan: number;
  contentId: string;
  fixedHeight?: number;
  labelId: string;
  /** Returns the release for this registration; cleanup calls the release from its own setup. */
  onContentElement: (element: HTMLDivElement) => () => void;
  ownerId: string;
  testId: string;
  getToggleElement: () => HTMLButtonElement | null;
  restoreFocus: ReturnType<typeof createCominsDetailFocusRestorer>["restore"];
}) {
  const contentRef = useRef<HTMLDivElement | null>(null);
  const getToggleElementRef = useRef(props.getToggleElement);
  const restoreFocusRef = useRef(props.restoreFocus);
  const onContentElementRef = useRef(props.onContentElement);
  const automatic = props.fixedHeight === undefined;

  getToggleElementRef.current = props.getToggleElement;
  restoreFocusRef.current = props.restoreFocus;
  onContentElementRef.current = props.onContentElement;

  useCominsLayoutEffect(() => {
    const element = contentRef.current;
    const release = element ? onContentElementRef.current(element) : undefined;

    return () => release?.();
  }, [automatic]);

  useCominsLayoutEffect(() => {
    const element = contentRef.current;

    return () => {
      restoreFocusRef.current(element, () => getToggleElementRef.current());
    };
  }, []);

  return (
    <tr className="comins-table__detail-row" data-detail-for={props.ownerId}>
      <td className="comins-table__detail-cell" colSpan={Math.max(1, props.colSpan)}>
        <div
          aria-labelledby={props.labelId}
          className="comins-table__detail-content"
          data-testid={props.testId}
          id={props.contentId}
          ref={contentRef}
          role="region"
          style={props.fixedHeight === undefined ? undefined : { height: props.fixedHeight }}
        >
          {props.children}
        </div>
      </td>
    </tr>
  );
}
