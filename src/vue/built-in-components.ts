import { defineComponent, h, type PropType, type VNodeChild } from 'vue';
import BuiltInControl from './BuiltInControl.vue';
import HeaderMenu from './HeaderMenu.vue';
import VirtualList from './VirtualList.vue';
import type { ComponentConfig } from './component-types';
import type { RadioContext } from './radio-identity';

type Payload = { row?: { selected: boolean }; selection?: { selectedRowCount: number } };
/** Selection visibility and composition are adapter policies; data remains application-owned. */
export const BuiltInComponents = defineComponent({
  props: {
    components: { type: Array as PropType<readonly ComponentConfig<object>[]>, required: true },
    payload: { type: Object as PropType<object & Payload>, required: true },
    content: null as unknown as PropType<VNodeChild>,
    header: Boolean,
    radioContext: { type: Object as PropType<RadioContext>, required: true },
    requestRowSelection: Function as PropType<(event: MouseEvent | KeyboardEvent, exclusive: boolean) => boolean>,
  },
  setup(props) {
    return () => {
      const visible = props.components.map((component, index) => ({ component, index })).filter(({ component }) => props.header
        || (component.type !== 'input' && component.type !== 'select')
        || (props.payload.selection?.selectedRowCount === 1 && props.payload.row?.selected));
      if (!visible.length) return props.content;
      const slots = (direction: 'left' | 'right') => visible.filter(({ component }) => (component.direction ?? 'left') === direction).map(({ component, index }) => h('span', {
        class: 'comins-table__component-slot', 'data-comins-component-align': component.align ?? 'center',
        'data-comins-component-direction': direction, 'data-comins-component-id': component.id ?? `${component.type}-${index}`,
        key: `${component.type}:${component.id ?? index}`,
      }, [component.type === 'menu' ? h(HeaderMenu, { component, payload: props.payload }) : component.type === 'virtual-list' ? h(VirtualList, { component, payload: props.payload, requestRowSelection: props.requestRowSelection }) : h(BuiltInControl, { component, payload: props.payload, radioScope: props.radioContext.scope, radioIdentity: [props.radioContext.area, props.radioContext.rowKey, props.radioContext.columnId, component.id !== undefined ? 'id' : 'index', component.id ?? index] })]));
      return h('span', { class: 'comins-table__component-layout', 'data-comins-component-only': props.header ? undefined : 'true' }, props.header
        ? [h('span', { class: 'comins-table__component-group', 'data-comins-component-direction': 'left' }, slots('left')),
          h('span', { class: 'comins-table__component-content' }, [props.content]),
          h('span', { class: 'comins-table__component-group', 'data-comins-component-direction': 'right' }, slots('right'))]
        : [h('span', { class: 'comins-table__component-group', 'data-comins-component-direction': 'all' }, [...slots('left'), ...slots('right')])]);
    };
  },
});
