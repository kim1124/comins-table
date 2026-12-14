import type { FeatureId } from '../src/features/types';

// A shared route is not evidence of behavioral parity. Keep the missing set explicit.
export const vuePartialFeatures: readonly FeatureId[] = [
  'row-expand', 'row-grouping', 'column-filtering', 'summary-row', 'tree-grid', 'export', 'pagination', 'infinite-scroll', 'lazy-load', 'viewport-datasource', 'cross-table-drag', 'visual-fill-handle',
  'component', 'context-menu', 'selection-clipboard', 'column-pinning', 'column-groups', 'basic', 'basic-crud', 'size', 'theme', 'loading', 'header', 'cell', 'row', 'ref-api', 'body', 'auto-row-height',
];
export function getVueFeatureStatus(featureId: FeatureId): 'partial' | 'pending' {
  return vuePartialFeatures.includes(featureId) ? 'partial' : 'pending';
}
