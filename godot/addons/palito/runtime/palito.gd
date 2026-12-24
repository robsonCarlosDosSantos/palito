extends Node
## Autoload "Palito": catálogo + API de alto nível. Ver docs/GODOT_INTEGRATION.md §API.

var catalog: Dictionary:
	get:
		return PalitoLibrary.catalog()

var _baker: PalitoBaker


func _ready() -> void:
	_baker = PalitoBaker.new(catalog)
	var removed := _baker.cache.cleanup()
	if removed > 0:
		print_verbose("Palito: %d arquivo(s) antigo(s) removido(s) do cache" % removed)


## Carrega de um caminho (res:// ou user://) ou de um texto JSON.
func load_character(path_or_json: String) -> PalitoCharacterData:
	var text := path_or_json
	if not path_or_json.strip_edges().begins_with("{"):
		if not FileAccess.file_exists(path_or_json):
			push_error("Palito: personagem não encontrado: %s" % path_or_json)
			return null
		text = FileAccess.get_file_as_string(path_or_json)
	return PalitoCharacterData.from_json(text)


## SpriteFrames prontas (com cache). Use com await.
## opts: height, animations, view, use_cache, pixel_size, pixel_colors (ver PalitoBaker.DEFAULTS).
func bake(data: PalitoCharacterData, opts: Dictionary = {}) -> SpriteFrames:
	if _baker == null:
		_baker = PalitoBaker.new(catalog)
	return await _baker.bake(data, opts)


func clear_cache() -> void:
	if _baker == null:
		_baker = PalitoBaker.new(catalog)
	_baker.cache.clear()
