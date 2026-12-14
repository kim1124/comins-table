import { expect, type Locator, type Page } from '@playwright/test';

export function collectVueDiagnostics(page: Page, remote = false) {
  const issues: string[] = [];
  page.on('pageerror', error => issues.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) issues.push(message.text()); });
  page.on('request', request => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && !['localhost', '127.0.0.1'].includes(url.hostname)
      && !(remote && url.origin === 'https://dummyjson.com' && url.pathname === '/users')) issues.push(`Unexpected request: ${url.origin}${url.pathname}`);
  });
  return issues;
}
export const dataRows = (table: Locator) => table.locator('tbody tr[data-comins-row-data-index]');
export const numericRow = (table: Locator, id: number) => table.locator(`tr[data-comins-row-key="data:number:${id}"]`);
export const bodyViewport = (table: Locator) => table.locator('.comins-table__body-viewport');
export async function bottom(table: Locator) {
  await bodyViewport(table).evaluate(element => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event('scroll')); });
}
export async function openVueFeature(page: Page, path: string, cards: number) {
  await page.goto(`/vue/${path}`);
  await expect.poll(() => page.getByTestId('feature-sample-card').count()).toBe(cards);
}
export const cardInventory = (page: Page) => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));

export async function mockRemotePeople(page: Page, options: { hold?: boolean; total?: number } = {}) {
  type Record = { skip: number; limit: number; url: string; malformed: boolean; release: () => void; settled: Promise<void> };
  const records: Record[] = [];
  await page.route('https://dummyjson.com/users?**', async route => {
    const url = new URL(route.request().url()), skip = Number(url.searchParams.get('skip')), limit = Number(url.searchParams.get('limit'));
    let release = () => {}, settle = () => {};
    const released = new Promise<void>(resolve => { release = resolve; }), settled = new Promise<void>(resolve => { settle = resolve; });
    const record: Record = { skip, limit, url: url.toString(), malformed: false, release, settled }; records.push(record);
    if (!options.hold) release(); await released;
    try {
      const total = options.total ?? 100, count = Math.max(0, Math.min(limit, total - skip));
      await route.fulfill({ contentType: 'application/json', body: record.malformed ? '{ invalid response' : JSON.stringify({ skip, limit, total,
        users: Array.from({ length: count }, (_, index) => { const id = skip + index + 1; return { id, firstName: 'Remote', lastName: String(id), age: 20 + id, email: `sample-${id}@example.com`, role: id % 2 ? 'Viewer' : 'Owner' }; }),
      }) });
    } catch (error) { if (!route.request().failure() && !page.isClosed()) throw error; }
    finally { settle(); }
  });
  return { records, releaseAll: () => records.forEach(record => record.release()) };
}
