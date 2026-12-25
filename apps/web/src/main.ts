import "./style.css";
import { catalog, examples } from "./catalog.ts";
import { assertUsable, decodeShare, toCharacterJson } from "./character.ts";
import { setLang, t, type Lang } from "./i18n.ts";
import { LOOKS } from "./pixels.ts";
import { loadPersisted, Store } from "./store.ts";
import { mountApp } from "./ui.ts";

const persisted = loadPersisted();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const lang: Lang = persisted.lang ?? (navigator.language.startsWith("pt") ? "pt-BR" : "en");
setLang(lang);

let character = toCharacterJson(examples[0]!.character);
if (persisted.character) {
  try {
    assertUsable(catalog, persisted.character);
    character = toCharacterJson(persisted.character);
  } catch {
    /* personagem salvo com peças que não existem mais: começa do exemplo */
  }
}
let shareError = "";
if (location.hash.startsWith("#c=")) {
  try {
    character = decodeShare(location.hash, catalog) ?? character;
  } catch (e) {
    shareError = t("error.share", { msg: (e as Error).message });
  }
}

const view = persisted.view === "front" ? "front" : "side";
const anims = Object.keys(catalog.animations[view] ?? {});
const store = new Store({
  character,
  tab: "hair",
  accTarget: null,
  anim:
    persisted.anim && anims.includes(persisted.anim)
      ? persisted.anim
      : anims.includes("walk")
        ? "walk"
        : "idle",
  playing: !reducedMotion,
  frame: 0,
  speed: persisted.speed ?? 1,
  onion: persisted.onion ?? false,
  cast: persisted.cast ?? [],
  lang,
  look: LOOKS.find((l) => l === persisted.look) ?? "vector",
  view,
});

mountApp(document.getElementById("app")!, { catalog, examples, store, reducedMotion });
if (shareError) document.getElementById("msg")!.textContent = shareError;

window.addEventListener("hashchange", () => {
  try {
    const ch = decodeShare(location.hash, catalog);
    if (ch) store.edit(ch);
  } catch (e) {
    document.getElementById("msg")!.textContent = t("error.share", { msg: (e as Error).message });
  }
});
