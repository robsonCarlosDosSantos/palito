# Roadmap

Trabalhe **em ordem**. Pegue a primeira tarefa `[ ]` da fase atual, conclua até cumprir os critérios e marque com `[x]`. Cada tarefa deve caber em um PR.

---

## Fase 0: Fundação

- [x] **0.1 Monorepo.** npm workspaces (`packages/*`, `apps/*`, `tools`), TypeScript 5 `strict`, ESLint e Prettier, vitest e `.editorconfig`. Node ≥ 22.
  *Pronto quando:* `npm ci && npm test` passam num repositório vazio de testes.
- [x] **0.2 Schemas.** `schemas/asset.schema.json`, `animation.schema.json`, `character.schema.json` e `catalog.schema.json` (JSON Schema 2020-12), conforme `ASSET_FORMAT.md` e `RIG_AND_ANIMATION.md`.
  *Pronto quando:* os 6 arquivos em `assets/src/animations/side/` validam, e um JSON inválido de exemplo falha com mensagem legível.
- [x] **0.3 CI.** Workflow do GitHub Actions com o job Node (o job Godot entra na 3.1).

## Fase 1: Core TS e catálogo

- [x] **1.1 Matemática.** `packages/core/src/math.ts` com `fmt`, `lum`, `shade`, `det`, `dk`, `limb`, `cut`, `lerp` e primitivas de texto (`line`, `tube`, `path`), exatamente como em `RENDERING_SPEC.md` §2–4. Inclua os testes de `TESTING.md`.
- [x] **1.2 Animação.** `anim.ts`: carregar, interpolar (`linear`, `smooth`, `step`, `loop`) e `sample(anim, t)`.
- [x] **1.3 Sanitizador SVG.** `tools/sanitize-svg.ts` (subconjunto de `ASSET_FORMAT.md`), compartilhado como `packages/validate`.
- [x] **1.4 Build do catálogo.** `tools/build-catalog.ts`: lê `assets/src`, valida, sanitiza, embute os fragmentos, calcula `hash`, gera `assets/dist/catalog.json` e `CREDITS.csv`. Falha sem créditos.
- [x] **1.5 Migração das peças.** Converter **todas** as peças laterais do protótipo para `assets/src/parts/` (tabela de ids em `ASSET_FORMAT.md`), mais `bodies/default.json` e `palettes.json`. Créditos: autor do projeto, `CC-BY-4.0` (confirme com o dono).
- [x] **1.6 Renderizador.** `render.ts`: `renderCharacter()` e `renderSheet()` + metadados (`RENDERING_SPEC.md` §5–9). Exporte `RENDERER_VERSION`.
- [x] **1.7 Fixtures e goldens.** Os 8 presets do protótipo em `tests/fixtures/characters/`, `golden:update` e `golden:check`.
- [x] **1.8 Comparação com o protótipo.** `tools/proto-compare.ts` (`TESTING.md`).
  *Pronto quando:* todos os presets × animações passam no limite de 0,5%.

## Fase 2: Ferramenta web (MVP)

- [x] **2.1 Esqueleto do app.** Vite, i18n pt-BR, store e carregamento do catálogo com recarga automática no dev.
- [x] **2.2 Criador.** Palco animado, seletor de animação, controles de quadro, abas de peças com miniaturas, cores, sortear e desfazer/refazer.
- [x] **2.3 Elenco e persistência.** Exemplos, salvar, apagar e link `#c=`.
- [x] **2.4 Exportação.** `character.json`, SVG com camadas, folha PNG e créditos.
  *Pronto quando:* o `character.json` exportado passa no schema e gera, no TS, o mesmo golden da fixture equivalente.
- [x] **2.5 E2E.** Playwright: criar, trocar peça, exportar JSON.

## Fase 3: Addon Godot 4.7

- [x] **3.1 Projeto e CI.** `godot/demo` (Godot 4.7.x), addon vazio ativável, `sync:godot` e job headless no CI.
- [x] **3.2 Port do core.** `palito_math.gd`, `palito_anim.gd` e `palito_renderer.gd`, como port 1:1 do TS.
  *Pronto quando:* `test_parity.gd` passa em 100% dos goldens.
- [x] **3.3 Baker e cache.** `palito_baker.gd`, `palito_cache.gd` (`GODOT_INTEGRATION.md`), incluindo thread, páginas acima de 16384 px e limpeza do cache.
- [x] **3.4 Recursos e nós.** `PalitoCharacterData` (com `validate`), `PalitoCharacter` (`@tool`, `facing`, origem no pé, sinal `baked`) e autoload `Palito`.
- [x] **3.5 Animações de jogo.** Criar `jump_up`, `jump_fall` e `land` (`bob ≈ 0`) em `assets/src/animations/side/`, testando na ferramenta web.
- [x] **3.6 Demo de plataforma.** `CharacterBody2D` com a máquina de estados de `GODOT_INTEGRATION.md`, chão, plataformas e 3 personagens de exemplo, com troca por tecla.
- [x] **3.7 Benchmark e raster.** `bench.gd` e `test_bake.gd`. Registre os números reais em `GODOT_INTEGRATION.md` §Orçamento.
- [x] **3.8 Verificação de export.** Exportar a demo (Linux ou Windows) e confirmar que o catálogo carrega e o baking funciona fora do editor.

