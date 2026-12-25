# Formato das peças (assets)

## Organização

```
assets/src/
├─ palettes.json                 # paletas sugeridas (pele, cores gerais)
├─ color_sets.json               # conjuntos de cores prontos
├─ bodies/default.json           # comprimentos de ossos e pontos fixos
├─ animations/side/*.json        # ver RIG_AND_ANIMATION.md
└─ parts/
   └─ <category>/<id>/
      ├─ def.json                # definição (obrigatório)
      ├─ side.svg                # fragmento(s) da vista lateral
      ├─ side_back.svg           # (quando a peça tem camada de trás)
      └─ preview.png             # opcional, gerado pela ferramenta
```

O build (`npm run build:catalog`) valida tudo contra `schemas/asset.schema.json` (erros saem como `caminho: problema`, por exemplo `layers[0].slot: valor não permitido`), sanitiza os SVGs e gera `assets/dist/catalog.json`, com os fragmentos já embutidos como texto.

## Categorias e slots

Cada peça pertence a **uma categoria** e desenha uma ou mais **camadas**. Cada camada vai num **slot**. A ordem dos slots é fixa e está em `RENDERING_SPEC.md` §Slots.

| Categoria | Quantas por personagem | Slots permitidos |
|---|---|---|
| `species` ("Tipo") | 0–1 | `hair_back`, `hood_back`, `head` |
| `hair` | 0–1 | `hair_back`, `hair_front` |
| `hat` | 0–1 | `hair_back` (fundo de um capacete), `hat` |
| `face` | 1 (obrigatória) | `face` |
| `top` | 0–1 | `hood_back`, `arm_far_garment`, `top`, `arm_near_garment` |
| `bottom` | 0–1 | `leg_far_garment`, `bottom` |
| `shoes` | 1 (`barefoot` conta como peça) | `shoe_far`, `shoe_near` |
| `item` ("Na mão") | 0–1 | `held_item` |
| `accessory` | 0–n | `hood_back` (o que vai nas costas, na vista frontal), `body_accessory`, `eyewear`, `face_overlay` |

### Tipos de personagem (`species`) e conjuntos

Um tipo muda a cabeça, as orelhas, as antenas ou o rabo sobre o **mesmo esqueleto**, então herda todas as animações, roupas, cabelos e chapéus. Sem `species`, o personagem é uma pessoa. As orelhas e antenas vão em `hair_back`, o rabo em `hood_back` e uma cabeça de outro formato em `head`, que é desenhada por cima do círculo do corpo e precisa cobri-lo. Use `{{skin}}` onde o desenho continua o corpo.

Peças que combinam levam a mesma tag `kind_*` (ex.: `kind_robot` em `robot`, `robot_face` e `robot_body`). As tags não impedem misturar nada à mão; servem para:

- **Sortear:** um em cada quatro sorteios monta um conjunto; os outros três não usam peças com `kind_*`.
- **Pele:** `palettes.json` pode ter uma lista com o nome da tag. Os tons aparecem na aba Pele enquanto uma peça do conjunto estiver em uso.

Conjuntos atuais: `kind_cat`, `kind_rabbit`, `kind_robot`, `kind_alien`, `kind_pumpkin`, `kind_skeleton` e `kind_zombie` (só rosto e roupa) e `kind_astronaut` (traje e capacete).

### Itens na mão (`item`)

Espada, machado, martelo, taco, varinha e pistola laser. O item acompanha a mão em qualquer animação (`RIG_AND_ANIMATION.md` §Itens na mão). A etiqueta `ranged` marca os que atacam de longe: eles combinam com a animação `shoot`; os outros, com `attack_sword`.

### Tipos de corpo

Desenhe as peças **só para o corpo padrão**. O build gera as versões dos outros corpos em `fits`, mexendo nas coordenadas e não na escala, para o contorno continuar com 4 px (`packages/validate/src/fit.ts`):

- Vale para os slots presos ao tronco: `hood_back`, `bottom`, `top` e `body_accessory`. Mangas e pernas já seguem os ossos, e o que fica na cabeça desce junto com ela.
- Círculos e cantos arredondados mantêm o raio, então botões continuam redondos.
- Um desenho com `transform` é esticado inteiro, e o contorno estica junto. Prefira coordenadas diretas nesses slots.

Um corpo novo é um arquivo em `assets/src/bodies/<id>.json`: `bones`, `hip`, `torso`, `head`, `limb_width` e `shadow` (`RIG_AND_ANIMATION.md` §Ossos). Todas as peças passam a servir nele; confira se nada sai da prancheta com `tools/test/bodies.test.ts`.

