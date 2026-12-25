# Integração com Godot 4.7 (caminho 2: baking em tempo de execução)

## Ideia

```
character.json ─▶ PalitoRenderer.render_sheet() ─▶ SVG (texto)
               ─▶ Image.load_svg_from_string(svg, scale)   [WorkerThreadPool]
               ─▶ user://palito_cache/<key>.png + .json
               ─▶ ImageTexture + AtlasTexture ─▶ SpriteFrames ─▶ AnimatedSprite2D
```

O SVG é rasterizado **uma vez por personagem e por tamanho**. Na hora de jogar, o custo é o de uma sprite sheet comum: um `AnimatedSprite2D` e uma textura.

## Estrutura do addon

```
godot/addons/palito/
├─ plugin.cfg
├─ plugin.gd                    # registra o autoload "Palito" e o menu de pré-geração
├─ core/                        # port 1:1 de packages/core (sem nós, sem cena)
│  ├─ palito_math.gd            # fmt, cores, limb, cut
│  ├─ palito_anim.gd            # amostragem e interpolação
│  ├─ palito_renderer.gd        # render_character(), render_sheet()
│  ├─ palito_pixel.gd           # raster → pixel art (PIXEL_ART.md)
│  ├─ palito_stage_renderer.gd  # camadas de cenário (STAGES.md)
│  └─ palito_prop_renderer.gd   # objetos de cenário (PROPS.md)
│  └─ palito_creature_renderer.gd # criaturas (CREATURES.md); primitivas em palito_draw.gd
├─ runtime/
│  ├─ palito.gd                 # autoload: catálogo + API de alto nível
│  ├─ palito_baker.gd           # rasterização, cache, SpriteFrames
│  ├─ palito_cache.gd
│  ├─ palito_task.gd            # trabalho em thread, comum a todos os nós
│  └─ palito_character_data.gd  # Resource
├─ editor/
│  └─ palito_pregen.gd          # pré-geração para res://palito_baked/ (usada pelo menu)
├─ nodes/
│  ├─ palito_character.gd       # class_name PalitoCharacter extends AnimatedSprite2D (@tool)
│  ├─ palito_stage.gd           # class_name PalitoStage extends Node2D (@tool): fundo em Parallax2D
│  └─ palito_prop.gd            # class_name PalitoProp extends Node2D (@tool): objeto com colisão
│  └─ palito_creature.gd        # class_name PalitoCreature extends AnimatedSprite2D (@tool): criatura animada
└─ data/
   ├─ catalog.json              # gerado por npm run sync:godot. NÃO EDITAR
   ├─ stages.json               # temas de cenário, idem
   └─ CREDITS.csv
```

A demo (`godot/demo`) usa o addon por um link simbólico `godot/demo/addons/palito → ../../addons/palito`, criado por `npm run sync:godot` (cópia, se o sistema não aceitar links). O mesmo comando copia os personagens de exemplo para `res://characters/` e as fixtures e goldens para `res://tests/data/`.

```
godot/demo/
├─ scenes/main.tscn, main.gd, player.gd, enemy.gd, bolt.gd   # demo de plataforma
├─ scenes/customizer.tscn, customizer.gd  # personalização dentro do jogo (tecla C)
├─ scenes/stage_demo.tscn, stage_demo.gd  # cenário em parallax com um personagem andando
├─ tests/run_all.gd                       # paridade, runtime e raster (npm run test:godot)
├─ tests/demo_smoke.gd                    # roda a demo com input simulado (com janela)
├─ bench/bench.gd                         # números de §Orçamento
└─ export_presets.cfg                     # Windows e macOS (npm run export:godot)
```

Use tipagem estática e `class_name` com prefixo `Palito`. Funções do core são `static`, para que funcionem em threads sem depender de nós.

## API

