# Pixel art

Um segundo visual para os mesmos personagens e cenários. O desenho em vetor é convertido em pixels limpos na hora do baking: contorno inteiro, cores chapadas, nada de borda borrada. Dá para usar todas as cores do desenho, uma paleta de 16 cores ou 4 tons de verde.

O visual é do **jogo**, não do personagem: `character.json` e `stage.json` continuam iguais, e o padrão é o vetor.

## Usar no Godot

`PalitoCharacter` e `PalitoStage` têm no Inspector o grupo **Pixel art**:

| Propriedade | Valores | O que faz |
|---|---|---|
| `pixel_size` | 0 a 16 | Quantos pixels de tela cada pixel da arte ocupa. **0 = vetor** (padrão). |
| `pixel_colors` | 0, 16 ou 4 | Todas as cores do desenho, a paleta de 16 ou os 4 tons. Só vale com `pixel_size` maior que 0. |

`target_height` continua sendo a altura na tela: ligar o pixel art não muda o tamanho do personagem nem a colisão.

```gdscript
for node in [$PalitoStage, $Jogador/PalitoCharacter]:
	node.pixel_size = 2
	node.pixel_colors = 16
```

Em `Palito.bake(data, opts)`, use as mesmas chaves em `opts`. Na demo, a tecla **V** troca o visual (`main.tscn` e `stage_demo.tscn`).

### Tamanhos que funcionam

A altura da arte é `target_height / pixel_size`. É ela que decide o resultado:

| Altura da arte | Resultado | Exemplos (`target_height` / `pixel_size`) |
|---|---|---|
| **89** | contorno de exatamente 1 pixel: a melhor | 178 / 2, 267 / 3, 356 / 4 |
| 80 a 178 | boa | 178 / 1 tem contorno de 2 pixels |
| abaixo de 72 | o contorno come o rosto; o nó mostra um aviso no editor | 96 / 2 |

Use o **mesmo `pixel_size`** em todos os personagens, no cenário, nos objetos (`PalitoProp`) e nas criaturas (`PalitoCreature`). Pixels de tamanhos diferentes na mesma tela estragam o visual.

### Tela do jogo

Duas configurações testadas, com a câmera andando, sem nenhum pixel borrado (**Project Settings → Display → Window**, viewport e stretch):

| | Resolução do jogo | Modo | `pixel_size` | Personagem | Cenário |
|---|---|---|---|---|---|
| Mais simples | 1280 × 720 | `canvas_items` | 2 | 178 | 720 |
| Tudo preso à mesma grade de pixels | 640 × 360 | `viewport` | 1 | 89 | 360 |

Nas duas, use `window/stretch/scale_mode = "integer"`: com ampliação quebrada (1,5×, por exemplo), alguns pixels ficam maiores que outros. O filtro `nearest` é ligado pelos próprios nós.

### Pré-geração

O menu **Pré-gerar personagens…** usa `palito/pregenerate/pixel_size` e `palito/pregenerate/pixel_colors` (Configurações do projeto). Precisam ser iguais aos do jogo, como já acontece com as alturas.

## Usar na ferramenta web

Os botões **Vetor · Pixel art · Pixel art, 16 cores · Pixel art, 4 tons** aparecem no criador, em **Cenários**, em **Objetos** e em **Criaturas**, e valem para todos. Mudam a prévia e a **folha PNG** (`<nome>_pixel_sheet.png`, um pixel de imagem por pixel da arte); o JSON é o mesmo. A conversão é a do core, mas o SVG é desenhado pelo navegador: cerca de 1% dos pixels sai diferente da folha do Godot.

## Contrato

`packages/core/src/pixel.ts` e `godot/addons/palito/core/palito_pixel.gd` fazem a mesma conta, só com inteiros: para a mesma imagem de entrada, a saída é **idêntica, pixel a pixel**. Mudou um, mude o outro, os goldens e, se a saída mudar, `PIXEL_VERSION` (entra na chave do cache).

### 1. Tamanho

- Personagem: `altura = max(1, floor(target / size + 0,5))`.
- Cenário: `altura = max(6, ceil(target / (6·size)) · 6)`. Múltiplo de 6: a largura da camada (8/3 da altura) e o chão (5/6) caem em pixels inteiros. Se o alvo não for múltiplo, o cenário passa um pouco dele, para cima; o chão não sai do lugar.

### 2. Encaixe da pose (`snapPose`, só personagens)

Com `u = 356 / altura` (um pixel em unidades da prancheta):

- `bob` é arredondado para múltiplos de `u`;
- `tilt`, para múltiplos de `(u / 88) · 180/π` graus: 1 pixel no topo da cabeça, que fica 88 unidades acima do pescoço.

Metades se afastam do zero. `lean` e os membros não mudam. Sem o encaixe, o rosto muda de desenho a cada quadro. Na folha é a opção `snap` (`RENDERING_SPEC.md` §8).

### 3. Redução (4 × 4 amostras por pixel)

O SVG é rasterizado 4 vezes maior que a arte, em RGBA de 8 bits com alfa reta. Cada bloco 4 × 4 vira um pixel com uma cor que **já existe** no desenho, nunca uma média:

1. **Bloco liso:** se a amostra (2, 2), a amostra (0, 1) (coluna, linha) e a média do bloco forem iguais, o pixel é essa cor. A média é feita em dois passos de 2 × 2, `(a + b + c + d + 2) >> 2` por canal, como o `Image.shrink_x2` do Godot.
2. **Votação:** senão, as 16 amostras são lidas como inteiros de 32 bits com sinal (bytes R, G, B, A na memória) e ordenadas. Alfa ≥ 128 é o bit de sinal, então as amostras sólidas vêm primeiro. Com 8 ou mais sólidas, só elas votam; senão, só as outras. Cada amostra vale 2 votos, ou 3 se for o contorno (`#1d1d22` opaco), para as linhas finas não sumirem. Empate: a que vem primeiro na ordem.