## Fase 4: Fluxo de peças da comunidade

- [x] **4.1 Templates** em `tools/templates/<category>/`, com o corpo-fantasma.
- [x] **4.2 Modo de autoria** na ferramenta web (`WEB_TOOL.md`).
- [x] **4.3 Pré-geração no editor Godot** (menu "Projeto → Palito → Pré-gerar personagens").
- [x] **4.4 Customização dentro do jogo** (cena de exemplo): o jogador monta o personagem com a UI do Godot, usando o mesmo `character.json`.

## Fase 5: Expansão

- [x] **5.1 Itens na mão** (`ASSET_FORMAT.md` §Itens na mão): categoria opcional `item` e camada `held_item`, que acompanha a mão e o antebraço. Espada, machado, martelo, taco, varinha e pistola laser, animações `attack_sword` e `shoot`, aba "Na mão" na ferramenta web e na personalização, `attack_animation()` e `hand_transform()` em `PalitoCharacter` e ataques na demo (F).
- [x] **5.2 Tipos de corpo** (`ASSET_FORMAT.md` §Tipos de corpo): `child` e `stocky` com as mesmas animações e roupas. O build ajusta cada roupa ao tronco (`fits`) sem engrossar o contorno. Aba "Corpo" na ferramenta web e na personalização, `standing_height()` em `PalitoCharacter` para a colisão e os exemplos Lia e Bento (teclas 8 e 9 na demo).
- [x] **5.3 Vista frontal** (`ASSET_FORMAT.md` §Vista frontal), para cutscenes e diálogos: ordem de slots própria, `views.front` nas peças que têm lado (as outras usam o desenho lateral) e animações `idle`, `talk`, `wave` e `cheer`. Seletor "De lado / De frente" na ferramenta web, `view` em `PalitoCharacter` e uma moradora que conversa na demo.
- [x] **5.4 Ossos extras** (`RIG_AND_ANIMATION.md` §Balanço): camadas `chain` com 2–3 segmentos e atraso de fase, movidas pelo `sway` de cada animação, nas duas vistas e em todos os corpos. Acessório **Capa**, cabelo **Solto** e a personagem de exemplo Cora.
- [x] **5.5 Paletas e skins prontas** (`ASSET_FORMAT.md` §Conjuntos de cores): 10 conjuntos por tema, dois deles uniformes de time, que pintam roupas, chapéu, item e acessórios de uma vez. Aba "Cores" na ferramenta web e na personalização, `apply_color_set()` em `PalitoCharacterData` e uso no Sortear.
- [x] **5.6 Cenários em parallax** (`STAGES.md`): temas cidade e floresta com dia, entardecer e noite, gerados por semente. Seção "Cenários" na ferramenta web (prévia e `stage.json`), port GDScript com paridade, nó `PalitoStage` e `scenes/stage_demo.tscn` na demo.
- [x] **5.7 Visual em pixel art** (`PIXEL_ART.md`): conversão do raster com todas as cores, 16 cores ou 4 tons, idêntica em TS e GDScript. `pixel_size` e `pixel_colors` em `PalitoCharacter` e `PalitoStage`, botões na ferramenta web (prévia, cenários e folha PNG) e tecla V na demo.
- [x] **5.8 Outros tipos de personagem** (`ASSET_FORMAT.md` §Tipos de personagem): categoria opcional `species` (gato, coelho, robô, alien, abóbora), 11 rostos, roupas e capacete que combinam, conjuntos `kind_*` no Sortear e na pele, 8 personagens prontos no Elenco e aba Tipo na ferramenta web e na personalização da demo.
- [x] **5.9 Objetos de cenário** (`PROPS.md`): 21 tipos (caixote, poste, carro, árvore, barraca…) gerados por semente na escala do personagem, com paridade TS × GDScript. Nó `PalitoProp` com colisão pronta, luz e pixel art, seção "Objetos" na ferramenta web (`prop.json`) e objetos nas duas demos.
- [x] **5.10 Criaturas** (`CREATURES.md`): 6 tipos (gosma, voador, rastejante, quadrúpede, monstro, máquina) gerados por semente, com cinco animações e paridade TS × GDScript. Nó `PalitoCreature` com corpo para colisão e pixel art, seção "Criaturas" na ferramenta web (`creature.json`) e inimigos na demo de plataforma.