```gdscript
# Autoload "Palito"
Palito.catalog: Dictionary
Palito.load_character(path_or_json: String) -> PalitoCharacterData
Palito.bake(data: PalitoCharacterData, opts := {}) -> SpriteFrames        # await
Palito.clear_cache() -> void

# opts
{
  "height": 96,                      # altura alvo da prancheta em px (personagem ≈ 85% disso)
  "animations": ["idle", "walk", "run", "jump_up", "jump_fall", "land", "punch"],
  "view": "side",                    # "front" para diálogos e cutscenes
  "use_cache": true,
  "threaded": true,                  # false: tudo na thread atual (útil em ferramentas e no benchmark)
  "pixel_size": 0,                   # 0 = vetor; N = pixel art, cada pixel da arte com N px de tela
  "pixel_colors": 0                  # 0 = todas as cores, 16 ou 4 (PIXEL_ART.md)
}
```

Sem `animations`, o baker usa as animações de jogo que existirem no catálogo: `idle`, `walk`, `run`, `jump_up`, `jump_fall`, `land`, `crouch`, `sweep`, `punch`, `attack_sword`, `shoot`, `wave`, `talk`, `cheer` (as linhas da folha seguem essa ordem). O filtro de textura é do nó (`texture_filter`), não do baking. Um personagem inválido (`validate` com erros) não gera folha: `bake` devolve `null` e registra o erro.

```gdscript
# Uso típico
@onready var sprite: PalitoCharacter = $Sprite

func _ready() -> void:
    sprite.character = Palito.load_character("res://characters/leo.json")
    await sprite.baked
    sprite.play("idle")
```

### `PalitoCharacterData` (Resource)

- Campos: `name: String`, `body: String`, `skin: Color`, `parts: Dictionary`. O formato é o mesmo de `character.json` (ver `ARCHITECTURE.md`).
- `static func from_json(text: String) -> PalitoCharacterData`, `from_dict(d)`, `to_json() -> String`, `to_dict() -> Dictionary`.
- `canonical_json() -> String`: chaves ordenadas e cores em `#rrggbb` minúsculo. É a base da chave de cache.
- `validate(catalog) -> PackedStringArray`: lista de erros (id inexistente, categoria errada, cor inválida).
- Edição, com as mesmas regras da ferramenta web (`apps/web/src/character.ts`): `set_part(catalog, category, id)` (id vazio remove; `face` e `shoes` não saem; trocar de peça mantém a cor), `set_color(category, color)` (`"skin"` para a pele), `toggle_accessory(catalog, id)` (lista em ordem de id; acessório novo herda a cor de outro), `set_accessory_color`, `has_accessory`, `static assets_of(catalog, category)`, `apply_color_set(catalog, id)`, `has_color_set(catalog, id)`, `static color_sets_of(catalog)` (`ASSET_FORMAT.md` §Conjuntos de cores) e `static random(catalog, rng)`.

### `PalitoCharacter` (nó)

- `extends AnimatedSprite2D`, `@tool`.
- `@export var character: PalitoCharacterData`: ao mudar, refaz o baking (com cache).
- `@export var target_height := 96`.
- `@export var view := "side"`: `"front"` põe o personagem de frente, com as animações `idle`, `talk`, `wave` e `cheer`. Trocar refaz o baking (com cache); se a animação atual não existe na outra vista, volta para `start_animation`.
- `@export var animations: PackedStringArray`.
- `@export var use_cache := true`: com `false`, não grava no cache em disco (pré-visualizações que mudam a cada clique).
- `@export var start_animation := &"idle"`: tocada quando o baking termina (a animação que já estava tocando continua, se existir).
- `@export var facing := 1`: aplica `scale.x = facing`. **Não use `flip_h`**: com `offset`, a origem do pé sairia do lugar.
- `@export var pixel_size := 0` e `pixel_colors := 0` (grupo **Pixel art**): visual em pixels, ver `PIXEL_ART.md`. O nó liga o filtro `nearest` sozinho e o devolve ao voltar para vetor.
- Configura `centered = false` e `offset = -origin_px`, para que a posição do nó seja o pé.
- `crouching_height() -> float`: como `standing_height()`, com o personagem agachado (`crouch`). Use nas duas alturas da colisão; a demo (`player.gd`, `_update_crouch`) só levanta se couber em pé.
- `attack_animation() -> StringName`: o ataque que combina com o item na mão: `shoot` (etiqueta `ranged`), `attack_sword` (os outros) ou `punch` (sem item).
- `hand_transform() -> Transform2D`: a mão no quadro atual, no espaço do nó. Leva um ponto do desenho do item (origem no punho) para a cena; serve para soltar um tiro no cano ou prender um efeito à mão. Vale com `facing = -1`, porque `to_global` já espelha.
- `signal baked` e `is_baked`. Se `character` mudar durante um baking, só o mais recente é aplicado.
- No editor (`@tool`), faz o mesmo baking para pré-visualizar.

