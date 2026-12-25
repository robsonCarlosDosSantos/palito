# Palito

Gerador modular de personagens 2D em estilo palito para jogos de plataforma em **Godot 4.7**: cabeça redonda grande, membros finos com contorno, cores chapadas.

- **Vários tipos de personagem:** gente, robô, gato, coelho, alien, abóbora, esqueleto, zumbi e astronauta, com as mesmas animações, roupas e chapéus.
- **Peças combináveis:** tipo, cabelo, chapéu, rosto, blusa, calça, sapatos e acessórios, cada um com sua cor.
- **Desenhou uma vez, anima em tudo:** as peças ficam presas a um esqueleto. Mangas e calças são geradas ao longo dos ossos. Toda animação nova funciona com todas as peças.
- **Leve no jogo:** o jogo guarda só um JSON por personagem e gera a sprite sheet uma vez (SVG → bitmap via ThorVG), com cache em disco. Na hora de jogar, é um `AnimatedSprite2D` comum.
- **Extensível:** o catálogo de peças e animações é feito de dados (JSON + fragmentos SVG), no espírito do Universal LPC Spritesheet Character Generator.

## Estrutura

```
apps/web/              ferramenta web (Vite + TS): criador, prévia de animações, exportação
packages/core/         renderizador TS puro: personagem + pose → SVG
assets/src/            peças e animações (fonte)
assets/dist/           catálogo gerado (não editar)
godot/addons/palito/   addon do Godot: renderizador GDScript, baker, cache, nó PalitoCharacter
godot/demo/            cena de demonstração (plataforma)
schemas/               JSON Schemas (peça, animação, personagem)
tools/                 scripts de build, validação, golden, sync
tests/golden/          SVGs de referência para os testes de paridade
prototype/             protótipo original (referência visual)
docs/                  especificações
```

## Começar

```bash
npm ci
npm run build:catalog
npm run dev
```

## Ferramenta web: iniciar e parar

`npm run dev` sobe a ferramenta em http://localhost:5173 e fica rodando no terminal enquanto você usa. Mudanças em `assets/src/` regeram o catálogo sozinhas.

- **Parar:** no terminal onde o servidor está rodando, aperte **Ctrl+C**.
- **Se fechou o terminal sem parar**, ou se `npm run dev` avisar que a porta 5173 já está em uso, encerre o processo que ocupa a porta:

  ```bash
  lsof -ti tcp:5173 | xargs kill
  ```

  No Windows (PowerShell): `Get-NetTCPConnection -LocalPort 5173 | ForEach-Object { Stop-Process -Id $_.OwningProcess }`.

A porta é fixa: se estiver ocupada, o servidor não sobe em outra, para o endereço não mudar sem você perceber.

## Usar um personagem num jogo novo

### Como funciona

A ferramenta web não gera imagem para o jogo: gera uma **receita**, o `character.json`, que só diz quais peças e cores o personagem usa. Quem desenha é o **addon Palito**, dentro do Godot, que traz o catálogo com o desenho de todas as peças e o mesmo renderizador da web:

```
character.json → addon monta o SVG → vira PNG uma vez → cache em disco → AnimatedSprite2D animado
```

Por isso, trocar de personagem é trocar o JSON, o mesmo JSON serve em qualquer tamanho, e o custo é pequeno: cerca de 35 ms na primeira vez e uns 4 ms depois, vindo do cache.

### Passo a passo

1. **Crie o projeto** no Godot 4.7.
2. **Copie o addon:** a pasta `godot/addons/palito` deste repositório vai para `addons/palito` do seu projeto (ela já inclui o catálogo das peças). Use essa pasta, não `godot/demo/addons/palito`, que é só um link.
3. **Ative o plugin** em **Project → Project Settings → Plugins → Palito**. Isso registra o autoload `Palito`.
4. **Traga o personagem:** na ferramenta web, monte o personagem e clique em **Baixar character.json**. Coloque o arquivo no projeto, por exemplo em `res://characters/heroi.json`.
5. **Monte a cena do jogador:**

   ```
   Jogador (CharacterBody2D)        ← script de movimento
   ├─ CollisionShape2D              ← CapsuleShape2D: radius 14, height 90, posição (0, -45)
   └─ PalitoCharacter               ← adicione pelo "+" e busque "PalitoCharacter"
   ```

   No `PalitoCharacter`, ajuste **Target Height** no Inspector (por exemplo, 128). A posição desse nó é o **pé** do personagem: deixe-o em (0, 0) dentro do `Jogador`.

