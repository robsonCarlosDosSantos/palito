extends Area2D
## Tiro da demo: voa reto, derrota o primeiro inimigo e some ao bater no cenário (docs/GODOT_INTEGRATION.md §Itens).

const SPEED := 760.0
const LIFE := 1.0

var direction := 1
var color := Color("#ffd23f")
## Quanto a área que acerta inimigos desce abaixo do tiro, em pixels: sem isto ele passa por cima dos inimigos baixos.
var drop := 0.0


func _ready() -> void:
	collision_layer = 0
	collision_mask = 3  # cenário (1) e inimigos (2)
	var col := CollisionShape2D.new()
	var shape := CircleShape2D.new()
	shape.radius = 7.0
	col.shape = shape
	add_child(col)
	if drop > 0.0:
		var below := CollisionShape2D.new()
		var box := RectangleShape2D.new()
		box.size = Vector2(14.0, drop + 7.0)
		below.shape = box
		below.position.y = box.size.y / 2.0
		add_child(below)
	body_shape_entered.connect(_on_body_shape_entered)
	get_tree().create_timer(LIFE).timeout.connect(queue_free)


func _physics_process(delta: float) -> void:
	position.x += SPEED * direction * delta


func _draw() -> void:
	draw_circle(Vector2.ZERO, 8.0, Color("#1d1d22"))
	draw_circle(Vector2.ZERO, 5.5, color)


## local_shape: 0 é o tiro; 1, a área abaixo dele, que só vale para inimigos (passa por cima de caixotes).
func _on_body_shape_entered(_rid: RID, body: Node2D, _body_shape: int, local_shape: int) -> void:
	if body == null or body.is_in_group("player") or is_queued_for_deletion():
		return
	if local_shape == 1 and not body.is_in_group("enemies"):
		return
	if body.is_in_group("enemies"):
		body.defeat()
	queue_free()
