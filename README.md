# Palito

Gerador de personagens 2D em estilo palito para jogos de **vista lateral** em **Godot 4.7**. Você monta o personagem no navegador, baixa um arquivo JSON pequeno, e o jogo desenha e anima tudo sozinho. O Palito também gera cenários, objetos e criaturas.

**Atalhos:** [Instalar](#1-instalar) · [Ferramenta web](#2-usar-a-ferramenta-web) · [Primeiro jogo](#3-tutorial-seu-primeiro-jogo) · [Receitas](#4-receitas) · [Exportar](#5-exportar-o-jogo) · [Problemas comuns](#6-problemas-comuns) · [Demo](#7-rodar-a-demo) · [Para desenvolver](#8-para-desenvolver-o-palito)

## O que já está pronto

| Recurso | O que tem |
|---|---|
| **Tipos de personagem** | gente, robô, gato, coelho, alien e abóbora; esqueleto, zumbi e astronauta saem da combinação de peças |
| **Corpos** | padrão, criança e robusto, com as mesmas roupas e animações |
| **Peças** | cabelos, chapéus, rostos, blusas, calças, sapatos e acessórios, cada um com sua cor |
| **Capa e cabelo solto** | balançam conforme a animação |
| **Itens na mão** | espada, machado, martelo, taco, varinha e pistola laser, com golpe e tiro |
| **Conjuntos de cores** | 10 prontos: floresta, oceano, fogo, gelo, doce, deserto, noite, realeza, time vermelho e time azul |
| **Animações de lado** | parado, andar, correr, pular, subir, cair, aterrissar, agachar, dar rasteira, socar, golpear, atirar e acenar |
| **Vista de frente** | parado, falar, acenar e comemorar, para diálogos e cutscenes |
| **Cenários** | cidade e floresta, de dia, ao entardecer e à noite, com parallax |
| **Objetos** | 21 tipos (caixote, poste, carro, árvore…), os sólidos já com colisão |
| **Criaturas** | gosma, voador, rastejante, quadrúpede, monstro e máquina, já animadas |
| **Pixel art** | tudo acima também em pixel art: todas as cores, 16 cores ou 4 tons |

### Como funciona

A ferramenta web não gera a imagem do jogo: gera uma **receita**, o `character.json`, que diz quais peças e cores usar. Quem desenha é o **addon Palito**, dentro do Godot:

```
character.json → o addon desenha as peças → imagem guardada em cache → AnimatedSprite2D animado
```

Trocar de personagem é trocar o JSON.

## 1. Instalar

### O que você precisa

| Programa | Para quê | Como conferir |
|---|---|---|
| [Godot 4.7](https://godotengine.org/download) (versão padrão, sem .NET) | rodar o jogo | a versão aparece na janela inicial do Godot |
| [Node.js 22 ou mais novo](https://nodejs.org) | rodar a ferramenta web | `node -v` |
| [Git](https://git-scm.com) (opcional) | baixar o projeto | `git --version` |

Só quer testar o addon? O Node.js não é obrigatório: há personagens prontos em [`assets/src/examples`](assets/src/examples).

### Baixar e preparar

1. Baixe o projeto:

   ```bash
   git clone https://github.com/robsonCarlosDosSantos/palito.git
   ```

   Sem Git, use **Code → Download ZIP** no GitHub e extraia o arquivo.

2. Entre na pasta (pelo ZIP, ela se chama `palito-main`):

   ```bash
   cd palito
   ```

3. Instale as dependências. Só é preciso uma vez:

   ```bash
   npm ci
   ```

## 2. Usar a ferramenta web

### Iniciar e parar

Na pasta do projeto:

```bash
npm run dev
```

Abra **http://localhost:5173** no navegador e deixe o terminal aberto enquanto usa. Para parar, aperte **Ctrl+C** nesse terminal.

### Criar um personagem

1. Clique em **Sortear** até chegar perto do que você quer, ou escolha um exemplo no **Elenco**.
2. Ajuste nas abas: **Tipo**, **Corpo**, **Cabelo**, **Chapéu**, **Rosto**, **Blusa**, **Calça**, **Sapatos**, **Na mão**, **Extras**, **Cores** e **Pele**.
3. Confira os movimentos no seletor de animação. **De lado** é a vista do jogo; **De frente**, a dos diálogos.
4. Dê um nome e clique em **Salvar no elenco**. O personagem fica salvo só neste navegador.
5. Em **Exportar**, clique em **Baixar character.json**. É só esse arquivo que o jogo usa.

### Criar o resto do jogo

Os links no alto da página abrem os outros geradores. Em todos, a **semente** é um número: a mesma semente sempre gera o mesmo resultado.

| Página | O que escolher | O que baixar |
|---|---|---|
| **Cenários** | tema, hora do dia e semente | **Baixar stage.json** |
| **Objetos** | tipo, semente e, em alguns, luz acesa | **Baixar prop.json** |
| **Criaturas** | tipo e semente | **Baixar creature.json** |

A página **Autoria de peças** é para quem quer desenhar peças novas.

## 3. Tutorial: seu primeiro jogo

No fim, você terá um personagem que anda, pula e ataca, com cenário, um caixote e um inimigo. Siga na ordem: cada parte termina com um teste.

### Parte A: preparar o projeto

1. No Godot, crie um projeto novo e, depois que ele abrir, **feche o Godot**.
2. Na pasta do projeto, crie a pasta `addons` e copie para dentro dela a pasta `godot/addons/palito` deste repositório. Copie dessa pasta, **não** de `godot/demo/addons`, que é só um atalho.
3. Crie também a pasta `characters` e coloque nela o personagem que você baixou, com o nome `heroi.json`. Se ainda não tem um, copie `assets/src/examples/leo.json` e renomeie.

   O projeto deve ficar assim:

   ```
   meu-jogo/
   ├─ project.godot
   ├─ addons/
   │  └─ palito/
   │     ├─ plugin.cfg        ← confira se está exatamente neste nível
   │     └─ …
   └─ characters/
      └─ heroi.json
   ```

4. Abra o projeto e espere a importação terminar.
5. Em **Project → Project Settings → Plugins**, marque **Enable** em **Palito**.
6. Ainda em **Project Settings**, na aba **General**, vá a **Display → Window** e ponha **Viewport Width** em 1280 e **Viewport Height** em 720.

### Parte B: o jogador

1. Crie uma cena nova com um **Node2D** na raiz, dê a ele o nome `Fase` e salve como `res://fase.tscn`.
2. Monte esta árvore, com **exatamente estes nomes**, usando o botão **+**:

   ```
   Fase (Node2D)
   ├─ Chao (StaticBody2D)
   │  └─ CollisionShape2D
   └─ Jogador (CharacterBody2D)
      ├─ CollisionShape2D
      ├─ PalitoCharacter
      └─ Camera2D
   ```

3. Ajuste cada nó no Inspector:

   | Nó | Ajuste |
   |---|---|
   | `Chao` | **Position** (0, 600) |
   | `CollisionShape2D` do `Chao` | **Shape**: New WorldBoundaryShape2D |
   | `Jogador` | **Position** (200, 500) |
   | `CollisionShape2D` do `Jogador` | **Shape**: New CapsuleShape2D, com **Radius** 14 e **Height** 90; **Position** (0, -45) |
   | `PalitoCharacter` | **Target Height** 128; **Position** continua em (0, 0), porque a posição dele é o **pé** |
   | `Camera2D` | **Limit → Top** 0 e **Bottom** 720 |

4. Selecione o `Jogador`, crie um script em `res://jogador.gd` e troque **todo** o conteúdo por este:

   <!-- arquivo: jogador.gd -->
   ```gdscript
   extends CharacterBody2D

   const SPEED := 220.0
   const JUMP_VELOCITY := -650.0
   var gravity: float = ProjectSettings.get_setting("physics/2d/default_gravity")

   @onready var visual: PalitoCharacter = $PalitoCharacter


   func _ready() -> void:
   	# Liga o jogo ao personagem feito na ferramenta web:
   	visual.character = Palito.load_character("res://characters/heroi.json")


   func _physics_process(delta: float) -> void:
   	if not is_on_floor():
   		velocity.y += gravity * delta
   	if Input.is_action_just_pressed("ui_accept") and is_on_floor():
   		velocity.y = JUMP_VELOCITY

   	var dir := Input.get_axis("ui_left", "ui_right")
   	velocity.x = dir * SPEED
   	move_and_slide()

   	if dir != 0.0:
   		visual.facing = 1 if dir > 0.0 else -1  # use facing, não flip_h
   	_animate(dir)


   func _animate(dir: float) -> void:
   	if not visual.is_baked:
   		return  # as imagens ainda estão sendo geradas
   	var anim := &"idle"
   	if not is_on_floor():
   		anim = &"jump_up" if velocity.y < 0.0 else &"jump_fall"
   	elif dir != 0.0:
   		anim = &"walk"
   	if visual.animation != anim:
   		visual.play(anim)
   ```

**Teste:** salve e aperte **F6** (no Mac, **Cmd+R**). As setas andam e **Espaço** pula. O fundo ainda é cinza.

### Parte C: cenário e objeto

1. Adicione um **PalitoStage** como filho de `Fase` e **arraste-o para cima do `Chao`**: o que vem antes na árvore aparece atrás.
2. No Inspector dele, ponha **Position** em (0, 600) e **Target Height** em 720. Escolha **Theme** (`city` ou `forest`), **Time** (`day`, `dusk` ou `night`) e **Stage Seed**. Se você baixou um `stage.json`, coloque-o no projeto e escolha-o em **Stage Path**: ele preenche os três.
3. Adicione um **PalitoProp** como filho de `Fase`, também antes do `Jogador`. Ponha **Position** em (500, 600), **Kind** em `crate` e **Character Height** em 128, igual ao **Target Height** do personagem. Para usar um `prop.json`, escolha-o em **Prop Path**.

**Teste:** o fundo se move em camadas quando você anda, e o caixote segura o personagem, que pode subir nele.

### Parte D: inimigo e ataque

1. Copie de `godot/demo/scenes` para a raiz do seu projeto os arquivos `enemy.gd` (o inimigo) e `bolt.gd` (o tiro).
2. Selecione `Fase`, crie um script em `res://fase.gd` e troque todo o conteúdo por este:

   <!-- arquivo: fase.gd -->
   ```gdscript
   extends Node2D

   const Enemy := preload("res://enemy.gd")


   func _ready() -> void:
   	var enemy := Enemy.new()
   	enemy.setup("slime", 7, 128)  # tipo, semente e altura dos personagens
   	enemy.position = Vector2(1000, 560)
   	add_child(enemy)
   ```

   Os tipos são `slime`, `flyer`, `crawler`, `beast`, `monster` e `bot`. A semente é a que aparece na página **Criaturas**.

3. Troque todo o conteúdo de `jogador.gd` por esta versão, que ataca e leva dano:

   <!-- arquivo: jogador_ataque.gd -->
   ```gdscript
   extends CharacterBody2D

   const SPEED := 220.0
   const JUMP_VELOCITY := -650.0
   const Bolt := preload("res://bolt.gd")
   ## Quadro da animação em que cada ataque acerta.
   const HIT_FRAME := {&"attack_sword": 4, &"shoot": 2, &"punch": 2}
   var gravity: float = ProjectSettings.get_setting("physics/2d/default_gravity")
   var attacking := false
   var stun := 0.0

   @onready var visual: PalitoCharacter = $PalitoCharacter


   func _ready() -> void:
   	add_to_group("player")  # o inimigo procura este grupo
   	visual.frame_changed.connect(_on_frame_changed)
   	visual.animation_finished.connect(_on_attack_end)
   	visual.animation_looped.connect(_on_attack_end)
   	visual.character = Palito.load_character("res://characters/heroi.json")


   func _unhandled_key_input(event: InputEvent) -> void:
   	if event.is_pressed() and not event.is_echo() and event.keycode == KEY_F:
   		attack()


   func _physics_process(delta: float) -> void:
   	if not is_on_floor():
   		velocity.y += gravity * delta
   	stun -= delta
   	var dir := 0.0
   	if stun <= 0.0:
   		if Input.is_action_just_pressed("ui_accept") and is_on_floor():
   			velocity.y = JUMP_VELOCITY
   		dir = Input.get_axis("ui_left", "ui_right")
   		velocity.x = dir * SPEED
   	move_and_slide()

   	if dir != 0.0:
   		visual.facing = 1 if dir > 0.0 else -1  # use facing, não flip_h
   	_animate(dir)


   func _animate(dir: float) -> void:
   	if not visual.is_baked or attacking:
   		return  # gerando as imagens, ou no meio de um ataque
   	var anim := &"idle"
   	if not is_on_floor():
   		anim = &"jump_up" if velocity.y < 0.0 else &"jump_fall"
   	elif dir != 0.0:
   		anim = &"walk"
   	if visual.animation != anim:
   		visual.play(anim)


   ## Golpe, tiro ou soco, conforme o item na mão do personagem.
   func attack() -> void:
   	if attacking or stun > 0.0 or not visual.is_baked:
   		return
   	attacking = true
   	visual.play(visual.attack_animation())


   func _on_frame_changed() -> void:
   	if not attacking or visual.frame != HIT_FRAME.get(visual.animation, -1):
   		return
   	if visual.animation == &"shoot":
   		var bolt := Bolt.new()
   		bolt.direction = visual.facing
   		var muzzle := visual.to_global(visual.hand_transform() * Vector2(28, -8))
   		bolt.drop = maxf(global_position.y - muzzle.y - 17.0, 0.0)  # acerta também os inimigos baixos
   		get_parent().add_child(bolt)
   		bolt.global_position = muzzle
   		return
   	var reach := 70.0
   	var left := 0.0 if visual.facing > 0 else -reach
   	var hit := Rect2(global_position + Vector2(left, -90), Vector2(reach, 90))
   	for enemy in get_tree().get_nodes_in_group("enemies"):
   		if hit.intersects(enemy.hit_rect()):
   			enemy.defeat()


   func _on_attack_end() -> void:
   	if visual.animation in HIT_FRAME:
   		attacking = false


   ## Chamado pelo inimigo ao encostar: empurra o jogador para trás.
   func hurt(from: Vector2) -> void:
   	velocity = Vector2(300.0 if global_position.x >= from.x else -300.0, -300.0)
   	stun = 0.35
   	attacking = false
   ```

**Teste:** a gosma patrulha a calçada. Derrote-a com **F** ou pulando na cabeça dela; se ela encostar de lado, empurra você. Para trocar soco por espada ou pistola, escolha o item na aba **Na mão** da ferramenta e substitua o `heroi.json`.

## 4. Receitas

### Trocar o personagem ou as cores durante o jogo

No script do `Jogador`:

```gdscript
var data := Palito.load_character("res://characters/heroi.json")
data.apply_color_set(Palito.catalog, "team_blue")
visual.character = data
```

Os conjuntos são `forest`, `ocean`, `fire`, `ice`, `candy`, `desert`, `night`, `royal`, `team_red` e `team_blue`.

### Personagem de frente, para diálogos

Adicione um **PalitoCharacter** à fase, em **Position** (350, 600) e com **Target Height** 128, e coloque nele este script:

<!-- arquivo: morador.gd -->
```gdscript
extends PalitoCharacter


func _ready() -> void:
	view = "front"
	start_animation = &"talk"  # idle, talk, wave ou cheer
	character = Palito.load_character("res://characters/heroi.json")
	super()  # não apague: é o que inicia o PalitoCharacter
```

`view = "side"` volta para a vista de jogo. Um morador com balão de fala está em `godot/demo/scenes/villager.gd`.

### Criança ou robusto: ajustar a colisão

A altura muda com o corpo. No `_ready()` do `Jogador`, depois de definir `visual.character`:

```gdscript
var height := visual.standing_height() * 0.92
$CollisionShape2D.shape.height = height
$CollisionShape2D.position.y = -height / 2.0
```

### Agachar

Segurar **↓** abaixa o personagem e diminui a colisão. No `jogador.gd` do tutorial:

1. Acrescente a variável, abaixo de `var gravity`:

   ```gdscript
   var crouching := false
   ```

2. Em `_physics_process`, logo **antes** de `move_and_slide()`:

   ```gdscript
   	_crouch()
   ```

3. Em `_animate`, logo **antes** de `if visual.animation != anim:`:

   ```gdscript
   	if crouching:
   		anim = &"crouch"
   ```

4. No fim do arquivo:

   <!-- arquivo: agachar.gd -->
   ```gdscript


   func _crouch() -> void:
   	var down := is_on_floor() and Input.is_action_pressed("ui_down")
   	if down:
   		velocity.x = 0.0
   	elif crouching:
   		down = test_move(global_transform, Vector2(0, -22))  # sem espaço para levantar
   	if down != crouching:
   		crouching = down
   		var height := 68.0 if crouching else 90.0
   		$CollisionShape2D.shape.height = height
   		$CollisionShape2D.position.y = -height / 2.0
   ```

Para dar uma **rasteira** ao atacar agachado, na versão do `jogador.gd` com ataque:

1. Acrescente `sweep` à lista de quadros de acerto:

   <!-- arquivo: rasteira1.gd -->
   ```gdscript
   const HIT_FRAME := {&"attack_sword": 4, &"shoot": 2, &"punch": 2, &"sweep": 2}
   ```

2. Em `attack()`, troque a última linha por:

   <!-- arquivo: rasteira2.gd -->
   ```gdscript
   	visual.play(&"sweep" if crouching else visual.attack_animation())
   ```

3. Em `_crouch()`, troque a primeira linha por esta, para o golpe terminar agachado:

   <!-- arquivo: rasteira3.gd -->
   ```gdscript
   	var down := is_on_floor() and (Input.is_action_pressed("ui_down") or attacking and crouching)
   ```

Os números servem para **Target Height** 128 e o corpo padrão. Para outros tamanhos, use `visual.standing_height()` e `visual.crouching_height()`.

### Mudar para pixel art

Os JSON não mudam. No grupo **Pixel art** do Inspector:

| Nó | Ajuste |
|---|---|
| `PalitoCharacter` | **Pixel Size** 2 e **Target Height** 178 |
| `PalitoStage` | **Pixel Size** 2 |
| `PalitoProp` e `PalitoCreature` | **Pixel Size** 2 e **Character Height** 178 |

Com 178, aumente também a colisão do jogador (**Radius** 20, **Height** 125, **Position** (0, -62)). No tutorial, o inimigo é criado por código: em `fase.gd`, use 178 no `setup` e acrescente `enemy.creature.pixel_size = 2` antes do `add_child`. Em **Pixel Colors** você escolhe 16 cores ou 4 tons. **Pixel Size** 0 volta ao normal. Mais em [`docs/PIXEL_ART.md`](docs/PIXEL_ART.md).

## 5. Exportar o jogo

1. Em **Project → Export**, adicione a plataforma. Se o Godot pedir, baixe os *export templates*.
2. Na aba **Resources**, deixe **Export Mode** em **Export all resources in the project**, que é o padrão. Assim os `.json` dos personagens vão junto.
3. Clique em **Export Project**.
4. Inclua no jogo os créditos das peças que você usou: eles estão em `addons/palito/data/CREDITS.csv`, e a ferramenta web tem o botão **Baixar créditos (CSV)**.

## 6. Problemas comuns

| O que acontece | Solução |
|---|---|
| `npm` ou `node` não encontrado | Instale o Node.js e abra um terminal novo. |
| `npm run dev` diz que a porta 5173 está em uso | A ferramenta já está aberta em outro terminal. Use-a ou [libere a porta](#liberar-a-porta-5173). |
| **Palito** não aparece em **Plugins** | A pasta está no nível errado: precisa existir `addons/palito/plugin.cfg`. |
| `Identifier "Palito" not declared` | Ative o plugin (Parte A, passo 5). Se já está ativo, reabra o projeto. |
| `Could not find type "PalitoCharacter"` | A importação não terminou. Feche e abra o projeto. |
| `Node not found: "PalitoCharacter"` ou erro em valor `null` | O nó precisa ter esse nome e ser filho direto do `Jogador`, e o script precisa estar no `Jogador`. |
| O personagem não aparece | Confira o caminho `res://characters/heroi.json` e a mensagem no painel **Output**. |
| O personagem cai sem parar | O `Chao` precisa do `CollisionShape2D` com **Shape** definido. |
| O personagem flutua ou afunda | O `PalitoCharacter` deve ficar em (0, 0), e a colisão, em (0, -45). |
| O cenário cobre o personagem | Na árvore, o `PalitoStage` deve ficar **antes** do `Jogador`. |
| Funciona no editor, mas não no jogo exportado | Confira o **Export Mode** ([Exportar o jogo](#5-exportar-o-jogo)). |
| Atualizei o addon e deu erro | Com o Godot fechado, apague `addons/palito` do seu jogo e copie a pasta nova inteira. |

### Liberar a porta 5173

Estes comandos encerram o programa que está usando a porta.

macOS e Linux:

```bash
lsof -ti tcp:5173 -sTCP:LISTEN | xargs kill
```

Windows (PowerShell):

```powershell
Get-NetTCPConnection -LocalPort 5173 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess }
```

## 7. Rodar a demo

A demo mostra tudo funcionando junto. Na pasta do repositório, depois do `npm ci`:

1. Gere o catálogo:

   ```bash
   npm run build:catalog
   ```

2. Copie o catálogo e os personagens de exemplo para a demo:

   ```bash
   npm run sync:godot
   ```

3. No Godot, clique em **Import**, escolha `godot/demo/project.godot`, espere a importação e aperte **F5** (no Mac, **Cmd+B**).

| Tecla | O que faz |
|---|---|
| ← → ou A D | andar |
| Shift | correr |
| Espaço | pular (na cabeça dos inimigos!) |
| S ou ↓ | agachar |
| F ou J | atacar (agachado, dá uma rasteira) |
| Tab ou 1 a 9 | trocar de personagem |
| C | personalizar o personagem dentro do jogo |
| V | trocar entre vetor e pixel art |

Para ver só os cenários, abra `scenes/stage_demo.tscn` e aperte **F6** (no Mac, **Cmd+R**): 1, 2 e 3 mudam a hora, T muda o tema, V muda o visual e Espaço sorteia outro.

## 8. Para desenvolver o Palito

```
apps/web/              ferramenta web (Vite + TypeScript)
packages/core/         renderizador em TypeScript: personagem + pose → SVG
packages/validate/     validação de peças e SVG
assets/src/            peças, animações e exemplos (fonte)
assets/dist/           catálogo gerado (não editar)
godot/addons/palito/   addon do Godot
godot/demo/            jogo de demonstração
schemas/               formatos dos arquivos JSON
tools/                 scripts de build, validação e sincronização
tests/golden/          SVGs de referência dos testes
prototype/             protótipo original (referência visual)
docs/                  especificações
```

| Comando | O que faz |
|---|---|
| `npm test` | testes do core e das ferramentas |
| `npm run golden:check` | compara os desenhos com as referências |
| `npm run test:godot` | testes do addon (depois de `npm run sync:godot`) |
| `npm run e2e` | testes da ferramenta web (antes, uma vez: `npx playwright install chromium`) |
| `npm run lint && npm run typecheck && npm run format:check` | estilo e tipos |

| Quero… | Leia |
|---|---|
| ver toda a API do addon | [`GODOT_INTEGRATION.md`](docs/GODOT_INTEGRATION.md) |
| criar peças novas | [`CONTRIBUTING_ASSETS.md`](docs/CONTRIBUTING_ASSETS.md) e [`ASSET_FORMAT.md`](docs/ASSET_FORMAT.md) |
| criar ou ajustar animações | [`RIG_AND_ANIMATION.md`](docs/RIG_AND_ANIMATION.md) |
| saber mais de cenários, objetos e criaturas | [`STAGES.md`](docs/STAGES.md), [`PROPS.md`](docs/PROPS.md) e [`CREATURES.md`](docs/CREATURES.md) |
| entender o projeto por dentro | [`ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| ver o que já foi feito | [`ROADMAP.md`](docs/ROADMAP.md) |

## Licença

- **Código:** MIT ([`LICENSE`](LICENSE)).
- **Arte:** as peças do projeto estão sob CC-BY-4.0 ([`assets/LICENSE.md`](assets/LICENSE.md)), que pede crédito ao autor. Cada peça declara autor e licença no seu `def.json`.
