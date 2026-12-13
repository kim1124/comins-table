import { expect, test, type ConsoleMessage, type Page } from "@playwright/test";

function collectBrowserDiagnostics(page: Page) {
  const diagnostics: Array<{ text: string; type: ReturnType<ConsoleMessage["type"]> | "pageerror" }> = [];

  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      diagnostics.push({ text: message.text(), type: message.type() });
    }
  });

  page.on("pageerror", (error) => {
    diagnostics.push({ text: error.message, type: "pageerror" });
  });

  return diagnostics;
}

test("playground renders Header and Cell component renderer examples", async ({ page }) => {
  await page.goto("/");

  await page.goto("/examples/header");
  await expect(page.getByTestId("feature-option-description").first()).toContainText("6px 이상 드래그하면 placeholder");
  await expect(page.getByRole("button", { name: "Header components 예제 표시" })).toHaveCount(0);
  await expect(page.getByTestId("header-renderer-example")).toHaveCount(0);

  await page.goto("/examples/cell");
  await expect(page.getByTestId("feature-option-description").first()).toContainText("cell.render");
  await expect(page.getByTestId("cell-renderer-a")).toContainText("renderer:");
  await expect(page.locator(".comins-table__component")).toHaveCount(0);

  await page.goto("/examples/component");
  await expect(page.getByTestId("component-example-button").locator(".comins-table__component-button").first()).toBeAttached();
  await expect(page.getByTestId("component-example-input").locator(".comins-table__component-input").first()).toBeAttached();
  await expect(page.getByTestId("component-example-checkbox").locator(".comins-table__component-checkbox").first()).toBeAttached();
  await expect(page.getByTestId("component-example-radio").locator(".comins-table__component-radio").first()).toBeAttached();
  await expect(page.getByTestId("component-example-select").locator(".comins-table__component-select").first()).toBeAttached();
  await expect(page.getByTestId("component-example-toggle").locator(".comins-table__component-toggle").first()).toBeAttached();
  await expect(page.getByTestId("component-example-progress").locator(".comins-table__component-progress").first()).toBeAttached();
});

test("radio example scopes native groups to its mounted form", async ({ page }) => {
  await page.goto("/examples/component");
  const example = page.getByTestId("component-example-radio");
  const radios = example.getByRole("radio");
  await expect(radios).toHaveCount(93);
  expect(await radios.evaluateAll((inputs) => {
    const form = inputs[0]?.closest("form");
    return [Boolean(form) && inputs.every((input) => (input as HTMLInputElement).form === form),
      new Set(inputs.map((input) => (input as HTMLInputElement).name)).size];
  })).toEqual([true, 31]);

  const header = example.locator("thead").getByRole("radio");
  const firstRow = example.getByTestId("row-radio-a").getByRole("radio");
  await firstRow.nth(0).check();
  await firstRow.nth(0).press("ArrowRight");
  await expect(firstRow.nth(1)).toBeChecked();
  await expect(header.nth(0)).toBeChecked();
  await header.nth(0).press("ArrowRight");
  await expect(header.nth(1)).toBeChecked();
  await expect(firstRow.nth(1)).toBeChecked();
  const timeOrigin = await page.evaluate(() => performance.timeOrigin);
  await header.nth(1).press("Enter");
  expect(await example.evaluate((element) => {
    const form = element as HTMLFormElement;
    const dispatched: Event[] = [];
    form.addEventListener("submit", (event) => dispatched.push(event), { once: true });
    form.requestSubmit();
    return dispatched[0]?.defaultPrevented;
  })).toBe(true);
  await expect(page).toHaveURL(/\/examples\/component$/);
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
  await page.locator('[data-docs-path="/api/props"]').click();
  await expect(example).toHaveCount(0);
  await page.locator('[data-docs-path="/examples/component"]').click();
  await expect(header.nth(0)).toBeChecked();
  await expect(firstRow.nth(0)).toBeChecked();
  expect(await page.evaluate(() => performance.timeOrigin)).toBe(timeOrigin);
});

