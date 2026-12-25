extends CharacterBody2D
## Jogador da demo: física simples de plataforma + máquina de estados de animação
## (docs/GODOT_INTEGRATION.md §Física e jogabilidade). O sprite é um PalitoCharacter com o pé na origem.

signal character_ready(name: String, ms: float, cached: bool)

const TARGET_HEIGHT := 192
const WALK_SPEED := 170.0
const RUN_SPEED := 340.0
const ACCEL := 1800.0
const FRICTION := 2200.0
const GRAVITY := 1700.0
const JUMP_VELOCITY := -780.0
const COYOTE_TIME := 0.1
const JUMP_BUFFER := 0.12

var sprite: PalitoCharacter
var _coyote := 0.0
var _buffer := 0.0
var _was_on_floor := true
var _landing := false
var _bake_started := 0
var _stun := 0.0


func _ready() -> void:
	add_to_group("player")  # os inimigos procuram este grupo
	sprite = PalitoCharacter.new()
	sprite.name = "Sprite"
	sprite.target_height = TARGET_HEIGHT
	sprite.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	sprite.baked.connect(_on_baked)
	sprite.animation_finished.connect(_on_animation_finished)
	add_child(sprite)

	# Cápsula fixa com a base no pé: o personagem ocupa de y 32 a 296 na prancheta (264 de 356).
	var s := TARGET_HEIGHT / 356.0
	var body_h := 264.0 * s * 0.92
	var shape := CapsuleShape2D.new()
	shape.radius = 0.12 * TARGET_HEIGHT
	shape.height = body_h
	var col := CollisionShape2D.new()
	col.shape = shape
	col.position = Vector2(0, -body_h / 2.0)
	add_child(col)

	var cam := Camera2D.new()
	cam.position_smoothing_enabled = true
	cam.position_smoothing_speed = 6.0
	cam.offset = Vector2(0, -140)
	cam.limit_left = -400
	cam.limit_bottom = 760
	add_child(cam)


func set_character(data: PalitoCharacterData) -> void:
	_bake_started = Time.get_ticks_usec()
	sprite.character = data


## 0 = vetor; N = pixel art com pixels de N × N na tela. A altura do personagem não muda.
func set_look(pixel_size: int, pixel_colors: int) -> void:
	_bake_started = Time.get_ticks_usec()
	sprite.pixel_size = pixel_size
	sprite.pixel_colors = pixel_colors


## Um inimigo encostou: é jogado para trás e pisca, sem controle por um instante.
func hurt(from: Vector2) -> void:
	velocity = Vector2(420.0 if global_position.x >= from.x else -420.0, -380.0)
	_stun = 0.35
	var blink := create_tween().set_loops(4)
	blink.tween_property(sprite, "modulate:a", 0.3, 0.07)
	blink.tween_property(sprite, "modulate:a", 1.0, 0.07)


func _on_baked() -> void:
	var ms := (Time.get_ticks_usec() - _bake_started) / 1000.0
	var cached: bool = sprite._baker.last_stats.get("cached", false) if sprite._baker else false
	character_ready.emit(sprite.character.name, ms, cached)


func _physics_process(delta: float) -> void:
	var dir := Input.get_axis("move_left", "move_right")
	var speed := RUN_SPEED if Input.is_action_pressed("run") else WALK_SPEED

	if is_on_floor():
		_coyote = COYOTE_TIME
	else:
		_coyote -= delta
		velocity.y += GRAVITY * delta

	_buffer = JUMP_BUFFER if Input.is_action_just_pressed("jump") else _buffer - delta
	if _buffer > 0.0 and _coyote > 0.0:
		velocity.y = JUMP_VELOCITY
		_buffer = 0.0
		_coyote = 0.0
	if Input.is_action_just_released("jump") and velocity.y < 0.0:
		velocity.y *= 0.5  # pulo mais baixo soltando o botão cedo

	_stun -= delta
	if _stun > 0.0:
		pass
	elif dir != 0.0:
		velocity.x = move_toward(velocity.x, dir * speed, ACCEL * delta)
		sprite.facing = 1 if dir > 0.0 else -1
	else:
		velocity.x = move_toward(velocity.x, 0.0, FRICTION * delta)

	move_and_slide()
	_update_animation()


func _update_animation() -> void:
	if not sprite.is_baked:
		return
	var on_floor := is_on_floor()
	var anim: StringName
	if not on_floor:
		_landing = false
		anim = &"jump_up" if velocity.y < 0.0 else &"jump_fall"
	else:
		if not _was_on_floor:
			_landing = true
		var vx := absf(velocity.x)
		if _landing and vx < 10.0:
			anim = &"land"
		else:
			_landing = false
			anim = &"idle" if vx < 10.0 else (&"walk" if vx < 180.0 else &"run")
	_was_on_floor = on_floor
	if sprite.animation != anim and sprite.sprite_frames.has_animation(anim):
		sprite.play(anim)


func _on_animation_finished() -> void:
	if sprite.animation == &"land":
		_landing = false
