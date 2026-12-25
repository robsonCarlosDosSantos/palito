extends Area2D
## Tiro da demo: voa reto, derrota o primeiro inimigo e some ao bater no cenário (docs/GODOT_INTEGRATION.md §Itens).

const SPEED := 760.0
const LIFE := 1.0

var direction := 1
var color := Color("#ffd23f")


func _ready() -> void:
	collision_layer = 0
	collision_mask = 3  # cenário (1) e inimigos (2)
	var col := CollisionShape2D.new()
	var shape := CircleShape2D.new()
	shape.radius = 7.0
	col.shape = shape
	add_child(col)
	body_entered.connect(_on_body_entered)
	get_tree().create_timer(LIFE).timeout.connect(queue_free)


func _physics_process(delta: float) -> void:
	position.x += SPEED * direction * delta


func _draw() -> void:
	draw_circle(Vector2.ZERO, 8.0, Color("#1d1d22"))
	draw_circle(Vector2.ZERO, 5.5, color)


func _on_body_entered(body: Node2D) -> void:
	if body.is_in_group("player"):
		return
	if body.is_in_group("enemies"):
		body.defeat()
	queue_free()
