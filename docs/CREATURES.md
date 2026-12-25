# Criaturas

Inimigos e bichos já animados: gosma, morcego, aranha, bicho de quatro patas, monstro, robô… O jogo recebe um `creature.json` com **tipo e semente**, desenha a criatura e gera todas as animações em tempo de execução. A mesma semente sempre gera a mesma criatura, no navegador e no Godot.

Elas não usam o esqueleto dos personagens (`RIG_AND_ANIMATION.md`): cada tipo tem corpo e movimento próprios, calculados por código. Não há SVG de arte nem créditos de terceiros.

## Arquivos

| Caminho | O que é |
|---|---|
| `packages/core/src/creature.ts` | Gerador em TS (implementação de referência). |
| `packages/core/src/draw.ts` | Primitivas de texto SVG, comuns a criaturas e objetos (`PROPS.md`). |
| `godot/addons/palito/core/palito_creature_renderer.gd` | Port 1:1 em GDScript (`PalitoCreatureRenderer`). As primitivas estão em `palito_draw.gd`. |
| `godot/addons/palito/nodes/palito_creature.gd` | Nó `PalitoCreature`. |
| `godot/demo/scenes/enemy.gd` | Inimigo de exemplo: patrulha, ataca e é derrotado com um pulo na cabeça. |
| `schemas/creature.schema.json` | Schema do `creature.json`. |

## creature.json

```json
{ "format": "palito.creature/1", "kind": "monster", "seed": 7 }
```

`seed` vai de 0 a 4294967295.

## Tipos

| `kind` | Nome | O que a semente escolhe |
|---|---|---|
| `slime` | Gosma | tamanho, 1 a 3 olhos, boca, chifres, folha ou antenas |
| `flyer` | Voador | morcego, abelha ou pássaro |
| `crawler` | Rastejante | aranha, caranguejo ou besouro, com 6 ou 8 patas |
| `beast` | Quadrúpede | proporções, orelhas, rabo, juba, chifre, listras ou manchas |
| `monster` | Monstro | altura, 1 a 3 olhos, chifres, espinhos, barriga |
| `bot` | Máquina | rodas, esteira ou foguete; cabeça, antena, garra ou canhão |

## Animações

Todas as criaturas têm as cinco, sempre olhando para a direita:

| `id` | Na web | Quadros | Repete | Duração |
|---|---|---|---|---|
| `idle` | Esperar | 10 | sim | 0,6 a 1,8 s, conforme o tipo |
| `walk` | Andar | 12 | sim | 0,45 a 0,9 s, conforme o tipo |
| `attack` | Atacar | 8 | não | 0,5 s |
| `hurt` | Dano | 4 | não | 0,25 s |
| `defeat` | Derrota | 8 | não | 0,6 s; o último quadro é a criatura caída |

A criatura anda **no lugar**: quem a move é o jogo. O avanço do ataque (até 34 unidades) e o recuo do dano fazem parte do desenho.

`drawCreature(criatura, animação, p)` desenha qualquer instante, com `p` de 0 a 1. Nos ciclos, o quadro `i` é `i / quadros`; nas outras, `i / (quadros - 1)`.

## Medidas

- Mesma escala do personagem, que tem 356 unidades de prancheta (`RENDERING_SPEC.md`). `x = 0` é o meio da criatura e `y = 0` é o chão.
- Cada tipo tem uma prancheta fixa (`board`) que contém todos os quadros de todas as sementes.
- `body` é a caixa do corpo na pose parada, centrada em `x = 0`. Serve para colisão e dano, e **não muda com a animação**. No voador, ela fica no ar: o centro do corpo está 148 unidades acima do chão.

## Sorteio

Igual ao dos objetos (`PROPS.md` §Sorteio), com o estado inicial `mix((seed + (i + 101) * 1000003) mod 2^32)`, onde `i` é a posição do tipo na lista.

- **Acrescente tipos só no fim da lista** e não reordene.
- Cada função faz todos os sorteios no começo, na mesma ordem. A animação não pode mudar o sorteio.
- Valores de referência (testados nos dois lados), primeiro estado: tipo 0 com semente 1 dá 2411308865; com semente 2, 3526890094.

## Texto do SVG

O mesmo dos objetos, mais `<g transform>` com `translate` e `rotate`. A ordem de cada atributo e de cada sorteio está em `creature.ts`: ele é o contrato. No GDScript, as medidas são `float`, porque `int / int` trunca.

Goldens em `tests/golden/creatures/<tipo>.svg`: 16 sementes (linhas) × 5 animações (colunas), com um quadro diferente por semente e `body` no `id` do grupo.

Mude `CREATURE_VERSION` (TS e GDScript) quando o desenho mudar de propósito.

## Godot: nó PalitoCreature

```gdscript
var creature := PalitoCreature.new()
creature.load_creature("res://creatures/monster_7.creature.json")  # ou kind/creature_seed no inspetor
creature.character_height = 192                                     # o target_height dos personagens
add_child(creature)
creature.act("walk")
```

- **É só o visual** (um `AnimatedSprite2D`), como o `PalitoCharacter`. Ponha dentro de um `CharacterBody2D` ou `Area2D` e acrescente `creature.body_shape()`, que devolve a colisão do tamanho do corpo. `body_rect()` devolve a caixa em pixels.
- **`act(id)`** toca uma animação do começo e pode ser chamada antes de a imagem ficar pronta. Use `animation_finished` para voltar a andar depois do ataque ou apagar o inimigo depois da derrota.
- **`facing = -1`** vira para a esquerda.
- **Pixel art:** `pixel_size` e `pixel_colors`, os mesmos dos personagens (`PIXEL_ART.md`).
- Sinal `baked` e `is_baked`. Os quadros são gerados numa thread (cerca de 35 ms com 192 px de altura, num Mac M4 Pro). Criaturas iguais dividem a mesma textura. Não há cache em disco.

### Inimigo pronto para copiar

`godot/demo/scenes/enemy.gd` mostra o inimigo completo:

```gdscript
var enemy := preload("res://scenes/enemy.gd").new()
enemy.setup("beast", 3, 192)       # tipo, semente e target_height dos personagens
enemy.position = Vector2(900, 600)  # o chão
add_child(enemy)
```

Ele patrulha 260 px para cada lado (`patrol`), vira na parede e na beirada, ataca quem encosta de lado e é derrotado com um pulo na cabeça. Golpes e tiros do jogador chamam `defeat()`; `hit_rect()` dá o corpo no espaço da cena e o grupo `enemies` acha todos. O jogador precisa estar no grupo `player`, na camada de física 1, e ter um método `hurt(from: Vector2)`.

Demo: `main.tscn` tem um inimigo de cada tipo.

## Ferramenta web

A seção **Criaturas** (`apps/web/src/creatures.ts`, link no cabeçalho ou `#criaturas`) mostra os 6 tipos com a semente atual. **Sortear criaturas** troca a semente. A prévia anima a criatura ao lado do personagem atual, na mesma escala, com botões para cada animação, para congelar e para mostrar o corpo. Ela permite copiar ou baixar o `creature.json`. A escolha fica no `localStorage` (`palito.creature`).

## Novo tipo

1. Acrescente o tipo no **fim** de `CREATURE_KINDS`, com a prancheta e as durações, e a função de desenho em `creature.ts`. Ela tem que responder às cinco animações.
2. Porte para `palito_creature_renderer.gd` (`KINDS`, `_draw` e a função) e inclua o id no `@export_enum` de `palito_creature.gd`.
3. `npm test && npm run golden:update && npm run sync:godot && npm run test:godot`, e olhe a folha nova em `tests/golden/creatures/`.