### Conjuntos de cores (`color_sets.json`)

Cada conjunto tem nome e uma cor para `hat`, `top`, `bottom`, `shoes`, `item` e `accessory`; o build falha se faltar alguma. Aplicar um conjunto só troca a cor das peças coloríveis já equipadas: pele, tipo, cabelo e rosto ficam. O `character.json` guarda as cores, não o nome do conjunto, então o formato não muda e dá para ajustar cada cor depois.

```json
"team_blue": {
  "name": { "pt-BR": "Time azul", "en": "Blue team" },
  "colors": { "hat": "#3f6fa8", "top": "#3f6fa8", "bottom": "#ffffff", "shoes": "#1d1d22", "item": "#3f6fa8", "accessory": "#3f6fa8" }
}
```

Atuais: `forest`, `ocean`, `fire`, `ice`, `candy`, `desert`, `night`, `royal`, `team_red` e `team_blue`. A ordem do arquivo é a das telas. Evite calça em `#1d1d22`: é a cor do contorno, e as duas pernas viram uma só.

## `def.json`

```json
{
  "id": "hoodie",
  "category": "top",
  "name": { "pt-BR": "Moletom", "en": "Hoodie" },
  "colorable": true,
  "default_color": "#6b5bd2",
  "tags": ["long_sleeves"],
  "hidden_by": [],
  "excludes_tags": [],
  "layers": [
    { "slot": "hood_back",        "type": "svg",    "views": { "side": "side_hood.svg" } },
    { "slot": "arm_far_garment",  "type": "sleeve", "limb": "arm_far",  "length": 1.82, "width": 15, "cuff": { "from": 1.7, "to": 1.84, "extra_width": 1 } },
    { "slot": "top",              "type": "svg",    "views": { "side": "side.svg" } },
    { "slot": "arm_near_garment", "type": "sleeve", "limb": "arm_near", "length": 1.82, "width": 15, "cuff": { "from": 1.7, "to": 1.84, "extra_width": 1 } }
  ],
  "credits": [
    { "file": "side.svg", "authors": ["Nome"], "licenses": ["CC-BY-4.0"], "urls": ["https://..."], "notes": "" }
  ]
}
```

| Campo | Obrigatório | Descrição |
|---|---|---|
| `id` | sim | `snake_case`, único no catálogo. Nunca renomeie; use `aliases` para manter ids antigos. |
| `category` | sim | ver tabela acima |
| `name` | sim | nomes exibidos, por idioma |
| `colorable` | sim | se o usuário escolhe a cor |
| `default_color` | se `colorable` | `#rrggbb` |
| `tags` | não | marcas que outras peças podem consultar (ex.: `covers_top` num chapéu) |
| `hidden_by` | não | **na camada ou na peça**: some se qualquer peça equipada tiver uma dessas tags |
| `excludes_tags` | não | a interface impede equipar junto com peças com essas tags |
| `layers` | sim | lista de camadas (ver tipos abaixo) |
| `aliases` | não | ids antigos que apontam para esta peça |
| `credits` | sim | ao menos um item por arquivo de arte. Peças só procedurais (sem `.svg`, como `pants` e `barefoot`) creditam o próprio `def.json` |

### Tipos de camada

| `type` | Para quê | Parâmetros |
|---|---|---|
| `svg` | fragmento desenhado à mão, em coordenadas da prancheta | `views.<view>`: arquivo |
| `sleeve` | tubo com contorno ao longo de um membro, partindo da raiz | `limb`, `length` (0–2, ver `cut`), `width`, `cuff` (opcional: `{ "from", "to", "extra_width" }`, ver `RENDERING_SPEC.md` §6) |
| `legwear` | perna de calça unida ao cós, com contorno único (só no slot `bottom`) | `limb`, `length`, `width`, `cuff` (como em `sleeve`), `waist` (path; padrão `M83 202 H117 V219 H83 Z`) |
| `foot` | fragmento repetido na ponta de um membro (sapato) | `limb`, `views.<view>`: arquivo em **coordenadas locais do pé** |
| `held_item` | item na mão: fragmento na ponta do braço, girado com o antebraço | `limb` (`arm_near`), `views.<view>`: arquivo em **coordenadas locais do punho** |
| `chain` | capa ou cabelo que balança (só em `hair_back` e `hood_back`) | `shape.<view>`: `{ "root": [x, y], "lengths": [2 ou 3], "widths": [um a mais] }` na pose parada; `flex` (0 = não balança, padrão 1) |
| `bare_foot` | pezinho procedural na cor da pele | `limb` |

