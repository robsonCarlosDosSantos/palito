class_name PalitoCache
extends RefCounted
## Cache das folhas: <key>.png (ou <key>_<n>.png por página) + <key>.json com os metadados (§9).
## Procura primeiro em res://palito_baked/ (pré-geração no editor), depois em user://palito_cache/.

const USER_DIR := "user://palito_cache/"
const BAKED_DIR := "res://palito_baked/"
const MAX_BYTES := 200 * 1024 * 1024

var dir: String
## Pasta das folhas pré-geradas (lida antes de dir). Vazio = não procurar.
var baked_dir: String = BAKED_DIR


func _init(cache_dir: String = USER_DIR) -> void:
	dir = cache_dir if cache_dir.ends_with("/") else cache_dir + "/"


static func page_file(key: String, page: int, pages: int) -> String:
	return "%s.png" % key if pages == 1 else "%s_%d.png" % [key, page]


## {images: Array[Image], meta: Dictionary} ou {} se não houver.
func load_entry(key: String) -> Dictionary:
	for d: String in [baked_dir, dir]:
		if d == "":
			continue
		var meta_path: String = d + key + ".json"
		if not FileAccess.file_exists(meta_path) and not ResourceLoader.exists(meta_path):
			continue
		var meta: Variant = JSON.parse_string(FileAccess.get_file_as_string(meta_path))
		if not meta is Dictionary:
			continue
		var images: Array[Image] = []
		var pages: Array = meta.get("pages", [])
		for i in pages.size():
			var img := _load_png(d + page_file(key, i, pages.size()))
			if img == null:
				images.clear()
				break
			images.append(img)
		if images.size() == pages.size() and not images.is_empty():
			return {"images": images, "meta": meta}
	return {}


func _load_png(path: String) -> Image:
	if path.begins_with("res://") and ResourceLoader.exists(path):
		var tex := load(path) as Texture2D
		return tex.get_image() if tex else null
	if not FileAccess.file_exists(path):
		return null
	var img := Image.new()
	return img if img.load(path) == OK else null


func save_entry(key: String, images: Array[Image], meta: Dictionary) -> Error:
	DirAccess.make_dir_recursive_absolute(dir)
	var m := meta.duplicate(true)
	var pages: Array = m.get("pages", [])
	for i in images.size():
		var file := page_file(key, i, images.size())
		if i < pages.size():
			pages[i]["file"] = file
		var err := images[i].save_png(dir + file)
		if err != OK:
			return err
	var f := FileAccess.open(dir + key + ".json", FileAccess.WRITE)
	if f == null:
		return FileAccess.get_open_error()
	f.store_string(JSON.stringify(m, "  "))
	return OK


## Apaga os arquivos mais antigos até a pasta ficar abaixo de max_bytes. Devolve quantos apagou.
func cleanup(max_bytes: int = MAX_BYTES) -> int:
	if not DirAccess.dir_exists_absolute(dir):
		return 0
	var files: Array = []
	var total := 0
	for f in DirAccess.get_files_at(dir):
		var path := dir + f
		var size := FileAccess.get_size(path)
		total += size
		files.append({"path": path, "size": size, "time": FileAccess.get_modified_time(path)})
	if total <= max_bytes:
		return 0
	files.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.time < b.time)
	var removed := 0
	for f: Dictionary in files:
		if total <= max_bytes:
			break
		DirAccess.remove_absolute(f.path)
		total -= int(f.size)
		removed += 1
	return removed


func clear() -> void:
	if not DirAccess.dir_exists_absolute(dir):
		return
	for f in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir + f)