test("built-in components use the exported COMINS mint skin without external UI dependencies", async ({ page }) => {
  await page.goto("/");

  await page.goto("/examples/component");
  const button = page.locator(".comins-table__component-button").first();
  const input = page.locator(".comins-table__component-input").first();
  const select = page.locator(".comins-table__component-select").first();
  const checkbox = page.locator(".comins-table__component-checkbox").first();
  const radio = page.locator(".comins-table__component-radio input").first();
  const progress = page.locator(".comins-table__component-progress > span").first();

  await expect(button).toHaveCSS("background-color", "rgb(209, 250, 229)");
  await expect(button).toHaveCSS("border-radius", "6px");
  await expect(input).toHaveCSS("border-radius", "0px");
  await expect(input).toHaveCSS("box-sizing", "border-box");
  await expect(select).toHaveCSS("border-radius", "0px");
  await expect(select).toHaveCSS("box-sizing", "border-box");
  await expect(checkbox).toHaveCSS("width", "20px");
  await expect(checkbox).toHaveCSS("background-position", "50% 50%");
  await expect(radio).toHaveCSS("width", "20px");
  await expect(progress).toHaveCSS("background-color", "rgb(16, 185, 129)");

  const inputWidth = await input.evaluate((element) => {
    const slot = element.closest(".comins-table__component-slot");

    return {
      component: element.getBoundingClientRect().width,
      slot: slot?.getBoundingClientRect().width ?? 0,
    };
  });
  const selectWidth = await select.evaluate((element) => {
    const slot = element.closest(".comins-table__component-slot");

    return {
      component: element.getBoundingClientRect().width,
      slot: slot?.getBoundingClientRect().width ?? 0,
    };
  });

  expect(inputWidth.component).toBeGreaterThanOrEqual(inputWidth.slot - 1);
  expect(selectWidth.component).toBeGreaterThanOrEqual(selectWidth.slot - 1);
});

test("input and select components fill their resized cell content box", async ({ page }) => {
  await page.goto("/");

  await page.goto("/examples/component");
  const inputExample = page.getByTestId("component-example-input");
  const selectExample = page.getByTestId("component-example-select");

  await expect(inputExample.locator("tbody .comins-table__component-input")).toHaveCount(0);
  await expect(selectExample.locator("tbody .comins-table__component-select")).toHaveCount(0);
  await inputExample.getByTestId("row-input-a").click();
  await selectExample.getByTestId("row-select-a").click();

  for (const example of [inputExample, selectExample]) {
    const control = example.locator("tbody .comins-table__component-input, tbody .comins-table__component-select").first();
    await expect(control).toBeVisible();
    const initial = await control.evaluate((element) => {
      const cell = element.closest<HTMLElement>(".comins-table__td");
      const cellStyle = cell ? window.getComputedStyle(cell) : null;
      const cellWidth =
        (cell?.getBoundingClientRect().width ?? 0) -
        Number.parseFloat(cellStyle?.paddingLeft ?? "0") -
        Number.parseFloat(cellStyle?.paddingRight ?? "0");

      return {
        cellWidth,
        controlWidth: element.getBoundingClientRect().width,
      };
    });

    expect(initial.controlWidth).toBeGreaterThanOrEqual(initial.cellWidth - 2);
  }

  const handle = inputExample.getByTestId("resize-input-component");
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + 120, handleBox!.y + handleBox!.height / 2);
  await page.mouse.up();

  const resized = await inputExample.locator("tbody .comins-table__component-input").first().evaluate((element) => {
    const cell = element.closest<HTMLElement>(".comins-table__td");
    const cellStyle = cell ? window.getComputedStyle(cell) : null;
    const cellWidth =
      (cell?.getBoundingClientRect().width ?? 0) -
      Number.parseFloat(cellStyle?.paddingLeft ?? "0") -
      Number.parseFloat(cellStyle?.paddingRight ?? "0");

    return {
      cellWidth,
      controlWidth: element.getBoundingClientRect().width,
    };
  });

  expect(resized.controlWidth).toBeGreaterThanOrEqual(resized.cellWidth - 2);
});

test("component column resize starts without a first-move width jump", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");
  await page.goto("/examples/component");

  const table = page.getByTestId("component-example-button");
  const header = table.getByTestId("header-button-component");
  const handle = table.getByTestId("resize-button-component");
  await handle.scrollIntoViewIfNeeded();
  const handleBox = await handle.boundingBox();
  const beforeBox = await header.boundingBox();
  expect(handleBox).not.toBeNull();
  expect(beforeBox).not.toBeNull();

  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x + handleBox!.width / 2 - 2, handleBox!.y + handleBox!.height / 2);
  const afterBox = await header.boundingBox();
  await page.mouse.up();

  expect(afterBox).not.toBeNull();
  expect(Math.abs(afterBox!.width - (beforeBox!.width - 2))).toBeLessThanOrEqual(8);
  expect(diagnostics).toEqual([]);
});