6. **Coloque o script** no `Jogador`:

   ```gdscript
   extends CharacterBody2D

   const SPEED := 220.0
   const JUMP_VELOCITY := -650.0
   var gravity: float = ProjectSettings.get_setting("physics/2d/default_gravity")

   @onready var visual: PalitoCharacter = $PalitoCharacter


   func _ready() -> void:
   	# A linha que liga o jogo ao personagem da ferramenta web:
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
   		visual.facing = 1 if dir > 0.0 else -1  # vira sem tirar o pé do lugar
   	if not visual.is_baked:
   		return  # a folha ainda está sendo gerada
   	var anim := &"idle"
   	if not is_on_floor():
   		anim = &"jump_up" if velocity.y < 0.0 else &"jump_fall"
   	elif dir != 0.0:
   		anim = &"walk"
   	if visual.animation != anim:
   		visual.play(anim)
   ```

   Para virar o personagem, use `facing`, não `flip_h`: é o jeito do addon de manter o pé no lugar.

7. **Teste:** adicione um chão (`StaticBody2D` com um `CollisionShape2D` de forma `WorldBoundaryShape2D`) e aperte **F6**.

Para trocar o herói depois, baixe outro JSON na ferramenta e aponte o `load_character` para ele.

### Dicas

- **Tipo de corpo:** a aba **Corpo** troca entre padrão, criança e robusto. Todas as roupas e animações servem. No jogo, use `sprite.standing_height()` para a altura da colisão.
- **Capa e cabelo solto:** em **Extras** e em **Cabelo**, a **Capa** e o cabelo **Solto** balançam conforme a animação: caem com o personagem parado, voam na corrida e sobem na queda. No jogo não precisa fazer nada.
- **De frente:** o botão **De frente** mostra o personagem como ele aparece em diálogos e cutscenes. No jogo, use `sprite.view = "front"` e as animações `idle`, `talk`, `wave` e `cheer`; `"side"` volta para a vista de jogo.
- **Cores prontas:** a aba **Cores** pinta todas as roupas com um conjunto (floresta, oceano, time azul…). No jogo, isso serve para diferenciar jogadores e times com o mesmo personagem:

  ```gdscript
  var p2 := Palito.load_character("res://characters/heroi.json")
  p2.apply_color_set(Palito.catalog, "team_blue")
  sprite.character = p2
  ```

- **Itens e ataques:** escolha espada, machado, martelo, taco, varinha ou pistola na aba **Na mão**. No jogo, `sprite.play(sprite.attack_animation())` toca o golpe, o tiro ou o soco, conforme o item. O passo a passo está em `docs/GODOT_INTEGRATION.md`, em "Itens e ataques".
- **Exportar o jogo:** em **Project → Export**, na aba **Resources**, coloque `*.json` em **Filters to export non-resource files**. Sem isso, o `character.json` fica fora do jogo exportado.
- **Exemplo completo:** `godot/demo/scenes/player.gd` tem corrida, coyote time, aterrissagem, ataques e troca de personagem. A API completa do addon está em `docs/GODOT_INTEGRATION.md`.
- **Créditos:** o addon traz `addons/palito/data/CREDITS.csv` com autor e licença de cada peça; inclua os créditos das peças que o seu jogo usa.

## Cenários (fundo em parallax)

Na ferramenta web, a seção **Cenários** monta o fundo do jogo: tema (cidade ou floresta), hora do dia (dia, entardecer, noite) e uma **semente**, um número que sempre gera o mesmo cenário. A prévia mostra as camadas em parallax com o seu personagem andando. Clique em **Baixar stage.json**.

