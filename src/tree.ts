import type { CominsRowId } from "./model";

export type CominsTreeNode<TItem> = {
  children?: readonly CominsTreeNode<TItem>[];
  expand?: boolean;
  item: TItem;
};

export type CominsTreeExpansionOptions = {
  defaultExpandAll?: boolean;
};

export type CominsTreeMoveDestination = {
  parentId: CominsRowId | null;
  beforeRowId: CominsRowId | null;
};

export type CominsTreeDropPosition = "before" | "after" | "inside";

export type CominsTreeDropContext<TItem> = {
  source: CominsVisibleTreeRow<TItem>;
  target: CominsVisibleTreeRow<TItem>;
  destination: CominsTreeMoveDestination;
  position: CominsTreeDropPosition;
};

export type CominsTreeRowDragConfig<TItem> = {
  allowReparent?: boolean;
  canDrop?: (context: CominsTreeDropContext<TItem>) => boolean;
};

export type CominsVisibleTreeRow<TItem> = {
  depth: number;
  expanded: boolean;
  hasChildren: boolean;
  item: TItem;
  path: readonly number[];
  rowId: CominsRowId;
};

type CominsTreeNodeIndex<TItem> = {
  byId: Map<CominsRowId, readonly number[]>;
};

function createCominsTreeNodeIndex<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  getRowId: (item: TItem, index: number) => CominsRowId,
  omittedPath?: readonly number[],
): CominsTreeNodeIndex<TItem> {
  const byId = new Map<CominsRowId, readonly number[]>();
  let itemIndex = 0;

  const visit = (
    currentNodes: readonly CominsTreeNode<TItem>[],
    parentPath: readonly number[],
    remainingOmission?: readonly number[],
  ) => {
    const removingSibling = remainingOmission?.length === 1;
    let keptSiblingIndex = 0;
    currentNodes.forEach((node, originalIndex) => {
      const matchesOmission = remainingOmission?.[0] === originalIndex;
      if (matchesOmission && removingSibling) return;
      // Only the source sibling array is compacted by removal.
      const childIndex = removingSibling ? keptSiblingIndex++ : originalIndex;
      const path = [...parentPath, childIndex];
      const rowId = getRowId(node.item, itemIndex);
      itemIndex += 1;

      if (byId.has(rowId)) {
        throw new Error(`Duplicate tree row id: ${String(rowId)}`);
      }

      byId.set(rowId, path);

      if (node.children?.length) {
        visit(node.children, path, matchesOmission ? remainingOmission.slice(1) : undefined);
      }
    });
  };

  visit(nodes, [], omittedPath);

  return { byId };
}

function updateCominsTreeNodeAtPath<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  path: readonly number[],
  update: (node: CominsTreeNode<TItem>) => CominsTreeNode<TItem>,
): CominsTreeNode<TItem>[] {
  const [targetIndex, ...remainingPath] = path;

  if (targetIndex === undefined) {
    return [...nodes];
  }

  return nodes.map((node, index) => {
    if (index !== targetIndex) {
      return node;
    }

    if (remainingPath.length === 0) {
      return update(node);
    }

    if (!node.children) {
      return node;
    }

    return {
      ...node,
      children: updateCominsTreeNodeAtPath(node.children, remainingPath, update),
    };
  });
}

function getTreeSiblings<TItem>(nodes: readonly CominsTreeNode<TItem>[], path: readonly number[]) {
  let siblings = nodes;
  for (const part of path) siblings = siblings[part]?.children ?? [];
  return siblings;
}

function sameTreePath(a: readonly number[], b: readonly number[]) {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

/** Prepare a single source's structural move checks without cloning any tree nodes. */
export function prepareCominsTreeMove<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  rowId: CominsRowId,
  getRowId: (item: TItem, index: number) => CominsRowId,
  options: { allowReparent?: boolean } = {},
) {
  const index = createCominsTreeNodeIndex(nodes, getRowId);
  const sourcePath = index.byId.get(rowId);
  const sourceParent = sourcePath?.slice(0, -1);
  const sourceIndex = sourcePath?.at(-1);
  let indexWithoutSource: CominsTreeNodeIndex<TItem> | undefined;

  function resolve(destination: CominsTreeMoveDestination) {
    if (!sourcePath || !sourceParent || sourceIndex === undefined) return null;
    const parentPath = destination.parentId === null ? [] : index.byId.get(destination.parentId);
    const beforePath = destination.beforeRowId === null ? undefined : index.byId.get(destination.beforeRowId);
    if (!parentPath || (destination.beforeRowId !== null && !beforePath)) return null;
    const sameParent = sameTreePath(sourceParent, parentPath);
    if (!options.allowReparent && !sameParent) return null;
    if (sourcePath.length <= parentPath.length && sourcePath.every((value, i) => value === parentPath[i])) return null;
    if (beforePath && !sameTreePath(beforePath.slice(0, -1), parentPath)) return null;
    const targetIndex = beforePath?.at(-1) ?? getTreeSiblings(nodes, parentPath).length;
    if (sameParent && (targetIndex === sourceIndex || targetIndex === sourceIndex + 1)) return null;
    // A consumer's getRowId can depend on the traversal index after the source is removed.
    indexWithoutSource ??= createCominsTreeNodeIndex(nodes, getRowId, sourcePath);
    const nextParent = destination.parentId === null ? [] : indexWithoutSource.byId.get(destination.parentId);
    const nextBefore = destination.beforeRowId === null ? undefined : indexWithoutSource.byId.get(destination.beforeRowId);
    return nextParent ? { nextParent, nextBefore, sourceParent, sourceIndex } : null;
  }

  return {
    canMove: (destination: CominsTreeMoveDestination) => resolve(destination) !== null,
    move(destination: CominsTreeMoveDestination): readonly CominsTreeNode<TItem>[] {
      const paths = resolve(destination);
      if (!paths) return nodes;
      const { nextParent, nextBefore, sourceParent, sourceIndex } = paths;
      const sourceSiblings = getTreeSiblings(nodes, sourceParent);
      const source = sourceSiblings[sourceIndex]!;
      const removed = sourceSiblings.filter((_node, i) => i !== sourceIndex);
      const detached = sourceParent.length === 0 ? removed : updateCominsTreeNodeAtPath(nodes, sourceParent, node => ({ ...node, children: removed }));
      const children = [...getTreeSiblings(detached, nextParent)];
      children.splice(nextBefore?.at(-1) ?? children.length, 0, source);
      return nextParent.length === 0 ? children : updateCominsTreeNodeAtPath(detached, nextParent, node => ({ ...node, children }));
    },
  };
}

