extends Node2D
## Demo de cenário: a cidade em parallax com um personagem andando, a câmera atrás dele e objetos
## sorteados na calçada (os que combinam com o tema).
## 1, 2, 3: dia, entardecer, noite. T: troca o tema. V: troca o visual (vetor ou pixel art).
## Espaço: sorteia outra semente. Esc: volta para a demo principal.

const CHARACTER := "res://characters/leo.json"
const SPEED := 180.0
const TIMES: Array[String] = ["day", "dusk", "night"]
## Nome, pixel_size e pixel_colors: os mesmos valores no cenário e no personagem.
const LOOKS: Array[Array] = [["vetor", 0, 0], ["pixel art", 2, 0], ["pixel art, 16 cores", 2, 16], ["pixel art, 4 tons", 2, 4]]
## Objetos de cada tema, um a cada PROP_GAP pixels (docs/PROPS.md).
const PROP_KINDS := {
	"city": ["lamp", "bench", "bin", "vending", "hydrant", "planter", "car", "sign", "mailbox", "cone"],
	"forest": ["tree", "log", "rock", "bush", "campfire", "tent", "mushroom", "fence"],
}
const PROP_GAP := 330.0

var stage: PalitoStage
var props: Array[PalitoProp] = []
var walker: PalitoCharacter
var camera: Camera2D
var hud: Label
var look := 0


func _ready() -> void:
	var h := get_viewport_rect().size.y
	stage = PalitoStage.new()
	stage.target_height = int(h)
	stage.position = Vector2(0, h * PalitoStageRenderer.STAGE_GROUND / PalitoStageRenderer.STAGE_H)
	add_child(stage)

	for i in 6:
		var prop := PalitoProp.new()
		prop.solid = false  # aqui ninguém colide: o personagem passa na frente
		prop.character_height = int(h * 0.3)
		prop.position = stage.position + Vector2(i * PROP_GAP, 0)
		props.append(prop)
		_draw_prop(prop, i)
		add_child(prop)

	walker = PalitoCharacter.new()
	walker.target_height = int(h * 0.3)
	walker.animations = PackedStringArray(["walk"])
	walker.start_animation = &"walk"
	walker.character = Palito.load_character(CHARACTER)
	walker.position = stage.position
	add_child(walker)

	camera = Camera2D.new()
	camera.position = Vector2(get_viewport_rect().size.x / 2.0, h / 2.0)
	add_child(camera)

	var layer := CanvasLayer.new()
	hud = Label.new()
	hud.position = Vector2(16, 12)
	hud.add_theme_color_override("font_color", Color.WHITE)
	hud.add_theme_color_override("font_outline_color", Color("#1d1d22"))
	hud.add_theme_constant_override("outline_size", 6)
	layer.add_child(hud)
	add_child(layer)
	_draw_hud()


func _process(delta: float) -> void:
	walker.position.x += SPEED * delta
	camera.position.x = walker.position.x
	# quem sai pela esquerda volta na direita como o próximo objeto da rua
	for prop in props:
		if prop.position.x < camera.position.x - PROP_GAP * props.size() / 2.0:
			prop.position.x += PROP_GAP * props.size()
			_draw_prop(prop, roundi(prop.position.x / PROP_GAP))


## O objeto de número i da rua: depende só do tema e da semente do cenário.
func _draw_prop(prop: PalitoProp, i: int) -> void:
	var kinds: Array = PROP_KINDS.get(stage.theme, PROP_KINDS.city)
	prop.kind = kinds[i % kinds.size()]
	prop.prop_seed = (stage.stage_seed + i) % PalitoPropRenderer.TWO32
	prop.lit = stage.time == "night"
	# à noite, quem não tem luz própria escurece junto com o cenário
	var glows: bool = prop.kind in ["lamp", "vending", "car", "campfire"]
	prop.modulate = Color("#7f88b8") if prop.lit and not glows else Color.WHITE


func _unhandled_input(event: InputEvent) -> void:
	var key := event as InputEventKey
	if key == null or not key.pressed or key.echo:
		return
	match key.keycode:
		KEY_1, KEY_2, KEY_3:
			stage.time = TIMES[key.keycode - KEY_1]
		KEY_T:
			var themes: Array = PalitoLibrary.stages().get("themes", {}).keys()
			themes.sort()
			stage.theme = themes[(themes.find(stage.theme) + 1) % themes.size()]
		KEY_V:
			look = (look + 1) % LOOKS.size()
			for node: Node2D in [stage, walker] + props:
				node.set("pixel_size", LOOKS[look][1])
				node.set("pixel_colors", LOOKS[look][2])
		KEY_SPACE:
			stage.stage_seed = randi_range(1, 999999)
		KEY_ESCAPE:
			get_tree().change_scene_to_file("res://scenes/main.tscn")
			return
		_:
			return
	for prop in props:
		_draw_prop(prop, roundi(prop.position.x / PROP_GAP))
	_draw_hud()


func _draw_hud() -> void:
	hud.text = "Cenário: %s · %s · semente %d · %s\n1/2/3: hora do dia   T: tema   V: visual   Espaço: sortear   Esc: voltar" % [stage.theme, stage.time, stage.stage_seed, LOOKS[look][0]]
