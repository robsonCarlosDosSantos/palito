extends Control
## Tarefa 4.4: o jogador monta o personagem dentro do jogo, com a UI do Godot, gerando o mesmo
## character.json da ferramenta web. Salva em user://characters/ e volta para a demo com ele.
## Teclado e controle: Tab/setas ou direcional para navegar, Enter/A para escolher, Esc/B para voltar.

const SAVE_DIR := "user://characters/"
const PREVIEW_HEIGHT := 420
const TABS: Array[Array] = [
	["species", "Tipo"], ["body", "Corpo"], ["hair", "Cabelo"], ["hat", "Chapéu"], ["face", "Rosto"], ["top", "Blusa"],
	["bottom", "Calça"], ["shoes", "Sapatos"], ["item", "Na mão"], ["accessory", "Extras"], ["colors", "Cores"], ["skin", "Pele"],
]
const INK := Color("#1d1d22")
const PAPER := Color("#f6f3ec")

var data: PalitoCharacterData
var catalog: Dictionary
var _tab := 0
var _acc_target := ""
var _rng := RandomNumberGenerator.new()

var _sprite: PalitoCharacter
var _tabs: TabBar
var _options: GridContainer
var _colors: HBoxContainer
var _color_label: Label
var _name: LineEdit
var _status: Label


func _ready() -> void:
	catalog = Palito.catalog
	_rng.randomize()
	data = _start_character()
	_build_ui()
	_refresh()


func _start_character() -> PalitoCharacterData:
	var path: String = load("res://scenes/main.gd").start_path
	if path != "" and FileAccess.file_exists(path):
		var d := Palito.load_character(path)
		if d != null and d.validate(catalog).is_empty():
			return d
	return Palito.load_character("res://characters/leo.json")


# ---------- UI (montada em código para o exemplo caber num arquivo) ----------

## Tema no estilo da ferramenta web: cartão branco com contorno, amarelo quando escolhido.
static func make_theme() -> Theme:
	var th := Theme.new()
	var box := func(bg: Color, border: int, shadow := true) -> StyleBoxFlat:
		var b := StyleBoxFlat.new()
		b.bg_color = bg
		b.border_color = INK
		b.set_border_width_all(border)
		b.set_corner_radius_all(10)
		b.content_margin_left = 12
		b.content_margin_right = 12
		b.content_margin_top = 6
		b.content_margin_bottom = 6
		if shadow:
			b.shadow_color = INK
			b.shadow_size = 0
			b.shadow_offset = Vector2(3, 3)
		return b
	var white := Color.WHITE
	var yellow := Color("#ffd23f")
	var hover := Color("#fff6d6")
	for t in ["Button", "TabBar"]:
		th.set_color("font_color", t, INK)
		th.set_color("font_hover_color", t, INK)
		th.set_color("font_pressed_color", t, INK)
		th.set_color("font_focus_color", t, INK)
		th.set_color("font_hover_pressed_color", t, INK)
	th.set_stylebox("normal", "Button", box.call(white, 2))
	th.set_stylebox("hover", "Button", box.call(hover, 2))
	th.set_stylebox("pressed", "Button", box.call(yellow, 3))
	th.set_stylebox("hover_pressed", "Button", box.call(yellow, 3))
	var focus: StyleBoxFlat = box.call(Color(0, 0, 0, 0), 3, false)
	focus.border_color = Color("#3f6fa8")
	focus.set_expand_margin_all(3)
	th.set_stylebox("focus", "Button", focus)
	th.set_stylebox("tab_unselected", "TabBar", box.call(white, 2, false))
	th.set_stylebox("tab_hovered", "TabBar", box.call(hover, 2, false))
	th.set_stylebox("tab_selected", "TabBar", box.call(yellow, 3, false))
	th.set_stylebox("tab_focus", "TabBar", focus)
	for state in ["tab_unselected", "tab_hovered", "tab_selected"]:  # as 12 abas cabem numa linha
		var tab_box := th.get_stylebox(state, "TabBar")
		tab_box.content_margin_left = 7
		tab_box.content_margin_right = 7
	th.set_color("font_selected_color", "TabBar", INK)
	th.set_color("font_unselected_color", "TabBar", INK)
	th.set_color("font_color", "LineEdit", INK)
	th.set_color("font_placeholder_color", "LineEdit", Color("#8a8780"))
	th.set_stylebox("normal", "LineEdit", box.call(white, 2, false))
	th.set_stylebox("focus", "LineEdit", focus)
	th.set_color("font_color", "Label", INK)
	th.set_constant("h_separation", "TabBar", 6)
	return th