test("header label and header components use separate non-overlapping zones", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");
  await page.goto("/examples/component");

  const table = page.getByTestId("component-example-button");
  const header = table.getByTestId("header-button-component");
  const leftSlot = header.locator(".comins-table__header-slot[data-comins-header-slot='left']");
  await expect(header.locator(".comins-table__header-label")).toBeVisible();
  await expect(leftSlot).toBeVisible();
  await expect(leftSlot.locator(".comins-table__component-button")).toBeVisible();

  const assertHeaderZones = async () => {
    const metrics = await header.evaluate((element) => {
      const th = element.getBoundingClientRect();
      const leftSlot = element
        .querySelector<HTMLElement>(".comins-table__header-slot[data-comins-header-slot='left']")
        ?.getBoundingClientRect();
      const label = element.querySelector<HTMLElement>(".comins-table__header-label")?.getBoundingClientRect();
      const indicator = element.querySelector<HTMLElement>(".comins-sort-indicator")?.getBoundingClientRect();
      const rightSlot = element
        .querySelector<HTMLElement>(".comins-table__header-slot[data-comins-header-slot='right']")
        ?.getBoundingClientRect();

      return {
        indicatorLeft: indicator?.left ?? 0,
        indicatorRight: indicator?.right ?? 0,
        labelLeft: label?.left ?? 0,
        labelRight: label?.right ?? 0,
        leftSlotLeft: leftSlot?.left ?? 0,
        leftSlotRight: leftSlot?.right ?? 0,
        rightSlotLeft: rightSlot?.left ?? 0,
        rightSlotRight: rightSlot?.right ?? 0,
        thLeft: th.left,
        thRight: th.right,
      };
    });

    expect(metrics.leftSlotLeft).toBeGreaterThanOrEqual(metrics.thLeft - 1);
    expect(metrics.labelLeft).toBeGreaterThanOrEqual(metrics.thLeft - 1);
    expect(metrics.rightSlotRight).toBeLessThanOrEqual(metrics.thRight + 1);
    expect(metrics.leftSlotRight).toBeLessThanOrEqual(metrics.labelLeft + 1);
    expect(metrics.indicatorRight).toBeLessThanOrEqual(metrics.rightSlotLeft + 1);
  };

  await assertHeaderZones();

  await header.click();
  await expect(header).toHaveAttribute("data-sort-direction", "asc");
  const sortedMetrics = await header.evaluate((element) => {
    const label = element.querySelector<HTMLElement>(".comins-table__header-label")?.getBoundingClientRect();
    const indicator = element.querySelector<HTMLElement>(".comins-sort-indicator")?.getBoundingClientRect();

    return {
      gap: (indicator?.left ?? 0) - (label?.right ?? 0),
      indicatorWidth: indicator?.width ?? 0,
    };
  });

  expect(sortedMetrics.indicatorWidth).toBeGreaterThan(0);
  expect(sortedMetrics.gap).toBeGreaterThanOrEqual(9);
  expect(sortedMetrics.gap).toBeLessThanOrEqual(12);

  const handle = table.getByTestId("resize-button-component");
  const handleBox = await handle.boundingBox();
  expect(handleBox).not.toBeNull();
  await page.mouse.move(handleBox!.x + handleBox!.width / 2, handleBox!.y + handleBox!.height / 2);
  await page.mouse.down();
  await page.mouse.move(handleBox!.x - 120, handleBox!.y + handleBox!.height / 2);
  await page.mouse.up();
  await assertHeaderZones();

  expect(diagnostics).toEqual([]);
});

test("header right slot renders after the sort indicator", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");
  await page.goto("/examples/component");

  const menuExample = page.getByTestId("component-example-menu");
  const header = menuExample.getByTestId("header-menu-component");
  const rightSlot = header.locator(".comins-table__header-slot[data-comins-header-slot='right']");
  await expect(rightSlot.locator(".comins-table__component-menu-trigger")).toBeVisible();
  await header.click();
  await expect(header).toHaveAttribute("data-sort-direction", "asc");

  const metrics = await header.evaluate((element) => {
    const label = element.querySelector<HTMLElement>(".comins-table__header-label")?.getBoundingClientRect();
    const indicator = element.querySelector<HTMLElement>(".comins-sort-indicator")?.getBoundingClientRect();
    const rightSlot = element
      .querySelector<HTMLElement>(".comins-table__header-slot[data-comins-header-slot='right']")
      ?.getBoundingClientRect();

    return {
      indicatorLeft: indicator?.left ?? 0,
      indicatorRight: indicator?.right ?? 0,
      labelRight: label?.right ?? 0,
      rightSlotLeft: rightSlot?.left ?? 0,
    };
  });

  expect(metrics.indicatorLeft - metrics.labelRight).toBeGreaterThanOrEqual(9);
  expect(metrics.indicatorLeft - metrics.labelRight).toBeLessThanOrEqual(12);
  expect(metrics.indicatorRight).toBeLessThanOrEqual(metrics.rightSlotLeft + 1);
  expect(diagnostics).toEqual([]);
});

