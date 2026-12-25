# Especificação do renderizador (contrato)

Este documento é o **contrato** entre `packages/core` (TypeScript) e `godot/addons/palito/core` (GDScript). As duas implementações recebem `(catalog, character, pose, view)` e devem produzir **o mesmo SVG**. Os testes de paridade em `TESTING.md` comparam os dois com tolerância numérica.

A referência visual é `renderSide()` em `prototype/index.html`. Quando este documento e o protótipo divergirem, **vale este documento**. Abra uma issue se a divergência parecer erro.

`RENDERER_VERSION = 1`. Incremente sempre que a saída mudar: isso invalida os caches no jogo.

---

## 1. Constantes

```
INK = "#1d1d22"      LW = 4
VIEWBOX = (-10, -40, 220, 356)
SHOULDER = (100, 144)   HIP = (100, 212)
ARM = (34, 32)          LEG = (40, 42)          # vindo de bodies.default.bones
HEAD_C = (100, 76)  HEAD_R = 44  HEAD_PIVOT = (100, 120)
LEAN_PIVOT = (100, 300)  SHADOW = cx 100, cy 305, rx 42, ry 6, opacity .12
ARM_W = 7   LEG_W = 8   NECK = [(100,112),(100,140)] w 7
TORSO_RECT = x 89 y 134 w 22 h 84 rx 10
FACE_T = "translate(121 0) scale(.72 1) translate(-100 0)"
```

## 2. Números

Toda coordenada ou medida calculada vai para o texto via `fmt(v)`:

```
fmt(v):
  r = sign(v) * floor(abs(v) * 10 + 0.5) / 10      # meio para longe de zero
  if r == 0: r = 0                                  # elimina -0
  return string com exatamente 1 casa decimal       # "12.0", "-3.5"
```

Ângulos em `rotate()` também usam `fmt`. Valores fixos dos fragmentos são copiados como estão (o build já os normalizou). Trigonometria em `float64` nos dois lados. As funções usam radianos: `rad = deg * PI / 180`.

## 3. Cores

```
lum(h)  = (R*.299 + G*.587 + B*.114) / 255             # R,G,B de "#rrggbb"
shade(h, a):  para cada canal v:
    a > 0:  v' = v + (255 - v) * a
    a <= 0: v' = v * (1 + a)
    v' = clamp(round_half_away(v'), 0, 255)
  retorna "#rrggbb" minúsculo
det(h)  = lum(h) > .55 ? shade(h, -.16) : shade(h, .22)  # tom de detalhe
dk(h)   = shade(h, -.20)                                # tom "de trás"
```

**Tom por slot:** nos slots `arm_far`, `arm_far_garment`, `leg_far`, `shoe_far` e `leg_far_garment`, use:

- `color' = dk(color)`
- `skin' = dk(skin)`
- `detail'` depende do tipo de camada (regra herdada do protótipo, mantida para os testes de comparação passarem):
  - em `sleeve` e `legwear`: `dk(det(color))`;
  - em `svg`, `foot` e `held_item`: `det(dk(color))`.

Nos demais slots, `color`, `det(color)` e `skin`.

`light(c) = lum(c) > .85 ? "#e7e3da" : "#ffffff"`: cor da sola do tênis, para que o tênis branco não suma. É calculada sobre a cor **do slot**, já escurecida nos slots de trás.

Substituição de tokens nos fragmentos: `{{color}}`, `{{detail}}`, `{{light}}`, `{{skin}}` e `{{ink}}` são trocados pelos valores do slot. Faça a troca por texto simples, sem regex de captura.

## 4. Primitivas (formato exato do texto)

A ordem dos atributos é fixa. `P(pts)` gera os pontos no formato `"x,y x,y …"` usando `fmt`.

```
line(pts, w, c)  = <polyline points="P" fill="none" stroke="c" stroke-width="w" stroke-linecap="round" stroke-linejoin="round"/>
tube(pts, w, c)  = line(pts, w + 2*LW, INK) + line(pts, w, c)
path(d, fill, sw=LW) = <path d="d" fill="fill" stroke="#1d1d22" stroke-width="sw" stroke-linejoin="round" stroke-linecap="round"/>
```

`w` é escrito como número simples (`"15"`, `"23"`), sem `fmt`, porque é inteiro. Se não for inteiro, use `fmt`.