func _build_ui() -> void:
	theme = make_theme()
	var bg := ColorRect.new()
	bg.color = PAPER
	bg.set_anchors_preset(Control.PRESET_FULL_RECT)
	add_child(bg)

	var root := HBoxContainer.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_theme_constant_override("separation", 24)
	root.offset_left = 24
	root.offset_top = 24
	root.offset_right = -24
	root.offset_bottom = -24
	add_child(root)

	# Pré-visualização
	var left := VBoxContainer.new()
	left.custom_minimum_size = Vector2(380, 0)
	root.add_child(left)
	var stage := Control.new()
	stage.custom_minimum_size = Vector2(380, 520)
	stage.clip_contents = true
	left.add_child(stage)
	_sprite = PalitoCharacter.new()
	_sprite.target_height = PREVIEW_HEIGHT
	_sprite.animations = PackedStringArray(["idle", "walk", "run", "attack_sword", "shoot"])
	_sprite.use_cache = false
	_sprite.position = Vector2(190, 500)
	stage.add_child(_sprite)
	var anims := HBoxContainer.new()
	left.add_child(anims)
	for a: Array in [["idle", "Parado"], ["walk", "Andando"], ["run", "Correndo"], ["attack_sword", "Golpe"], ["shoot", "Tiro"]]:
		var b := Button.new()
		b.text = a[1]
		b.pressed.connect(func() -> void: _sprite.play(a[0]))
		anims.add_child(b)

	# Painel
	var right := VBoxContainer.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.add_theme_constant_override("separation", 12)
	root.add_child(right)

	var title := Label.new()
	title.text = "Monte seu personagem"
	title.add_theme_font_size_override("font_size", 28)
	right.add_child(title)

	_tabs = TabBar.new()
	for t: Array in TABS:
		_tabs.add_tab(t[1])
	_tabs.tab_changed.connect(func(i: int) -> void:
		_tab = i
		_refresh())
	right.add_child(_tabs)

	var scroll := ScrollContainer.new()
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	right.add_child(scroll)
	_options = GridContainer.new()
	_options.columns = 4
	_options.add_theme_constant_override("h_separation", 10)
	_options.add_theme_constant_override("v_separation", 10)
	_options.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_options)

	_color_label = Label.new()
	right.add_child(_color_label)
	_colors = HBoxContainer.new()
	_colors.add_theme_constant_override("separation", 6)
	right.add_child(_colors)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	right.add_child(row)
	_name = LineEdit.new()
	_name.placeholder_text = "Nome do personagem"
	_name.max_length = 24
	_name.custom_minimum_size = Vector2(220, 0)
	_name.text = data.name
	_name.text_changed.connect(func(t: String) -> void: data.name = t)
	row.add_child(_name)
	for b: Array in [["Sortear", _randomize], ["Salvar", _save], ["Jogar com ele", _play], ["Voltar", _back]]:
		var btn := Button.new()
		btn.text = b[0]
		btn.pressed.connect(b[1])
		row.add_child(btn)

	_status = Label.new()
	_status.add_theme_color_override("font_color", Color("#23733d"))
	right.add_child(_status)

	_tabs.grab_focus()


func _category() -> String:
	return TABS[_tab][0]


func _refresh() -> void:
	for c in _options.get_children():
		c.queue_free()
	for c in _colors.get_children():
		c.queue_free()
	var cat := _category()

	if cat == "skin":
		_color_label.text = "Tom de pele"
		_add_swatches(data.skin_palette(catalog), PalitoCharacterData.color_hex(data.skin), func(c: String) -> void: data.set_color("skin", c))
	elif cat == "body":
		_color_label.text = ""
		for id in PalitoCharacterData.bodies_of(catalog):
			_add_option(str(catalog.bodies[id].name["pt-BR"]), data.body == id, func() -> void: data.body = id)
	elif cat == "colors":
		_color_label.text = ""
		for id in PalitoCharacterData.color_sets_of(catalog):
			_add_option(str(catalog.color_sets[id].name["pt-BR"]), data.has_color_set(catalog, id), func() -> void: data.apply_color_set(catalog, id))
	elif cat == "accessory":
		for id in PalitoCharacterData.assets_of(catalog, "accessory"):
			_add_option(_label_of(id), data.has_accessory(id), func() -> void:
				data.toggle_accessory(catalog, id)
				_acc_target = id)
		var colored: Array = data.parts.get("accessories", []).filter(func(a: Dictionary) -> bool: return a.has("color"))
		if not colored.is_empty():
			if not colored.any(func(a: Dictionary) -> bool: return a.id == _acc_target):
				_acc_target = colored[0].id
			var current: String = colored.filter(func(a: Dictionary) -> bool: return a.id == _acc_target)[0].color
			_color_label.text = "Cor: " + _label_of(_acc_target)
			_add_swatches(catalog.palettes.general, current, func(c: String) -> void: data.set_accessory_color(_acc_target, c))
		else:
			_color_label.text = ""
	else:
		var part: Variant = data.parts.get(cat)
		var current_id: String = part.id if part is Dictionary else ""
		if not cat in PalitoCharacterData.REQUIRED:
			_add_option("Nenhum", current_id == "", func() -> void: data.set_part(catalog, cat, ""))
		for id in PalitoCharacterData.assets_of(catalog, cat):
			_add_option(_label_of(id), current_id == id, func() -> void: data.set_part(catalog, cat, id))
		if part is Dictionary and part.has("color"):
			_color_label.text = "Cor"
			_add_swatches(catalog.palettes.general, part.color, func(c: String) -> void: data.set_color(cat, c))
		else:
			_color_label.text = ""
	_sprite.character = data  # o setter refaz o baking


