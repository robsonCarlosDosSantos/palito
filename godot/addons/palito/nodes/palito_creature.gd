@tool
@icon("res://addons/palito/nodes/palito_character.svg")
class_name PalitoCreature
extends AnimatedSprite2D
## Criatura (gosma, voador, monstro…) gerada de um tipo e uma semente, já animada. Ver docs/CREATURES.md.
## A posição do nó é o chão, no meio da criatura. Animações: idle, walk, attack, hurt e defeat.
## É só o visual: para colidir, ponha dentro de um CharacterBody2D ou Area2D e use body_shape().

signal baked

## Altura da prancheta do personagem, em unidades do desenho.
const BOARD_HEIGHT := 356.0

## Folhas prontas, para criaturas iguais dividirem a mesma textura (só enquanto alguma existir).
static var _shared := {}

## Arquivo creature.json da ferramenta web. Ao escolher, preenche kind e creature_seed.
@export_file("*.json") var creature_path: String = "":
	set(v):
		creature_path = v
		if v != "":
			load_creature(v)
@export_enum("slime", "flyer", "crawler", "beast", "monster", "bot") var kind: String = "slime":
	set(v):
		kind = v
		_queue_bake()
## A mesma semente sempre gera a mesma criatura.
@export_range(0, 4294967295, 1) var creature_seed: int = 1:
	set(v):
		creature_seed = v
		_queue_bake()
## target_height dos personagens do jogo: a criatura sai na proporção deles.
@export_range(32, 1024, 1) var character_height: int = 96:
	set(v):
		character_height = v
		_queue_bake()
@export_enum("Direita:1", "Esquerda:-1") var facing: int = 1:
	set(v):
		facing = -1 if v < 0 else 1
		scale.x = absf(scale.x) * facing
## Animação tocada quando a imagem fica pronta, se nenhuma foi pedida antes.
@export_enum("idle", "walk", "attack", "hurt", "defeat") var start_animation: String = "idle"
@export_group("Pixel art")
## Quantos pixels de tela cada pixel da arte ocupa. 0 = vetor, liso. Use o mesmo valor nos personagens.
## Ver docs/PIXEL_ART.md.
@export_range(0, 16, 1) var pixel_size: int = 0:
	set(v):
		pixel_size = maxi(0, v)
		_queue_bake()
## Só em pixel art: todas as cores do desenho, uma paleta de 16 ou 4 tons de verde.
@export_enum("Todas as cores:0", "16 cores:16", "4 tons:4") var pixel_colors: int = 0:
	set(v):
		pixel_colors = v
		_queue_bake()

var is_baked := false
var _generation := 0
var _queued := false
var _wanted := ""


func _ready() -> void:
	centered = false
	scale.x = absf(scale.x) * facing
	_queue_bake()


## Lê um creature.json (res://, user:// ou texto JSON) e aplica tipo e semente.
func load_creature(path_or_json: String) -> bool:
	var text := path_or_json
	if not path_or_json.strip_edges().begins_with("{"):
		if not FileAccess.file_exists(path_or_json):
			push_error("Palito: criatura não encontrada: %s" % path_or_json)
			return false
		text = FileAccess.get_file_as_string(path_or_json)
	var data: Variant = JSON.parse_string(text)
	if not data is Dictionary or data.get("format") != "palito.creature/1":
		push_error("Palito: não é um creature.json (format palito.creature/1): %s" % path_or_json.left(80))
		return false
	var problems := PalitoCreatureRenderer.creature_problems(data)
	if not problems.is_empty():
		push_error("Palito: criatura inválida: %s" % "; ".join(problems))
		return false
	kind = str(data.kind)
	creature_seed = int(data.seed)
	return true


## A criatura como dicionário (o mesmo formato do creature.json).
func to_creature() -> Dictionary:
	return {"format": "palito.creature/1", "kind": kind, "seed": creature_seed}


## Toca uma animação do começo. Pode ser chamada antes de a imagem ficar pronta.
func act(id: String) -> void:
	_wanted = id
	if is_baked:
		stop()
		play(id)


## Pixels de tela por unidade do desenho: a mesma escala de um PalitoCharacter com essa altura.
func creature_scale() -> float:
	if pixel_size > 0:
		return PalitoPixel.pixel_height(character_height, pixel_size) * pixel_size / BOARD_HEIGHT
	return character_height / BOARD_HEIGHT