Camadas em slots `*_far*` usam automaticamente o **tom de trás** (cor escurecida). Veja `RENDERING_SPEC.md` §Cores.

### Âncoras implícitas por slot

| Slot | Transformação aplicada pelo renderizador |
|---|---|
| `hair_back`, `hair_front`, `hat` | da cabeça: `rotate(tilt 100 120)` |
| `face`, `face_overlay`, `eyewear` | da cabeça + do rosto: `rotate(tilt 100 120) translate(121 0) scale(.72 1) translate(-100 0)` |
| demais | nenhuma extra (só a do corpo: `lean` e `bob`) |

Isso significa que **rostos, bochechas e óculos são desenhados de frente**, centrados em x = 100, e o renderizador os comprime para o 3/4 de perfil. Assim o mesmo arquivo serve também para a vista frontal.

### Vista frontal (`views.front`)

Usada em diálogos e cutscenes (`RENDERING_SPEC.md` §Vista `front`). Sem `views.front`, a camada usa o desenho lateral, e isso basta para o que é simétrico: rostos, itens, sapatos e quase todos os chapéus. Desenhe o arquivo frontal quando a peça tem lado: cabelo, blusa, saia, mochila, cachecol.

- Nome sugerido: `front.svg` (`front_back.svg` para o que fica atrás da cabeça), com crédito próprio em `def.json`.
- Uma camada pode ter só `front`, sem `side`: ela aparece apenas de frente (é o caso do corpo da mochila, em `hood_back`).
- Mangas, calças e pés são procedurais: não precisam de nada.
- O build ajusta a arte frontal aos tipos de corpo, como na lateral (`fits`).

### Perto do chão (`views.low`)

Peças que passam do quadril (vestido, saia) atravessariam o chão quando o personagem agacha. A camada `svg` pode trazer um terceiro desenho, `low.svg`, usado só na vista lateral quando `bob` ≥ 30 (`crouch` e `sweep`). Desenhe a barra até y = 230, assentada sobre as coxas, que ficam à frente. Sem `low`, vale o `side`.

### Peças que balançam (`chain`)

A capa (`cape`) e o cabelo **Solto** (`loose`) não têm desenho para a parte que voa: só medidas em `shape`, e o renderizador desenha o pano conforme o `sway` da animação (`RIG_AND_ANIMATION.md` §Balanço). Para criar outra:

- `root` é onde o pano prende; esconda-o atrás da cabeça ou do tronco.
- O alcance é limitado pela prancheta: na lateral, a borda esquerda está em x = −10. A capa usa 34 + 34 + 34 a partir de x = 89. `npm test` acusa se algo sair.
- O que não balança (fecho da capa, franja) vai numa camada `svg` normal, na mesma peça.
- Na capa, comprimento e largura acompanham o tipo de corpo sozinhos.

## Fragmentos SVG

Cada `.svg` é um arquivo SVG completo, que abre no Inkscape ou no Figma, com:

- `viewBox="-10 -40 220 356"`, o mesmo da prancheta. Exceção: `foot` usa `viewBox="-20 -30 50 50"` com origem no tornozelo, ponta do pé para +x e sola em y ≈ +10; e `held_item` usa `viewBox="-30 -80 110 110"` com origem no punho e +x ao longo do antebraço.
- Um grupo `<g id="art">` com o desenho. **Só ele** vai para o catálogo.
- Opcionalmente, um `<g id="guide">` com o corpo-fantasma do template (`tools/templates/`). O build descarta esse grupo.

### Tokens de cor

Use tokens em vez de cores fixas onde a cor muda:

| Token | Valor |
|---|---|
| `{{color}}` | cor escolhida para a peça (ou a escurecida, em slots de trás) |
| `{{detail}}` | `det(color)`: tom derivado para barras, fitas e solas |
| `{{ink}}` | `#1d1d22`: contorno |
| `{{skin}}` | cor da pele do personagem |
| `{{light}}` | `#e7e3da` se a cor for quase branca, senão `#ffffff` (sola de tênis) |

Cores fixas (como o amarelo das estrelas do chapéu de mago) podem ficar literais em `#rrggbb`.

### Subconjunto SVG permitido (compatível com ThorVG)