## Baker: passo a passo

Resumo do que `PalitoBaker.bake` faz (o código real também mede os tempos em `last_stats` e trata várias páginas):

```gdscript
func bake(data: PalitoCharacterData, opts: Dictionary) -> SpriteFrames:
    var scale := float(opts.height) / 356.0
    var key := _cache_key(data, opts)            # sha256(RENDERER_VERSION, catalog.hash, data.canonical_json(), anims, height, view)
    var cached := _cache.load(key)               # {image: Image, meta: Dictionary} ou null
    if cached == null:
        var sheet := PalitoRenderer.render_sheet(Palito.catalog, data.to_dict(), anims, opts.view, scale)
        var box := {}                            # lambdas capturam variáveis locais POR VALOR: use um container
        await PalitoTask.run(func():
            var img := Image.new()
            box.err = img.load_svg_from_string(sheet.svg, scale)
            box.img = img, "Palito bake")
        assert(box.err == OK)
        cached = {image = box.img, meta = sheet.meta}
        _cache.save(key, cached)                 # Image.save_png + JSON
    return _build_sprite_frames(cached)          # thread principal
```

`_build_sprite_frames`:

1. `var tex := ImageTexture.create_from_image(image)`.
2. Para cada animação: `add_animation(id)`, `set_animation_speed(id, meta.fps)` e `set_animation_loop(id, meta.loop)`.
3. Para cada quadro: um `AtlasTexture` com `atlas = tex` e `region = Rect2(i*cw, row*ch, cw, ch)`, depois `add_frame(id, atlas)`.
4. Remova a animação `"default"`.
5. Guarde os metadados em `frames.set_meta("palito", meta)` (o nó lê `origin` dali).

Com várias páginas (folha > 16384 px), use uma `ImageTexture` por página.

## Cache

- Pasta: `user://palito_cache/`. Arquivos: `<key>.png` (ou `<key>_<n>.png`) e `<key>.json` (metadados de `RENDERING_SPEC.md` §9).
- A chave muda sozinha quando muda o renderizador, o catálogo, o personagem, as animações ou a altura. Por isso não é preciso invalidar manualmente.
- Limpeza: ao iniciar, se a pasta passar de 200 MB, apague os arquivos mais antigos (por `get_modified_time`).
- **Pré-geração (opcional):** o menu **Projeto → Ferramentas → Palito → Pré-gerar personagens…** pede uma pasta e faz o baking de todos os `.json` dela para `res://palito_baked/`. NPCs fixos carregam assim sem baking. O cache procura primeiro em `baked_dir` (padrão `res://palito_baked/`) e depois em `user://`.
  - A chave inclui altura e animações: as folhas só servem se o jogo pedir as mesmas. As alturas vêm de **Configurações do projeto → palito/pregenerate/heights** (padrão `[96]`), e as animações são as padrão do baker. Em pixel art, ajuste também `palito/pregenerate/pixel_size` e `pixel_colors`. A pasta usada fica em `palito/pregenerate/source_dir`.
  - "Apagar personagens pré-gerados" limpa a pasta. A lógica está em `PalitoPregen.run(src_dir, heights, out_dir, animations, pixel_size, pixel_colors)` (use com `await`), testada em `test_runtime.gd`.
  - No export, os PNGs vão como texturas importadas e os `.json` precisam do filtro `*.json` (já nos presets da demo).

## Carregar o catálogo

```gdscript
var res := load("res://addons/palito/data/catalog.json")   # Godot importa .json como recurso JSON
catalog = (res as JSON).data
```

