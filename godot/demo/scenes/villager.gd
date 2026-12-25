extends PalitoCharacter
## Moradora da demo, de frente (view = "front"): acena de longe e fala com o jogador que chega perto.

const LINE := "Oi! Eu fico de frente\npara conversar."
const NEAR := 130.0
const FAR := 420.0

var _balloon: Label


func setup(path: String, height: int) -> void:
	character = Palito.load_character(path)
	target_height = height
	view = "front"


func _ready() -> void:
	super()
	texture_filter = TEXTURE_FILTER_LINEAR
	var style := StyleBoxFlat.new()
	style.bg_color = Color.WHITE
	style.border_color = Color("#1d1d22")
	style.set_border_width_all(4)
	style.set_corner_radius_all(14)
	style.set_content_margin_all(12)
	_balloon = Label.new()
	_balloon.text = LINE
	_balloon.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_balloon.add_theme_stylebox_override("normal", style)
	_balloon.add_theme_color_override("font_color", Color("#1d1d22"))
	_balloon.add_theme_font_size_override("font_size", 18)
	_balloon.visible = false
	add_child(_balloon)
	_balloon.reset_size()
	_balloon.position = Vector2(-_balloon.size.x / 2.0, -standing_height() - 40.0 - _balloon.size.y)


func _process(_delta: float) -> void:
	var player := get_tree().get_first_node_in_group("player") as Node2D
	if player == null or not is_baked:
		return
	var distance := global_position.distance_to(player.global_position)
	_balloon.visible = distance < NEAR
	var wanted := &"talk" if distance < NEAR else &"wave" if distance < FAR else &"idle"
	if animation != wanted:
		play(wanted)