### 4. Paletas

- **16:** `#1d1d22 #ffffff #a0a6ae #3b4468 #e8443a #ff8a3d #ffd23f #4cb86a #256b4d #3f6fa8 #8fcbf0 #6b5bd2 #e85d9e #f0c8a0 #c98e62 #8a5a3b`
- **4:** `#16261c #3d6b4a #8fb56a #dcebb4`

Cada cor vai para a mais próxima (empate: a primeira da lista). Em 4 tons, pela luz, `299·R + 587·G + 114·B`. Em 16, pela distância abaixo, com `r`, `g`, `b` iguais às diferenças de cada canal e `s` à soma dos dois vermelhos:

```
(1024 + s)·r² + 2048·g² + (1534 − s)·b² + 4096·((r − g)² + (g − b)²)
```

O último termo segura o matiz: sem ele, pele na sombra vira cinza.

Algumas cores ficam reservadas, para uma camada não sumir na de trás:

| Camada | Não usa |
|---|---|
| `sky` | o cinza (só em 16): o halo do sol viraria um anel |
| `clouds` | a cor da faixa de cima do céu |
| `far` | as cores das duas primeiras faixas do céu |
| `mid`, `near` e personagens | a cor do contorno, a não ser em cores tão escuras quanto ele |

Numa paleta reduzida não há meia transparência: alfa < 128 vira vazio, ≥ 128 vira opaco. Por isso, em 16 cores e 4 tons somem a sombra no chão, a luz dos postes e o brilho dos vaga-lumes. Com todas as cores eles continuam translúcidos.

### 5. Céu pontilhado (só a camada `sky`)

As divisas entre as 3 faixas viram uma transição com a matriz de Bayer 4 × 4 (`0 8 2 10 / 12 4 14 6 / 3 11 1 9 / 15 7 13 5`). Com `h` = altura da arte e divisões inteiras: limites `y0 = (9h + 10) / 20` e `(3h + 2) / 4`, raio `r = max(1, (h + 10) / 20)`. Nas linhas de `y0 − r` a `y0 + r − 1`, o pixel é a cor de baixo se `16·(y − y0 + r) > (2·B + 1)·r`; senão, a de cima. Só mudam pixels que já eram uma das duas cores: sol, lua e estrelas ficam.

### 6. Folha, textura e cache no Godot

- A textura fica no **tamanho da arte** e é só desenhada maior (`ImageTexture.set_size_override`): uma folha de 178 px com `pixel_size` 2 ocupa um quarto da memória.
- `cell` e `origin` dos metadados vão em pixels de tela, com o pé num pixel inteiro da arte. `pages` traz o tamanho real da imagem. Entram também `pixel_size` e `pixel_colors`.
- A chave do cache ganha `pixel`, `PIXEL_VERSION`, `pixel_size` e `pixel_colors`. **Em vetor ela não muda**: quem não usa pixel art não perde o cache.
- As animações são convertidas uma por vez, fora da thread principal, para não ocupar memória demais.

## Desempenho

Medido em 2026-12-24, Godot 4.7.2, Apple M4 Pro, 8 animações, sem cache, fora da thread principal (meta: < 250 ms):

| Personagem (`target_height` / `pixel_size`) | Baking | | Cenário (`target_height` / `pixel_size`) | Baking |
|---|---|---|---|---|
| vetor, 96 | 23 ms | | vetor, 720 | 7 ms |
| 178 / 2 | 77 ms (16 cores: 94) | | 720 / 2 | 103 ms (16 cores: 132) |
| 267 / 3 | 77 ms | | 720 / 3 | 55 ms |
| 178 / 1 | 160 ms | | 1080 / 3 | 97 ms |
| 356 / 1 | 386 ms, acima da meta | | | |

Vindo do cache, cerca de 2 ms por personagem. Na hora de jogar, o custo é o de sempre: uma textura.

## Limites conhecidos

- Em 16 cores, tons próximos se juntam: as peles verde-clara e azul-clara viram branco, os dois tons de pele mais escuros viram o mesmo marrom, e os azuis e o verde-azulado da roupa viram um azul só. Em 4 tons, cores diferentes com a mesma luz ficam iguais.
- As paletas são fixas, e a de 4 tons é verde. Outra paleta pede mudar `PIXEL_PALETTES` (TS) e `PALETTES` (GDScript) e regerar os goldens.
- Movimentos lentos ainda podem fazer um pixel de braço ou perna piscar entre dois quadros: só o corpo e a cabeça são encaixados na grade.

## Testes

- `packages/core/test/pixel.test.ts`: tamanhos, encaixe, votação, paletas, reservas e pontilhado.
- `tests/golden/pixel/<caso>/`: `in.png` (raster 4 × 4) e a saída esperada `0.png`, `16.png`, `4.png`. São personagens, camadas de cenário, um ruído (força a votação) e 4096 cores lisas (prova a cor mais próxima). `golden:check` converte o `in.png` guardado, então não depende da máquina; `golden:update` também redesenha as entradas.
- `res://tests/test_pixel.gd`: os mesmos casos em GDScript, sem tolerância, mais baker, cache e nós.
- `apps/web/e2e/`: a prévia e a folha só têm cores da paleta, o JSON não muda e o visual é lembrado.