`PalitoLibrary.load_catalog` também lê o arquivo direto (`FileAccess`) se o recurso não vier, e recusa catálogos de outro `format` ou `renderer_version`.

**Export (verificado na Fase 3, Godot 4.7.2):** o `.json` importado como recurso JSON vai no pacote sem configuração. Mesmo assim, os presets da demo incluem `*.json` em "arquivos que não são recursos", para que os personagens em `res://characters/` e o cache pré-gerado sejam lidos com `FileAccess`. `npm run export:godot` exporta para `godot/build/` (fora do projeto) e verifica:

- **Windows:** o `.pck` contém catálogo, personagens, cena e core, e não contém `tests/` nem `bench/`.
- **macOS:** abre o app exportado com `-- --palito-selfcheck`. A demo carrega o catálogo, faz o baking do primeiro personagem e responde `PALITO_SELFCHECK ok`.

O export de macOS pede `textures/vram_compression/import_etc2_astc=true` no projeto.

## Qualidade visual

- **Altura alvo** é a decisão mais importante. O traço tem 4 unidades: com `height = 96`, isso dá cerca de 1,1 px. Para personagens pequenos na tela, considere um catálogo com `LW` maior ou uma escala mínima (o jogo de referência deve usar no mínimo 128).
- Use `texture_filter = LINEAR` para o visual vetorial suave. Para visual pixelado, use `pixel_size` (`PIXEL_ART.md`): só trocar o filtro para `NEAREST` deixa as bordas suavizadas do vetor aparecendo.
- Evite escalar o nó em valores fracionados: é melhor gerar a imagem no tamanho certo.
- Não gire o sprite durante o jogo. Use `lean` nas animações.

## Física e jogabilidade

- Colisão: uma `CapsuleShape2D` com raio ≈ 0,12·altura e altura `sprite.standing_height() * 0.92` (do pé ao topo da cabeça; a criança é mais baixa), com a base no pé. Não acompanhe os membros.
- Pulo: use as animações `jump_up` (subindo), `jump_fall` (caindo) e `land` (1–2 quadros, `loop: false`). Elas devem ter `bob ≈ 0`, porque o deslocamento é da física.
- Máquina de estados simples na demo:

| Situação | Animação |
|---|---|
| no chão, `abs(vx) < 10` | `idle` |
| no chão, `abs(vx) < 180` | `walk` |
| no chão, mais rápido | `run` |
| no ar, `vy < 0` | `jump_up` |
| no ar, `vy >= 0` | `jump_fall` |
| acabou de tocar o chão, parado | `land` (uma vez; depois `idle`) |

A demo (`scenes/player.gd`) usa `height` 192, coyote time de 0,1 s, buffer de pulo de 0,12 s e pulo mais baixo ao soltar o botão. Controles: ← → ou A D andar, Shift correr, Espaço pular, F atacar, Tab ou 1–9 trocar de personagem, V trocar o visual (e um controle: analógico, A, B, X, Y). As ações de input são registradas em código.

### Itens e ataques

O item vem no `character.json` (`parts.item`) ou é trocado no jogo com `set_part(Palito.catalog, "item", "sword")` (id vazio tira da mão) seguido de uma nova atribuição de `sprite.character`, que refaz a folha.

```gdscript
func attack() -> void:
    sprite.play(sprite.attack_animation())      # attack_sword, shoot ou punch

func _on_frame_changed() -> void:               # sinal frame_changed do sprite
    if sprite.animation == &"shoot" and sprite.frame == 2:
        var bolt := Bolt.new()
        var muzzle := sprite.to_global(sprite.hand_transform() * Vector2(28, -8))
        bolt.drop = maxf(global_position.y - muzzle.y - 17.0, 0.0)  # a área de acerto desce até perto do chão
        get_parent().add_child(bolt)
        bolt.global_position = muzzle
```

`attack_sword` acerta no quadro 4, `shoot` dispara no 2, e `punch` e `sweep` acertam no 2. `sweep` (rasteira) é o ataque agachado, com qualquer item: toque-a no lugar de `attack_animation()` e use uma área de acerto baixa. O `punch` é um ciclo: termine o ataque no sinal `animation_looped`. A demo tem o exemplo inteiro: `player.gd` (golpe, tiro e soco), `bolt.gd` (o tiro) e `enemy.gd` (`defeat()`).

