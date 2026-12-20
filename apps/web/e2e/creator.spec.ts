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
