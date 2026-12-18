import { expect, type Locator } from "@playwright/test";

export async function expectLastRow(viewport: Locator, count: number) {
  // The status updates before the virtual viewport commits the new row range.
  await expect.poll(() => viewport.evaluate(el => {
    const height = el.querySelector("tbody tr[data-comins-row-data-index]")?.getBoundingClientRect().height;
    return height ? Math.round(el.scrollHeight / height) : 0;
  })).toBe(count);
  await viewport.evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event("scroll", { bubbles: true })); });
  await expect(viewport.getByTestId(`row-${String(count).padStart(5, "0")}`)).toBeVisible();
  expect(await viewport.locator("tbody tr[data-comins-row-data-index]").count()).toBeLessThan(80);
}