test("unsorted headers do not reserve sort indicator space and stay centered", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");
  await page.goto("/examples/component");

  const header = page.getByTestId("component-example-renderer").getByTestId("header-renderer-component");
  await expect(header).not.toHaveAttribute("data-sort-direction", /asc|desc/);

  const unsorted = await header.evaluate((element) => {
    const label = element.querySelector<HTMLElement>(".comins-table__header-label")?.getBoundingClientRect();
    const content = element.querySelector<HTMLElement>(".comins-table__header-content")?.getBoundingClientRect();
    const indicator = element.querySelector<HTMLElement>(".comins-sort-indicator")?.getBoundingClientRect();
    const indicatorStyle = window.getComputedStyle(element.querySelector<HTMLElement>(".comins-sort-indicator")!);

    return {
      contentCenter: ((content?.left ?? 0) + (content?.right ?? 0)) / 2,
      indicatorDisplay: indicatorStyle.display,
      indicatorWidth: indicator?.width ?? 0,
      labelCenter: ((label?.left ?? 0) + (label?.right ?? 0)) / 2,
    };
  });

  expect(unsorted.indicatorDisplay).toBe("none");
  expect(unsorted.indicatorWidth).toBe(0);
  expect(Math.abs(unsorted.labelCenter - unsorted.contentCenter)).toBeLessThanOrEqual(8);

  await header.click();
  await expect(header).toHaveAttribute("data-sort-direction", "asc");
  const sorted = await header.evaluate((element) => {
    const label = element.querySelector<HTMLElement>(".comins-table__header-label")?.getBoundingClientRect();
    const indicator = element.querySelector<HTMLElement>(".comins-sort-indicator")?.getBoundingClientRect();
    const indicatorStyle = window.getComputedStyle(element.querySelector<HTMLElement>(".comins-sort-indicator")!);

    return {
      gap: (indicator?.left ?? 0) - (label?.right ?? 0),
      indicatorDisplay: indicatorStyle.display,
      indicatorWidth: indicator?.width ?? 0,
    };
  });

  expect(sorted.indicatorDisplay).not.toBe("none");
  expect(sorted.indicatorWidth).toBeGreaterThan(0);
  expect(sorted.gap).toBeGreaterThanOrEqual(9);
  expect(sorted.gap).toBeLessThanOrEqual(12);
  expect(diagnostics).toEqual([]);
});

test("default built-in components are visually centered in their cell", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");
  await page.goto("/examples/component");

  const componentChecks = [
    { control: ".comins-table__component-button", table: "button" },
    { control: ".comins-table__component-checkbox", table: "checkbox" },
    { control: ".comins-table__component-radio", table: "radio" },
    { control: ".comins-table__component-toggle", table: "toggle" },
    { control: ".comins-table__component-progress", table: "progress" },
  ];

  for (const check of componentChecks) {
    const control = page.getByTestId(`component-example-${check.table}`).locator(`tbody ${check.control}`).first();
    await expect(control).toBeVisible();
    const metrics = await control.evaluate((element) => {
      const cell = element.closest<HTMLElement>(".comins-table__td");
      const cellRect = cell?.getBoundingClientRect();
      const style = cell ? window.getComputedStyle(cell) : null;
      const controlRect = element.getBoundingClientRect();
      const contentLeft = (cellRect?.left ?? 0) + Number.parseFloat(style?.paddingLeft ?? "0");
      const contentRight = (cellRect?.right ?? 0) - Number.parseFloat(style?.paddingRight ?? "0");

      return {
        cellCenter: (contentLeft + contentRight) / 2,
        controlCenter: controlRect.left + controlRect.width / 2,
      };
    });

    expect(Math.abs(metrics.controlCenter - metrics.cellCenter)).toBeLessThanOrEqual(2);
  }

  expect(diagnostics).toEqual([]);
});

