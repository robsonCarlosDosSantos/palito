class_name PalitoPregen
extends RefCounted
## Pré-geração (tarefa 4.3): faz o baking de todos os personagens .json de uma pasta para
## res://palito_baked/, onde o baker procura antes do cache do usuário. NPCs fixos carregam sem baking.
## As folhas só servem se a altura, o visual e as animações forem os mesmos que o jogo pede: por isso vêm
## das configurações do projeto "palito/pregenerate/heights" (padrão: 96), "pixel_size" e "pixel_colors".

const SETTING_HEIGHTS := "palito/pregenerate/heights"
const SETTING_SOURCE := "palito/pregenerate/source_dir"
const SETTING_PIXEL_SIZE := "palito/pregenerate/pixel_size"
const SETTING_PIXEL_COLORS := "palito/pregenerate/pixel_colors"
const DEFAULT_HEIGHTS: Array[int] = [96]
const DEFAULT_SOURCE := "res://characters/"


static func heights() -> Array[int]:
	var out: Array[int] = []
	var v: Variant = ProjectSettings.get_setting(SETTING_HEIGHTS, DEFAULT_HEIGHTS)
	for h in v:
		if int(h) > 0:
			out.append(int(h))
	return out if not out.is_empty() else DEFAULT_HEIGHTS


## Faz o baking de cada .json de src_dir em cada altura. Devolve {baked, files, errors}.
## Use com await. out_dir padrão: res://palito_baked/.
static func run(src_dir: String, hs: Array[int], out_dir: String = PalitoCache.BAKED_DIR, animations := PackedStringArray(), pixel_size: int = 0, pixel_colors: int = 0) -> Dictionary:
	var result := {"baked": 0, "files": PackedStringArray(), "errors": PackedStringArray()}
	var dir := src_dir if src_dir.ends_with("/") else src_dir + "/"
	if not DirAccess.dir_exists_absolute(dir):
		result.errors.append("pasta não encontrada: " + dir)
		return result
	# Baker com cache só na pasta de saída: nada vai para user:// durante a pré-geração.
	var baker := PalitoBaker.new(PalitoLibrary.catalog(), out_dir)
	baker.cache.baked_dir = ""
	var names := Array(DirAccess.get_files_at(dir)).filter(func(f: String) -> bool: return f.ends_with(".json"))
	names.sort()
	for f: String in names:
		var data := PalitoCharacterData.from_json(FileAccess.get_file_as_string(dir + f))
		if data == null:
			result.errors.append("%s: JSON inválido" % f)
			continue
		var problems := data.validate(baker.catalog)
		if not problems.is_empty():
			result.errors.append("%s: %s" % [f, "; ".join(problems)])
			continue
		for h in hs:
			var frames := await baker.bake(data, {
				"height": h, "animations": animations, "threaded": false,
				"pixel_size": pixel_size, "pixel_colors": pixel_colors,
			})
			if frames == null:
				result.errors.append("%s (altura %d): falhou" % [f, h])
				continue
			result.baked += 1
			result.files.append("%s → %s (%d px)" % [f, baker.last_stats.key.left(12), h])
	return result