## Caixa do corpo em pixels, a partir da posição do nó. Não muda com a animação nem com facing.
func body_rect() -> Rect2:
	var d := PalitoCreatureRenderer.draw_creature(to_creature())
	if d.is_empty():
		return Rect2()
	var k := creature_scale()
	return Rect2(d.body[0] * k, d.body[1] * k, d.body[2] * k, d.body[3] * k)


## Colisão pronta, do tamanho do corpo: acrescente ao CharacterBody2D ou Area2D que contém esta criatura.
func body_shape() -> CollisionShape2D:
	var r := body_rect()
	var out := CollisionShape2D.new()
	var box := RectangleShape2D.new()
	box.size = r.size
	out.shape = box
	out.position = position + r.get_center()
	return out


## Gera os quadros. No metadado "palito" vem origin: o chão dentro do quadro, em pixels. null se falhar.
static func bake_creature(creature: Dictionary, height: int, pixels: int = 0, colors: int = 0) -> SpriteFrames:
	var scale_px := (PalitoPixel.pixel_height(height, pixels) if pixels > 0 else height) / BOARD_HEIGHT
	colors = PalitoPixel.valid_colors(colors) if pixels > 0 else 0
	var key := "%s %d %f %d %d" % [creature.get("kind"), creature.get("seed", 0), scale_px, pixels, colors]
	var ref: WeakRef = _shared.get(key)
	if ref and ref.get_ref():
		return ref.get_ref()
	if not PalitoCreatureRenderer.creature_problems(creature).is_empty():
		push_error("Palito: criatura inválida: %s" % creature)
		return null
	var box := {}
	var job := func() -> void:
		var r := PalitoCreatureRenderer.render_sheet(creature, scale_px)
		box.sheet = r
		if pixels > 0:
			box.image = PalitoPixel.rasterize(r.svg, scale_px, r.size, colors)
			return
		var img := Image.new()
		box.image = img if img.load_svg_from_string(r.svg, scale_px) == OK else null
	await PalitoTask.run(job, "Palito creature")
	if box.get("image") == null:
		push_error("Palito: falha ao rasterizar a criatura %s" % creature)
		return null
	var sheet: Dictionary = box.sheet
	var zoom := maxi(1, pixels)
	var cell: Vector2i = sheet.cell * zoom
	var texture := ImageTexture.create_from_image(box.image)
	texture.set_size_override(sheet.size * zoom)  # a ampliação fica com a placa de vídeo
	var frames := SpriteFrames.new()
	frames.remove_animation(&"default")
	for a: Dictionary in sheet.acts:
		frames.add_animation(a.id)
		frames.set_animation_loop(a.id, a.loop)
		frames.set_animation_speed(a.id, a.frames / a.seconds)
		for i: int in a.frames:
			var n: int = a.first + i
			var atlas := AtlasTexture.new()
			atlas.atlas = texture
			@warning_ignore("integer_division")
			atlas.region = Rect2(Vector2i(n % PalitoCreatureRenderer.COLUMNS, n / PalitoCreatureRenderer.COLUMNS) * cell, cell)
			frames.add_frame(a.id, atlas)
	frames.set_meta("palito", {"origin": sheet.origin * zoom})
	_shared[key] = weakref(frames)
	return frames


func _queue_bake() -> void:
	if _queued or not is_inside_tree():
		return
	_queued = true
	_bake.call_deferred()


func _bake() -> void:
	_queued = false
	_generation += 1
	var gen := _generation
	var current := String(animation) if is_baked else ""
	var at := frame
	var progress := frame_progress
	is_baked = false
	var frames := await bake_creature(to_creature(), character_height, pixel_size, pixel_colors)
	if gen != _generation or frames == null:
		return
	sprite_frames = frames
	centered = false
	offset = -Vector2(frames.get_meta("palito").origin)
	texture_filter = TEXTURE_FILTER_NEAREST if pixel_size > 0 else TEXTURE_FILTER_PARENT_NODE
	is_baked = true
	if _wanted == "" or _wanted == current:
		play(current if current != "" else start_animation)
		if current != "":
			set_frame_and_progress(at, progress)  # trocar o visual não recomeça a animação
	else:
		play(_wanted)
	baked.emit()