/** Move a complete subtree. Invalid and unchanged moves retain the input reference. */
export function moveCominsTreeNode<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  rowId: CominsRowId,
  destination: CominsTreeMoveDestination,
  getRowId: (item: TItem, index: number) => CominsRowId,
  options: { allowReparent?: boolean } = {},
): readonly CominsTreeNode<TItem>[] {
  return prepareCominsTreeMove(nodes, rowId, getRowId, options).move(destination);
}

export function flattenCominsTree<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  getRowId: (item: TItem, index: number) => CominsRowId,
  options: CominsTreeExpansionOptions = {},
): CominsVisibleTreeRow<TItem>[] {
  const indexedIds = new Set<CominsRowId>();
  const visibleRows: CominsVisibleTreeRow<TItem>[] = [];
  let itemIndex = 0;

  const visit = (currentNodes: readonly CominsTreeNode<TItem>[], depth: number, parentPath: readonly number[] | undefined) => {
    currentNodes.forEach((node, childIndex) => {
      const rowId = getRowId(node.item, itemIndex++);
      if (indexedIds.has(rowId)) {
        throw new Error(`Duplicate tree row id: ${String(rowId)}`);
      }
      indexedIds.add(rowId);

      const children = node.children;
      let nextParentPath: readonly number[] | undefined;
      if (parentPath && rowId !== undefined) {
        const path = [...parentPath, childIndex];
        const expanded = node.expand ?? options.defaultExpandAll ?? false;
        visibleRows.push({ depth, expanded, hasChildren: Boolean(children?.length), item: node.item, path, rowId });
        if (expanded) nextParentPath = path;
      }

      // Validate IDs in every branch, even when its nodes are not visible.
      if (children?.length) visit(children, depth + 1, nextParentPath);
    });
  };

  visit(nodes, 0, []);
  return visibleRows;
}

export function getCominsTreeLeafItems<TItem>(nodes: readonly CominsTreeNode<TItem>[]): TItem[] {
  return nodes.flatMap((node) => (node.children?.length ? getCominsTreeLeafItems(node.children) : [node.item]));
}

/** 접힌 노드의 하위 행까지 모두 돌려준다. */
export function getCominsTreeItems<TItem>(nodes: readonly CominsTreeNode<TItem>[], items: TItem[] = []): TItem[] {
  for (const node of nodes) {
    items.push(node.item);
    if (node.children) getCominsTreeItems(node.children, items);
  }
  return items;
}

export function toggleCominsTreeNode<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  rowId: CominsRowId,
  getRowId: (item: TItem, index: number) => CominsRowId,
  options: CominsTreeExpansionOptions = {},
): CominsTreeNode<TItem>[] {
  const path = createCominsTreeNodeIndex(nodes, getRowId).byId.get(rowId);

  if (!path) {
    return [...nodes];
  }

  return updateCominsTreeNodeAtPath(nodes, path, (node) => ({
    ...node,
    expand: !(node.expand ?? options.defaultExpandAll ?? false),
  }));
}

export function updateCominsTreeItem<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  rowId: CominsRowId,
  getRowId: (item: TItem, index: number) => CominsRowId,
  update: (item: TItem) => TItem,
): CominsTreeNode<TItem>[] {
  const path = createCominsTreeNodeIndex(nodes, getRowId).byId.get(rowId);

  if (!path) {
    return [...nodes];
  }

  return updateCominsTreeNodeAtPath(nodes, path, (node) => ({ ...node, item: update(node.item) }));
}

export function sortCominsTreeSiblings<TItem>(
  nodes: readonly CominsTreeNode<TItem>[],
  compare: (left: TItem, right: TItem) => number,
): CominsTreeNode<TItem>[] {
  return [...nodes]
    .sort((left, right) => compare(left.item, right.item))
    .map((node) => ({
      ...node,
      children: node.children ? sortCominsTreeSiblings(node.children, compare) : undefined,
    }));
}
