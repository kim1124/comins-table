import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

import {
  getPlaygroundFramework, getPlaygroundFrameworkHref, getPlaygroundFrameworkTabId,
  playgroundFrameworkPanelId,
} from '../example/src/docs/playgroundFramework';

describe('Playground framework routes', () => {
  it.each([
    ['/', 'react'], ['/docs/getting-started', 'react'], ['/vue', 'vue'],
    ['/vue/', 'vue'], ['/vue/examples/header', 'vue'], ['/vue-example', 'react'],
  ] as const)('classifies %s without matching unrelated prefixes', (pathname, framework) => {
    expect(getPlaygroundFramework(pathname)).toBe(framework);
  });

  it.each(['/examples/header', '/vue/examples/header'])('preserves the same route, query and hash from %s', pathname => {
    const location = { pathname, search: '?rows=30&filter=a%2Fb', hash: '#column-width' };
    expect(getPlaygroundFrameworkHref('vue', location)).toBe('/vue/examples/header?rows=30&filter=a%2Fb#column-width');
    expect(getPlaygroundFrameworkHref('react', location)).toBe('/examples/header?rows=30&filter=a%2Fb#column-width');
  });

  it('handles framework roots and absent query/hash without duplicating the basename', () => {
    expect(getPlaygroundFrameworkHref('vue', { pathname: '/vue' })).toBe('/vue/');
    expect(getPlaygroundFrameworkHref('react', { pathname: '/vue/' })).toBe('/');
    expect(getPlaygroundFrameworkHref('vue', { pathname: '/' })).toBe('/vue/');
    expect(getPlaygroundFrameworkHref('vue', { pathname: '/vue-example' })).toBe('/vue/vue-example');
  });

  it('provides stable independent tab IDs for the single adapter panel', () => {
    expect(getPlaygroundFrameworkTabId('react')).toBe('playground-framework-tab-react');
    expect(getPlaygroundFrameworkTabId('vue')).toBe('playground-framework-tab-vue');
    expect(playgroundFrameworkPanelId).toBe('playground-framework-panel');
  });

  it('keeps the shared persistent dev server and adds explicit framework entry commands', () => {
    const { scripts } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    expect(scripts.dev).toBe('vite --config vite.example.config.ts');
    expect(scripts['dev:react']).toBe('vite --config vite.example.config.ts --open /docs/getting-started');
    expect(scripts['dev:vue']).toBe('vite --config vite.example.config.ts --open /vue/docs/getting-started');
  });
});
