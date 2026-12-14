import type { CSSProperties } from 'vue';
import type { CominsCellRenderPayload } from './types';
import type { VueCellProps } from './feature-types';

const keys = new Set(['disabled', 'copyable', 'pasteable', 'class', 'style', 'colSpan']);
function styleObject(value: unknown): value is object {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Validate both static configuration and the result of a dynamic resolver. */
export function validateVueCellProps(value: unknown, allowResolver = true): void {
  if (value === undefined || allowResolver && typeof value === 'function') return;
  if (!styleObject(value) || Reflect.ownKeys(value).some(key => typeof key !== 'string' || !keys.has(key))) throw new Error('Invalid Vue Cell props');
  for (const key of ['disabled', 'copyable', 'pasteable']) {
    const guard: unknown = Reflect.get(value, key);
    if (guard !== undefined && typeof guard !== 'boolean' && typeof guard !== 'function') throw new Error('Invalid Vue Cell guard');
  }
  const className: unknown = Reflect.get(value, 'class');
  const style: unknown = Reflect.get(value, 'style');
  const span: unknown = Reflect.get(value, 'colSpan');
  if (className !== undefined && typeof className !== 'string' && typeof className !== 'function') throw new Error('Invalid Vue Cell class');
  if (style !== undefined && typeof style !== 'function' && !styleObject(style)) throw new Error('Invalid Vue Cell style');
  if (span !== undefined && (typeof span !== 'number' || !Number.isInteger(span) || span < 1)) throw new Error('Invalid Vue Cell span');
}

export function resolveVueCellOptions<TData extends object, TValue>(
  config: VueCellProps<TData, TValue> | ((payload: CominsCellRenderPayload<TData, TValue>) => VueCellProps<TData, TValue>) | undefined,
  payload: CominsCellRenderPayload<TData, TValue>,
) {
  const value = typeof config === 'function' ? config(payload) : config;
  validateVueCellProps(value, false);
  return value;
}

export function resolveVueCellGuard<TData extends object, TValue>(options: VueCellProps<TData, TValue> | undefined, payload: CominsCellRenderPayload<TData, TValue>, key: 'disabled' | 'copyable' | 'pasteable') {
  const guard = options?.[key];
  const value = typeof guard === 'function' ? guard(payload) : guard;
  if (value !== undefined && typeof value !== 'boolean') throw new Error('Invalid Vue Cell guard result');
  return value ?? key !== 'disabled';
}

export function resolveVueCellProps<TData extends object, TValue>(config: Parameters<typeof resolveVueCellOptions<TData, TValue>>[0], payload: CominsCellRenderPayload<TData, TValue>) {
  const value = resolveVueCellOptions(config, payload);
  const className = typeof value?.class === 'function' ? value.class(payload) : value?.class;
  const style: CSSProperties | undefined = typeof value?.style === 'function' ? value.style(payload) : value?.style;
  if (className !== undefined && typeof className !== 'string') throw new Error('Invalid Vue Cell class result');
  if (style !== undefined && !styleObject(style)) throw new Error('Invalid Vue Cell style result');
  return { ...value, class: className, style, disabled: payload.row.disabled || resolveVueCellGuard(value, payload, 'disabled') };
}
