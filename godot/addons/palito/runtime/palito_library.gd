class_name PalitoLibrary
extends RefCounted
## Acesso estático ao catálogo (funciona no jogo, no editor e em scripts headless, sem autoload).

const CATALOG_PATH := "res://addons/palito/data/catalog.json"

static var _catalog: Dictionary = {}


static func catalog() -> Dictionary:
	if _catalog.is_empty():
		_catalog = load_catalog(CATALOG_PATH)
	return _catalog


static func load_catalog(path: String) -> Dictionary:
	var data: Variant = null
	# O Godot carrega .json como recurso JSON (também no export); FileAccess é o plano B.
	if ResourceLoader.exists(path):
		var res := load(path)
		if res is JSON:
			data = (res as JSON).data
	if data == null and FileAccess.file_exists(path):
		data = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not data is Dictionary or data.get("format") != "palito.catalog/1":
		push_error("Palito: não foi possível carregar o catálogo em %s (rode npm run sync:godot)" % path)
		return {}
	if int(data.get("renderer", 0)) != PalitoRenderer.RENDERER_VERSION:
		push_warning("Palito: catálogo gerado para o renderizador %s, addon usa %s" % [data.get("renderer"), PalitoRenderer.RENDERER_VERSION])
	return data
