# CLAUDE.md — Palito

Gerador modular de personagens 2D em vetor (estilo "palito") para jogos de **vista lateral** em **Godot 4.7**.
Uma ferramenta web cria e testa personagens; o jogo recebe só um JSON e **gera a sprite sheet em tempo de execução** (caminho 2: SVG → bitmap uma vez, com cache).

## Leia antes de mexer

| Vai mexer em… | Leia primeiro |
|---|---|
| qualquer coisa (visão geral, pastas, fluxo de dados) | `docs/ARCHITECTURE.md` |
| ossos, poses, animações | `docs/RIG_AND_ANIMATION.md` |
| peças, catálogo, SVG, cores | `docs/ASSET_FORMAT.md` |
| renderizador (TS **ou** GDScript) | `docs/RENDERING_SPEC.md` ← contrato, não improvise |
| addon do Godot, baking, cache | `docs/GODOT_INTEGRATION.md` |
| ferramenta web | `docs/WEB_TOOL.md` |
| testes | `docs/TESTING.md` |
| adicionar peças/licenças | `docs/CONTRIBUTING_ASSETS.md` |
| cenários (fundos em parallax) | `docs/STAGES.md` |
| objetos de cenário (caixote, poste, carro…) | `docs/PROPS.md` |
| criaturas (inimigos e bichos animados) | `docs/CREATURES.md` |
| visual em pixel art (conversão, paletas) | `docs/PIXEL_ART.md` ← contrato, igual em TS e GDScript |
| o que fazer agora | `docs/ROADMAP.md` (pegue a primeira tarefa não concluída da fase atual) |

`prototype/index.html` é a **implementação de referência** visual (vista lateral = `renderSide`). Na dúvida sobre como algo deve parecer, compare com ela. Não edite o protótipo.

## Comandos

```bash
npm ci                         # instalar (monorepo, npm workspaces)
npm run build:catalog          # valida assets/src e gera assets/dist/catalog.json + CREDITS.csv
npm run dev                    # ferramenta web (apps/web) em http://localhost:5173
npm test                       # testes do core (vitest) + validação de schemas
npm run golden:check           # compara a saída do renderer TS com tests/golden
npm run golden:update          # SÓ quando a mudança visual for intencional (explique no commit)
npm run templates              # regera tools/templates/ (corpo-fantasma vem do core)
npm run proto:compare          # compara pixels do protótipo × core novo (Fase 1)
npm run e2e                    # Playwright na ferramenta web (precisa de: npx playwright install chromium)
npm run lint && npm run typecheck && npm run format:check
npm run sync:godot             # copia catalog.json para godot/addons/palito/data/
npm run test:godot             # godot --headless -s res://tests/run_all.gd (paridade TS × GDScript, runtime, raster)
npm run export:godot           # exporta a demo (Windows, macOS) para godot/build/ e verifica fora do editor
```

## Invariantes (não quebre)

1. **Paridade de renderização.** `packages/core` (TS) e `godot/addons/palito/core` (GDScript) implementam o mesmo algoritmo de `docs/RENDERING_SPEC.md` e devem gerar o mesmo SVG (comparação numérica com tolerância 0,11). Mudou um, mude o outro e os goldens no mesmo PR.
2. **`packages/core` é puro**: sem DOM, sem `window`, sem `fetch`. Entra dado, sai string SVG.
3. **Subconjunto de SVG suportado pelo ThorVG** (ver `ASSET_FORMAT.md` §SVG): sem CSS, `var()`, `rgba()`, `<text>`, filtros, máscaras ou gradientes. Cores entram por tokens `{{color}}` substituídos antes de rasterizar.
4. **Prancheta fixa** `viewBox="-10 -40 220 356"`, corpo centrado em x=100, pés em y=296, personagem olhando para a **direita**. Esquerda = espelhar no Godot (`flip_h`).
5. **Ordem de camadas** vem da tabela de slots/z em `RENDERING_SPEC.md`. Não reordene por conveniência.
6. `assets/dist/` e `godot/addons/palito/data/` são gerados. Nunca edite à mão.
7. Toda peça tem créditos e licença em `def.json`; o build falha sem isso.

## Convenções

- **Responda sempre em português do Brasil (pt-BR)**: mensagens, resumos, perguntas e explicações ao usuário, inclusive quando a pergunta ou o material vier em outro idioma. Vale também para o raciocínio visível: as notas entre uma ferramenta e outra, as descrições de comandos e o plano de tarefas.
- Código, ids, chaves JSON e nomes de arquivo em **inglês** (`snake_case` para ids, `camelCase` em TS, `snake_case` em GDScript). Textos de interface e docs em **português** (`apps/web/src/i18n/pt-BR.json`).
- TypeScript `strict`. GDScript com tipagem estática (`var x: float`), `class_name` com prefixo `Palito`.
- Números em SVG sempre via `fmt()` (ver `RENDERING_SPEC.md` §Números). Nunca `toFixed` direto.
- Commits pequenos, no imperativo, em português: `core: gera mangas a partir dos ossos`.

## Definição de pronto

- Testes passando (`npm test`, `npm run golden:check`, e `npm run test:godot` se tocou no addon).
- Doc correspondente atualizada se o comportamento ou formato mudou.
- Tarefa marcada como concluída em `docs/ROADMAP.md`.
