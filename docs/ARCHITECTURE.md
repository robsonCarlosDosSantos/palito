# Arquitetura

## Objetivo

Criar personagens 2D vetoriais modulares para um jogo de plataforma em Godot 4.7, sem desenhar sprite sheets à mão para cada combinação de roupa e cor.

**Decisão central (caminho 2):** o jogo não desenha vetor a cada quadro. Ele recebe o JSON do personagem e o catálogo, monta **um SVG com todos os quadros**, rasteriza esse SVG **uma vez** com `Image.load_svg_from_string()`, guarda o PNG em cache e usa um `AnimatedSprite2D` comum. Na hora de jogar, o custo é o de uma sprite sheet normal.

## Visão geral

```
                 assets/src  (def.json + fragmentos .svg + animations/*.json)
                      │  npm run build:catalog  (valida, normaliza, junta)
                      ▼
                assets/dist/catalog.json  ──────────────┐
                      │                                 │ npm run sync:godot
                      ▼                                 ▼
  packages/core (TS)  renderCharacter(cat, char, pose) ≡ PalitoRenderer.gd (GDScript)
        │                                                        │
        ▼                                                        ▼
  apps/web  (criar, pré-visualizar,                    PalitoBaker: monta SVG da folha
  exportar character.json)  ── character.json ──▶     → Image (thread) → cache PNG
                                                       → SpriteFrames → AnimatedSprite2D
```

Os dois renderizadores seguem o **mesmo contrato** (`RENDERING_SPEC.md`) e são checados por testes de paridade (`TESTING.md`).

Cenários seguem o mesmo caminho em paralelo (`STAGES.md`): `assets/src/stages/*.json` → `assets/dist/stages.json` → `renderStageLayer` (TS) ≡ `PalitoStageRenderer` (GDScript). A web exporta `stage.json` (tema, hora, semente) e o nó `PalitoStage` rasteriza as camadas em `Parallax2D`.

Objetos de cenário (`PROPS.md`) não têm arquivo de arte: `drawProp` (TS) ≡ `PalitoPropRenderer` (GDScript) desenha a partir do tipo e da semente. A web exporta `prop.json` e o nó `PalitoProp` rasteriza e cria a colisão.

Criaturas (`CREATURES.md`) seguem o mesmo caminho, com animação: `drawCreature` (TS) ≡ `PalitoCreatureRenderer` (GDScript). A web exporta `creature.json` e o nó `PalitoCreature` gera a folha de quadros.

O visual em **pixel art** (`PIXEL_ART.md`) é um passo a mais depois do raster, igual nos dois lados: `pixelArt` (TS) ≡ `PalitoPixel` (GDScript). É uma escolha do jogo e não entra nos JSONs.

## Pacotes e pastas

| Caminho | Responsabilidade | Depende de |
|---|---|---|
| `packages/core` | Tipos, matemática do esqueleto, interpolação de animação, `renderCharacter()`, `renderSheet()`, os geradores de cenários (`stage.ts`), de objetos (`prop.ts`) e de criaturas (`creature.ts`) e a conversão para pixel art (`pixel.ts`). Puro, sem DOM. | nada |
| `packages/validate` | Sanitizador de SVG, validação dos schemas e montagem de uma peça (`buildAsset`). Sem `fs`: o mesmo código roda no build e no navegador. | `core`, `schemas` |
| `apps/web` | Interface do criador, prévia animada, biblioteca de peças, exportação, cenários, objetos, criaturas, modo de autoria de peças. | `core`, `validate`, `catalog.json` |
| `assets/src` | Fonte das peças, animações e temas de cenário (`stages/`). Uma pasta por peça. | — |
| `tools/` | `build-catalog.ts`, `sync-godot.ts`, `golden.ts`, `make-templates.ts`, scripts do Godot. Rodam em Node 22+. `tools/templates/` tem os templates de peça. | `core`, `validate` |
| `schemas/` | JSON Schema 2020-12: `asset.schema.json`, `animation.schema.json`, `character.schema.json`, `catalog.schema.json`, `stage_theme.schema.json`, `stage.schema.json`, `prop.schema.json`. | — |
| `godot/addons/palito` | Port GDScript do core, baker, cache, recursos e nós. | `data/catalog.json` |
| `godot/demo` | Projeto Godot de demonstração (personagem andando, correndo e pulando, e tela de personalização). | addon |
| `tests/golden` | Personagens de fixture e SVGs esperados. | — |

