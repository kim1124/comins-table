import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { vueApiUsage, vueCodeSample, vueFeatureSourceFiles } from '../example/vue/documentation';
import { vuePartialFeatures, getVueFeatureStatus } from '../example/vue/capabilities';
import type { FeatureOption } from '../example/src/features/types';
import type { DocsCodeSample } from '../example/src/docs/types';
import { featureRegistry, findFeature } from '../example/src/features/featureRegistry';

const sample: DocsCodeSample = { title: 'Sample A', language: 'tsx', code: '<ReactExample />' };
const option = (name: string, apiKind?: FeatureOption['apiKind']): FeatureOption => ({ name, apiKind, description: '', example: '' });

describe('Vue documentation uses the current preview contracts', () => {
  it('maps all 28 partial features to existing actual SFC sources without claiming complete parity', () => {
    expect(Object.keys(vueFeatureSourceFiles)).toHaveLength(28);
    expect(Object.keys(vueFeatureSourceFiles).sort()).toEqual([...vuePartialFeatures].sort());
    for (const feature of vuePartialFeatures) {
      const file = vueFeatureSourceFiles[feature];
      const source = readFileSync(new URL(`../example/vue/${file}`, import.meta.url), 'utf8');
      expect(source).toContain('<script setup'); expect(source).toContain('<template>'); expect(getVueFeatureStatus(feature)).toBe('partial');
      if (feature === 'basic') continue; // Getting Started is the independent consumer example.
      const actual = vueCodeSample(sample, feature, 'en');
      expect(actual.code).toContain(source); expect(actual.title).toContain(`Complete Vue Playground source: ${file}`);
      expect(actual.code).toContain('Relative fixture, UI and helper imports require this repository.');
    }
  });

  it('labels repeated full source samples explicitly and preserves unique sample headings', () => {
    const first = vueCodeSample(sample, 'row-grouping', 'ko');
    const second = vueCodeSample({ ...sample, title: 'Sample B' }, 'row-grouping', 'ko');
    expect(first.code).toBe(second.code); expect(first.title).not.toBe(second.title);
    expect(first.title).toContain('Vue Playground 전체 소스: RowGroupingFeature.vue');
    expect(first.code).toContain('여러 샘플 제목에서도 같은 전체 SFC를 표시합니다.');
    expect(first.code).toContain('--comins-table-group-row-background');
    expect(vueCodeSample(sample, 'cross-table-drag', 'en').code).toContain("id: 'shared'");
    expect(vueCodeSample(sample, 'pagination', 'en').code).toContain('createExampleRows(100), pageSize = 30');
  });

  it('provides a standalone typed client SFC and an explicit trusted local tarball placeholder', () => {
    const actual = vueCodeSample(sample, 'basic', 'en');
    expect(actual.language).toBe('vue'); expect(actual.code).toContain("from 'comins-table/vue'"); expect(actual.code).toContain("import 'comins-table/styles.css'");
    expect(actual.code).toContain('const getRowId = (row: Row) => row.id'); expect(actual.code).toContain('@change-data="rows = $event"');
    expect(actual.code).toContain('Client-only'); expect(actual.code).not.toContain('../src/');
    const install = vueCodeSample({ ...sample, language: 'bash', code: 'npm install comins-table' }, 'basic', 'en');
    expect(install.language).toBe('bash'); expect(install.code).toContain('Unpublished Vue preview'); expect(install.code).toContain('/path/to/trusted-local-preview.tgz');
    expect(install.code).not.toContain('npm install comins-table');
  });

  it('documents all actual 19 exposed ref methods, including grouped method inventory', () => {
    const source = readFileSync(new URL('../src/vue/types.ts', import.meta.url), 'utf8').split('export type CominsTableRef<TData extends object> = {')[1]!;
    const names = [...source.matchAll(/^  (\w+):/gm)].map(match => match[1]!);
    expect(names).toHaveLength(19);
    for (const name of names) expect(vueApiUsage(option(name, 'method'), 'en')).toContain(`table.value?.${name}(`);
    expect(vueApiUsage(option('getSelectedRows / getSelectedCells / getSelection', 'method'), 'en')).toBe('table.value?.getSelectedRows() / table.value?.getSelectedCells() / table.value?.getSelection()');
  });

  it('maps actual emits and separates function props and nested configuration callbacks', () => {
    const emits = readFileSync(new URL('../src/vue/CominsTable.vue', import.meta.url), 'utf8').split('const emit = defineEmits<{')[1]!.split('}>();')[0]!;
    for (const [name, event] of [
      ['onClickCell', 'click-cell'], ['onDoubleClickRow', 'double-click-row'], ['onKeyDownCell', 'key-down-cell'],
      ['onRowDrag', 'row-drag'], ['onAfterDragRow', 'after-drag-row'], ['onChangeExpandedRowIds', 'change-expanded-row-ids'],
    ]) {
      expect(emits).toContain(`'${event}'`); expect(vueApiUsage(option(name!, 'event'), 'en')).toBe(`@${event}="handle"`);
    }
    expect(vueApiUsage(option('onChangeData', 'event'), 'en')).toContain('@change-tree-data="handleTree"');
    expect(vueApiUsage(option('onBeforeRowDrag', 'event'), 'en')).toBe(':on-before-row-drag="allowDrag"');
    expect(vueApiUsage(option('onLoadMore', 'event'), 'en')).toBe(':on-load-more="appendRows"');
    expect(vueApiUsage(option('onLazyLoad', 'event'), 'en')).toBe(':on-lazy-load="loadRows"');
    expect(vueApiUsage(option('rowGrouping.onChangeExpandedGroupIds', 'event'), 'en')).toContain('rowGrouping: { onChangeExpandedGroupIds: handle }');
    expect(vueApiUsage(option('onChangeGroups', 'event'), 'en')).toContain('rowGrouping: { onChangeGroups: handle }');
    expect(vueApiUsage(option('onTransfer', 'event'), 'en')).toContain('createCominsTableTransferCoordinator({ onTransfer:');
    expect(vueApiUsage(option('components[].onValueChange', 'event'), 'en')).toContain('components[].onValueChange = handle');
  });

  it('keeps real limitations explicit and renders current Vue props/ref types on the API page', () => {
    expect(vueApiUsage(option('onTransferRejected', 'event'), 'en')).toContain("reason: 'rejected'");
    expect(vueApiUsage(option('onTransferRejected', 'event'), 'en')).toContain('legacy payload');
    expect(vueApiUsage(option('unknown-option'), 'ko')).toContain('대응하지 않는 항목');
    expect(vueCodeSample(sample, undefined, 'en').code).toContain('computed<CominsTableProps<Row>>');
    expect(vueCodeSample(sample, undefined, 'en').code).toContain('onBeforeRowDrag is a veto function prop');
    expect(vueCodeSample({ ...sample, code: 'CominsTableRef' }, undefined, 'en').code).toContain('ref<CominsTableRef<Row>>()');
    expect(vueApiUsage(option('rowProps'), 'en')).toContain('class: rowClass');
    expect(vueApiUsage(option('getRowDetailHeight'), 'en')).toContain(':row-detail-height="getRowDetailHeight"');
    expect(vueApiUsage(option('cell.renderer'), 'en')).toContain('cell.render');
  });
});


