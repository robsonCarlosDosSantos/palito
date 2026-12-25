// Store único: objeto observável simples + persistência em localStorage (palito.web.v1).
import type { Character, View } from "@palito/core";
import { clone } from "./character.ts";
import type { Lang } from "./i18n.ts";
import type { Look } from "./pixels.ts";

export type Tab =
  | "species"
  | "body"
  | "hair"
  | "hat"
  | "face"
  | "top"
  | "bottom"
  | "shoes"
  | "item"
  | "accessory"
  | "colors"
  | "skin";

export interface SavedCharacter {
  id: string;
  character: Character;
}

export interface State {
  character: Character;
  tab: Tab;
  /** Acessório que recebe a cor na aba Extras. */
  accTarget: string | null;
  anim: string;
  playing: boolean;
  /** Quadro mostrado quando pausado. */
  frame: number;
  speed: number;
  onion: boolean;
  cast: SavedCharacter[];
  lang: Lang;
  /** Visual das prévias e da folha PNG: vetor ou pixel art. Não entra no character.json. */
  look: Look;
  /** Vista das prévias, do SVG e da folha PNG. Não entra no character.json. */
  view: View;
}

const KEY = "palito.web.v1";
const HISTORY_MAX = 100;

type Listener = (s: State) => void;

export class Store {
  state: State;
  private listeners = new Set<Listener>();
  private past: Character[] = [];
  private future: Character[] = [];

  constructor(initial: State) {
    this.state = initial;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Muda o estado de interface (não entra no histórico). */
  set(patch: Partial<State>): void {
    this.state = { ...this.state, ...patch };
    this.persist();
    this.emit();
  }

  /** Muda o personagem, com desfazer/refazer. */
  edit(next: Character): void {
    if (JSON.stringify(next) === JSON.stringify(this.state.character)) return;
    this.past.push(clone(this.state.character));
    if (this.past.length > HISTORY_MAX) this.past.shift();
    this.future = [];
    this.set({ character: next });
  }

  canUndo(): boolean {
    return this.past.length > 0;
  }
  canRedo(): boolean {
    return this.future.length > 0;
  }
  undo(): void {
    const prev = this.past.pop();
    if (!prev) return;
    this.future.push(clone(this.state.character));
    this.set({ character: prev });
  }
  redo(): void {
    const next = this.future.pop();
    if (!next) return;
    this.past.push(clone(this.state.character));
    this.set({ character: next });
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.state);
  }

  private persist(): void {
    try {
      const { character, cast, lang, anim, speed, onion, look, view } = this.state;
      localStorage.setItem(
        KEY,
        JSON.stringify({ character, cast, lang, anim, speed, onion, look, view }),
      );
    } catch {
      /* armazenamento indisponível: segue sem salvar */
    }
  }
}

export function loadPersisted(): Partial<
  Pick<State, "character" | "cast" | "lang" | "anim" | "speed" | "onion" | "look" | "view">
> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as ReturnType<typeof loadPersisted>;
  } catch {
    return {};
  }
}