No Godot, com o addon ativo:

1. Coloque o `stage.json` no projeto, por exemplo em `res://stages/`.
2. Adicione um nó **PalitoStage** antes do jogador na árvore da cena e, no Inspector, escolha o arquivo em **Stage Path** (ou preencha **Theme**, **Time** e **Stage Seed**).
3. Ajuste **Target Height** para a altura da tela (ex.: 720) e ponha o nó onde fica o chão: a posição do nó é o topo da calçada.
4. Use uma `Camera2D` que siga o jogador: as camadas se movem em velocidades diferentes e se repetem sem fim na horizontal.

Pelo código:

```gdscript
var stage := PalitoStage.new()
stage.load_stage("res://stages/centro.stage.json")
stage.target_height = 720
stage.position = Vector2(0, 600)
add_child(stage)
```

Exemplo pronto: `godot/demo/scenes/stage_demo.tscn` (1, 2, 3 trocam a hora; T troca o tema; V troca o visual; Espaço sorteia outro cenário). Detalhes em `docs/STAGES.md`.

## Objetos de cenário

A seção **Objetos** da ferramenta web gera caixotes, postes, carros, árvores e outros (21 tipos), na escala dos personagens. Escolha o tipo, clique em **Sortear objetos** até gostar e em **Baixar prop.json**.

No Godot, adicione um nó **PalitoProp**, escolha o arquivo em **Prop Path** (ou preencha **Kind** e **Prop Seed**) e ponha em **Character Height** o mesmo valor do **Target Height** dos personagens. A posição do nó é o chão. Caixote, barril, carro e outros sólidos já vêm com colisão: o jogador para neles e pode subir em cima.

Para ver funcionando, rode a demo (`godot/demo`). Detalhes em `docs/PROPS.md`.

## Criaturas

A seção **Criaturas** da ferramenta web gera inimigos e bichos já animados: gosma, voador, rastejante, quadrúpede, monstro e máquina. Escolha o tipo, clique em **Sortear criaturas** até gostar, veja as animações (esperar, andar, atacar, dano e derrota) e clique em **Baixar creature.json**.

No Godot, adicione um nó **PalitoCreature**, escolha o arquivo em **Creature Path** (ou preencha **Kind** e **Creature Seed**) e ponha em **Character Height** o mesmo valor do **Target Height** dos personagens. O nó é só o visual. Para um inimigo completo, que patrulha, ataca e é derrotado com um pulo na cabeça, copie `godot/demo/scenes/enemy.gd`.

Para ver funcionando, rode a demo (`godot/demo`). Detalhes em `docs/CREATURES.md`.

## Visual em pixel art

O mesmo personagem, o mesmo cenário, os mesmos objetos e as mesmas criaturas também podem aparecer em **pixel art**, com todas as cores, com 16 cores ou com 4 tons de verde. Os arquivos JSON não mudam: o visual é escolhido no jogo.

- **Na ferramenta web:** os botões **Vetor**, **Pixel art**, **Pixel art, 16 cores** e **Pixel art, 4 tons**, embaixo do personagem, em **Cenários**, em **Objetos** e em **Criaturas**, mudam a prévia e a folha PNG.
- **No Godot:** no Inspector do `PalitoCharacter`, abra o grupo **Pixel art**, ponha **Pixel Size** em 2 e **Target Height** em 178. No `PalitoStage`, no `PalitoProp` e no `PalitoCreature`, use o mesmo **Pixel Size**. Para voltar ao vetor, **Pixel Size** 0.

Para ver funcionando, aperte **V** na demo (`godot/demo`). Tamanhos recomendados e configuração da tela em `docs/PIXEL_ART.md`.

## Licença

- **Código:** MIT (`LICENSE`). Vale para os pacotes, a ferramenta web, as ferramentas e o addon do Godot.
- **Arte:** cada peça declara autor e licença no seu `def.json`; as peças do projeto estão sob CC-BY-4.0 (`assets/LICENSE.md`). Os créditos são exportados em `assets/dist/CREDITS.csv`.