- **Elementos:** `g`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline`, `polygon`.
- **Atributos:** geometria (`d`, `cx`, `cy`, `r`, `rx`, `ry`, `x`, `y`, `width`, `height`, `points`, `x1`, `y1`, `x2`, `y2`), `fill`, `stroke`, `stroke-width`, `stroke-linecap`, `stroke-linejoin`, `stroke-dasharray`, `opacity`, `fill-opacity`, `stroke-opacity`, `transform` (`translate`, `rotate`, `scale`, `matrix`).
- **Cores:** `#rrggbb`, `none` ou token.
- **Proibido (o build falha):** `style`, `class`, CSS, `var()`, `rgba()`/`hsl()`, `<text>`, `<image>`, `<use>`, `filter`, `mask`, `clipPath`, gradientes, `<script>`, `on*`, `href`, entidades externas. O sanitizador (`packages/validate`, reexportado em `tools/sanitize-svg.ts`) remove metadados do Inkscape e do Figma (`inkscape:*`, `sodipodi:*`, `data-*`, `<metadata>`, `<title>`, `<desc>`) e os atributos `id`, normaliza com `fmt()` os números de geometria (`d`, `points`, `cx`…`y2`) e de `transform` (as flags de arco ficam `0`/`1`), aceita `#rgb` convertendo para `#rrggbb` minúsculo e rejeita o resto, com linha e motivo.

## Guia de estilo (obrigatório)

- Contorno principal com `stroke-width="4"` e `{{ink}}`, `stroke-linejoin="round"` e `stroke-linecap="round"`. Detalhes internos (gola, bolso, cadarço) com 2–3,5.
- Cores chapadas: sem sombra interna nem gradiente. Para variação, use `{{detail}}`.
- A cabeça é o círculo (100, 76) de raio 44, com o topo em y = 32. Peças de cabeça devem cobrir o topo sem invadir os olhos (y ≥ 70 é rosto).
- Personagem sempre olhando para a direita. A "nuca" fica do lado esquerdo (x < 100).
- Teste a peça em **todas** as animações no modo de autoria da ferramenta web antes de abrir PR.

## Regras de compatibilidade

- Chapéus `cap`, `beanie`, `top_hat`, `wizard` e `hard_hat` têm a tag `covers_top`.
- As camadas `hair_front` de `spiky` e `hair_back` de `bun` têm `"hidden_by": ["covers_top"]`.
- `bow` e `crown` não cobrem o topo.
- `space_helmet` tem também `covers_head`, que esconde orelhas, antenas e o `hair_back` de `afro`, `long` e `ponytail`.

## Migração do protótipo

O protótipo define as peças em código JavaScript. A Fase 1 converte cada uma para uma pasta em `parts/` (veja a tarefa no `ROADMAP.md`). Ids:

| Categoria | Protótipo → id novo |
|---|---|
| hair | espetado→`spiky`, curto→`fringe`, baguncado→`messy`, rabo→`ponytail`, coque→`bun`, longo→`long`, afro→`afro`, careca→(sem cabelo) |
| hat | bone→`cap`, gorro→`beanie`, cartola→`top_hat`, mago→`wizard`, coroa→`crown`, capacete→`hard_hat`, laco→`bow` |
| face | maroto→`smirk`, feliz→`happy`, risada→`laugh`, neutro→`neutral`, surpreso→`surprised`, bravo→`angry`, sono→`sleepy` |
| top | camiseta→`tshirt`, regata→`tank`, longa→`longsleeve`, moletom→`hoodie`, jaqueta→`jacket`, vestido→`dress` |
| bottom | shorts→`shorts`, calca→`pants`, saia→`skirt` |
| shoes | tenis→`sneakers`, bota→`boots`, descalco→`barefoot` |
| accessory | oculos→`glasses`, mochila→`backpack`, cachecol→`scarf`, blush→`blush` |

Use **as variantes laterais** (`sfront`, `sback` e `sd` no protótipo; `S_T` e `S_X` para blusas; `renderSide` para mochila e cachecol). Onde o protótipo usa `rgba(...)` (lentes dos óculos), troque por `fill="#ffffff" fill-opacity=".25"`.

## Catálogo gerado (`assets/dist/catalog.json`)

```json
{
  "format": "palito.catalog/1",
  "version": "0.1.0",
  "hash": "sha256-…",
  "renderer": 1,
  "bodies": { "default": { … } },
  "palettes": { "skin": ["#ffffff", …], "general": [ … ] },
  "color_sets": { "forest": { "name": { … }, "colors": { … } }, … },
  "assets": {
    "spiky": { "category": "hair", "colorable": true, "default_color": "#1d1d22", "tags": [],
      "layers": [ { "slot": "hair_front", "type": "svg", "hidden_by": ["covers_top"],
                    "views": { "side": "<path d=\"…\" stroke=\"{{ink}}\" …/>" } } ] }
  },
  "animations": { "side": { "walk": { … } } },
  "credits": [ … ]
}
```

`hash` é o sha256 do conteúdo canônico, sem o próprio `hash`. O Godot usa esse valor na chave de cache.
