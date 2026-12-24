# Cenários (fundos em parallax)

Gerador de fundos para jogos de vista lateral: o jogo recebe um `stage.json` com **tema, hora do dia e semente** e desenha as camadas em tempo de execução, como faz com os personagens. A mesma semente sempre gera o mesmo cenário, no navegador e no Godot.

Temas: **cidade** (`city`) e **floresta** (`forest`), cada um com dia, entardecer e noite.

## Arquivos

| Caminho | O que é |
|---|---|
| `assets/src/stages/<id>.json` | Tema: só cores e parâmetros (`palito.stage_theme/1`, schema `schemas/stage_theme.schema.json`). O nome do arquivo é o id. |
| `assets/dist/stages.json` | Todos os temas, gerado por `npm run build:catalog` (`palito.stages/1`, com `hash`). Separado do `catalog.json`: mudar um tema não muda o hash dos personagens. |
| `godot/addons/palito/data/stages.json` | Cópia feita por `npm run sync:godot`. Não edite à mão. |
| `packages/core/src/stage.ts` | Gerador em TS (implementação de referência). |
| `godot/addons/palito/core/palito_stage_renderer.gd` | Port 1:1 em GDScript (`PalitoStageRenderer`). |
| `godot/addons/palito/nodes/palito_stage.gd` | Nó `PalitoStage`. |

Os desenhos (prédios, árvores, postes, bancos) são gerados por código a partir de retângulos e círculos. Não há SVG de arte nem créditos de terceiros.

## stage.json

```json
{ "format": "palito.stage/1", "name": "Centro", "theme": "city", "time": "dusk", "seed": 914760 }
```

| Campo | Regra |
|---|---|
| `format` | sempre `palito.stage/1` |
| `name` | opcional, até 60 caracteres (só para o usuário) |
| `theme` | id de um tema de `stages.json` |
| `time` | id de uma hora do tema (`day`, `dusk`, `night` nos dois temas) |
| `seed` | inteiro de 0 a 4294967295 |

`stageProblems` (TS) e `PalitoStageRenderer.stage_problems` (GDScript) devolvem as mesmas mensagens para tema, hora ou semente inválidos.

## Tema

O campo `style` escolhe o desenho: `city` ou `forest`. Céu e nuvens são iguais nos dois; `far`, `mid` e `near` mudam.

Cada hora (`times.<id>`) tem os campos comuns `name` (pt-BR/en), `sky` (3 cores, de cima para baixo), `sun` (sol ou lua), `cloud`, `far` (silhuetas do fundo), `mid` (lista de cores sorteadas), `lit`, `lit_chance` (0 a 1), `ground` e `tree`, mais os do estilo (o schema exige conforme `style`):

| Campo | Cidade | Floresta |
|---|---|---|
| `far` | prédios ao fundo | montanhas e pinheiros distantes |
| `mid` | fachadas | copas |
| `lit` / `lit_chance` | janela acesa / chance por janela; acima de 0 os postes brilham | vaga-lume / `round(lit_chance × 40)` vaga-lumes |
| `ground` | calçada | grama |
| só deste estilo | `window`, `lamp` | `trunk`, `path` (trilha), `flowers` (lista) |

## Camadas

Cada camada é um SVG `viewBox="0 0 1920 720"`, que se repete na horizontal sem emenda. O topo da calçada fica em **y = 600**.

| Ordem | id | scroll (parallax) | Conteúdo |
|---|---|---|---|
| 0 | `sky` | 0 | faixas do céu, estrelas (noite), sol ou lua |
| 1 | `clouds` | 0,1 | 7 nuvens (4 à noite) |
| 2 | `far` | 0,3 | cidade: silhuetas de prédios com telhados variados. Floresta: montanhas (metade com neve) e uma fileira de pinheiros |
| 3 | `mid` | 0,6 | cidade: prédios com janelas, porta, toldo, caixa-d'água ou antena. Floresta: pinheiros de 3 andares e árvores de copa redonda |
| 4 | `near` | 0,85 | cidade: calçada com árvore, poste, arbusto e banco. Floresta: grama, trilha com pedrinhas, arbusto, pedra, flores, tronco caído, cogumelo e vaga-lumes |

`scroll` é a fração do movimento da câmera que a camada acompanha: 0 fica parada na tela, 1 anda com o mundo.

