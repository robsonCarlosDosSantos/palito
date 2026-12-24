@tool
@icon("res://addons/palito/nodes/palito_character.svg")
class_name PalitoProp
extends Node2D
## Objeto de cenário (caixote, poste, árvore, carro…) gerado de um tipo e uma semente. Ver docs/PROPS.md.
## A posição do nó é o chão, no meio do objeto. Os sólidos já vêm com um StaticBody2D do tamanho certo.
## Sprite e corpo são filhos internos: não vão para a cena salva.

signal baked

## Altura da prancheta do personagem, em unidades do desenho.
const BOARD_HEIGHT := 356.0

## Arquivo prop.json da ferramenta web. Ao escolher, preenche kind, prop_seed e lit.
@export_file("*.json") var prop_path: String = "":
	set(v):
		prop_path = v
		if v != "":
			load_prop(v)
@export_enum("crate", "barrel", "chest", "lamp", "bench", "bin", "hydrant", "mailbox", "cone", "sign", "vending", "car", "planter", "tree", "bush", "rock", "log", "mushroom", "campfire", "tent", "fence") var kind: String = "crate":
	set(v):
		kind = v
		_queue_bake()
## A mesma semente sempre gera o mesmo objeto.
@export_range(0, 4294967295, 1) var prop_seed: int = 1:
	set(v):
		prop_seed = v
		_queue_bake()
## Luzes acesas: poste, farol do carro e máquina de bebidas.
@export var lit: bool = false:
	set(v):
		lit = v
		_queue_bake()
## target_height dos personagens do jogo: o objeto sai na proporção deles.
@export_range(32, 1024, 1) var character_height: int = 96:
	set(v):
		character_height = v
		_queue_bake()
@export_enum("Direita:1", "Esquerda:-1") var facing: int = 1:
	set(v):
		facing = -1 if v < 0 else 1
		if _sprite:
			_sprite.scale.x = absf(_sprite.scale.x) * facing
@export_group("Colisão")
## Cria o corpo dos objetos sólidos (caixote, barril, carro…). Poste, árvore e outros enfeites não têm corpo.
@export var solid: bool = true:
	set(v):
		solid = v
		_update_body()
@export_flags_2d_physics var collision_layer: int = 1:
	set(v):
		collision_layer = v
		_update_body()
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
var _sprite: Sprite2D
var _body: StaticBody2D
var _generation := 0
var _queued := false


func _ready() -> void:
	_update_body()  # já no primeiro quadro: ninguém atravessa o caixote enquanto a imagem é gerada
	_queue_bake()


## Lê um prop.json (res://, user:// ou texto JSON) e aplica tipo, semente e luz.
func load_prop(path_or_json: String) -> bool:
	var text := path_or_json
	if not path_or_json.strip_edges().begins_with("{"):
		if not FileAccess.file_exists(path_or_json):
			push_error("Palito: objeto não encontrado: %s" % path_or_json)
			return false
		text = FileAccess.get_file_as_string(path_or_json)
	var data: Variant = JSON.parse_string(text)
	if not data is Dictionary or data.get("format") != "palito.prop/1":
		push_error("Palito: não é um prop.json (format palito.prop/1): %s" % path_or_json.left(80))
		return false
	var problems := PalitoPropRenderer.prop_problems(data)
	if not problems.is_empty():
		push_error("Palito: objeto inválido: %s" % "; ".join(problems))
		return false
	kind = str(data.kind)
	prop_seed = int(data.seed)
	lit = data.get("lit", false) == true
	return true


## O objeto como dicionário (o mesmo formato do prop.json).
func to_prop() -> Dictionary:
	var out := {"format": "palito.prop/1", "kind": kind, "seed": prop_seed}
	if lit:
		out.lit = true
	return out


## Pixels de tela por unidade do desenho: a mesma escala de um PalitoCharacter com essa altura.
func prop_scale() -> float:
	if pixel_size > 0:
		return PalitoPixel.pixel_height(character_height, pixel_size) * pixel_size / BOARD_HEIGHT
	return character_height / BOARD_HEIGHT


## Caixa de colisão em pixels, a partir da posição do nó. Tamanho zero = objeto de enfeite.
func solid_rect() -> Rect2:
	var box: Variant = PalitoPropRenderer.draw_prop(to_prop()).get("solid")
	if box == null:
		return Rect2()
	var k := prop_scale()
	return Rect2(box[0] * k, box[1] * k, box[2] * k, box[3] * k)


## Rasteriza o objeto: {image: Image, origin: Vector2i (chão, em pixels da imagem)}; vazio se falhar.
## scale: pixels da imagem por unidade. Com pixel_art, a imagem vem no tamanho da arte.
static func bake_prop(prop: Dictionary, scale: float, pixel_art: bool = false, colors: int = 0) -> Dictionary:
	var r := PalitoPropRenderer.render_prop(prop, scale)
	if r.is_empty():
		return {}
	colors = PalitoPixel.valid_colors(colors)
	var box := {}
	var job := func() -> void:
		if pixel_art:
			box.image = PalitoPixel.rasterize(r.svg, scale, r.size, colors)
			return
		var img := Image.new()
		box.image = img if img.load_svg_from_string(r.svg, scale) == OK else null
	var task := WorkerThreadPool.add_task(job, false, "Palito prop")
	var tree := Engine.get_main_loop() as SceneTree
	while not WorkerThreadPool.is_task_completed(task):
		if tree:
			await tree.process_frame
		else:
			OS.delay_msec(1)
	WorkerThreadPool.wait_for_task_completion(task)
	if box.get("image") == null:
		push_error("Palito: falha ao rasterizar o objeto %s" % prop.kind)
		return {}
	return {"image": box.image, "origin": r.origin}


func _queue_bake() -> void:
	if _queued or not is_inside_tree():
		return
	_queued = true
	_bake.call_deferred()


func _bake() -> void:
	_queued = false
	_generation += 1
	var gen := _generation
	is_baked = false
	_update_body()
	var zoom := maxi(1, pixel_size)
	var baked_prop := await bake_prop(to_prop(), prop_scale() / zoom, pixel_size > 0, pixel_colors)
	if gen != _generation or baked_prop.is_empty():
		return
	if _sprite == null:
		_sprite = Sprite2D.new()
		_sprite.name = "Sprite"
		_sprite.centered = false
		add_child(_sprite, false, Node.INTERNAL_MODE_FRONT)
	_sprite.texture = ImageTexture.create_from_image(baked_prop.image)
	_sprite.offset = -Vector2(baked_prop.origin)
	_sprite.scale = Vector2(zoom * facing, zoom)
	_sprite.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST if pixel_size > 0 else CanvasItem.TEXTURE_FILTER_PARENT_NODE
	is_baked = true
	baked.emit()


func _update_body() -> void:
	if not is_inside_tree():
		return
	var r := solid_rect() if solid else Rect2()
	if not r.has_area():
		if _body:
			_body.queue_free()
			_body = null
		return
	if _body == null:
		_body = StaticBody2D.new()
		_body.name = "Body"
		var shape := CollisionShape2D.new()
		shape.shape = RectangleShape2D.new()
		_body.add_child(shape)
		add_child(_body, false, Node.INTERNAL_MODE_FRONT)
	_body.collision_layer = collision_layer
	var col: CollisionShape2D = _body.get_child(0)
	(col.shape as RectangleShape2D).size = r.size
	col.position = r.get_center()
