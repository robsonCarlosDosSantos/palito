# Testes

## Camadas de teste

| Tipo | Ferramenta | Onde | Roda em |
|---|---|---|---|
| Unitário do core | vitest | `packages/core/test/` | `npm test` |
| Schemas e build do catálogo | vitest + ajv | `tools/test/` | `npm test` |
| Golden SVG (TS) | vitest | `tests/golden/` | `npm run golden:check` |
| Paridade GDScript × golden | Godot headless | `godot/demo/tests/` | `npm run test:godot` |
| Objetos (sorteio, desenho, nó, colisão) | vitest + Godot headless | `packages/core/test/prop.test.ts`, `godot/demo/tests/test_prop.gd` | `npm test`, `npm run test:godot` |
| Criaturas (sorteio, desenho, animação, nó, inimigo) | vitest + Godot headless | `packages/core/test/creature.test.ts`, `godot/demo/tests/test_creature.gd` | `npm test`, `npm run test:godot` |
| Cenários (sorteio, camadas, nó) | vitest + Godot headless | `packages/core/test/stage.test.ts`, `godot/demo/tests/test_stage_parity.gd` | `npm test`, `npm run test:godot` |
| Pixel art (conversão, nós) | vitest + golden + Godot headless | `packages/core/test/pixel.test.ts`, `tests/golden/pixel/`, `godot/demo/tests/test_pixel.gd` | `npm test`, `golden:check`, `npm run test:godot` |
| Migração do protótipo | Node + resvg | `tools/proto-compare.ts` | `npm run proto:compare` (Fase 1) |
| Raster no Godot | Godot headless | `godot/demo/tests/raster/` | `npm run test:godot` |
| Exportação e link da web | vitest | `apps/web/test/` | `npm test` |
| Interface web | Playwright (desktop e celular, locale pt-BR) | `apps/web/e2e/` | `npm run e2e` |

## Unitários essenciais

- `fmt`: `1.25 → "1.3"`, `-1.25 → "-1.3"`, `-0.04 → "0.0"`, `3 → "3.0"`.
- `shade`, `det`, `dk`: casos com `#ffffff`, `#1d1d22` e `#4f7fb5`, comparados com os valores do protótipo.
- `limb`: `a1 = 0` dá o pé em `(100, 294)` para a perna; `a1 = 90` aponta para +x.
- `cut`: `t0 = 0`, `t1 = 1.3` gera 3 pontos; `t1 = 0.5` gera 2.
- Interpolação: `smooth` com `loop` passa exatamente pelas chaves; `step`; herança de campos omitidos.

## Fixtures e goldens

- `tests/fixtures/characters/*.json`: os 8 personagens de exemplo do protótipo (Léo, Bia, Ozo, Rei Tito, Duda, Zé, Nina, Kai) convertidos para o formato novo, mais 8 de outros tipos (Robô, Gata, Coelho, Esqueleto, Alien, Zumbi, Astronauta, Abóbora) e 2 com item na mão (Iara, espada; Tom, pistola). Eles cobrem todas as peças ao menos uma vez, menos os outros quatro itens, que usam a mesma camada.
- Para cada personagem, animação e quadro em `{0, 2, 4, 6}` que exista na animação (as de 3 ou 4 quadros têm menos), gere `tests/golden/<char>/<anim>_<frame>.svg` com `ids: true`. Da vista frontal, só o quadro 1 de cada animação: `front-<anim>_1.svg`.
- `golden:check` renderiza de novo e compara **texto exato**. `golden:update` reescreve e lista os arquivos alterados. Revise o diff visual antes de commitar: o script gera `tests/golden/_diff.html`, com antes e depois lado a lado.

## Paridade TS × GDScript

O script `res://tests/test_parity.gd` lê as mesmas fixtures e goldens (copiados por `sync:godot`), renderiza com `PalitoRenderer` e compara com **tolerância numérica**:

```
tokenize(s): divide em números (regex -?\d+(\.\d+)?) e texto entre eles
equal(a, b): textos idênticos e |na - nb| <= 0.11 para cada número
```

Por que 0,11? Diferenças de arredondamento perto de `x.x5` podem mudar uma casa decimal. Mais do que isso indica bug.

`res://tests/test_stage_parity.gd` faz o mesmo com os goldens de cenário (`tests/golden/stages/`, `STAGES.md`). Ele também confere os primeiros estados do sorteio, rasteriza as 5 camadas a 90 px e monta um `PalitoStage`.

`res://tests/test_prop.gd` compara 24 sementes de cada tipo de objeto com `tests/golden/props/` (`PROPS.md`), monta um `PalitoProp` em vetor e em pixel art e solta um corpo contra o caixote para provar a colisão.

`res://tests/test_creature.gd` compara 16 sementes × 5 animações de cada tipo com `tests/golden/creatures/` (`CREATURES.md`), monta um `PalitoCreature` em vetor e em pixel art e põe o inimigo da demo contra um jogador: vira na beirada, fere de lado e é derrotado com o pulo. Também fecha outro processo do Godot no meio da geração (`quit_smoke.gd`), que não pode travar.

