# Esqueleto e animação

## Sistema de coordenadas

- Prancheta: `viewBox="-10 -40 220 356"`, ou seja, a área visível vai de x −10 a 210 e de y −40 a 316. As unidades são "px de prancheta".
- O eixo y cresce **para baixo** (como no SVG).
- O personagem olha para a **direita** (+x).
- Origem do sprite (pé no chão): **(100, 296)**. Em pixels da imagem, isso é `((100+10)·s, (296+40)·s) = (110·s, 336·s)`, onde `s` é a escala de rasterização.

## Ossos (corpo `default`, vista `side`)

| Osso | Origem | Segmento 1 | Segmento 2 | Observação |
|---|---|---|---|---|
| `arm_near` | ombro (100, 144) | braço 34 | antebraço 32 | desenhado na frente do tronco |
| `arm_far` | ombro (100, 144) | 34 | 32 | atrás do tronco, cor escurecida |
| `leg_near` | quadril (100, 212) | coxa 40 | canela 42 | |
| `leg_far` | quadril (100, 212) | 40 | 42 | atrás, cor escurecida |
| `head` | centro (100, 76), raio 44 | — | — | gira em torno do pivô (100, 120) |
| `neck` | (100, 112) → (100, 140) | — | — | tubo fixo |
| `torso` | retângulo x 89, y 134, 22 × 84, rx 10 | — | — | fixo |

Os outros corpos (`child`, `stocky`) mudam só estes números, em `assets/src/bodies/*.json`; os ângulos das animações são os mesmos, e o `bob` acompanha o tamanho da perna. As contas estão em `RENDERING_SPEC.md` §Corpos.

| Corpo | Braço | Perna | Quadril (y) | Tronco | Cabeça desce |
|---|---|---|---|---|---|
| `default` | 34 + 32 | 40 + 42 | 212 | 1 × 1 | 0 |
| `child` | 26 + 24 | 26 + 28 | 240 | 0,9 × 0,78 | 52 |
| `stocky` | 34 + 32 (mais grosso) | 40 + 42 (mais grossa) | 212 | 1,4 × 1 | 5 |

Na **vista `front`**, os ossos são os mesmos, mas os braços saem de x = 100 ± 17 e as pernas de x = 100 ± 10 (vezes a largura do tronco). `*_far` é o lado esquerdo de quem olha, e nada é escurecido.

### Ângulos

Cada membro recebe `[a1, a2]` em **graus**:

- `a1`: ângulo absoluto do segmento 1. **0 = apontando para baixo**; positivo gira para **+x** (para a frente).
- `a2`: dobra do segmento 2 **relativa** ao segmento 1 (ângulo absoluto do segmento 2 = `a1 + a2`).
  - Joelho dobrando para trás: `a2 < 0`. Cotovelo dobrando para a frente: `a2 > 0`.

```
limb(origin, a1, a2, l1, l2):
  k = origin + (sin(a1)·l1, cos(a1)·l1)          // cotovelo / joelho
  e = k + (sin(a1+a2)·l2, cos(a1+a2)·l2)          // mão / pé
  return [origin, k, e]
```

### Parâmetros globais da pose

| Campo | Efeito | Pivô |
|---|---|---|
| `bob` | desloca o corpo todo em y (negativo = para cima) | — |
| `tilt` | gira as camadas da cabeça (graus) | (100, 120) |
| `lean` | inclina o personagem inteiro (graus, positivo = para a frente) | (100, 300) |
| `shadow` | escala da sombra no chão (1 = normal) | (100, 305) |

Transformação do grupo do corpo: `rotate(lean 100 300) translate(0 bob)`. A sombra fica **fora** desse grupo.

## Formato de animação

Arquivo `assets/src/animations/<view>/<id>.json` (schema `schemas/animation.schema.json`):

```json
{
  "format": "palito.animation/1",
  "id": "walk",
  "view": "side",
  "name_pt": "Andando",
  "loop": true,
  "duration": 0.9,
  "frames": 8,
  "interpolation": "smooth",
  "keys": [
    { "t": 0, "bob": -2, "tilt": 2, "lean": 0, "shadow": 1,
      "arm_near": [0, 18], "arm_far": [0, 18], "leg_near": [0, -40], "leg_far": [0, 0] }
  ]
}
```

- `t`: tempo normalizado de 0 a 1 (com `loop`, `t = 1` equivale a `t = 0` e não é repetido).
- `duration`: segundos por ciclo. O FPS no Godot é `frames / duration`.
- `frames`: quantos quadros são **amostrados** na sprite sheet (padrão 8).
- `interpolation`:
  - `linear`
  - `smooth`: Catmull-Rom uniforme. Com `loop`, as chaves vizinhas dão a volta; sem `loop`, a primeira e a última se repetem nas pontas.
  - `step`
- Campos omitidos numa chave herdam a chave anterior. Os padrões da primeira chave são `bob = 0`, `tilt = 0`, `lean = 0`, `shadow = 1`.