func _label_of(id: String) -> String:
	var a: Dictionary = catalog.assets[id]
	return str(a.get("name", {}).get("pt-BR", id))


func _add_option(text: String, pressed: bool, on_press: Callable) -> void:
	var b := Button.new()
	b.text = text
	b.toggle_mode = true
	b.button_pressed = pressed
	b.custom_minimum_size = Vector2(150, 48)
	b.pressed.connect(func() -> void:
		on_press.call()
		_status.text = ""
		_refresh()
		_focus_option(text))
	_options.add_child(b)


func _focus_option(text: String) -> void:
	await get_tree().process_frame
	for b in _options.get_children():
		if b is Button and (b as Button).text == text:
			(b as Button).grab_focus()


func _add_swatches(colors: Array, current: String, on_pick: Callable) -> void:
	for c: String in colors:
		var b := Button.new()
		b.custom_minimum_size = Vector2(36, 36)
		b.tooltip_text = c
		var box := StyleBoxFlat.new()
		box.bg_color = Color(c)
		box.set_corner_radius_all(18)
		box.set_border_width_all(4 if c == current else 2)
		box.border_color = Color("#ffd23f") if c == current else INK
		for state in ["normal", "hover", "pressed", "focus"]:
			b.add_theme_stylebox_override(state, box)
		b.pressed.connect(func() -> void:
			on_pick.call(c)
			_refresh())
		_colors.add_child(b)


# ---------- ações ----------

func _randomize() -> void:
	var keep := data.name
	data = PalitoCharacterData.random(catalog, _rng)
	data.name = keep
	_status.text = "Sorteado!"
	_refresh()


const ACCENTS := {"á": "a", "à": "a", "â": "a", "ã": "a", "ä": "a", "é": "e", "è": "e", "ê": "e", "ë": "e",
	"í": "i", "ì": "i", "î": "i", "ï": "i", "ó": "o", "ò": "o", "ô": "o", "õ": "o", "ö": "o",
	"ú": "u", "ù": "u", "û": "u", "ü": "u", "ç": "c", "ñ": "n"}


## Nome de arquivo a partir do nome do personagem: "Zé da Silva!" → "ze_da_silva".
static func slugify(s: String) -> String:
	var out := ""
	for ch in s.to_lower().strip_edges():
		ch = ACCENTS.get(ch, ch)
		out += ch if (ch >= "a" and ch <= "z") or (ch >= "0" and ch <= "9") else "_"
	while out.contains("__"):
		out = out.replace("__", "_")
	out = out.trim_prefix("_").trim_suffix("_")
	return out if out != "" else "meu_personagem"


## Salva em user://characters/<nome>.json. Devolve o caminho ("" se falhou).
func _save() -> String:
	var problems := data.validate(catalog)
	if not problems.is_empty():
		_status.text = "Inválido: " + "; ".join(problems)
		return ""
	if data.name.strip_edges() == "":
		data.name = "Meu personagem"
		_name.text = data.name
	DirAccess.make_dir_recursive_absolute(SAVE_DIR)
	var path := SAVE_DIR + slugify(data.name) + ".json"
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		_status.text = "Não foi possível salvar (erro %d)" % FileAccess.get_open_error()
		return ""
	f.store_string(data.to_json())
	f.close()
	_status.text = "Salvo em " + path
	return path


func _play() -> void:
	var path := _save()
	if path == "":
		return
	load("res://scenes/main.gd").start_path = path
	get_tree().change_scene_to_file("res://scenes/main.tscn")


func _back() -> void:
	get_tree().change_scene_to_file("res://scenes/main.tscn")


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("ui_cancel"):
		_back()
