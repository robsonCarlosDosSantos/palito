@tool
extends EditorPlugin
## Registra o autoload "Palito" e o menu Projeto → Ferramentas → Palito → Pré-gerar personagens.

const AUTOLOAD_NAME := "Palito"
const AUTOLOAD_PATH := "res://addons/palito/runtime/palito.gd"
const MENU := "Palito"
const ID_PREGEN := 0
const ID_CLEAR := 1

var _menu: PopupMenu
var _dialog: EditorFileDialog


func _enable_plugin() -> void:
	add_autoload_singleton(AUTOLOAD_NAME, AUTOLOAD_PATH)


func _disable_plugin() -> void:
	remove_autoload_singleton(AUTOLOAD_NAME)


func _enter_tree() -> void:
	_add_setting(PalitoPregen.SETTING_HEIGHTS, PackedInt32Array(PalitoPregen.DEFAULT_HEIGHTS))
	_add_setting(PalitoPregen.SETTING_SOURCE, PalitoPregen.DEFAULT_SOURCE, PROPERTY_HINT_DIR)
	_add_setting(PalitoPregen.SETTING_PIXEL_SIZE, 0, PROPERTY_HINT_RANGE, "0,16,1")
	_add_setting(PalitoPregen.SETTING_PIXEL_COLORS, 0, PROPERTY_HINT_ENUM, "Todas as cores:0,16 cores:16,4 tons:4")

	_menu = PopupMenu.new()
	_menu.add_item("Pré-gerar personagens…", ID_PREGEN)
	_menu.add_item("Apagar personagens pré-gerados", ID_CLEAR)
	_menu.id_pressed.connect(_on_menu)
	add_tool_submenu_item(MENU, _menu)

	_dialog = EditorFileDialog.new()
	_dialog.file_mode = EditorFileDialog.FILE_MODE_OPEN_DIR
	_dialog.access = EditorFileDialog.ACCESS_RESOURCES
	_dialog.title = "Pasta com os personagens (.json)"
	_dialog.dir_selected.connect(_pregenerate)
	EditorInterface.get_base_control().add_child(_dialog)


func _add_setting(id: String, default: Variant, hint: PropertyHint = PROPERTY_HINT_NONE, hint_string: String = "") -> void:
	if not ProjectSettings.has_setting(id):
		ProjectSettings.set_setting(id, default)
	ProjectSettings.set_initial_value(id, default)
	ProjectSettings.add_property_info({"name": id, "type": typeof(default), "hint": hint, "hint_string": hint_string})


func _exit_tree() -> void:
	remove_tool_menu_item(MENU)
	if _dialog:
		_dialog.queue_free()


func _on_menu(id: int) -> void:
	match id:
		ID_PREGEN:
			_dialog.current_dir = str(ProjectSettings.get_setting(PalitoPregen.SETTING_SOURCE, PalitoPregen.DEFAULT_SOURCE))
			_dialog.popup_file_dialog()
		ID_CLEAR:
			var cache := PalitoCache.new(PalitoCache.BAKED_DIR)
			cache.clear()
			EditorInterface.get_resource_filesystem().scan()
			print("Palito: personagens pré-gerados apagados de ", PalitoCache.BAKED_DIR)


func _pregenerate(dir: String) -> void:
	ProjectSettings.set_setting(PalitoPregen.SETTING_SOURCE, dir)
	var hs := PalitoPregen.heights()
	print("Palito: pré-gerando %s em %s px…" % [dir, hs])
	var t0 := Time.get_ticks_msec()
	var r: Dictionary = await PalitoPregen.run(
		dir, hs, PalitoCache.BAKED_DIR, PackedStringArray(),
		int(ProjectSettings.get_setting(PalitoPregen.SETTING_PIXEL_SIZE, 0)),
		int(ProjectSettings.get_setting(PalitoPregen.SETTING_PIXEL_COLORS, 0)),
	)
	for line: String in r.files:
		print("  ", line)
	for e: String in r.errors:
		push_warning("Palito: " + e)
	print("Palito: %d folha(s) em %s, %d erro(s), %d ms" % [r.baked, PalitoCache.BAKED_DIR, r.errors.size(), Time.get_ticks_msec() - t0])
	EditorInterface.get_resource_filesystem().scan()