```
limb(o, a1, a2, l1, l2) -> [o, k, e]           # ver RIG_AND_ANIMATION.md
lerp(a, b, t) = a + (b - a) * t
cut(L, t0, t1):                                  # L = [o, k, e]; t em [0, 2]
  at(t) = t <= 1 ? lerp(L0, L1, t) : lerp(L1, L2, t - 1)
  out = [at(t0)]; if t0 < 1 < t1: out += [L1]; out += [at(t1)]
```

## 5. Slots e ordem de desenho (vista `side`)

Os slots são desenhados em ordem crescente de `z`. Cada slot vira `<g id="<slot>"[ transform="…"]>…</g>` e é **omitido** se estiver vazio. O atributo `id` só sai quando `options.ids = true`; os testes e a exportação para edição usam `true`, o baking no jogo usa `false`.

| z | slot | conteúdo | transform |
|---|---|---|---|
| 10 | `hair_back` | camadas da peça | cabeça |
| 15 | `hood_back` | camadas da peça | — |
| 20 | `arm_far` | **corpo:** `tube(armFar, ARM_W, skin')` | — |
| 22 | `arm_far_garment` | camadas | — |
| 30 | `leg_far` | **corpo:** `tube(legFar, LEG_W, skin')` | — |
| 32 | `shoe_far` | camadas (`foot` / `bare_foot`) | — |
| 34 | `leg_far_garment` | camadas | — |
| 40 | `torso` | **corpo:** `tube(NECK, 7, skin)` + rect do tronco (`fill=skin`, contorno INK/LW), com as medidas do corpo (§Corpos) | — |
| 50 | `leg_near` | **corpo:** `tube(legNear, LEG_W, skin)` | — |
| 52 | `shoe_near` | camadas | — |
| 54 | `bottom` | camadas | — |
| 60 | `top` | camadas | — |
| 70 | `body_accessory` | camadas | — |
| 78 | `held_item` | camadas (`held_item`); atrás do braço, para a mão cobrir o cabo | — |
| 80 | `arm_near` | **corpo:** `tube(armNear, ARM_W, skin)` | — |
| 82 | `arm_near_garment` | camadas | — |
| 90 | `head` | **corpo:** `<circle cx="100" cy="76" r="44" fill="skin" stroke="#1d1d22" stroke-width="4"/>`, depois as camadas de `species` | cabeça |
| 92 | `face` | camadas | cabeça + `FACE_T` |
| 93 | `face_overlay` | camadas | cabeça + `FACE_T` |
| 94 | `hair_front` | camadas | cabeça |
| 96 | `eyewear` | camadas | cabeça + `FACE_T` |
| 98 | `hat` | camadas | cabeça |

- Transform da cabeça: `rotate(fmt(tilt) 100 120)`. Se `headY` (§Corpos) não for 0, vem antes `translate(0 fmt(headY)) `.
- "cabeça + FACE_T": o da cabeça, seguido de ` translate(121 0) scale(.72 1) translate(-100 0)`.
- Dentro de um slot, as camadas vêm na ordem das categorias: `species`, `hair`, `hat`, `face`, `top`, `bottom`, `shoes`, `item`, `accessory`. Entre acessórios, vale a ordem do array `parts.accessories`. Dentro de uma peça, vale a ordem de `layers`.
- O rect do tronco é **sempre** desenhado no slot `torso`. A blusa (slot `top`) cobre o tronco por cima.

### Vista `front`

Para diálogos e cutscenes. Mesmos slots, em outra ordem (`FRONT_SLOTS`), do fundo para a frente:

`hair_back`, `hood_back`, `leg_far`, `leg_near`, `shoe_far`, `shoe_near`, `torso`, `leg_far_garment`, `bottom`, `arm_far`, `arm_far_garment`, `held_item`, `arm_near`, `arm_near_garment`, `top`, `body_accessory`, `head`, `face`, `face_overlay`, `hair_front`, `eyewear`, `hat`.

`*_far` é o lado esquerdo de quem olha; `*_near`, o direito, onde fica o item. O que muda em relação à lateral:

