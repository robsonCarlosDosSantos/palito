extends CharacterBody2D
## Inimigo simples com uma PalitoCreature: patrulha, vira na parede e na beirada, ataca quem encosta de lado e
## é derrotado com um pulo na cabeça ou por defeat() (golpe ou tiro). Copie e adapte ao seu jogo (docs/CREATURES.md).
## O jogador fica no grupo "player" e tem um método hurt(from: Vector2).

const GRAVITY := 1700.0
const BOUNCE := -520.0

var creature := PalitoCreature.new()
var speed := 60.0
## Quanto se afasta de onde começou, em pixels. 0 = até a parede ou a beirada.
var patrol := 260.0
var defeated := false
var _home := 0.0
var _touch := Area2D.new()
var _ray := RayCast2D.new()


## Chame antes de pôr na cena. character_height: o target_height dos personagens.
func setup(kind: String, creature_seed: int, character_height: int) -> void:
	creature.kind = kind
	creature.creature_seed = creature_seed
	creature.character_height = character_height


func _ready() -> void:
	_home = position.x
	add_to_group("enemies")  # os ataques do jogador procuram este grupo
	# camada 2 e máscara 1: anda no cenário sem empurrar nem travar o jogador
	collision_layer = 2
	collision_mask = 1
	add_child(creature)
	creature.animation_finished.connect(_on_animation_finished)
	creature.act("walk")
	var body := creature.body_rect()
	add_child(_floor_shape(body))
	_touch.collision_layer = 0
	_touch.collision_mask = 1
	_touch.add_child(creature.body_shape())
	_touch.body_entered.connect(_on_touch)
	add_child(_touch)
	_ray.target_position = Vector2(0, 24)
	add_child(_ray)
	_ignore_player.call_deferred()  # depois que a cena inteira entrou nos grupos


## Sem isto os corpos se empurram e _touch nunca alcança o jogador.
func _ignore_player() -> void:
	for player: PhysicsBody2D in get_tree().get_nodes_in_group("player"):
		add_collision_exception_with(player)


## Colisão com o cenário: mesma largura do corpo, mas sempre até o chão (o voador também patrulha).
func _floor_shape(body: Rect2) -> CollisionShape2D:
	var col := CollisionShape2D.new()
	var box := RectangleShape2D.new()
	box.size = Vector2(body.size.x, -body.position.y)
	col.shape = box
	col.position.y = body.position.y / 2.0
	return col


func _physics_process(delta: float) -> void:
	velocity.y += GRAVITY * delta
	velocity.x = speed * creature.facing if creature.animation == &"walk" and not defeated else 0.0
	move_and_slide()
	if is_on_floor() and velocity.x != 0.0:
		_ray.position = Vector2(creature.body_rect().size.x / 2.0 * creature.facing, -4)
		_ray.force_raycast_update()
	var away := (position.x - _home) * creature.facing
	if patrol > 0.0 and away > patrol or is_on_wall() and get_wall_normal().x * creature.facing < 0.0 or is_on_floor() and not _ray.is_colliding():
		creature.facing = -creature.facing


## O corpo no espaço da cena, para saber se um golpe pegou.
func hit_rect() -> Rect2:
	var r := creature.body_rect()
	return Rect2(global_position + r.position, r.size)


func defeat() -> void:
	if not defeated:
		defeated = true
		creature.act("defeat")


func _on_touch(who: Node2D) -> void:
	if defeated or not who.is_in_group("player"):
		return
	var middle := global_position.y + creature.body_rect().get_center().y
	if who.velocity.y > 0.0 and who.global_position.y < middle:
		who.velocity.y = BOUNCE
		defeat()
	else:
		creature.facing = 1 if who.global_position.x > global_position.x else -1
		creature.act("attack")
		who.hurt(global_position)


func _on_animation_finished() -> void:
	if not defeated:
		creature.act("walk")
		return
	var fade := create_tween()
	fade.tween_property(creature, "modulate:a", 0.0, 0.4)
	fade.tween_callback(queue_free)
