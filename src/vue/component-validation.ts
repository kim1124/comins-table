const nativeKeys = new Set(['id', 'title', 'role', 'dir', 'lang', 'hidden', 'class', 'style', 'tabindex']);
const nativeListeners = new Set(['onClick', 'onDblclick', 'onInput', 'onChange', 'onFocus', 'onBlur', 'onFocusin', 'onFocusout', 'onInvalid', 'onKeydown', 'onKeyup', 'onMousedown', 'onMouseup', 'onMouseenter', 'onMouseleave', 'onPointerdown', 'onPointerup', 'onPointercancel', 'onContextmenu', 'onWheel', 'onCopy', 'onCut', 'onPaste']);
const inputKeys = ['name', 'type', 'disabled', 'readonly', 'required', 'placeholder', 'autocomplete', 'maxlength', 'minlength', 'min', 'max', 'step', 'pattern', 'inputmode', 'autofocus', 'form', 'size', 'value', 'defaultValue'];
const buttonKeys = ['name', 'type', 'disabled', 'autofocus', 'form', 'formaction', 'formenctype', 'formmethod', 'formnovalidate', 'formtarget', 'value', 'children'];
const componentKeys: Record<string, readonly string[]> = Object.assign(Object.create(null), {
  input: inputKeys, checkbox: [...inputKeys, 'checked', 'defaultChecked'], button: buttonKeys,
  toggle: [...buttonKeys, 'checked', 'defaultChecked'], menu: buttonKeys,
  select: ['name', 'disabled', 'required', 'autofocus', 'form', 'size', 'value', 'defaultValue'],
  radio: ['value', 'disabled'], progress: ['value', 'max'],
  'virtual-list': ['height', 'itemHeight', 'limit', 'more', 'searchable'],
});
const variants: Record<string, readonly string[]> = Object.assign(Object.create(null), {
  button: ['onClick'], input: ['onChange', 'onValueChange'], checkbox: ['onCheckedChange'], toggle: ['onCheckedChange'],
  radio: ['options', 'onValueChange'], select: ['options', 'onValueChange'], progress: [], 'virtual-list': ['items', 'searchFilter', 'onClickItem', 'onContextMenuItem'], menu: ['items', 'onBeforeChange', 'onOpenChange', 'onSelect'],
});
export function validateComponentProps(value: unknown, type = 'input') {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid Vue component props');
  if (!Object.hasOwn(componentKeys, type)) throw new Error('Unsupported Vue built-in component');
  for (const [key, item] of Object.entries(value)) {
    if (!nativeKeys.has(key) && !nativeListeners.has(key) && !componentKeys[type]!.includes(key)
      && !/^aria-[a-z][a-z-]*$/u.test(key) && !/^data-[a-z][a-z0-9-]*$/u.test(key)) throw new Error('Unsupported Vue component prop');
    if (nativeListeners.has(key) && item !== undefined && typeof item !== 'function') throw new Error('Invalid Vue component native callback');
  }
}
export function validateComponentOptions(value: unknown) {
  if (!Array.isArray(value)) throw new Error('Invalid Vue component options');
  for (const item of value) {
    if (!item || typeof item !== 'object' || Object.keys(item).some(key => !['label', 'value', 'disabled'].includes(key))
      || !['string', 'number', 'boolean'].includes(typeof item.value)) throw new Error('Invalid Vue component option');
  }
}
export function validateVirtualListItems(value: unknown) {
  if(!Array.isArray(value))throw new Error('Invalid Vue list items');
  for(const item of value){if(!item || typeof item!=='object' || item.searchText!==undefined && typeof item.searchText!=='string')throw new Error('Invalid Vue list item');const {data:_data,searchText:_searchText,...option}=item;validateComponentOptions([option]);}
}
export function validateMenuItems(value: unknown) {
  if (!Array.isArray(value)) throw new Error('Invalid Vue menu items');
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid Vue menu item');
    const allowed = item.type === 'divider' ? ['type'] : item.type === 'label' ? ['type', 'label'] : ['type', 'label', 'value', 'disabled'];
    if (Object.keys(item).some(key => !allowed.includes(key)) || (item.type !== undefined && !['item', 'label', 'divider'].includes(item.type))) throw new Error('Invalid Vue menu item');
    if (item.type !== 'label' && item.type !== 'divider' && !['string', 'number', 'boolean'].includes(typeof item.value)) throw new Error('Invalid Vue menu value');
    if (item.disabled !== undefined && typeof item.disabled !== 'boolean') throw new Error('Invalid Vue menu disabled state');
  }
}
export function validateComponents(value: unknown, header = false) {
  if (value === undefined) return;
  if (!Array.isArray(value)) throw new Error('Invalid Vue components');
  const ids = new Set<string>();
  for (const item of value) {
    if (!item || typeof item !== 'object' || typeof item.type !== 'string' || !Object.hasOwn(variants, item.type)) throw new Error('Unsupported Vue built-in component');
    if (item.type === 'virtual-list' && header) throw new Error('Vue virtual-list is Cell-only');
    if (item.type === 'virtual-list') {
      if (typeof item.items !== 'function') validateVirtualListItems(item.items);
      if (item.searchFilter !== undefined && typeof item.searchFilter !== 'function') throw new Error('Invalid Vue list search filter');
    }
    if (item.type === 'menu' && !header) throw new Error('Vue menu is Header-only');
    if (item.type === 'menu' && typeof item.items !== 'function') validateMenuItems(item.items);
    const allowed = new Set(['type', 'id', 'align', 'direction', 'props', ...variants[item.type]!]);
    if (Object.keys(item).some(key => !allowed.has(key))) throw new Error('Unsupported Vue component option');
    if (item.id !== undefined && (typeof item.id !== 'string' || ids.has(item.id))) throw new Error('Invalid Vue component identity');
    if (item.id !== undefined) ids.add(item.id);
    if (item.align !== undefined && !['start', 'center', 'end'].includes(item.align)) throw new Error('Invalid Vue component alignment');
    if (item.direction !== undefined && !['left', 'right'].includes(item.direction)) throw new Error('Invalid Vue component direction');
    for (const key of variants[item.type]!) if (key.startsWith('on') && item[key] !== undefined && typeof item[key] !== 'function') throw new Error('Invalid Vue component callback');
    if (item.props !== undefined && typeof item.props !== 'function') validateComponentProps(item.props, item.type);
    if (item.type === 'radio' || item.type === 'select') if (typeof item.options !== 'function') validateComponentOptions(item.options);
  }
}