- **Raiz dos membros:** ombro em x = 100 ± 17·torso.x e quadril em x = 100 ± 10·torso.x (− para `far`, + para `near`).
- **Cores:** não há tom de trás; `*_far` usa as cores normais.
- **Transform:** `face`, `face_overlay` e `eyewear` recebem só o da cabeça, sem `FACE_T`.
- **Tronco nu:** meia largura 14·torso.x no lugar de 11, e raio do canto `min(12, 14*torso.x)`.
- **`legwear`:** as linhas e os `cuff` são desenhados nas duas pernas, primeiro `leg_far`, depois o `limb` da camada, dentro do mesmo contorno (as duas linhas `INK`, o cós, as duas linhas de cor, os dois `cuff`). A camada `sleeve` da perna de trás também é desenhada, por baixo.
- **`foot`:** em `leg_far`, o transform termina com ` scale(-1 1)`: os pés apontam cada um para um lado.
- **`bare_foot`:** a ponta fica em `(e.x ± 7, e.y + 3)`.
- **`held_item`:** giro fixo de 20°, qualquer que seja a pose do braço.

### Corpos

`catalog.bodies[character.body]` (senão, `default`) dá as medidas. Implementação: `packages/core/src/body.ts` e `PalitoRenderer.body_shape`.

```
fit(x, y) = (100 + (x - 100) * torso.x, hip + (y - 212) * torso.y)   # do corpo padrão para este
ombro  = fit(100, 144)            quadril = (100, hip)
headY  = fit(100, 140).y - 140 + head
NECK   = (100, 112 + headY) → (100, 140 + headY)
tronco = rect x num(100 - 11*torso.x)  y num(hip - 78*torso.y)  width num(22*torso.x)  height num(84*torso.y)
         rx num(min(10, 11*torso.x))
escala do bob = (leg[0] + leg[1]) / 82
```

- Padrões: `hip` 212, `torso` [1, 1], `head` 0, `limb_width` [0, 0], `shadow` 1. Com eles, o texto é idêntico ao de antes dos corpos.
- `limb_width` [braço, perna] soma na largura do membro **e** da roupa dele: `ARM_W`, `LEG_W`, o `width` de `sleeve` e `legwear` e o 8 de `bare_foot`.
- `svg` e o `waist` de `legwear` usam `layer.fits[character.body]`, quando existe, no lugar de `views` e `waist`. O build gera esses textos (`ASSET_FORMAT.md` §Tipos de corpo); o renderizador não calcula nada.

### Peças e cores

- A peça é achada por `id` ou por um de seus `aliases`. Id desconhecido é **erro** (`peça desconhecida: "<id>"`); valide o personagem antes de renderizar.
- Cor da peça: `part.color`, senão `default_color`, senão `INK`.
- Camada `svg`/`foot`/`held_item` sem fragmento `front` usa o `side` na vista frontal. Sem fragmento nenhum que sirva, não desenha nada.

### Visibilidade

Uma camada é pulada se a camada ou a peça tiver `hidden_by` com alguma tag presente no conjunto de tags de **todas** as peças equipadas.

## 6. Tipos de camada

`limb(name)` é o resultado de `limb()` para `arm_near`, `arm_far`, `leg_near` ou `leg_far` com a pose atual.

**`svg`:** cole o fragmento de `views[view]` com os tokens trocados. Na vista lateral, com `pose.bob` ≥ 30 (`LOW_BOB`, antes da escala do corpo) e se a camada tiver `views.low`, use esse no lugar do `side`; vale também para `fits`.

**`sleeve`** (`limb`, `length`, `width`, `cuff?`):

```
s = tube(cut(L, 0, length), width, color)
if cuff: s += tube(cut(L, cuff.from, cuff.to), width + cuff.extra_width, detail)
```

Valores do protótipo:

| Uso | Parâmetros |
|---|---|
| Manga curta | `length .58`, `width 17`, sem `cuff` |
| Manga de vestido | `.5`, `17` |
| Manga longa | `1.82`, `15`, `cuff {from 1.7, to 1.84, extra_width 1}` |
| Perna de trás da bermuda | `1.3`, `17`, `cuff {1.16, 1.32, 3}` |
| Perna de trás da calça | `1.9`, `15` |

**`legwear`** (slot `bottom`; `limb`, `length`, `width`, `cuff?`, `waist`): um contorno único para o cós e a perna.

```
p = cut(L, 0, length)
s  = <path d="waist" fill="#1d1d22" stroke="#1d1d22" stroke-width="8" stroke-linejoin="round"/>
s += line(p, width + 2*LW, INK)
s += <path d="waist" fill="color"/>
s += line(p, width, color)
if cuff: s += tube(cut(L, cuff.from, cuff.to), width + cuff.extra_width, detail)
```

**`foot`** (`limb`, fragmento local): `e` = ponta do membro.

```
<g transform="translate(fmt(e.x) fmt(e.y))"> fragmento </g>
```