### Diálogos e cutscenes (vista frontal)

```gdscript
npc.view = "front"          # no Inspetor ou em código
await npc.baked
npc.play(&"talk")           # idle, talk, wave ou cheer
```

Na demo, `scenes/villager.gd` é uma moradora de frente: acena de longe e fala, com um balão, quando o jogador chega perto. Para virar o próprio jogador durante uma conversa, troque `view` e devolva para `"side"` no fim. As duas folhas ficam no cache, então só a primeira troca custa o baking.

## Personalização dentro do jogo (demo)

`scenes/customizer.tscn` mostra como o jogador monta o personagem com a UI do Godot, sem a ferramenta web, gerando o mesmo `character.json`:

- Abas por categoria e pele, uma opção por peça (nome em pt-BR do catálogo), paleta de cores do catálogo, acessórios liga/desliga com "cor de" o último escolhido, **Sortear**, **Salvar**, **Jogar com ele** e **Voltar** (Esc).
- A pré-visualização é um `PalitoCharacter` com `target_height` 420, só `idle`, `walk`, `run` e `wave`, e `use_cache = false`. Cada mudança refaz o baking (alguns ms).
- Salva em `user://characters/<nome>.json` (nome sem acentos). A demo lista esses arquivos depois dos exemplos (teclas 1–9) e abre a personalização com **C** (ou Start no controle).
- A UI é montada em código, com um tema no estilo da ferramenta web, e funciona com teclado e controle (foco visível).
- `tests/customizer_smoke.gd` (com janela) troca peças e cores pela UI, salva, confere o JSON e entra na demo com o personagem novo.

## Orçamento de performance

Medido em 2026-12-20 com `bench/bench.gd` (20 personagens aleatórios, semente 42, 8 animações, `height` 128, célula 80 × 128), Godot 4.7.2, Apple M4 Pro, renderizador Compatibility, macOS:

| Medida | Meta | Medido |
|---|---|---|
| Render do SVG da folha (GDScript) | — | 10,7 ms |
| Rasterização (`load_svg_from_string`) | — | 8,4 ms |
| `SpriteFrames` (texturas + 50 `AtlasTexture`) | — | < 0,1 ms |
| Baking sem cache, de ponta a ponta (inclui salvar o PNG) | < 250 ms, fora da thread principal | 35,5 ms |
| Baking com cache | < 10 ms | 4,1 ms |
| Memória por personagem (folha 8 × 8 células de 80 × 128) | ≈ 2,3 MB de RGBA | 2,5 MB |
| 200 personagens animados na tela | 60 FPS | 8,3 ms por quadro (limite de 120 Hz da tela), p95 13,1 ms |

Em pixel art (2026-12-24, 178 px na tela com `pixel_size` 2, mesmos 20 personagens): 74,5 ms sem cache (91,7 ms em 16 cores), 1,8 ms com cache e 1,2 MB por folha. Outros tamanhos em `PIXEL_ART.md` §Desempenho.

Para repetir: `godot --headless --path godot/demo -s res://bench/bench.gd` (sem `--headless`, mede também os 200 na tela). Num PC médio, espere algo como 3 a 5 vezes esses tempos, ainda dentro da meta. Ainda não medido: celular e web.

## Armadilhas conhecidas

- Lambdas em GDScript capturam variáveis locais **por valor**. Para tirar resultados de uma thread, use um `Dictionary` ou `Array`.
- `Image.load_svg_from_string` usa o ThorVG: qualquer coisa fora do subconjunto de `ASSET_FORMAT.md` pode sair errada **sem erro**. O sanitizador do build é a proteção.
- Para criar `ImageTexture` e mexer em nós, use a thread principal.
- Trabalho em thread passa sempre por `PalitoTask.run`. Ele espera o que falta quando o jogo fecha; sem isso o Godot travava ou quebrava na saída.
- Para formatar números, siga `fmt()` da spec. Não use `str(float)`, que gera notação diferente da do TS.