test("playground exposes a dedicated Phase 1 component example page", async ({ page }) => {
  await page.goto("/");

  await page.goto("/examples/component");
  await expect(page.getByTestId("feature-option-container").first()).toContainText("name");
  await expect(page.getByTestId("feature-option-description").first()).toContainText("cell.components");
  await expect(page.getByTestId("feature-option-description").first()).toContainText("header.components");
  await expect(page.getByText("Header와 Cell에서 클릭 이벤트를 받는 버튼 컴포넌트 예제입니다.")).toHaveCount(0);

  const componentTypes = [
    "button",
    "input",
    "checkbox",
    "radio",
    "select",
    "toggle",
    "progress",
    "menu",
    "virtual-list",
    "virtual-list-more",
    "virtual-list-search",
    "renderer",
  ];

  for (const componentType of componentTypes) {
    await expect(page.getByTestId(`component-section-${componentType}`)).toBeVisible();
    const table = page.getByTestId(`component-example-${componentType}`);
    await expect(table).toBeVisible();
    const box = await table.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(500);
  }

  await expect(page.getByTestId("component-example-button").locator(".comins-table__component-button").first()).toBeAttached();
  await expect(page.getByTestId("component-example-input").locator(".comins-table__component-input").first()).toBeAttached();
  await expect(page.getByTestId("component-example-checkbox").locator(".comins-table__component-checkbox").first()).toBeAttached();
  await expect(page.getByTestId("component-example-radio").locator(".comins-table__component-radio").first()).toBeAttached();
  await expect(page.getByTestId("component-example-select").locator(".comins-table__component-select").first()).toBeAttached();
  await expect(page.getByTestId("component-example-toggle").locator(".comins-table__component-toggle").first()).toBeAttached();
  await expect(page.getByTestId("component-example-progress").locator(".comins-table__component-progress").first()).toBeAttached();
  await expect(page.getByTestId("component-example-menu").locator(".comins-table__component-menu-trigger").first()).toBeAttached();
  await expect(page.getByTestId("component-example-virtual-list").locator(".comins-table__component-virtual-list").first()).toBeAttached();
  await expect(page.getByTestId("component-example-virtual-list-more").locator(".comins-table__component-virtual-list-more").first()).toBeAttached();
  await expect(page.getByTestId("component-example-virtual-list-search").locator(".comins-table__component-virtual-list").first()).toBeAttached();
  await expect(page.getByTestId("component-example-virtual-list-search").locator(".comins-table__component-virtual-list-search")).toHaveCount(0);
  await expect(page.getByTestId("component-example-renderer")).toContainText("사용자 renderer");
});

test("component examples isolate events and commit input or select changes intentionally", async ({ page }) => {
  await page.goto("/");

  await page.goto("/examples/component");

  const buttonExample = page.getByTestId("component-example-button");
  await buttonExample.locator("tbody .comins-table__component-button").first().click();
  await expect(page.getByTestId("component-event-alert")).toContainText("Cell Button");
  await expect(page.getByTestId("row-button-a")).not.toHaveAttribute("data-selected-row", "true");
  await buttonExample.locator("thead .comins-table__component-button").first().click();
  await expect(page.getByTestId("component-event-alert")).toContainText("Header Button");

  const inputExample = page.getByTestId("component-example-input");
  await expect(inputExample.getByRole("columnheader", { name: "컴포넌트 이름" })).toHaveCount(0);
  await expect(inputExample.locator("tbody .comins-table__component-input")).toHaveCount(0);
  await expect(inputExample.getByTestId("cell-input-a-input-component")).toContainText("Data 1");
  await inputExample.getByTestId("row-input-a").click();
  const cellInput = inputExample.locator("tbody .comins-table__component-input").first();
  await expect(cellInput).toBeVisible();
  await expect(inputExample.getByTestId("cell-input-b-input-component")).toContainText("Data 2");
  await cellInput.fill("Data Draft");
  await expect(page.getByTestId("component-event-alert")).not.toContainText("Data Draft");
  await cellInput.press("Enter");
  await expect(page.getByTestId("component-event-alert")).toContainText("Cell Input");
  await expect(page.getByTestId("component-event-alert")).toContainText("Data Draft");

  const checkboxExample = page.getByTestId("component-example-checkbox");
  const checkbox = checkboxExample.locator("tbody .comins-table__component-checkbox").first();
  const checkboxBefore = await checkbox.isChecked();
  await checkbox.click();
  await expect(checkbox).toBeChecked({ checked: !checkboxBefore });
  await expect(page.getByTestId("row-checkbox-a")).not.toHaveAttribute("data-selected-row", "true");

  const toggleExample = page.getByTestId("component-example-toggle");
  const toggle = toggleExample.locator("tbody .comins-table__component-toggle").first();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveText("OFF");

  const radioExample = page.getByTestId("component-example-radio");
  await radioExample.locator("tbody .comins-table__component-radio input").nth(1).click();
  await expect(page.getByTestId("row-radio-a")).not.toHaveAttribute("data-selected-row", "true");

  const selectExample = page.getByTestId("component-example-select");
  await expect(selectExample.locator("tbody .comins-table__component-select")).toHaveCount(0);
  await expect(selectExample.getByTestId("cell-select-a-select-component")).toContainText("Owner");
  await selectExample.getByTestId("row-select-a").click();
  const select = selectExample.locator("tbody .comins-table__component-select").first();
  await expect(select).toBeVisible();
  await select.selectOption("Viewer");
  await expect(page.getByTestId("component-event-alert")).toContainText("Cell Select");
  await expect(page.getByTestId("component-event-alert")).toContainText("Viewer");
  await expect(page.getByTestId("row-select-a")).toHaveAttribute("data-selected-row", "true");
});

