import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear();
      sessionStorage.setItem("e2e-init", "1");
    }
  });
  await page.goto("/#criaturas");
  await expect(page.getByRole("heading", { name: "Criaturas" })).toBeVisible();
});

const json = async (page: import("@playwright/test").Page): Promise<Record<string, unknown>> =>
  JSON.parse((await page.locator("#cr-json").textContent()) ?? "{}") as Record<string, unknown>;

test("tipo e semente mudam o creature.json, que é baixado e lembrado", async ({ page }) => {
  await expect(page.locator("#cr-kinds button")).toHaveCount(6);
  expect(await json(page)).toEqual({ format: "palito.creature/1", kind: "slime", seed: 1 });

  await page.locator("#cr-kinds").getByRole("button", { name: "Monstro" }).click();
  await expect(page.locator('[data-kind="monster"]')).toBeFocused();
  await page.getByLabel("Semente da criatura").fill("7");
  await page.getByLabel("Semente da criatura").press("Enter");
  expect(await json(page)).toEqual({ format: "palito.creature/1", kind: "monster", seed: 7 });

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar creature.json" }).click();
  expect((await download).suggestedFilename()).toBe("monster_7.creature.json");

  await page.getByRole("button", { name: "Sortear criaturas" }).click();
  const seed = (await json(page)).seed;
  expect(seed).not.toBe(7);
  await page.reload();
  expect(await json(page)).toMatchObject({ kind: "monster", seed });
});

test("anima, pausa, mostra o corpo e acompanha o visual em pixel art", async ({ page }) => {
  const view = page.locator("#cr-view");
  await view.scrollIntoViewIfNeeded();
  await expect(view).toHaveAttribute("data-frame", /^idle [1-9]/);
  await page.locator("#cr-acts").getByRole("button", { name: "Andar" }).click();
  await expect(view).toHaveAttribute("data-frame", /^walk [1-9]/);
  await page.getByRole("button", { name: "Congelar" }).click();
  await expect(view).toHaveAttribute("data-frame", "walk 6");

  await page.getByLabel("Mostrar corpo").check();
  await expect(page.locator("#cr-view .prop-solid rect")).toBeVisible();

  await page.locator("#cr-looks").getByRole("button", { name: "Pixel art, 4 tons" }).click();
  const canvas = page.locator("#cr-view canvas");
  await expect(canvas).toBeVisible();
  const colors = await canvas.evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });
  expect(colors).toBeGreaterThan(2);
  expect(colors).toBeLessThanOrEqual(5); // 4 tons e o vazio
  // a prévia cabe na tela
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(fits).toBe(true);
});
