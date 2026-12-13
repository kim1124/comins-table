import {
  CaretSortIcon,
  ChevronRightIcon,
  DragHandleDots2Icon,
  MagnifyingGlassIcon,
} from "@radix-ui/react-icons";
import * as React from "react";

export type CominsTableIconName =
  | "columnMove"
  | "disclosureCollapsed"
  | "disclosureExpanded"
  | "filter"
  | "sortAscending"
  | "sortDescending"
  | "sortUnsorted";

const icons = {
  columnMove: DragHandleDots2Icon,
  disclosureCollapsed: ChevronRightIcon,
  disclosureExpanded: ChevronRightIcon,
  filter: MagnifyingGlassIcon,
  sortAscending: ChevronRightIcon,
  sortDescending: ChevronRightIcon,
  sortUnsorted: CaretSortIcon,
} as const;

type CominsTableIconProps = {
  className?: string;
  name: CominsTableIconName;
};

function createIcon(name: CominsTableIconName, className?: string) {
  const Icon = icons[name];

  return (
    <Icon
      aria-hidden="true"
      className={["comins-table-icon", className].filter(Boolean).join(" ")}
      data-comins-icon={name}
      focusable="false"
    />
  );
}

// Create this fixed element outside render so it captures no table or render owner.
export const cominsColumnMoveIcon = (
  <svg
    width="15"
    height="15"
    viewBox="0 0 15 15"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className="comins-table-icon"
    data-comins-icon="columnMove"
    focusable="false"
  >
    <path d="M5.5 4.625C6.12132 4.625 6.625 4.12132 6.625 3.5C6.625 2.87868 6.12132 2.375 5.5 2.375C4.87868 2.375 4.375 2.87868 4.375 3.5C4.375 4.12132 4.87868 4.625 5.5 4.625ZM9.5 4.625C10.1213 4.625 10.625 4.12132 10.625 3.5C10.625 2.87868 10.1213 2.375 9.5 2.375C8.87868 2.375 8.375 2.87868 8.375 3.5C8.375 4.12132 8.87868 4.625 9.5 4.625ZM10.625 7.5C10.625 8.12132 10.1213 8.625 9.5 8.625C8.87868 8.625 8.375 8.12132 8.375 7.5C8.375 6.87868 8.87868 6.375 9.5 6.375C10.1213 6.375 10.625 6.87868 10.625 7.5ZM5.5 8.625C6.12132 8.625 6.625 8.12132 6.625 7.5C6.625 6.87868 6.12132 6.375 5.5 6.375C4.87868 6.375 4.375 6.87868 4.375 7.5C4.375 8.12132 4.87868 8.625 5.5 8.625ZM10.625 11.5C10.625 12.1213 10.1213 12.625 9.5 12.625C8.87868 12.625 8.375 12.1213 8.375 11.5C8.375 10.8787 8.87868 10.375 9.5 10.375C10.1213 10.375 10.625 10.8787 10.625 11.5ZM5.5 12.625C6.12132 12.625 6.625 12.1213 6.625 11.5C6.625 10.8787 6.12132 10.375 5.5 10.375C4.87868 10.375 4.375 10.8787 4.375 11.5C4.375 12.1213 4.87868 12.625 5.5 12.625Z" fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
  </svg>
);

function createHeaderSortIcon(name: CominsTableIconName, geometry: string) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 15 15"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="comins-table-icon"
      data-comins-icon={name}
      focusable="false"
    >
      <path d={geometry} fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
    </svg>
  );
}

const caretSortGeometry = "M4.93179 5.43179C4.75605 5.60753 4.75605 5.89245 4.93179 6.06819C5.10753 6.24392 5.39245 6.24392 5.56819 6.06819L7.49999 4.13638L9.43179 6.06819C9.60753 6.24392 9.89245 6.24392 10.0682 6.06819C10.2439 5.89245 10.2439 5.60753 10.0682 5.43179L7.81819 3.18179C7.73379 3.0974 7.61933 3.04999 7.49999 3.04999C7.38064 3.04999 7.26618 3.0974 7.18179 3.18179L4.93179 5.43179ZM10.0682 9.56819C10.2439 9.39245 10.2439 9.10753 10.0682 8.93179C9.89245 8.75606 9.60753 8.75606 9.43179 8.93179L7.49999 10.8636L5.56819 8.93179C5.39245 8.75606 5.10753 8.75606 4.93179 8.93179C4.75605 9.10753 4.75605 9.39245 4.93179 9.56819L7.18179 11.8182C7.35753 11.9939 7.64245 11.9939 7.81819 11.8182L10.0682 9.56819Z";
const chevronRightGeometry = "M6.1584 3.13508C6.35985 2.94621 6.67627 2.95642 6.86514 3.15788L10.6151 7.15788C10.7954 7.3502 10.7954 7.64949 10.6151 7.84182L6.86514 11.8418C6.67627 12.0433 6.35985 12.0535 6.1584 11.8646C5.95694 11.6757 5.94673 11.3593 6.1356 11.1579L9.565 7.49985L6.1356 3.84182C5.94673 3.64036 5.95694 3.32394 6.1584 3.13508Z";

export const cominsHeaderSortIcons = {
  none: createHeaderSortIcon("sortUnsorted", caretSortGeometry),
  asc: createHeaderSortIcon("sortAscending", chevronRightGeometry),
  desc: createHeaderSortIcon("sortDescending", chevronRightGeometry),
} as const;

export const CominsTableIcon = React.memo(function CominsTableIcon({ className, name }: CominsTableIconProps) {
  return createIcon(name, className);
});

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
