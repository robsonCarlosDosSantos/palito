import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear();
      sessionStorage.setItem("e2e-init", "1");
    }
  });
  await page.goto("/#objetos");
  await expect(page.getByRole("heading", { name: "Objetos" })).toBeVisible();
});

const json = async (page: import("@playwright/test").Page): Promise<Record<string, unknown>> =>
  JSON.parse((await page.locator("#p-json").textContent()) ?? "{}") as Record<string, unknown>;

test("tipo, semente e luz mudam o prop.json, que é baixado e lembrado", async ({ page }) => {
  await expect(page.locator("#p-kinds button")).toHaveCount(21);
  expect(await json(page)).toEqual({ format: "palito.prop/1", kind: "crate", seed: 1 });
  const lit = page.getByLabel("Luz acesa");
  await expect(lit).toBeDisabled(); // caixote não tem luz

  await page.locator("#p-kinds").getByRole("button", { name: "Poste" }).click();
  await expect(page.locator('[data-kind="lamp"]')).toBeFocused();
  await lit.check();
  await page.getByLabel("Semente do objeto").fill("7");
  await page.getByLabel("Semente do objeto").press("Enter");
  expect(await json(page)).toEqual({ format: "palito.prop/1", kind: "lamp", seed: 7, lit: true });

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar prop.json" }).click();
  expect((await download).suggestedFilename()).toBe("lamp_7.prop.json");

  await page.getByRole("button", { name: "Sortear objetos" }).click();
  const seed = (await json(page)).seed;
  expect(seed).not.toBe(7);
  await page.reload();
  expect(await json(page)).toMatchObject({ kind: "lamp", seed, lit: true });
});

test("mostra a colisão só nos sólidos e acompanha o visual em pixel art", async ({ page }) => {
  await expect(page.locator("#p-view > svg")).toHaveCount(1);
  await page.getByLabel("Mostrar colisão").check();
  await expect(page.locator(".prop-solid rect")).toBeVisible();
  await page.locator("#p-kinds").getByRole("button", { name: "Árvore" }).click();
  await expect(page.locator(".prop-solid")).toHaveCount(0);
  await expect(page.locator("#p-tip")).toContainText("Enfeite");

  await page.locator("#p-looks").getByRole("button", { name: "Pixel art, 4 tons" }).click();
  const canvas = page.locator("#p-view canvas");
  await expect(canvas).toBeVisible();
  const colors = await canvas.evaluate((c: HTMLCanvasElement) => {
    const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
    return new Set(new Uint32Array(data.buffer)).size;
  });
  expect(colors).toBeLessThanOrEqual(5); // 4 tons e o vazio
  // a prévia cabe na tela
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  expect(fits).toBe(true);
});