### Amostragem (igual em TS e GDScript)

```
for i in 0..frames-1:
  t = i / frames
  pose = interpolate(keys, t, interpolation, loop)
```

Interpole cada número independentemente, incluindo os dois valores de cada membro.

### Balanço (`sway`)

Campo opcional da animação que move as camadas `chain` (capa e cabelo solto). Fica na animação, não nas chaves, e quem não tem `chain` não é afetado.

```json
"sway": { "angle": 38, "swing": 10, "curl": 8, "cycles": 2 }
```

| Campo | Significado |
|---|---|
| `angle` | inclinação média em graus: 0 = caída, + = para trás. Quanto mais rápido o movimento, maior |
| `swing` | oscilação da ponta em graus |
| `curl` | quanto cada segmento inclina além do anterior (padrão 0). Em `jump_fall`, faz a capa subir |
| `cycles` | oscilações por volta, inteiro para o ciclo fechar (padrão 1). `walk` e `run` usam 2, uma por passo |

A amostragem põe em `pose.sway` o ângulo dos três segmentos, cada um 0,15 ciclo atrasado em relação ao anterior:

`sway[i] = angle + curl·i + swing·(0,4 + 0,3·i)·sin(2π(cycles·t − 0,15·i))`

É uma função de `t`, sem física: o mesmo quadro sai sempre igual, e por isso cabe na folha de sprites. Animação nova sem `sway` deixa a capa caída e parada.

## Animações iniciais (vista lateral)

Os arquivos em `assets/src/animations/side/` foram **amostrados do protótipo** (8 chaves cada), menos `attack_sword`, `shoot`, `crouch` e `sweep`, feitos depois. Trate-os como a fonte de verdade.

| id | Nome | Duração (s) | Uso no jogo |
|---|---|---|---|
| `idle` | Parado | 3,14 | sem input |
| `walk` | Andando | 0,90 | velocidade baixa |
| `run` | Correndo | 0,57 | velocidade alta (`lean` 8) |
| `jump` | Pulando | 0,63 | no ar (ver nota) |
| `crouch` | Agachado | 1,60 | tecla para baixo segurada (4 quadros em ciclo, `bob` 50) |
| `sweep` | Rasteira | 0,40 | ataque agachado (sem loop, 6 quadros; acerta no 2) |
| `punch` | Socando | 0,4 | ataque |
| `attack_sword` | Golpeando | 0,48 | golpe com item de perto (sem loop, 8 quadros; acerta no 4) |
| `shoot` | Atirando | 0,36 | disparo com item de longe (sem loop, 6 quadros; dispara no 2) |
| `wave` | Acenando | 0,63 | emote |

Nota sobre o pulo: no protótipo, `jump` inclui o deslocamento vertical (`bob` até −30) para pré-visualização. No jogo, o salto físico é do `CharacterBody2D`. Por isso o jogo usa `jump_up` (subindo, 4 quadros em ciclo), `jump_fall` (caindo, 4 quadros em ciclo) e `land` (3 quadros, sem loop, de um agachamento leve até a pose de `idle`). As três têm `bob = 0` no ar; `land` só abaixa o quadril (`bob` 5 → 0) com os pés no chão. Nenhuma tem sombra no ar (`shadow: 0`), já que o corpo sobe com a física e a sombra ficaria no lugar errado.

## Animações da vista frontal

Em `assets/src/animations/front/`, para diálogos e cutscenes. Ângulo positivo abre o braço direito; negativo, o esquerdo.

| id | Nome | Duração (s) | Uso |
|---|---|---|---|
| `idle` | Parado | 3,14 | ouvindo |
| `talk` | Falando | 1,60 | gesticula com a mão livre |
| `wave` | Acenando | 0,63 | cumprimento, com a mão livre |
| `cheer` | Comemorando | 0,80 | os dois braços para cima |

O item fica sempre em `arm_near`, então gestos de uma mão só usam `arm_far`. As mãos levantadas são desenhadas atrás da cabeça: abra os braços para que apareçam.

## Itens na mão

O encaixe é a ponta de `arm_near` (o ponto `e`), girada com o antebraço (`a1 + a2`). A camada `held_item` (`RENDERING_SPEC.md` §6) desenha o item em coordenadas locais: origem no punho e +x ao longo do antebraço. Com o braço esticado para a frente, o desenho fica na posição do arquivo.

O punho chega a x = 166 e a prancheta acaba em 210. Por isso espada, machado, martelo e taco ficam **de través** no punho (para −y), e não na linha do braço. Quem desenhar um item ou uma animação nova roda `npm test`: `tools/test/items.test.ts` rasteriza todos os itens em todas as animações e falha se algo sair da prancheta, porque apareceria no quadro vizinho da folha.

No Godot, `PalitoCharacter.hand_transform()` dá o mesmo encaixe no quadro atual (`GODOT_INTEGRATION.md`).