**`bare_foot`** (`limb`): `tube([e, (e.x + 8, e.y + 2)], 8, skin_do_slot)`.

**`chain`** (`shape[view]`: `root`, `lengths` com 2 ou 3 valores, `widths` com um a mais; `flex`, padrão 1): capa e cabelo solto. Implementação: `packages/core/src/chain.ts` e `PalitoChain`. Sem `shape.front`, vale `shape.side`.

```
# no slot hood_back (capa), antes de tudo, o corpo:
root' = fit(root);  lengths *= (296 - root'.y) / (296 - root.y);  widths *= torso.x

a[i]   = pose.sway[i] * flex                          # 0 sem sway; + = para trás
P[0]   = root;  P[i+1] = P[i] + lengths[i] * (-sin a[i], cos a[i])
m[i]   = média de a[i-1] e a[i] (nas pontas, o único que existe)
L[i], R[i] = P[i] -/+ widths[i]/2 * (cos m[i], sin m[i])
hem    = P[n] + 0.2 * widths[n] * (-sin a[n-1], cos a[n-1])
d      = M L[0] curva(L) Q hem R[n] curva(R de baixo para cima) Z      → path(d, color)
dobra  = M P[0] curva(P[0..n-1], lerp(P[n-1], P[n], 0.7))              → traço detail, largura 3, ponta redonda
```

`curva` é Catmull-Rom em Bézier: de `b` a `c`, com vizinhos `a` e `e` (repetidos nas pontas), ` C(b + (c-a)/6) (c - (e-b)/6) (c)`. Todos os números via `fmt`.

**`held_item`** (`limb`, fragmento local): `e` = ponta do membro; `[a1, a2]` = ângulos do membro na pose.

```
<g transform="translate(fmt(e.x) fmt(e.y)) rotate(fmt(90 - (a1 + a2)))"> fragmento </g>
```

## 7. Montagem de um personagem

```
renderCharacter(cat, char, pose, view, {ids}):
  out  = <ellipse cx="100" cy="305" rx="fmt(42*shadow*corpo.shadow)" ry="fmt(6*shadow)" fill="#000" opacity=".12"/>
  out += <g transform="rotate(fmt(lean) 100 300) translate(0 fmt(bob*corpo.bob))">
  for slot in (FRONT_SLOTS se view = front, senão SLOTS por z): out += slotGroup(slot)   # omitido se vazio
  out += </g>
```

Para um SVG isolado, envolva com:

`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 220 356" width="220" height="356">…</svg>`.

## 8. Folha de sprites (sheet)

Entradas: lista de animações (na ordem pedida) e a escala `s = target_height / 356`.

```
cw = ceil(220 * s)        ch = ceil(356 * s)          # tamanho da célula em px, inteiro
cols = max(frames das animações)   rows = número de animações
ux = cw / s               uy = ch / s                  # célula em unidades da prancheta
W = cols * ux             H = rows * uy
<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 fmt(W) fmt(H)" width="fmt(W)" height="fmt(H)">
  for row, anim: for i in 0..anim.frames-1:
    pose = sample(anim, i / anim.frames)
    <g transform="translate(fmt(i*ux) fmt(row*uy))"> renderCharacter(...) </g>
</svg>
```

Sem lista explícita, as animações vêm em ordem alfabética de id. `origin` nos metadados é `(110*s, 336*s)` sem arredondar.

Rasterize com escala `s`. Assim cada célula ocupa exatamente `cw × ch` px, sem acumular desvio. O quadro `i` da linha `row` fica no retângulo `(i*cw, row*ch, cw, ch)`. A origem do personagem (pé) fica em `(110*s, 336*s)` dentro da célula.

Com a opção `snap` (só no pixel art, `PIXEL_ART.md` §2), a pose de cada quadro passa antes por `snapPose(pose, target_height, corpo.bob)`. O resto da folha é igual.

Se `cols*cw` ou `rows*ch` passar de 16384 px, divida em **uma folha por animação** (páginas). Os metadados registram a página de cada animação.

## 9. Metadados da folha

```json
{
  "format": "palito.sheet/1",
  "renderer": 1,
  "catalog_hash": "sha256-…",
  "cell": [110, 178],
  "origin": [55, 168],
  "pages": [ { "file": "<hash>_0.png", "size": [880, 1068] } ],
  "animations": {
    "walk": { "page": 0, "row": 1, "frames": 8, "fps": 8.89, "loop": true }
  }
}
```

`fps = frames / duration`, sem arredondar.
