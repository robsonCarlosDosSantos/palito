import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear();
      sessionStorage.setItem("e2e-init", "1");
    }
  });
  await page.goto("/#cenarios");
  await expect(page.getByRole("heading", { name: "Cenários" })).toBeVisible();
});

const json = async (page: import("@playwright/test").Page): Promise<Record<string, unknown>> =>
  JSON.parse((await page.locator("#s-json").textContent()) ?? "{}") as Record<string, unknown>;

/** 0xAARRGGBB na ordem em que o canvas guarda os bytes. */
const abgr = (c: number): number =>
  ((c & 0xff00ff00) | ((c & 0xff) << 16) | ((c >>> 16) & 0xff)) >>> 0;

test("mostra as camadas com o personagem e move a câmera", async ({ page }) => {
  const layers = page.locator(".scene-layer");
  await expect(layers).toHaveCount(5);
  await expect(layers.first()).toHaveCSS("background-image", /^url\("blob:/);
  await expect(page.locator("#s-actor svg")).toBeVisible();
  const near = layers.last();
  const before = await near.evaluate((n) => n.style.backgroundPositionX);
  await expect.poll(() => near.evaluate((n) => n.style.backgroundPositionX)).not.toBe(before);
  // parar a câmera congela as camadas
  await page.getByRole("button", { name: "Parar câmera" }).click();
  const stopped = await near.evaluate((n) => n.style.backgroundPositionX);
  await page.waitForTimeout(200);
  expect(await near.evaluate((n) => n.style.backgroundPositionX)).toBe(stopped);
});

test("hora, semente e nome mudam o stage.json, que é baixado e lembrado", async ({ page }) => {
  expect(await json(page)).toEqual({
    format: "palito.stage/1",
    theme: "city",
    time: "day",
    seed: 42,
  });
  const sky = await page.locator(".scene-layer").first().getAttribute("style");

  await page.getByRole("button", { name: "Noite" }).click();
  await expect(page.getByRole("button", { name: "Noite" })).toHaveAttribute("aria-pressed", "true");
  expect(await page.locator(".scene-layer").first().getAttribute("style")).not.toBe(sky);

  await page.getByRole("button", { name: "Sortear semente" }).click();
  const seed = (await json(page)).seed as number;
  expect(seed).not.toBe(42);
  await page.getByLabel("Semente", { exact: true }).fill("7");
  await page.getByLabel("Semente", { exact: true }).press("Enter");
  await page.getByLabel("Nome", { exact: true }).fill("Centro à noite");

  expect(await json(page)).toEqual({
    format: "palito.stage/1",
    name: "Centro à noite",
    theme: "city",
    time: "night",
    seed: 7,
  });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar stage.json" }).click();
  expect((await download).suggestedFilename()).toBe("centro_a_noite.stage.json");

  await page.reload();
  expect(await json(page)).toMatchObject({ time: "night", seed: 7, name: "Centro à noite" });
});

test("pixel art: a cena inteira usa a mesma paleta, também no criador", async ({ page }) => {
  const before = await json(page);
  const looks = page.locator("#s-looks");
  await looks.getByRole("button", { name: "Pixel art, 4 tons" }).click();
  await expect(page.locator(".scene-layer").first()).toBeHidden();
  const pixels = page.locator("#s-pixels");
  await expect(pixels).toBeVisible();
  const read = () =>
    pixels.evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
      return {
        height: c.height,
        colors: [...new Set(new Uint32Array(data.buffer))].map((v) => v >>> 0).sort(),
        image: c.toDataURL(),
      };
    });
  // os 4 tons, opacos (ABGR): céu, prédios, calçada e personagem
  await expect
    .poll(async () => (await read()).colors)
    .toEqual([0xff16261c, 0xff3d6b4a, 0xff8fb56a, 0xffdcebb4].map(abgr).sort());
  const first = await read();
  expect(first.height).toBe(360);
  await expect.poll(async () => (await read()).image).not.toBe(first.image);

  await expect(
    page.locator("#looks").getByRole("button", { name: "Pixel art, 4 tons" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(await json(page)).toEqual(before);

  await looks.getByRole("button", { name: "Vetor" }).click();
  await expect(page.locator(".scene-layer").first()).toBeVisible();
  await expect(pixels).toBeHidden();
});
