# Objetos de cenário

Objetos soltos para pôr na fase: caixote, poste, árvore, carro… O jogo recebe um `prop.json` com **tipo e semente** e desenha o objeto em tempo de execução, como faz com personagens e cenários. A mesma semente sempre gera o mesmo objeto, no navegador e no Godot. Os sólidos já vêm com a caixa de colisão.

Os objetos ficam no mundo do jogo e o personagem interage com eles. As árvores e os bancos do `PalitoStage` (`STAGES.md`) são só fundo.

## Arquivos

| Caminho | O que é |
|---|---|
| `packages/core/src/prop.ts` | Gerador em TS (implementação de referência). |
| `packages/core/src/draw.ts` | Primitivas de texto SVG, comuns a objetos e criaturas (`CREATURES.md`). |
| `godot/addons/palito/core/palito_prop_renderer.gd` | Port 1:1 em GDScript (`PalitoPropRenderer`). As primitivas estão em `palito_draw.gd`. |
| `godot/addons/palito/nodes/palito_prop.gd` | Nó `PalitoProp`. |
| `schemas/prop.schema.json` | Schema do `prop.json`. |

Os desenhos são gerados por código. Não há SVG de arte nem créditos de terceiros.

## prop.json

```json
{ "format": "palito.prop/1", "kind": "lamp", "seed": 7, "lit": true }
```

`seed` vai de 0 a 4294967295. `lit` é opcional (luzes acesas) e só muda poste, carro e máquina de bebidas.

## Tipos

| `kind` | Nome | Tema | Sólido | Luz |
|---|---|---|---|---|
| `crate` | Caixote | cidade, floresta | sim |  |
| `barrel` | Barril | cidade, floresta | sim |  |
| `chest` | Baú | floresta | sim |  |
| `lamp` | Poste | cidade | não | sim |
| `bench` | Banco | cidade | sim |  |
| `bin` | Lixeira | cidade | sim |  |
| `hydrant` | Hidrante | cidade | sim |  |
| `mailbox` | Caixa de correio | cidade | não |  |
| `cone` | Cone | cidade | não |  |
| `sign` | Placa | cidade | não |  |
| `vending` | Máquina de bebidas | cidade | sim | sim |
| `car` | Carro | cidade | sim | sim |
| `planter` | Vaso | cidade | sim |  |
| `tree` | Árvore | floresta | não |  |
| `bush` | Arbusto | floresta | não |  |
| `rock` | Pedra | floresta | sim |  |
| `log` | Tronco | floresta | sim |  |
| `mushroom` | Cogumelo | floresta | não |  |
| `campfire` | Fogueira | floresta | não | sempre |
| `tent` | Barraca | floresta | não |  |
| `fence` | Cerca | cidade, floresta | sim |  |

A semente escolhe tamanho, cores e modelo: a árvore, por exemplo, pode ser pinheiro (com ou sem neve), copa redonda, com frutas, com flores ou seca.

## Medidas

- Mesma escala do personagem: a prancheta dele tem 356 unidades de altura (`RENDERING_SPEC.md`). Um caixote tem de 92 a 132 unidades; uma árvore, até 623.
- `x = 0` é o meio do objeto e `y = 0` é o chão.
- `box` contém o desenho inteiro, com contorno e brilho. `solid` é a caixa de colisão, centrada e apoiada no chão. No carro ela vai até a linha do capô; no banco, até o assento.

## Sorteio

O mesmo LCG dos cenários (`STAGES.md` §Sorteio), com o estado inicial `mix((seed + (i + 1) * 1000003) mod 2^32)`, onde `i` é a posição do tipo na lista. `mix` é o finalizador do MurmurHash3 em 32 bits. Sem ele, sementes vizinhas (1, 2, 3…) davam objetos quase iguais.

- **Acrescente tipos só no fim da lista** e não reordene: a posição entra no sorteio.
- `lit` só troca cores e brilhos. O sorteio é o mesmo com a luz acesa ou apagada.
- Valores de referência (testados nos dois lados), primeiro estado: tipo 0 com semente 1 dá 2146381610; com semente 2, 197711085.

## Texto do SVG

Mesmo texto nos dois renderizadores, números sempre por `fmt`/`num`. Só `<rect>`, `<ellipse>` e `<path>` (M, L, H, V, C, Q, Z), com `opacity` nos brilhos. A ordem de cada atributo e de cada sorteio está em `prop.ts`: ele é o contrato. No GDScript, as medidas são `float`, porque `int / int` trunca.

Goldens em `tests/golden/props/<tipo>.svg`: uma folha por tipo, uma linha por semente (1 a 24, luz acesa nas múltiplas de 4), com `box` e `solid` no `id` do grupo.

Mude `PROP_VERSION` (TS e GDScript) quando o desenho mudar de propósito.

## Godot: nó PalitoProp

```gdscript
var crate := PalitoProp.new()
crate.load_prop("res://props/crate_1.prop.json")   # ou kind/prop_seed/lit no inspetor
crate.character_height = 192                        # o target_height dos personagens
crate.position = Vector2(400, 600)                  # o chão, no meio do objeto
add_child(crate)
```

- **`character_height`**: use o `target_height` dos personagens. O objeto sai na proporção deles.
- **Colisão:** os sólidos criam um `StaticBody2D` com um retângulo do tamanho certo, já no `_ready`. `solid = false` tira o corpo; `collision_layer` muda a camada. `solid_rect()` devolve a caixa em pixels, para quem quiser montar o próprio corpo (caixa que se empurra, por exemplo).
- **`facing = -1`** espelha o objeto. Não use escala negativa no nó, que atrapalha a física.
- **Pixel art:** `pixel_size` e `pixel_colors`, os mesmos dos personagens (`PIXEL_ART.md`).
- **À noite:** use `lit = true` nos que têm luz e escureça os outros com `modulate` (a demo usa `#7f88b8`).
- Sprite e corpo são filhos internos e não vão para a cena salva. Não há cache em disco: o desenho é pequeno e é rasterizado numa thread. Sinal `baked` e `is_baked`.
- A ordem na árvore (ou `z_index`) decide quem fica na frente. Ponha os objetos antes do jogador para ele passar na frente.

Demos: `main.tscn` (objetos com colisão) e `stage_demo.tscn` (objetos na calçada, trocando com o tema e a hora).

## Ferramenta web

A seção **Objetos** (`apps/web/src/props.ts`, link no cabeçalho ou `#objetos`) mostra os 21 tipos com a semente atual. **Sortear objetos** troca a semente. A prévia põe o objeto ao lado do personagem atual, na mesma escala, com a opção de mostrar a colisão. Ela permite copiar ou baixar o `prop.json`. A escolha fica no `localStorage` (`palito.prop`).

## Novo tipo

1. Acrescente o tipo no **fim** de `PROP_KINDS` e a função de desenho em `prop.ts`. Declare em `made(svg, alcance, topo, …)` uma área que contenha o desenho inteiro.
2. Porte para `palito_prop_renderer.gd` (`KINDS`, `_draw` e a função) e inclua o id no `@export_enum` de `palito_prop.gd`.
3. `npm test && npm run golden:update && npm run sync:godot && npm run test:godot`, e olhe a folha nova em `tests/golden/props/`.