test("input and select body controls appear only for one selected row", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");
  await page.goto("/examples/component");

  const inputExample = page.getByTestId("component-example-input");
  const selectExample = page.getByTestId("component-example-select");

  await expect(inputExample.locator("tbody .comins-table__component-input")).toHaveCount(0);
  await expect(selectExample.locator("tbody .comins-table__component-select")).toHaveCount(0);

  await inputExample.getByTestId("row-input-a").click();
  await expect(inputExample.locator("tbody .comins-table__component-input")).toHaveCount(1);
  await expect(inputExample.getByTestId("cell-input-a-input-component").locator("input")).toBeVisible();
  await expect(inputExample.getByTestId("cell-input-b-input-component").locator("input")).toHaveCount(0);
  await expect(inputExample.getByTestId("cell-input-b-input-component")).toContainText("Data 2");

  await inputExample.getByTestId("row-input-b").click({ modifiers: ["ControlOrMeta"] });
  await expect(inputExample.locator("tbody .comins-table__component-input")).toHaveCount(0);
  await expect(inputExample.getByTestId("cell-input-a-input-component")).toContainText("Data 1");
  await expect(inputExample.getByTestId("cell-input-b-input-component")).toContainText("Data 2");

  await selectExample.getByTestId("row-select-a").click();
  await expect(selectExample.locator("tbody .comins-table__component-select")).toHaveCount(1);
  await expect(selectExample.getByTestId("cell-select-a-select-component").locator("select")).toBeVisible();
  await expect(selectExample.getByTestId("cell-select-b-select-component").locator("select")).toHaveCount(0);
  await expect(selectExample.getByTestId("cell-select-b-select-component")).toContainText("Editor");

  await selectExample.getByTestId("row-select-b").click({ modifiers: ["ControlOrMeta"] });
  await expect(selectExample.locator("tbody .comins-table__component-select")).toHaveCount(0);
  await expect(selectExample.getByTestId("cell-select-a-select-component")).toContainText("Owner");
  await expect(selectExample.getByTestId("cell-select-b-select-component")).toContainText("Editor");
  expect(diagnostics).toEqual([]);
});

