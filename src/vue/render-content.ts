import { cloneVNode, computed, defineComponent, isVNode, type FunctionalComponent, type PropType, type VNodeChild } from 'vue';
import type { CominsContentSlotPayload } from './types';

/** A reused default VNode must not become two mounted nodes in a single tree. */
function copyContent(value: VNodeChild): VNodeChild {
  if (Array.isArray(value)) return value.map(copyContent);
  if (!isVNode(value)) return value;
  const copy = cloneVNode(value);
  if (Array.isArray(copy.children)) copy.children = copy.children.map(child => copyContent(child)) as typeof copy.children;
  return copy;
}

/** The factory is called once per Table/area type; helpers are created once per keyed area instance. */
export function createRenderArea<TPayload extends object>() {
  return defineComponent({
    name: 'CominsRenderArea',
    inheritAttrs: false,
    props: {
      payload: { type: Object as PropType<TPayload>, required: true },
      render: Function as PropType<(payload: TPayload) => VNodeChild>,
      slot: Function as PropType<(payload: TPayload & CominsContentSlotPayload) => VNodeChild>,
      defaultRender: { type: Function as PropType<() => VNodeChild>, required: true },
    },
    setup(props) {
      // Helpers can rerender on format/defaultRender's external dependencies
      // without rerendering this parent. Track the current payload, factory and
      // its dependencies together rather than retaining a parent-cycle memo.
      const defaultValue = computed(() => {
        void props.payload;
        return props.defaultRender();
      });
      const getDefault = () => copyContent(defaultValue.value);
      const DefaultContent: FunctionalComponent = () => getDefault();

      return () => {
        const payload = props.payload as TPayload;
        if (props.render) {
          const rendered = props.render(payload);
          return rendered === undefined ? getDefault() : rendered;
        }
        if (props.slot) {
          const slotPayload = { ...payload, DefaultContent };
          Object.defineProperty(slotPayload, 'defaultContent', { enumerable: true, get: getDefault });
          // Do not use Vue's <slot> fallback heuristic. Empty/comment-only
          // selected slots intentionally hide the content.
          return props.slot(slotPayload as TPayload & CominsContentSlotPayload);
        }
        return getDefault();
      };
    },
  });
}
