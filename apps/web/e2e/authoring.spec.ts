import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const tpl = (path: string): string =>
  fileURLToPath(new URL(`../../../tools/templates/${path}`, import.meta.url));

test.beforeEach(async ({ page }) => {
  await page.goto("/#autoria");
  await expect(page.getByRole("heading", { name: "Autoria de peças" })).toBeVisible();
});

test("carrega uma peça, valida e mostra a grade de animações", async ({ page }) => {
  await page.locator("#a-files").setInputFiles([tpl("top/def.json"), tpl("top/side.svg")]);
  await expect(page.locator("#a-ok")).toHaveText("Tudo certo: a peça passa no build do catálogo.");
  await expect(page.locator("#a-name")).toContainText("new_top");
  // 13 animações; as de 3, 4 e 6 quadros ocupam menos células
  await expect(page.locator("#a-grid svg")).toHaveCount(83);
  await expect(page.locator("#a-solo path").first()).toBeAttached();
  await page.locator("#a-chars").getByRole("button", { name: "Kai" }).click();
  await expect(page.locator("#a-chars").getByRole("button", { name: "Kai" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});

test("aponta erros com arquivo e linha, como o build", async ({ page }) => {
  const svg = readFileSync(tpl("hat/side.svg"), "utf8").replace(
    '<rect x="52"',
    '<rect style="fill:red" x="52"',
  );
  await page.locator("#a-files").setInputFiles([
    { name: "def.json", mimeType: "application/json", buffer: readFileSync(tpl("hat/def.json")) },
    { name: "side.svg", mimeType: "image/svg+xml", buffer: Buffer.from(svg) },
  ]);
  await expect(page.locator("#a-problems li")).toHaveCount(1);
  await expect(page.locator("#a-problems")).toContainText(
    'side.svg:10: <rect>: atributo proibido "style"',
  );
  await expect(page.locator("#a-ok")).toHaveText("");
});

test("baixa o template da categoria", async ({ page }) => {
  await page.locator("#a-tplcat").selectOption("shoes");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar template (.zip)" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("palito-template-shoes.zip");
});
