import type { AriaAttributes, CSSProperties, HTMLAttributes, VNodeChild } from 'vue';
import type { CominsComponentPlacement, CominsComponentPrimitiveValue } from '../model';
import type { CominsCellRenderPayload, CominsHeaderRenderPayload } from './types';

export type CominsTableComponentOption = { value: CominsComponentPrimitiveValue; label: VNodeChild; disabled?: boolean };
export type CominsInputCommitEvent = FocusEvent | KeyboardEvent;
type NativeGlobalProps = AriaAttributes & {
  id?: string; title?: string; role?: string; dir?: string; lang?: string; hidden?: boolean;
  class?: HTMLAttributes['class']; style?: CSSProperties; tabindex?: number;
  [key: `data-${string}`]: string | number | boolean | null | undefined;
  onClick?: (event: MouseEvent) => void; onDblclick?: (event: MouseEvent) => void;
  onInput?: (event: Event) => void; onChange?: (event: Event) => void;
  onFocus?: (event: FocusEvent) => void; onBlur?: (event: FocusEvent) => void;
  onFocusin?: (event: FocusEvent) => void; onFocusout?: (event: FocusEvent) => void;
  onInvalid?: (event: Event) => void; onKeydown?: (event: KeyboardEvent) => void;
  onKeyup?: (event: KeyboardEvent) => void; onMousedown?: (event: MouseEvent) => void;
  onMouseup?: (event: MouseEvent) => void; onMouseenter?: (event: MouseEvent) => void;
  onMouseleave?: (event: MouseEvent) => void; onPointerdown?: (event: PointerEvent) => void;
  onPointerup?: (event: PointerEvent) => void; onPointercancel?: (event: PointerEvent) => void;
  onContextmenu?: (event: MouseEvent) => void; onWheel?: (event: WheelEvent) => void;
  onCopy?: (event: ClipboardEvent) => void; onCut?: (event: ClipboardEvent) => void;
  onPaste?: (event: ClipboardEvent) => void;
};
type NativeInputProps = NativeGlobalProps & {
  name?: string; type?: string; disabled?: boolean; readonly?: boolean; required?: boolean;
  placeholder?: string; autocomplete?: string; maxlength?: number; minlength?: number;
  min?: number | string; max?: number | string; step?: number | string; pattern?: string;
  inputmode?: HTMLAttributes['inputmode']; autofocus?: boolean; form?: string; size?: number;
  value?: CominsComponentPrimitiveValue | null; defaultValue?: CominsComponentPrimitiveValue | null;
};
type NativeButtonProps = NativeGlobalProps & {
  name?: string; type?: 'button' | 'submit' | 'reset'; disabled?: boolean; autofocus?: boolean;
  form?: string; formaction?: string; formenctype?: string; formmethod?: string;
  formnovalidate?: boolean; formtarget?: string; children?: VNodeChild;
  value?: CominsComponentPrimitiveValue | null;
};
type NativeSelectProps = NativeGlobalProps & {
  name?: string; disabled?: boolean; required?: boolean; autofocus?: boolean; form?: string; size?: number;
  value?: CominsComponentPrimitiveValue | null; defaultValue?: CominsComponentPrimitiveValue | null;
};
type NativeRadioProps = NativeGlobalProps & { value?: CominsComponentPrimitiveValue | null; disabled?: boolean };
type NativeProgressProps = NativeGlobalProps & { value?: number; max?: number };
type NativeListProps = NativeGlobalProps & { height?: number | string; itemHeight?: number; limit?: number; more?: boolean; searchable?: boolean };
/** @internal Read-only native view; each public component retains its own finite props. */
export type ComponentNativeProps = NativeInputProps & {
  children?: VNodeChild; checked?: boolean; defaultChecked?: boolean;
  formaction?: string; formenctype?: string; formmethod?: string; formnovalidate?: boolean; formtarget?: string;
  height?: number | string; itemHeight?: number; limit?: number; more?: boolean; searchable?: boolean;
};
export type CominsTableMenuItem =
  | { type?: 'item'; label: VNodeChild; value: CominsComponentPrimitiveValue; disabled?: boolean }
  | { type: 'label'; label: VNodeChild }
  | { type: 'divider' };
export type CominsVirtualListItem<TItem=unknown> = CominsTableComponentOption & {data?:TItem;searchText?:string};
type MenuConfig<TPayload> = {
  type: 'menu'; items: Resolved<TPayload, readonly CominsTableMenuItem[]>;
  props?: Resolved<TPayload, NativeButtonProps>;
  onBeforeChange?: (payload: TPayload & { event?: Event; open: boolean }) => boolean | void;
  onOpenChange?: (payload: TPayload & { event?: Event; open: boolean }) => void;
  onSelect?: (payload: TPayload & { event: MouseEvent; item: Extract<CominsTableMenuItem, { value: CominsComponentPrimitiveValue }>; value: CominsComponentPrimitiveValue }) => void;
};
type Resolved<TPayload, TValue> = TValue | ((payload: TPayload) => TValue);
type ValueChange<TPayload> = Omit<TPayload, 'value'> & { value: string };
export type ComponentConfig<TPayload> = CominsComponentPlacement & (
  | { type: 'button'; props?: Resolved<TPayload, NativeButtonProps>; onClick?: (payload: TPayload & { event: MouseEvent }) => void }
  | { type: 'input'; props?: Resolved<TPayload, NativeInputProps>; onChange?: (payload: ValueChange<TPayload> & { event: CominsInputCommitEvent }) => void; onValueChange?: (payload: ValueChange<TPayload>) => void }
  | { type: 'checkbox'; props?: Resolved<TPayload, NativeInputProps & { checked?: boolean; defaultChecked?: boolean }>; onCheckedChange?: (payload: TPayload & { checked: boolean }) => void }
  | { type: 'toggle'; props?: Resolved<TPayload, NativeButtonProps & { checked?: boolean; defaultChecked?: boolean }>; onCheckedChange?: (payload: TPayload & { checked: boolean }) => void }
  | { type: 'select'; props?: Resolved<TPayload, NativeSelectProps>; options: Resolved<TPayload, readonly CominsTableComponentOption[]>; onValueChange?: (payload: ValueChange<TPayload>) => void }
  | { type: 'radio'; props?: Resolved<TPayload, NativeRadioProps>; options: Resolved<TPayload, readonly CominsTableComponentOption[]>; onValueChange?: (payload: ValueChange<TPayload>) => void }
  | { type: 'progress'; props?: Resolved<TPayload, NativeProgressProps> }
  | { type: 'virtual-list'; props?: Resolved<TPayload, NativeListProps>; items: Resolved<TPayload, readonly CominsVirtualListItem[]>;
      searchFilter?: (payload: { item: CominsVirtualListItem; itemIndex: number; value: string }) => boolean;
      onClickItem?: (payload: TPayload & { item: CominsVirtualListItem; itemIndex: number; value: string | number | boolean; event: MouseEvent | KeyboardEvent }) => void;
      onContextMenuItem?: (payload: TPayload & { item: CominsVirtualListItem; itemIndex: number; value: string | number | boolean; event: MouseEvent }) => void }
  | MenuConfig<TPayload>
);
export type CominsCellComponent<TData extends object, TValue = unknown> = Exclude<ComponentConfig<CominsCellRenderPayload<TData, TValue>>, { type: 'menu' }>;
export type CominsHeaderComponent<TData extends object, TValue = unknown> = Exclude<ComponentConfig<CominsHeaderRenderPayload<TData, TValue>>, { type: 'virtual-list' }>;