**Emenda:** quem passa da borda direita (`x + w > 1920`) é desenhado de novo em `x − 1920`. Por isso a camada repetida lado a lado não tem corte.

## Sorteio

LCG de 32 bits, exato em `double` (JS) e em `int` de 64 bits (GDScript):

```
s = (s * 1664525 + 1013904223) mod 2^32      next() = s / 2^32
```

- A semente da camada `i` é `(seed + (i + 1) * 1000003) mod 2^32`: mudar uma camada não mexe nas outras.
- Os 3 primeiros valores são descartados.
- `int(lo, hi) = lo + floor(next() * (hi − lo + 1))`; `pick(lista) = lista[int(0, n − 1)]`.
- A hora do dia só troca cores: com a mesma semente, os prédios ficam no mesmo lugar de dia e de noite.

Valores de referência (testados nos dois lados): semente 42 dá `s` = 955863294, 1613448261, 110225632.

## Texto do SVG

Mesmo texto nos dois renderizadores, números sempre por `fmt`/`num` (`RENDERING_SPEC.md` §Números). Só `<rect>`, `<circle>` e `<path>` (comandos M, L, A, Z), com `opacity` nos brilhos. Contorno `#1d1d22`, `stroke-linejoin="round"`. A ordem de cada atributo e de cada sorteio está em `stage.ts`: ele é o contrato. Mudou um lado, mude o outro e rode `npm run golden:update` (goldens em `tests/golden/stages/<tema>_<hora>_<semente>/<camada>.svg`, sementes 1 e 42).

Mude `STAGE_VERSION` (TS e GDScript) quando o desenho mudar de propósito: ela entra na chave do cache do Godot.

## Godot: nó PalitoStage

```gdscript
var stage := PalitoStage.new()
stage.load_stage("res://stages/centro.stage.json")   # ou theme/time/stage_seed no inspetor
stage.target_height = 720                            # altura do cenário inteiro, em pixels
stage.position = Vector2(0, 600)                     # topo da calçada
add_child(stage)
```

- A posição do nó é o **topo da calçada** na borda esquerda. Um `PalitoCharacter` com a mesma altura de `position.y` pisa no chão.
- Cada camada vira um `Parallax2D` interno (não vai para a cena salva) com `scroll_scale.x` da tabela, `repeat_size.x = 1920 × escala` e `repeat_times` do nó (3 por padrão; aumente para telas largas). Ele segue a `Camera2D` ativa.
- Rasterização: `Image.load_svg_from_string(svg, target_height / 720)` numa thread. O cache fica em `user://palito_cache/`, com a chave formada por `STAGE_VERSION`, o hash de `stages.json`, o tema, a hora, a semente e a altura.
- **Pixel art:** `pixel_size` e `pixel_colors`, como no `PalitoCharacter` (`PIXEL_ART.md`). Use os mesmos valores nos dois. O chão continua na posição do nó.
- Sinal `baked` e `is_baked`. `PalitoStage.bake_layers(stage, altura, use_cache, pixel_size, pixel_colors)` devolve as 5 `Image`, para quem quiser montar as camadas por conta própria (em pixel art, no tamanho da arte, sem a ampliação).
- Ponha o `PalitoStage` antes dos personagens na árvore (ou com `z_index` menor) para ficar atrás deles.

Demo: `res://scenes/stage_demo.tscn` (1, 2, 3 trocam a hora; T troca o tema; V troca o visual; Espaço sorteia; Esc volta).

## Ferramenta web

A seção **Cenários** (`apps/web/src/stages.ts`, link no cabeçalho ou `#cenarios`) tem tema, hora, semente com **Sortear semente**, nome e prévia em parallax com o personagem atual andando. Ela permite copiar ou baixar o `stage.json`. A escolha fica salva no `localStorage` (`palito.stage`).

## Novo tema

1. Crie `assets/src/stages/<id>.json` seguindo o schema (copie `city.json` ou `forest.json`). Só cores novas com um `style` que já existe não pedem código.
2. Para um desenho novo, acrescente o valor em `style` (schema e `types.ts`) e as funções `far`/`mid`/`near` em `stage.ts` **e** em `palito_stage_renderer.gd`. Sorteie sempre fora das funções passadas a `wrapped` (elas rodam duas vezes na emenda). Os goldens novos entram com `golden:update`.
3. `npm run build:catalog && npm test && npm run golden:check && npm run sync:godot && npm run test:godot`.