describe('Vue registry alias correspondence (G11)', () => {
  it.each(['en', 'ko'] as const)('classifies every current registry option without inventing props or claiming full support (%s)', locale => {
    const entries = featureRegistry.flatMap(feature => findFeature(feature.id, locale).options.map(item => ({ feature: feature.id, item })));
    const fallback = vueApiUsage(option('unknown-future-prop'), locale);
    const unmapped = entries.filter(({ item }) => vueApiUsage(item, locale) === fallback).map(({ feature, item }) => `${feature}:${item.name}`);
    // This inventory is test evidence, not a fixed public count or a full-parity claim.
    console.info('Vue registry correspondence inventory', JSON.stringify({ locale, features: featureRegistry.length, options: entries.length, unmapped }));
    expect(unmapped).toEqual([]);
    const appendMode = entries.find(({ item }) => item.name === 'lazyLoadMode')!.item;
    expect(vueApiUsage(appendMode, locale)).toContain('append');
    expect(vueApiUsage(appendMode, locale)).not.toContain(':lazy-load-mode');
    for (const feature of featureRegistry) expect(getVueFeatureStatus(feature.id)).toBe('partial');
  });

  it.each(['en', 'ko'] as const)('maps nested Filter callback aliases to configuration functions, not emitted events (%s)', locale => {
    for (const [canonical, alias, callback] of [
      ['columnFiltering.onChangeModel', 'onChangeModel', 'onChangeModel: handle'],
      ['columnFiltering.onChangeOpenColumnId', 'onChangeOpenColumnId', 'onChangeOpenColumnId: handle'],
    ]) {
      const usage = vueApiUsage(option(canonical!, 'event'), locale);
      expect(usage).toBe(vueApiUsage(option(alias!, 'event'), locale));
      expect(usage).toContain(`columnFiltering: { ${callback} }`);
      expect(usage).not.toMatch(/@change-(?:model|open-column-id)/u);
    }
  });

  it.each(['en', 'ko'] as const)('describes controlled, explicit closed and uncontrolled Filter popup states accurately (%s)', locale => {
    const usage = vueApiUsage(option('columnFiltering.openColumnId'), locale);
    expect(usage).toBe(vueApiUsage(option('openColumnId'), locale));
    expect(usage).toContain('columnFiltering: { openColumnId }');
    expect(usage).toContain('undefined'); expect(usage).toContain('null');
    expect(usage).toContain(locale === 'ko' ? '부모' : 'parent');
    expect(usage).not.toMatch(/unavailable|지원하지 않습니다/u);
  });

  it.each(['en', 'ko'] as const)('distinguishes append-only lazy loading from a nonexistent Vue mode prop (%s)', locale => {
    const usage = vueApiUsage(option('lazyLoadMode'), locale);
    expect(usage).toContain(':lazy-load="true"'); expect(usage).toContain(':on-lazy-load="loadRows"');
    expect(usage).toContain('append'); expect(usage).toContain('replace');
    expect(usage).toContain(locale === 'ko' ? '별도 lazyLoadMode prop' : 'no separate lazyLoadMode prop');
    expect(usage).not.toContain(':lazy-load-mode');
    expect(usage).not.toBe(vueApiUsage(option('unknown-future-prop'), locale));
  });

  it.each(['en', 'ko'] as const)('documents automatic Detail normalization and the actual rowHeight estimate fallback (%s)', locale => {
    const height = vueApiUsage(option('getRowDetailHeight'), locale);
    expect(height).toBe(vueApiUsage(option('rowDetailHeight'), locale));
    expect(height).toContain(':row-detail-height="getRowDetailHeight"'); expect(height).toContain('auto');
    expect(height).toContain(locale === 'ko' ? '미지정' : 'missing');
    expect(height).toContain(locale === 'ko' ? '유효하지 않은' : 'invalid');
    expect(height).toContain(locale === 'ko' ? '유한한 양수' : 'finite positive');
    const estimate = vueApiUsage(option('estimatedRowDetailHeight'), locale);
    expect(estimate).toContain(':estimated-row-detail-height'); expect(estimate).toContain('rowHeight'); expect(estimate).toContain('36');
    expect(estimate).toContain(locale === 'ko' ? '측정 전' : 'before measurement');
    expect(estimate).not.toMatch(/default(?:s to)? 48|기본값(?:은)? 48/u);
  });

  it('retains conservative unsupported fallback for unknown and prototype-like names', () => {
    for (const name of ['unknown-future-prop', '__proto__', 'constructor', 'toString']) {
      expect(vueApiUsage(option(name), 'en')).toBe('This entry has no corresponding public Vue API.');
      expect(vueApiUsage(option(name), 'ko')).toBe('현재 Vue 공개 API에 대응하지 않는 항목입니다.');
    }
  });
});
