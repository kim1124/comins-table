/** The documentation host is shared; only the live library adapter changes. */
export type PlaygroundFramework = 'react' | 'vue';
export const playgroundFrameworks: readonly PlaygroundFramework[] = ['react', 'vue'];
export const playgroundFrameworkPanelId = 'playground-framework-panel';

export function getPlaygroundFramework(pathname = window.location.pathname): PlaygroundFramework {
  return pathname === '/vue' || pathname.startsWith('/vue/') ? 'vue' : 'react';
}

/** Accept router-relative or browser paths without duplicating the Vue basename. */
export function getPlaygroundFrameworkHref(framework: PlaygroundFramework,
  location: { pathname: string; search?: string; hash?: string }): string {
  const pathname = getPlaygroundFramework(location.pathname) === 'vue'
    ? location.pathname.slice(4) || '/' : location.pathname;
  return `${framework === 'vue' ? '/vue' : ''}${pathname}${location.search ?? ''}${location.hash ?? ''}`;
}

export function getPlaygroundFrameworkTabId(framework: PlaygroundFramework): string {
  return `playground-framework-tab-${framework}`;
}

export const legacyVueRoutes: Record<string, string> = {
  basic: '/docs/getting-started', sorting: '/examples/header', selection: '/examples/row',
  virtualization: '/performance/virtualization', 'auto-row-height': '/performance/auto-row-height',
};