test("virtual-list component scrolls lower items and exposes more/search examples", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);
  await page.goto("/");

  await page.goto("/examples/component");
  const table = page.getByTestId("component-example-virtual-list");
  const dataTable = table.locator(".comins-table").first();
  const firstList = page.getByTestId("virtual-list-virtual-list-a-virtual-list-component");

  await expect(firstList).toBeVisible();
  await expect(firstList.locator("[data-comins-virtual-list-item='true']")).toHaveCount(5);
  await expect(firstList).toContainText("검색-5");
  await expect(firstList).not.toContainText("검색-6");
  await expect(page.getByTestId("virtual-list-overflow-virtual-list-a-virtual-list-component")).toContainText("...");

  const firstPreviewItem = firstList.locator("[data-comins-virtual-list-item='true']").first();
  const secondPreviewItem = page
    .getByTestId("virtual-list-virtual-list-b-virtual-list-component")
    .locator("[data-comins-virtual-list-item='true']")
    .first();

  await firstPreviewItem.click();
  await expect(page.getByTestId("row-virtual-list-a")).toHaveAttribute("data-selected-row", "true");
  await expect(firstPreviewItem).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("component-event-log")).toContainText("Virtual List 클릭:검색-1");

  await secondPreviewItem.click({ modifiers: ["ControlOrMeta"] });
  await expect(page.getByTestId("row-virtual-list-a")).toHaveAttribute("data-selected-row", "true");
  await expect(page.getByTestId("row-virtual-list-b")).toHaveAttribute("data-selected-row", "true");

  const heights = await dataTable.evaluate((element) => {
    const style = window.getComputedStyle(element);
    return {
      cell: style.getPropertyValue("--comins-table-cell-height").trim(),
      header: style.getPropertyValue("--comins-table-header-height").trim(),
      row: style.getPropertyValue("--comins-table-row-height").trim(),
    };
  });

  expect(heights).toEqual({ cell: "36px", header: "36px", row: "36px" });

  const moreList = page.getByTestId("virtual-list-virtual-list-more-a-virtual-list-more-component");
  const moreButton = page.getByTestId("virtual-list-overflow-virtual-list-more-a-virtual-list-more-component");
  await expect(moreButton).toBeVisible();
  await expect.poll(() => moreButton.evaluate((element) => element.tagName)).toBe("BUTTON");
  await expect(moreButton).toHaveAttribute("aria-expanded", "false");
  await moreButton.focus();
  await expect(moreButton).toBeFocused();
  await moreButton.press("Enter");
  await expect(moreList).toHaveAttribute("data-comins-virtual-list-expanded", "true");
  await expect(moreButton).toHaveAttribute("aria-expanded", "true");
  await expect(moreButton).toBeFocused();
  await expect(page.getByTestId("row-virtual-list-more-a")).toHaveAttribute("data-selected-row", "true");
  await expect(page.getByTestId("row-virtual-list-more-b")).not.toHaveAttribute("data-selected-row", "true");
  const expandedItemCount = await moreList.locator("[data-comins-virtual-list-item='true']").count();
  expect(expandedItemCount).toBeGreaterThan(0);
  expect(expandedItemCount).toBeLessThan(30);
  await moreList.locator(".comins-table__component-virtual-list-items").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect(moreList.getByText("검색-10000")).toBeVisible();

  await page
    .getByTestId("virtual-list-virtual-list-more-b-virtual-list-more-component")
    .locator("[data-comins-virtual-list-item='true']")
    .first()
    .click({ modifiers: ["ControlOrMeta"] });
  await expect(page.getByTestId("row-virtual-list-more-a")).toHaveAttribute("data-selected-row", "true");
  await expect(page.getByTestId("row-virtual-list-more-b")).toHaveAttribute("data-selected-row", "true");
  await moreButton.click();
  await expect(page.getByTestId("row-virtual-list-more-a")).toHaveAttribute("data-selected-row", "true");
  await expect(page.getByTestId("row-virtual-list-more-b")).not.toHaveAttribute("data-selected-row", "true");
  await expect(moreList).toHaveAttribute("data-comins-virtual-list-expanded", "true");

  await expect(page.getByTestId("virtual-list-overflow-virtual-list-search-a-virtual-list-search-component")).toContainText("...");
  await expect(page.getByTestId("virtual-list-search-virtual-list-search-a-virtual-list-search-component")).toHaveCount(0);
  await expect(page.getByTestId("row-virtual-list-search-a")).not.toHaveAttribute("data-selected-row", "true");
  const searchList = page.getByTestId("virtual-list-virtual-list-search-a-virtual-list-search-component");
  await searchList.locator(".comins-table__component-virtual-list-items").evaluate((element) => {
    element.scrollTop = element.scrollHeight;
    element.dispatchEvent(new Event("scroll", { bubbles: true }));
  });
  await expect(searchList).not.toContainText("검색-10000");
  await expect(searchList.locator("[data-comins-virtual-list-item='true']")).toHaveCount(5);

  const searchPreviewItem = searchList.locator("[data-comins-virtual-list-item='true']").first();
  await searchPreviewItem.click();
  await expect(page.getByTestId("row-virtual-list-search-a")).toHaveAttribute("data-selected-row", "true");
  await expect(searchPreviewItem).toHaveAttribute("aria-selected", "true");
  const search = page.getByTestId("virtual-list-search-virtual-list-search-a-virtual-list-search-component");
  await expect(search).toBeEnabled();
  await search.fill("검색-9999");
  await expect(searchList).toContainText("검색-9999");
  await expect(searchList.locator("[data-comins-virtual-list-item='true']")).toHaveCount(1);

  const filteredSearchItem = searchList.locator("[data-comins-virtual-list-item='true']").first();
  await filteredSearchItem.focus();
  await filteredSearchItem.press("Enter");
  await expect(page.getByTestId("row-virtual-list-search-a")).toHaveAttribute("data-selected-row", "true");
  await expect(searchList.locator("[aria-selected='true']")).toContainText("검색-9999");
  await expect(page.getByTestId("component-event-log")).toContainText("Virtual List 클릭:검색-9999");

  await page
    .getByTestId("virtual-list-virtual-list-search-b-virtual-list-search-component")
    .locator("[data-comins-virtual-list-item='true']")
    .first()
    .click({ modifiers: ["ControlOrMeta"] });
  await expect(page.getByTestId("row-virtual-list-search-a")).toHaveAttribute("data-selected-row", "true");
  await expect(page.getByTestId("row-virtual-list-search-b")).toHaveAttribute("data-selected-row", "true");
  await expect(page.getByTestId("virtual-list-search-virtual-list-search-a-virtual-list-search-component")).toHaveCount(0);
  await expect(searchList.locator("[data-comins-virtual-list-item='true']")).toHaveCount(5);
  await expect(page.getByTestId("virtual-list-overflow-virtual-list-search-a-virtual-list-search-component")).toContainText("...");
  expect(diagnostics).toEqual([]);
});

