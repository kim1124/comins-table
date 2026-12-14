import * as React from "react";

import { iconData } from "./shared/icon-data";

// Private renderer shared by the React library and Playground. Geometry and
// license provenance stay independent from the framework in src/shared/.
export const NeutralIcon = React.forwardRef<
  SVGSVGElement,
  React.SVGProps<SVGSVGElement> & { name: keyof typeof iconData }
>(function NeutralIcon({ name, color = "currentColor", ...props }, ref) {
  const { paths, ...svg } = iconData[name];

  return (
    <svg {...svg} {...props} ref={ref}>
      {paths.map((path, index) => <path {...path} fill={color} key={index} />)}
    </svg>
  );
});

export type CominsTableIconName =
  | "columnMove"
  | "disclosureCollapsed"
  | "disclosureExpanded"
  | "filter"
  | "sortAscending"
  | "sortDescending"
  | "sortUnsorted";

const icons = {
  columnMove: "DragHandleDots2Icon",
  disclosureCollapsed: "ChevronRightIcon",
  disclosureExpanded: "ChevronRightIcon",
  filter: "MagnifyingGlassIcon",
  sortAscending: "ChevronRightIcon",
  sortDescending: "ChevronRightIcon",
  sortUnsorted: "CaretSortIcon",
} as const;

export function CominsTableIcon({ className, name }: { className?: string; name: CominsTableIconName }) {
  return (
    <NeutralIcon
      aria-hidden="true"
      className={["comins-table-icon", className].filter(Boolean).join(" ")}
      data-comins-icon={name}
      focusable="false"
      name={icons[name]}
    />
  );
}

export type CominsTableIconButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label" | "children"
> & {
  "aria-label": string;
  icon: CominsTableIconName;
};

export const CominsTableIconButton = React.forwardRef<HTMLButtonElement, CominsTableIconButtonProps>(
  function CominsTableIconButton({ className, icon, type = "button", ...buttonProps }, ref) {
    return (
      <button
        className={["comins-table-icon-button", className].filter(Boolean).join(" ")}
        ref={ref}
        type={type}
        {...buttonProps}
      >
        <CominsTableIcon name={icon} />
      </button>
    );
  },
);
