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

var _baker: PalitoBaker
var _generation := 0
var _queued := false
var is_baked := false


func _ready() -> void:
	centered = false
	scale.x = absf(scale.x) * facing
	_queue_bake()


func _queue_bake() -> void:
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
	var frames := await _baker.bake(character, {"height": target_height, "animations": animations, "use_cache": use_cache})
	if gen != _generation or frames == null:
		return  # outro bake começou enquanto este rodava, ou falhou (erro já no log)
	var current := animation
	var was_playing := is_playing()
	sprite_frames = frames
	var meta: Dictionary = frames.get_meta("palito")
	centered = false
	offset = -Vector2(float(meta.origin[0]), float(meta.origin[1]))
	is_baked = true
	if frames.has_animation(current) and was_playing:
		play(current)
	elif frames.has_animation(start_animation):
		play(start_animation)
	baked.emit()


## Altura da célula em px (útil para ajustar colisões).
func cell_size() -> Vector2:
	if sprite_frames == null or not sprite_frames.has_meta("palito"):
		return Vector2.ZERO
	var meta: Dictionary = sprite_frames.get_meta("palito")
	return Vector2(float(meta.cell[0]), float(meta.cell[1]))