test("component virtual-list keeps ten thousand item DOM bounded @perf", async ({ page }) => {
  const diagnostics = collectBrowserDiagnostics(page);

  await page.goto("/");
  await page.goto("/examples/component");
  await expect(page.getByTestId("component-example-virtual-list")).toBeVisible();

  const totalVirtualItems = await page.locator("[data-comins-virtual-list-item='true']").count();
  const nodeCount = await page.evaluate(() => document.querySelectorAll("*").length);
  const t0 = performance.now();

  await page.getByTestId("component-example-checkbox").locator("tbody .comins-table__component-checkbox").first().click();
  await expect(page.getByTestId("component-event-alert")).toContainText("Cell Checkbox");

  const checkboxMs = performance.now() - t0;

  expect(totalVirtualItems).toBeLessThan(500);
  expect(nodeCount).toBeLessThan(23_287);
  expect(checkboxMs).toBeLessThan(282);
  expect(diagnostics).toEqual([]);
});

test("virtual-list example survives playground destroy and recreate lifecycle", async ({ page }) => {
  await page.goto("/");

  await page.getByRole("link", { exact: true, name: "Components" }).click();
  await expect(page.getByTestId("virtual-list-virtual-list-a-virtual-list-component")).toBeVisible();
  await page.getByRole("link", { exact: true, name: "Getting Started" }).click();
  await expect(page.getByTestId("component-example-virtual-list")).toHaveCount(0);
  await page.getByRole("link", { exact: true, name: "Components" }).click();
  await expect(page.getByTestId("virtual-list-virtual-list-a-virtual-list-component")).toBeVisible();

  const lifecycle = await page.evaluate(() => window.__cominsTableLifecycle);

  expect(lifecycle?.activeMountCount).toBe(1);
  expect(lifecycle?.mountCount ?? 0).toBeGreaterThanOrEqual(3);
  expect(lifecycle?.unmountCount ?? 0).toBeGreaterThanOrEqual(2);
});

test("header menu component opens a popover below the menu button without sorting", async ({ page }) => {
  await page.goto("/");

  await page.goto("/examples/component");
  const menuExample = page.getByTestId("component-example-menu");
  const header = page.getByTestId("header-menu-component");
  const trigger = menuExample.locator(".comins-table__component-menu-trigger").first();

  await expect(header).not.toHaveAttribute("data-sort-direction", /asc|desc/);
  await trigger.scrollIntoViewIfNeeded();
  const triggerBox = await trigger.boundingBox();
  await trigger.click();
  const menu = page.getByRole("menu", { name: "Header menu" });
  await expect(menu).toBeVisible();
  await expect(menu).toHaveCSS("position", "fixed");
  const menuBox = await menu.boundingBox();
  expect(menuBox?.y ?? 0).toBeGreaterThan((triggerBox?.y ?? 0) + (triggerBox?.height ?? 0) - 2);
  await expect(header).not.toHaveAttribute("data-sort-direction", /asc|desc/);

  await page.getByRole("menuitem", { name: "상태 확인" }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId("component-event-log")).toContainText("Header Menu 선택:status-check");

  await trigger.click();
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(page.getByTestId("component-event-log")).toContainText("Header Menu open:false");
});

test("large virtual radio groups are owned by their mounted sample form", async ({ page }) => {
  await page.goto("/performance/virtualization");
  const section = page.locator('[data-feature-option="component-large-virtualization"]');
  const radios = section.getByRole("radio");
  await expect(radios.first()).toBeAttached();
  const grouping = await radios.evaluateAll((elements) => {
    const inputs = elements as HTMLInputElement[];
    const form = inputs[0]?.form;
    return {
      sharedForm: Boolean(form) && inputs.every((input) => input.form === form),
      groupCount: new Set(inputs.map((input) => input.name)).size,
    };
  });
  expect(grouping.sharedForm).toBe(true);
  expect(grouping.groupCount).toBeGreaterThan(1);

  const groups = section.getByRole("radiogroup");
  const first = groups.nth(0).getByRole("radio");
  const second = groups.nth(1).getByRole("radio");
  const secondBefore = await second.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).checked));
  await first.nth(0).check();
  await first.nth(0).press("ArrowRight");
  await expect(first.nth(1)).toBeChecked();
  expect(await second.evaluateAll((inputs) => inputs.map((input) => (input as HTMLInputElement).checked))).toEqual(secondBefore);

  const submissionPrevented = await section.locator("form").evaluate((form) => {
    const event = new Event("submit", { bubbles: true, cancelable: true });
    form.dispatchEvent(event);
    return event.defaultPrevented;
  });
  expect(submissionPrevented).toBe(true);
});
