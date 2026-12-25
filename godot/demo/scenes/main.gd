extends Node2D
## Demo de plataforma: chão, plataformas, objetos de cenário (os sólidos têm colisão), inimigos e personagens de exemplo (troca com Tab ou 1–9),
## mais os montados na tela de personalização (C), salvos em user://characters/. V troca o visual.

const CHARACTERS: Array[String] = ["res://characters/leo.json", "res://characters/nina.json", "res://characters/kai.json",
	"res://characters/robo.json", "res://characters/gata.json", "res://characters/iara.json", "res://characters/tom.json",
	"res://characters/lia.json", "res://characters/bento.json", "res://characters/cora.json"]
const USER_CHARACTERS := "user://characters/"
## Visuais da tecla V: nome, pixel_size e pixel_colors (docs/PIXEL_ART.md).
const LOOKS: Array[Array] = [["vetor", 0, 0], ["pixel art", 2, 0], ["pixel art, 16 cores", 2, 16], ["pixel art, 4 tons", 2, 4]]

## Personagem para começar (a personalização põe aqui o que acabou de salvar).
static var start_path := ""
static var look := 0

var _paths: Array[String] = []
const GROUND_Y := 600.0
const PLATFORMS: Array[Rect2] = [
	Rect2(420, 470, 220, 24),
	Rect2(720, 370, 200, 24),
	Rect2(1000, 280, 240, 24),
	Rect2(1380, 420, 260, 24),
	Rect2(1760, 330, 180, 24),
]

## Objetos no chão: tipo, semente e x (docs/PROPS.md).
const PROPS: Array[Array] = [
	["tree", 5, -430], ["mailbox", 2, -230], ["lamp", 1, 330], ["hydrant", 1, 1090], ["crate", 1, 1200], ["crate", 4, 1275],
	["bench", 5, 1500], ["planter", 3, 1620], ["vending", 4, 1730], ["car", 2, 2030], ["cone", 3, 2230], ["sign", 4, 2290], ["fence", 5, 2470],
]

## Inimigos: tipo, semente e posição (docs/CREATURES.md).
const ENEMIES: Array[Array] = [
	["slime", 7, Vector2(720, GROUND_Y)], ["monster", 5, Vector2(1420, GROUND_Y)], ["beast", 3, Vector2(1880, GROUND_Y)],
	["flyer", 4, Vector2(980, GROUND_Y)], ["crawler", 2, Vector2(2380, GROUND_Y)], ["bot", 6, Vector2(1500, 420)],
]
## Quem conversa, de frente: personagem e x.
const VILLAGER: Array = ["res://characters/nina.json", -60]
const Villager := preload("res://scenes/villager.gd")
const Enemy := preload("res://scenes/enemy.gd")

@onready var player: CharacterBody2D = $Player

var _index := 0
var _hud: Label
var _props: Array[PalitoProp] = []
var _enemies: Array[Enemy] = []
var _villager: Villager


func _ready() -> void:
	_setup_input()
	_build_level()
	_build_hud()
	player.character_ready.connect(_on_character_ready)
	_set_look()
	_paths = CHARACTERS.duplicate()
	if DirAccess.dir_exists_absolute(USER_CHARACTERS):
		for f in DirAccess.get_files_at(USER_CHARACTERS):
			if f.ends_with(".json"):
				_paths.append(USER_CHARACTERS + f)
	var start := _paths.find(start_path)
	_select(start if start >= 0 else 0)


func _setup_input() -> void:
	var map := {
		"move_left": [KEY_A, KEY_LEFT],
		"move_right": [KEY_D, KEY_RIGHT],
		"jump": [KEY_SPACE, KEY_W, KEY_UP],
		"run": [KEY_SHIFT],
		"crouch": [KEY_S, KEY_DOWN],
		"attack": [KEY_F, KEY_J],
		"switch_character": [KEY_TAB],
		"customize": [KEY_C],
		"switch_look": [KEY_V],
	}
	for action: String in map:
		if not InputMap.has_action(action):
			InputMap.add_action(action)
		for key: Key in map[action]:
			var ev := InputEventKey.new()
			ev.physical_keycode = key
			InputMap.action_add_event(action, ev)
	var pad := {"jump": JOY_BUTTON_A, "run": JOY_BUTTON_X, "crouch": JOY_BUTTON_DPAD_DOWN, "attack": JOY_BUTTON_B, "switch_character": JOY_BUTTON_Y, "customize": JOY_BUTTON_START}
	for action: String in pad:
		var jb := InputEventJoypadButton.new()
		jb.button_index = pad[action]
		InputMap.action_add_event(action, jb)
	for pair in [["move_left", -1.0], ["move_right", 1.0]]:
		var jm := InputEventJoypadMotion.new()
		jm.axis = JOY_AXIS_LEFT_X
		jm.axis_value = pair[1]
		InputMap.action_add_event(pair[0], jm)


