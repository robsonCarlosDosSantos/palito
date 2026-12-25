import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixture = (name: string): unknown =>
  JSON.parse(
    readFileSync(
      new URL(`../../../tests/fixtures/characters/${name}.json`, import.meta.url),
      "utf8",
    ),
  );

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("e2e-init")) {
      localStorage.clear();
      sessionStorage.setItem("e2e-init", "1");
    }
  });
  await page.goto("/");
  await expect(page.locator("#stage ellipse").first()).toBeVisible();
});

test("abre com o personagem animado", async ({ page }) => {
  const first = await page.locator("#stage").innerHTML();
  await page.waitForTimeout(250);
  expect(await page.locator("#stage").innerHTML()).not.toBe(first);
  await expect(page.getByRole("button", { name: "Andando" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("criar, trocar peça e exportar o JSON", async ({ page }) => {
  // começa de um exemplo do elenco
  await page.locator(".who .pick", { hasText: "Kai" }).click();
  // troca o chapéu: gorro → cartola
  await page.getByRole("tab", { name: "Chapéu" }).click();
  await page.locator(".opt", { hasText: "Cartola" }).click();
  await expect(page.locator(".opt", { hasText: "Cartola" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // muda a cor e o nome
  await page.getByRole("button", { name: "Cor #e8443a" }).click();
  await page.getByLabel("Nome do personagem").fill("Kai de cartola");
  await page.getByLabel("Nome do personagem").press("Enter");
  await page.getByLabel("Nome do personagem").blur();

  await page.getByRole("button", { name: "Copiar character.json" }).click();
  const json = JSON.parse(await page.locator("#out").inputValue());
  const expected = fixture("kai") as { parts: Record<string, unknown> };
  expect(json).toEqual({
    ...expected,
    name: "Kai de cartola",
    parts: { ...expected.parts, hat: { id: "top_hat", color: "#e8443a" } },
  });

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar character.json" }).click();
  expect((await download).suggestedFilename()).toBe("kai_de_cartola.json");
});

test("tipo de personagem: elenco pronto e montagem livre", async ({ page }) => {
  await page.locator(".who .pick", { hasText: "Robô" }).click();
  await page.getByRole("tab", { name: "Tipo" }).click();
  await expect(page.locator(".opt", { hasText: "Robô" })).toHaveAttribute("aria-pressed", "true");
  await page.locator(".opt", { hasText: "Gato" }).click();
  await page.getByRole("tab", { name: "Pele" }).click();
  await page.getByRole("button", { name: "Cor #ff9f4a" }).click(); // tom do conjunto dos gatos
  await page.getByRole("button", { name: "Copiar character.json" }).click();
  const json = JSON.parse(await page.locator("#out").inputValue());
  expect(json.skin).toBe("#ff9f4a");
  expect(json.parts.species.id).toBe("cat");
  await page.getByRole("tab", { name: "Tipo" }).click();
  await page.locator(".opt", { hasText: "Nenhum" }).click();
  await page.getByRole("button", { name: "Copiar character.json" }).click();
  expect(JSON.parse(await page.locator("#out").inputValue()).parts).not.toHaveProperty("species");
});

test("tipo de corpo: trocar e exportar", async ({ page }) => {
  await page.getByRole("tab", { name: "Corpo" }).click();
  await page.locator(".opt", { hasText: "Robusto" }).click();
  await expect(page.locator(".opt", { hasText: "Robusto" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.locator(".opt", { hasText: "Criança" }).click();
  await page.getByRole("button", { name: "Copiar character.json" }).click();
  expect(JSON.parse(await page.locator("#out").inputValue()).body).toBe("child");
});

test("conjunto de cores: pinta de uma vez e desfaz", async ({ page }) => {
  const json = async (): Promise<{ skin: string; parts: { shoes: { color: string } } }> => {
    await page.getByRole("button", { name: "Copiar character.json" }).click();
    return JSON.parse(await page.locator("#out").inputValue());
  };
  const before = await json();
  await page.getByRole("tab", { name: "Cores" }).click();
  const team = page.locator(".opt", { hasText: "Time azul" });
  await team.click();
  await expect(team).toHaveAttribute("aria-pressed", "true");
  const after = await json();
  expect(after.parts.shoes.color).toBe("#1d1d22");
  expect(after.skin).toBe(before.skin);
  await page.getByRole("button", { name: "Desfazer" }).click();
  expect(await json()).toEqual(before);
});

test("item na mão: escolher, golpear e tirar", async ({ page }) => {
  await page.getByRole("tab", { name: "Na mão" }).click();
  await page.locator(".opt", { hasText: "Espada" }).click();
  await page.getByRole("button", { name: "Golpeando" }).click();
  await expect(page.getByRole("button", { name: "Golpeando" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Copiar character.json" }).click();
  const json = JSON.parse(await page.locator("#out").inputValue());
  expect(json.parts.item).toEqual({ id: "sword", color: "#3f6fa8" });
  await page.locator(".opt", { hasText: "Nenhum" }).click();
  await page.getByRole("button", { name: "Copiar character.json" }).click();
  expect(JSON.parse(await page.locator("#out").inputValue()).parts).not.toHaveProperty("item");
});

test("desfazer e refazer", async ({ page }) => {
  await page.getByRole("tab", { name: "Rosto" }).click();
  await page.locator(".opt", { hasText: "Bravo" }).click();
  await expect(page.locator(".opt", { hasText: "Bravo" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Desfazer" }).click();
  await expect(page.locator(".opt", { hasText: "Maroto" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Refazer" }).click();
  await expect(page.locator(".opt", { hasText: "Bravo" })).toHaveAttribute("aria-pressed", "true");
});

test("controles de quadro", async ({ page }) => {
  await page.getByRole("button", { name: "Pausar" }).click();
  await page.getByRole("button", { name: "Parado" }).click();
  await expect(page.locator("#frame")).toHaveText("Quadro 1 de 8");
  await page.getByRole("button", { name: "Próximo quadro" }).click();
  await expect(page.locator("#frame")).toHaveText("Quadro 2 de 8");
  await page.getByRole("button", { name: "Quadro anterior" }).click();
  await page.getByRole("button", { name: "Quadro anterior" }).click();
  await expect(page.locator("#frame")).toHaveText("Quadro 8 de 8");
});

test("salvar no elenco e abrir pelo link", async ({ page }) => {
  await page.getByLabel("Nome do personagem").fill("Teste E2E");
  await page.getByRole("button", { name: "Salvar no elenco" }).click();
  await expect(page.locator(".who", { hasText: "Teste E2E" })).toBeVisible();
  await page.reload();
  await expect(page.locator(".who", { hasText: "Teste E2E" })).toBeVisible();

  await page.getByRole("button", { name: "Copiar link" }).click();
  const url = page.url();
  expect(url).toContain("#c=");
  const other = await page.context().newPage();
  await other.goto(url);
  await expect(other.getByLabel("Nome do personagem")).toHaveValue("Teste E2E");
});

test("pixel art: muda a prévia e a folha PNG, não o personagem", async ({ page }) => {
  await page.getByRole("button", { name: "Copiar character.json" }).click();
  const json = await page.locator("#out").inputValue();

  const looks = page.locator("#looks");
  await looks.getByRole("button", { name: "Pixel art, 16 cores" }).click();
  await expect(page.locator("#stage")).toBeHidden();
  const pixels = page.locator("#pixels");
  await expect(pixels).toBeVisible();
  const read = () =>
    pixels.evaluate((c: HTMLCanvasElement) => {
      const { data } = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
      const px = new Uint32Array(data.buffer);
      return {
        size: [c.width, c.height],
        colors: new Set(px).size,
        alphas: [...new Set(px.map((v) => v >>> 24))].sort((a, b) => a - b),
        image: c.toDataURL(),
      };
    });
  await expect.poll(async () => (await read()).colors).toBeGreaterThan(3);
  const first = await read();
  expect(first.size).toEqual([55, 89]);
  expect(first.colors).toBeLessThanOrEqual(17); // 16 cores e o vazio
  expect(first.alphas).toEqual([0, 255]);
  await expect.poll(async () => (await read()).image).not.toBe(first.image); // continua andando

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar folha PNG" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/_pixel_sheet\.png$/);
  await expect(page.locator("#out")).toHaveValue(/palito\.sheet/);
  const meta = JSON.parse(await page.locator("#out").inputValue());
  const png = readFileSync(await file.path());
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual(meta.pages[0].size);
  expect(meta).toMatchObject({ cell: [55, 89], origin: [28, 84] });

  await page.getByRole("button", { name: "Copiar character.json" }).click();
  expect(await page.locator("#out").inputValue()).toBe(json);

  await page.reload();
  await expect(pixels).toBeVisible();
  await looks.getByRole("button", { name: "Vetor" }).click();
  await expect(page.locator("#stage ellipse").first()).toBeVisible();
  await expect(pixels).toBeHidden();
});

test("vista de frente: animações próprias, folha PNG e volta para a lateral", async ({ page }) => {
  await page.getByRole("button", { name: "De frente" }).click();
  await expect(page.getByRole("button", { name: "Parado" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.locator("#anims button")).toHaveCount(4);
  await expect(page.locator("#viewtip")).toContainText('view = "front"');
  await page.getByRole("button", { name: "Falando" }).click();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /PNG/ }).click();
  expect((await download).suggestedFilename()).toMatch(/_front_sheet\.png$/);
  await expect(page.locator("#out")).toHaveValue(/"talk"/);

  await page.reload();
  await expect(page.getByRole("button", { name: "De frente" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "De lado" }).click();
  await expect(page.getByRole("button", { name: "Correndo" })).toBeVisible();
});
