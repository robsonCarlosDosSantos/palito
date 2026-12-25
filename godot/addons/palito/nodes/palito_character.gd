@tool
@icon("res://addons/palito/nodes/palito_character.svg")
class_name PalitoCharacter
extends AnimatedSprite2D
## Sprite de um personagem Palito. A posição do nó é o pé (origem da prancheta).
## Para virar para a esquerda use facing = -1 (não flip_h: com offset, o pé sairia do lugar).

signal baked

@export var character: PalitoCharacterData:
	set(v):
		character = v
		_queue_bake()
@export_range(32, 1024, 1) var target_height: int = 96:
	set(v):
		target_height = v
		_queue_bake()
## "side" para jogar, "front" para diálogos e cutscenes (animações idle, talk, wave e cheer).
@export_enum("side", "front") var view: String = "side":
	set(v):
		view = v
		_queue_bake()
## Vazio = animações de jogo padrão disponíveis no catálogo.
@export var animations: PackedStringArray = PackedStringArray():
	set(v):
		animations = v
		_queue_bake()
@export_enum("Direita:1", "Esquerda:-1") var facing: int = 1:
	set(v):
		facing = -1 if v < 0 else 1
		scale.x = absf(scale.x) * facing
## false: não grava no cache em disco (útil para pré-visualização que muda a cada clique).
@export var use_cache: bool = true
## Animação tocada ao terminar o baking (se existir).
@export var start_animation: StringName = &"idle"
@export_group("Pixel art")
## Quantos pixels de tela cada pixel da arte ocupa. 0 = vetor, liso. target_height continua sendo a altura
## na tela. Use o mesmo valor em todos os personagens e no PalitoStage. Ver docs/PIXEL_ART.md.
@export_range(0, 16, 1) var pixel_size: int = 0:
	set(v):
		pixel_size = maxi(0, v)
		_queue_bake()
## Só em pixel art: todas as cores do desenho, uma paleta de 16 ou 4 tons de verde.
@export_enum("Todas as cores:0", "16 cores:16", "4 tons:4") var pixel_colors: int = 0:
	set(v):
		pixel_colors = v
		_queue_bake()

## Abaixo desta altura de arte o contorno come o desenho.
const MIN_ART_HEIGHT := 72

var _baker: PalitoBaker
var _generation := 0
var _queued := false
var _forced_nearest := false
var is_baked := false


func _ready() -> void:
	centered = false
	scale.x = absf(scale.x) * facing
	_queue_bake()


func _queue_bake() -> void:
	update_configuration_warnings()
	if _queued or not is_inside_tree():
		return
	_queued = true
	_bake.call_deferred()


func _bake() -> void:
	_queued = false
	if character == null:
		return
	if _baker == null:
		_baker = PalitoBaker.new()
	_generation += 1
	var gen := _generation
	var frames := await _baker.bake(character, {
		"height": target_height, "view": view, "animations": animations, "use_cache": use_cache,
		"pixel_size": pixel_size, "pixel_colors": pixel_colors,
	})
	if gen != _generation or frames == null:
		return  # outro bake começou enquanto este rodava, ou falhou (erro já no log)
	var current := animation
	var was_playing := is_playing()
	sprite_frames = frames
	var meta: Dictionary = frames.get_meta("palito")
	centered = false
	offset = -Vector2(float(meta.origin[0]), float(meta.origin[1]))
	if meta.has("pixel_size"):
		texture_filter = TEXTURE_FILTER_NEAREST  # sem isto a ampliação borra os pixels
	elif _forced_nearest:
		texture_filter = TEXTURE_FILTER_PARENT_NODE
	_forced_nearest = meta.has("pixel_size")
	is_baked = true
	if frames.has_animation(current) and was_playing:
		play(current)
	elif frames.has_animation(start_animation):
		play(start_animation)
	baked.emit()


func _get_configuration_warnings() -> PackedStringArray:
	var out := PackedStringArray()
	if pixel_size > 0 and PalitoPixel.pixel_height(target_height, pixel_size) < MIN_ART_HEIGHT:
		out.append("Com target_height %d e pixel_size %d o desenho tem só %d pixels de altura e perde os detalhes. Use target_height %d ou mais, ou um pixel_size menor." % [
			target_height, pixel_size, PalitoPixel.pixel_height(target_height, pixel_size), MIN_ART_HEIGHT * pixel_size,
		])
	return out


## Altura da célula em px (útil para ajustar colisões).
func cell_size() -> Vector2:
	if sprite_frames == null or not sprite_frames.has_meta("palito"):
		return Vector2.ZERO
	var meta: Dictionary = sprite_frames.get_meta("palito")
	return Vector2(float(meta.cell[0]), float(meta.cell[1]))


## Animação de ataque que combina com o item na mão: "shoot" para os de longe (etiqueta ranged),
## "attack_sword" para os de perto e "punch" sem item.
func attack_animation() -> StringName:
	var item: Variant = character.parts.get("item") if character else null
	if not item is Dictionary:
		return &"punch"
	var tags: Array = PalitoRenderer.find_asset(Palito.catalog, str(item.id)).get("tags", [])
	return &"shoot" if "ranged" in tags else &"attack_sword"


## Altura do pé ao topo da cabeça na escala do nó (sem cabelo nem chapéu), para a caixa de colisão.
func standing_height() -> float:
	var head_y: float = PalitoRenderer.body_shape(Palito.catalog, character.to_dict()).head_y if character else 0.0
	return (264.0 - head_y) * target_height / 356.0


## O mesmo que standing_height(), com o personagem agachado (animação crouch).
func crouching_height() -> float:
	if character == null:
		return standing_height()
	var drop: float = Palito.catalog.animations.side.crouch["keys"][0].bob
	drop *= PalitoRenderer.body_shape(Palito.catalog, character.to_dict()).bob
	return standing_height() - drop * target_height / 356.0


## A mão da frente no quadro atual, no espaço deste nó: leva um ponto do desenho do item (origem no punho,
## +x ao longo do antebraço na vista lateral) para cá. A ponta de uma pistola: to_global(hand_transform() * Vector2(30, -10)).
func hand_transform() -> Transform2D:
	var anims: Dictionary = Palito.catalog.get("animations", {}).get(view, {})
	if character == null or not anims.has(String(animation)):
		return Transform2D()
	var pose := PalitoAnim.sample_frame(anims[String(animation)], frame)
	var hand: PackedFloat64Array = PalitoRenderer.pose_limbs(Palito.catalog, character.to_dict(), pose, view).arm_near[2]
	var pivot := Vector2(100, 300)
	var body := Transform2D(deg_to_rad(pose.lean), pivot) * Transform2D(0.0, Vector2(0, pose.bob * PalitoRenderer.body_shape(Palito.catalog, character.to_dict()).bob) - pivot)
	var item := Transform2D(deg_to_rad(PalitoRenderer.item_angle(pose, "arm_near", view)), Vector2(hand[0], hand[1]))
	var units := Transform2D(0.0, Vector2.ONE * (target_height / 356.0), 0.0, Vector2.ZERO)
	return units * Transform2D(0.0, -Vector2(100, 296)) * body * item