func _build_level() -> void:
	var sky := CanvasLayer.new()
	sky.layer = -10
	var bg := ColorRect.new()
	bg.color = Color("#eef3fa")
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	sky.add_child(bg)
	add_child(sky)
	_add_block(Rect2(-600, GROUND_Y, 3200, 400), Color("#3f6fa8"))
	for r in PLATFORMS:
		_add_block(r, Color("#ffd23f"))
	_add_block(Rect2(-640, -400, 40, 1400), Color("#1d1d22"))  # parede esquerda
	_add_block(Rect2(2600, -400, 40, 1400), Color("#1d1d22"))  # parede direita

	for p in PROPS:
		var prop := PalitoProp.new()
		prop.kind = p[0]
		prop.prop_seed = p[1]
		prop.character_height = player.TARGET_HEIGHT
		prop.position = Vector2(p[2], GROUND_Y)
		add_child(prop)
		move_child(prop, player.get_index())  # atrás do jogador
		_props.append(prop)

	_villager = Villager.new()
	_villager.name = "Villager"
	_villager.setup(VILLAGER[0], player.TARGET_HEIGHT)
	_villager.position = Vector2(VILLAGER[1], GROUND_Y)
	add_child(_villager)
	move_child(_villager, player.get_index())

	for e in ENEMIES:
		var enemy := Enemy.new()
		enemy.setup(e[0], e[1], player.TARGET_HEIGHT)
		enemy.position = e[2]
		add_child(enemy)
		move_child(enemy, player.get_index())
		_enemies.append(enemy)
		enemy.tree_exited.connect(_enemies.erase.bind(enemy))  # derrotado: some da lista


## O mesmo visual no jogador, na moradora, nos objetos e nos inimigos.
func _set_look() -> void:
	player.set_look(LOOKS[look][1], LOOKS[look][2])
	_villager.pixel_size = LOOKS[look][1]
	_villager.pixel_colors = LOOKS[look][2]
	for prop in _props:
		prop.pixel_size = LOOKS[look][1]
		prop.pixel_colors = LOOKS[look][2]
	for enemy in _enemies:
		enemy.creature.pixel_size = LOOKS[look][1]
		enemy.creature.pixel_colors = LOOKS[look][2]


func _add_block(r: Rect2, color: Color) -> void:
	var body := StaticBody2D.new()
	body.position = r.get_center()
	var shape := RectangleShape2D.new()
	shape.size = r.size
	var col := CollisionShape2D.new()
	col.shape = shape
	body.add_child(col)
	var poly := Polygon2D.new()
	var h := r.size / 2.0
	poly.polygon = PackedVector2Array([Vector2(-h.x, -h.y), Vector2(h.x, -h.y), Vector2(h.x, h.y), Vector2(-h.x, h.y)])
	poly.color = color
	body.add_child(poly)
	var outline := Line2D.new()
	outline.points = poly.polygon
	outline.closed = true
	outline.width = 4.0
	outline.default_color = Color("#1d1d22")
	body.add_child(outline)
	add_child(body)


func _build_hud() -> void:
	var layer := CanvasLayer.new()
	_hud = Label.new()
	_hud.position = Vector2(16, 12)
	_hud.add_theme_color_override("font_color", Color("#1d1d22"))
	_hud.add_theme_font_size_override("font_size", 18)
	layer.add_child(_hud)
	add_child(layer)


func _select(i: int) -> void:
	_index = posmod(i, _paths.size())
	start_path = _paths[_index]
	var data := Palito.load_character(_paths[_index])
	if data == null:
		_hud.text = "Não foi possível carregar %s (rode npm run sync:godot)" % _paths[_index]
		return
	_hud.text = "Gerando %s…" % data.name
	player.set_character(data)


func _on_character_ready(char_name: String, ms: float, cached: bool) -> void:
	# Verificação de export (tools/export-godot.ts): o binário exportado roda com -- --palito-selfcheck.
	if "--palito-selfcheck" in OS.get_cmdline_user_args():
		var frames: SpriteFrames = player.sprite.sprite_frames
		var ok: bool = frames != null and frames.get_animation_names().size() >= 6 and Palito.catalog.has("hash")
		print("PALITO_SELFCHECK %s %s %.0f ms, %d animações, catálogo %s" % ["ok" if ok else "fail", char_name, ms, frames.get_animation_names().size() if frames else 0, str(Palito.catalog.get("hash", "?")).left(19)])
		get_tree().quit(0 if ok else 1)
		return
	_hud.text = "%s  (%s em %.0f ms)\n← → / A D andar · Shift correr · S ou ↓ agachar · Espaço pular (na cabeça dos inimigos!) · F atacar (agachado: rasteira)\nTab ou 1–9 trocar personagem · C personalizar · V visual: %s" % [char_name, "cache" if cached else "gerado", ms, LOOKS[look][0]]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("switch_character"):
		_select(_index + 1)
	elif event.is_action_pressed("switch_look"):
		look = (look + 1) % LOOKS.size()
		_set_look()
	elif event.is_action_pressed("customize"):
		get_tree().change_scene_to_file("res://scenes/customizer.tscn")
	elif event is InputEventKey and event.pressed and not event.echo:
		var k := (event as InputEventKey).physical_keycode
		if k >= KEY_1 and k <= KEY_9 and k - KEY_1 < _paths.size():
			_select(k - KEY_1)