## Modelo de dados (resumo)

- **Catálogo** (`catalog.json`): `{ version, hash, palettes, bodies, slots, assets: {...}, animations: {...} }`. Gerado e imutável em runtime.
- **Peça** (`def.json`): categoria, tipo (`fragment` | `garment_top` | `garment_bottom` | `shoes` | `face` | `accessory`), slots, SVG por vista, tags e créditos. Ver `ASSET_FORMAT.md`.
- **Animação**: quadros-chave com os ângulos dos ossos e com `bob`, `tilt`, `lean` e `shadow`. Ver `RIG_AND_ANIMATION.md`.
- **Personagem** (`character.json`): só escolhas (ids e cores). É o que o jogo salva.

```json
{
  "format": "palito.character/1",
  "name": "Léo",
  "body": "default",
  "skin": "#ffffff",
  "parts": {
    "hair":   { "id": "spiky",   "color": "#1d1d22" },
    "hat":    null,
    "face":   { "id": "smirk" },
    "top":    { "id": "tshirt",  "color": "#1d1d22" },
    "bottom": { "id": "shorts",  "color": "#4f7fb5" },
    "shoes":  { "id": "sneakers","color": "#ffffff" },
    "accessories": [ { "id": "backpack", "color": "#e8443a" } ]
  }
}
```

`parts.species` é opcional (`{ "id": "robot", "color": "#e8443a" }`) e só aparece quando o personagem não é uma pessoa. `parts.item` também (`{ "id": "sword", "color": "#e8443a" }`): só aparece quando há algo na mão.

## Fluxo no jogo

1. O jogo carrega `catalog.json` uma vez (`PalitoLibrary`, autoload).
2. Para cada personagem: `PalitoBaker.bake_async(character, options)`.
   - Calcula a chave de cache: sha256 de (versão do renderizador, hash do catálogo, JSON canônico do personagem, animações, altura alvo).
   - Se houver cache em `user://palito_cache/`, carrega o PNG e o metadado.
   - Se não houver, amostra os quadros de cada animação, gera um SVG de folha, rasteriza numa thread (`WorkerThreadPool`), salva o PNG e cria `SpriteFrames` com `AtlasTexture`.
3. O `PalitoCharacter` (nó) recebe as `SpriteFrames` e expõe `play("walk")`.

## Decisões e por quê

| Decisão | Motivo |
|---|---|
| SVG como formato intermediário nos dois lados | Mesmo resultado na web e no Godot; o Godot já traz o ThorVG. |
| Rasterizar a folha inteira em um SVG | Uma chamada de rasterização por personagem em vez de dezenas. |
| Roupas procedurais ao longo dos ossos | Animação nova não exige redesenhar peças (o oposto do LPC). |
| Duas implementações (TS e GDScript) em vez de compilar uma para a outra | O algoritmo é pequeno (~400 linhas). Os testes de paridade custam menos que uma camada de transpilação. |
| Cores por tokens de texto | O ThorVG não suporta `var()`, e trocar texto é trivial e determinístico. |
| Vista lateral primeiro | Foco do jogo. A vista frontal (Fase 5) serve só para diálogos e cutscenes. |

## Fora do escopo (por enquanto)

- Rasterização vetorial a cada quadro no Godot.
- Malha deformável (capas, saias longas que balançam). Planejado como ossos extras na Fase 5.