`res://tests/test_pixel.gd` compara a conversão para pixel art com `tests/golden/pixel/` **sem tolerância**: as duas implementações recebem a mesma imagem (`in.png`) e só fazem contas inteiras (`PIXEL_ART.md` §Testes).

Saída: `PASS n/n` ou a primeira diferença com contexto de 80 caracteres. O código de saída é diferente de 0 em caso de falha (`get_tree().quit(1)`).

## Migração do protótipo (Fase 1)

`tools/proto-compare.ts`:

1. Carrega as funções de `prototype/index.html` (`renderSide`, `POSES_S`, `PRESETS`) numa VM Node, sem DOM.
2. Para cada preset e para cada animação nos quadros 0 e 4, rasteriza o SVG do protótipo e o do core novo com `@resvg/resvg-js` a 1×.
3. Compara os pixels. Falha se mais de 0,5% dos pixels diferirem em mais de 16/255.

O protótipo é carregado por `tools/prototype.ts`, e os personagens vêm de `assets/src/examples/` (mesmo conteúdo de `tests/fixtures/characters/`, o que um teste garante). Com `-- --out <pasta>`, o script grava os SVGs dos casos que falharem.

O teste prova que a conversão para dados não mudou o visual. Depois da Fase 1, ele pode ser desativado.

## Raster no Godot

`res://tests/raster/test_bake.gd` faz o baking de 2 fixtures em `height = 128` e compara com PNGs de referência em `res://tests/raster/ref/`, usando a mesma regra de diferença de pixels. As referências são geradas pelo próprio Godot (`npm run test:godot -- --update-ref`) e só mudam intencionalmente.

## Runtime e demo no Godot

- `res://tests/test_runtime.gd` (em `run_all.gd`): `PalitoCharacterData` (ida e volta do JSON, `canonical_json`, `validate`), baker (quadros, regiões, fps, loop, páginas), cache (salvar, ler, chave, limpeza) e `PalitoCharacter` (offset do pé, animação inicial, `facing`, e `hand_transform`, conferida pela cor do pixel onde a varinha tem que estar). Também carrega os scripts da demo, para que erros de parse apareçam.
- O runner (`tools/run-godot.ts`) falha se faltar `PALITO_RESULT ok` ou se aparecer `SCRIPT ERROR`, `Parse Error` ou `ERROR:` no log. Um teste que provoca um erro de propósito imprime antes `PALITO_EXPECT_ERROR: <trecho>`.
- `res://tests/demo_smoke.gd` (manual, com janela): roda a demo com input simulado, confere que idle, walk, run, jump_up, jump_fall, land e crouch aparecem, que a troca de personagem funciona, que o tiro acerta inimigos baixos, que agachado cabe embaixo da plataforma, que a rasteira derrota quem está no chão e não quem voa, e que encostar de lado machuca, e salva capturas em `user://demo_smoke_<n>.png`. A janela precisa ficar em foco (sem foco, o Godot solta as teclas); com `--headless` não há capturas, mas o resto é conferido. Uso: `godot --path godot/demo -s res://tests/demo_smoke.gd`.
- `res://tests/customizer_smoke.gd` (manual, com janela): na personalização, troca chapéu, cor, acessório e pele pela UI, salva, confere o JSON salvo e entra na demo com o personagem novo.
- `test_runtime.gd` também cobre a edição de `PalitoCharacterData` (mesmas regras da web), 30 personagens sorteados válidos e a pré-geração (`PalitoPregen`: folhas em `baked_dir` usadas sem baking e sem escrever no cache do usuário).
- `npm run export:godot`: exporta para Windows e macOS e verifica o pacote e o app exportado (ver `GODOT_INTEGRATION.md` §Carregar o catálogo).

Também mede o tempo e imprime os números para acompanhar o orçamento de `GODOT_INTEGRATION.md`.

- `tools/test/items.test.ts` e `bodies.test.ts` desenham itens e roupas largas nos três corpos, em todas as animações, e falham se algo sair da prancheta. `packages/validate/test/fit.test.ts` cobre o ajuste das roupas.

## Templates e modo de autoria

- `tools/test/templates.test.ts`: os templates em `tools/templates/` estão atualizados com `npm run templates`, e cada um, copiado como peça, passa no build e renderiza.
- `apps/web/test/authoring.test.ts`: agrupamento por pasta, mensagens iguais às do build (id × pasta, atributo proibido com arquivo e linha, JSON quebrado), peça vestida nos personagens de teste e no corpo-fantasma, substituição de id existente.
- `apps/web/test/zip.test.ts`: o zip do "Baixar template" abre no `unzip` do sistema.
- `apps/web/e2e/authoring.spec.ts`: carregar uma peça, grade com 73 células (11 animações), erro com arquivo e linha, download do template.

## CI (GitHub Actions)

1. `node` 22: `npm ci`, `build:catalog`, `npm test`, `golden:check`, `e2e`.
2. Godot 4.7.2 headless (binário oficial para Linux): `build:catalog`, `sync:godot` e `test:godot`.
