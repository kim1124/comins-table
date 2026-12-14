import { defineComponent, h, type PropType } from 'vue';
import { iconData } from '../shared/icon-data';

export function renderVueSortIcon(direction: 'asc' | 'desc' | null) {
  const name = direction === 'asc' ? 'sortAscending' : direction === 'desc' ? 'sortDescending' : 'sortUnsorted';
  const { paths, ...svg } = iconData[direction === null ? 'CaretSortIcon' : 'ChevronRightIcon'];
  return h('svg', { ...svg, 'aria-hidden': 'true', focusable: 'false',
    class: 'comins-table-icon', 'data-comins-icon': name },
  paths.map(path => h('path', path)));
}

export const CominsSortIcon = defineComponent({
  name: 'CominsSortIcon',
  props: { direction: { type: String as PropType<'asc' | 'desc' | null>, default: null } },
  setup: props => () => renderVueSortIcon(props.direction),
});

export const CominsTreeDisclosureIcon = defineComponent({
  name: 'CominsTreeDisclosureIcon',
  props: { expanded: Boolean },
  setup: props => () => {
    const { paths, ...svg } = iconData.ChevronRightIcon;
    return h('svg', { ...svg, 'aria-hidden': 'true', focusable: 'false', class: 'comins-table-icon',
      'data-comins-icon': props.expanded ? 'disclosureExpanded' : 'disclosureCollapsed' }, paths.map(path => h('path', path)));
  },
});

export const CominsColumnMoveIcon = defineComponent({
  name: 'CominsColumnMoveIcon',
  setup: () => () => {
    const { paths, ...svg } = iconData.DragHandleDots2Icon;
    return h('svg', { ...svg, 'aria-hidden': 'true', focusable: 'false', class: 'comins-table-icon',
      'data-comins-icon': 'columnMove' }, paths.map(path => h('path', path)));
  },
});
