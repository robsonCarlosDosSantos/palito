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
## Só para sair de baixo de algo baixo demais para ficar de pé.
const CRAWL_SPEED := 70.0
## Quadro em que cada ataque acerta (docs/RIG_AND_ANIMATION.md).
const HIT_FRAME := {&"attack_sword": 4, &"shoot": 2, &"punch": 2, &"sweep": 2}
## Alcance do golpe à frente do pé, em relação à altura do personagem.
const REACH := {&"attack_sword": 0.52, &"punch": 0.34, &"sweep": 0.34}
## Altura do golpe a partir do chão. A rasteira é baixa: não pega quem voa.
const HIT_HEIGHT := {&"attack_sword": 0.7, &"punch": 0.7, &"sweep": 0.18}
## Ponta da pistola e da varinha, no espaço do desenho do item (origem no punho).
const MUZZLE := Vector2(28, -8)
const Bolt := preload("res://scenes/bolt.gd")

var sprite: PalitoCharacter
var _collision: CollisionShape2D
var _coyote := 0.0
var _buffer := 0.0
var _was_on_floor := true
var _landing := false
var _bake_started := 0
var _stun := 0.0
var _crouching := false
var _attack := &""  # ataque em andamento


func _ready() -> void:
	add_to_group("player")  # os inimigos procuram este grupo
	sprite = PalitoCharacter.new()
	sprite.name = "Sprite"
	sprite.target_height = TARGET_HEIGHT
	sprite.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR
	sprite.baked.connect(_on_baked)
	sprite.animation_finished.connect(_on_animation_finished)
	sprite.animation_looped.connect(_on_animation_finished)  # o soco é um ciclo: vale uma volta
	sprite.frame_changed.connect(_on_frame_changed)
	add_child(sprite)

	# Cápsula com a base no pé; a altura vem do corpo do personagem (set_character).
	_collision = CollisionShape2D.new()
	_collision.shape = CapsuleShape2D.new()
	_collision.shape.radius = 0.12 * TARGET_HEIGHT
	add_child(_collision)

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
	_fit_collision()


## Cápsula com a base no pé, na altura do corpo em pé ou agachado.
func _fit_collision() -> void:
	var height := sprite.crouching_height() * 0.9 if _crouching else sprite.standing_height() * 0.92
	_collision.shape.height = height
	_collision.position = Vector2(0, -height / 2.0)


## Agacha enquanto a tecla está apertada; ao soltar, só levanta se couber em pé.
func _update_crouch() -> void:
	var down := is_on_floor() and _stun <= 0.0 and Input.is_action_pressed("crouch")
	if _attack != &"":
		down = _attack == &"sweep"  # a rasteira vai até o fim agachada
	if _crouching and not down:
		var rise := sprite.standing_height() * 0.92 - sprite.crouching_height() * 0.9
		down = test_move(global_transform, Vector2(0, -rise))
	if down != _crouching:
		_crouching = down
		_fit_collision()


## 0 = vetor; N = pixel art com pixels de N × N na tela. A altura do personagem não muda.
func set_look(pixel_size: int, pixel_colors: int) -> void:
	_bake_started = Time.get_ticks_usec()
	sprite.pixel_size = pixel_size
	sprite.pixel_colors = pixel_colors


## Um inimigo encostou: é jogado para trás e pisca, sem controle por um instante.
func hurt(from: Vector2) -> void:
	velocity = Vector2(420.0 if global_position.x >= from.x else -420.0, -380.0)
	_stun = 0.35
	_attack = &""
	var blink := create_tween().set_loops(4)
	blink.tween_property(sprite, "modulate:a", 0.3, 0.07)
	blink.tween_property(sprite, "modulate:a", 1.0, 0.07)


## Ataca com o que tem na mão: golpe, tiro ou, sem item, soco. Agachado, dá uma rasteira.
func attack() -> void:
	if _attack != &"" or _stun > 0.0 or not sprite.is_baked:
		return
	_attack = &"sweep" if _crouching else sprite.attack_animation()
	sprite.play(_attack)


func _on_frame_changed() -> void:
	if _attack == &"" or sprite.animation != _attack or sprite.frame != HIT_FRAME[_attack]:
		return
	if _attack == &"shoot":
		var bolt := Bolt.new()
		bolt.direction = sprite.facing
		bolt.color = Color(str(sprite.character.parts.item.get("color", "#ffd23f")))
		var muzzle := sprite.to_global(sprite.hand_transform() * MUZZLE)
		bolt.drop = maxf(global_position.y - muzzle.y - 17.0, 0.0)  # até 10 px do chão
		get_parent().add_child(bolt)
		bolt.global_position = muzzle
		return
	var size := Vector2(REACH[_attack] * TARGET_HEIGHT, HIT_HEIGHT[_attack] * TARGET_HEIGHT)
	var hit := Rect2(global_position + Vector2(0.0 if sprite.facing > 0 else -size.x, -size.y), size)
	for enemy in get_tree().get_nodes_in_group("enemies"):
		if hit.intersects(enemy.hit_rect()):
			enemy.defeat()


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

	_update_crouch()
	if _crouching:
		speed = 0.0 if Input.is_action_pressed("crouch") or _attack != &"" else CRAWL_SPEED

	_buffer = JUMP_BUFFER if Input.is_action_just_pressed("jump") else _buffer - delta
	if _buffer > 0.0 and _coyote > 0.0 and not _crouching:
		velocity.y = JUMP_VELOCITY
		_buffer = 0.0
		_coyote = 0.0
	if Input.is_action_just_released("jump") and velocity.y < 0.0:
		velocity.y *= 0.5  # pulo mais baixo soltando o botão cedo

	if Input.is_action_just_pressed("attack"):
		attack()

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
		if _crouching:
			_landing = false
			anim = &"crouch"
		elif _landing and vx < 10.0:
			anim = &"land"
		else:
			_landing = false
			anim = &"idle" if vx < 10.0 else (&"walk" if vx < 180.0 else &"run")
	_was_on_floor = on_floor
	if _attack != &"":
		return  # o ataque vai até o fim
	if sprite.animation != anim and sprite.sprite_frames.has_animation(anim):
		sprite.play(anim)


func _on_animation_finished() -> void:
	if sprite.animation == _attack:
		_attack = &""
	if sprite.animation == &"land":
		_landing = false
