class_name PalitoBaker
extends RefCounted
## Baking: personagem → SVG da folha → Image (numa thread) → cache → SpriteFrames.
## Ver docs/GODOT_INTEGRATION.md §Baker.

const DEFAULT_ANIMATIONS: Array[String] = ["idle", "walk", "run", "jump_up", "jump_fall", "land", "punch", "wave"]
## pixel_size: 0 = vetor; N = pixel art com cada pixel da arte ocupando N px de tela (docs/PIXEL_ART.md).
## pixel_colors: 0 = todas as cores, 16 ou 4.
const DEFAULTS := {"height": 96, "view": "side", "use_cache": true, "threaded": true, "pixel_size": 0, "pixel_colors": 0}

var catalog: Dictionary
var cache: PalitoCache
## Tempos do último bake (ms): render, raster, frames, total; cached = veio do cache.
var last_stats: Dictionary = {}


func _init(cat: Dictionary = {}, cache_dir: String = PalitoCache.USER_DIR) -> void:
	catalog = cat if not cat.is_empty() else PalitoLibrary.catalog()
	cache = PalitoCache.new(cache_dir)


## Animações pedidas que existem na vista; sem pedido, as padrão de jogo disponíveis.
func resolve_animations(requested: PackedStringArray, view: String) -> PackedStringArray:
	var all: Dictionary = catalog.get("animations", {}).get(view, {})
	var out := PackedStringArray()
	var source: Array = Array(requested) if not requested.is_empty() else DEFAULT_ANIMATIONS
	for id in source:
		if all.has(id):
			out.append(id)
		elif not requested.is_empty():
			push_warning('Palito: animação "%s" não existe na vista %s' % [id, view])
	return out


func cache_key(data: PalitoCharacterData, anims: PackedStringArray, height: int, view: String, pixel_size: int = 0, pixel_colors: int = 0) -> String:
	var parts := PackedStringArray([
		"palito", str(PalitoRenderer.RENDERER_VERSION), str(catalog.get("hash", "")),
		data.canonical_json(), ",".join(anims), str(height), view,
	])
	if pixel_size > 0:  # em vetor a chave é a mesma de antes do pixel art
		parts.append_array(["pixel", str(PalitoPixel.PIXEL_VERSION), str(pixel_size), str(pixel_colors)])
	return "\n".join(parts).sha256_text()


## Gera (ou lê do cache) a folha e devolve SpriteFrames. Use com await.
## Os metadados da folha ficam em frames.get_meta("palito").
func bake(data: PalitoCharacterData, opts: Dictionary = {}) -> SpriteFrames:
	var o := DEFAULTS.duplicate()
	o.merge(opts, true)
	var height := int(o.height)
	var view := str(o.view)
	var pixel_size := maxi(0, int(o.pixel_size))
	var pixel_colors := PalitoPixel.valid_colors(int(o.pixel_colors))
	var anims := resolve_animations(PackedStringArray(o.get("animations", PackedStringArray())), view)
	if anims.is_empty():
		push_error("Palito: nenhuma animação para o baking")
		return null
	var errors := data.validate(catalog)
	if not errors.is_empty():
		push_error("Palito: personagem inválido: " + "; ".join(errors))
		return null

	var t0 := Time.get_ticks_usec()
	var key := cache_key(data, anims, height, view, pixel_size, pixel_colors)
	var entry: Dictionary = cache.load_entry(key) if o.use_cache else {}
	last_stats = {"cached": not entry.is_empty(), "render": 0.0, "raster": 0.0}
	if entry.is_empty():
		var box := {}  # lambdas capturam locais por valor: o resultado volta por este container
		var job := func() -> void:
			if pixel_size > 0:
				_render_pixels(data.to_dict(), anims, view, height, pixel_size, pixel_colors, box)
			else:
				_render_and_raster(data.to_dict(), anims, view, height, box)
		if o.threaded:
			var task := WorkerThreadPool.add_task(job, false, "Palito bake")
			var tree := Engine.get_main_loop() as SceneTree
			while not WorkerThreadPool.is_task_completed(task):
				if tree:
					await tree.process_frame
				else:
					OS.delay_msec(1)
			WorkerThreadPool.wait_for_task_completion(task)
		else:
			job.call()
		if box.get("error", OK) != OK:
			push_error("Palito: falha ao rasterizar a folha (erro %s)" % box.error)
			return null
		last_stats.render = box.render_ms
		last_stats.raster = box.raster_ms
		entry = {"images": box.images, "meta": box.meta}
		if o.use_cache:
			var err := cache.save_entry(key, box.images, box.meta)
			if err != OK:
				push_warning("Palito: não foi possível salvar o cache (erro %d)" % err)
	var t1 := Time.get_ticks_usec()
	var frames := build_sprite_frames(entry.images, entry.meta)
	last_stats.frames = (Time.get_ticks_usec() - t1) / 1000.0
	last_stats.total = (Time.get_ticks_usec() - t0) / 1000.0
	last_stats.key = key
	return frames


## Roda fora da thread principal: só funções estáticas e Image.
func _render_and_raster(ch: Dictionary, anims: PackedStringArray, view: String, height: int, box: Dictionary) -> void:
	var t0 := Time.get_ticks_usec()
	var sheet := PalitoRenderer.render_sheet(catalog, ch, anims, view, float(height))
	var t1 := Time.get_ticks_usec()
	var images: Array[Image] = []
	for page: Dictionary in sheet.pages:
		var img := Image.new()
		var err := img.load_svg_from_string(page.svg, sheet.scale)
		if err != OK:
			box.error = err
			return
		images.append(img)
	box.images = images
	box.meta = sheet.meta
	box.render_ms = (t1 - t0) / 1000.0
	box.raster_ms = (Time.get_ticks_usec() - t1) / 1000.0


## Pixel art (docs/PIXEL_ART.md). Também fora da thread principal. Uma animação por vez, para o raster com
## 4×4 amostras por pixel não ocupar memória demais; as linhas prontas são coladas numa folha só.
func _render_pixels(ch: Dictionary, anims: PackedStringArray, view: String, height: int, pixel_size: int, pixel_colors: int, box: Dictionary) -> void:
	var t0 := Time.get_ticks_usec()
	var render_us := 0
	var art_height := PalitoPixel.pixel_height(height, pixel_size)
	var rows: Array[Image] = []
	var meta := {}
	var size := Vector2i.ZERO
	for id in anims:
		var t1 := Time.get_ticks_usec()
		var sheet := PalitoRenderer.render_sheet(catalog, ch, PackedStringArray([id]), view, art_height, false, true)
		render_us += Time.get_ticks_usec() - t1
		var page: Dictionary = sheet.pages[0]
		var row := PalitoPixel.rasterize(page.svg, sheet.scale, Vector2i(int(page.size[0]), int(page.size[1])), pixel_colors)
		if row == null:
			box.error = ERR_PARSE_ERROR
			return
		if meta.is_empty():
			meta = sheet.meta
		meta.animations[id] = sheet.meta.animations[id]
		meta.animations[id].row = rows.size()
		rows.append(row)
		size = Vector2i(maxi(size.x, row.get_width()), size.y + row.get_height())
	var images: Array[Image] = []
	if size.y > PalitoRenderer.MAX_TEXTURE:  # não cabe numa textura: uma página por animação
		images = rows
		for i in anims.size():
			meta.animations[anims[i]].merge({"page": i, "row": 0}, true)
	else:
		var img := Image.create_empty(size.x, size.y, false, Image.FORMAT_RGBA8)
		for i in rows.size():
			img.blit_rect(rows[i], Rect2i(Vector2i.ZERO, rows[i].get_size()), Vector2i(0, i * rows[i].get_height()))
		images.append(img)
	# As medidas vão em px de tela, como em vetor; o pé cai num pixel inteiro da arte.
	meta.cell = [int(meta.cell[0]) * pixel_size, int(meta.cell[1]) * pixel_size]
	meta.origin = [roundf(meta.origin[0]) * pixel_size, roundf(meta.origin[1]) * pixel_size]
	meta.pages = images.map(func(i: Image) -> Dictionary: return {"size": [i.get_width(), i.get_height()]})
	meta.pixel_size = pixel_size
	meta.pixel_colors = pixel_colors
	box.images = images
	box.meta = meta
	box.render_ms = render_us / 1000.0
	box.raster_ms = (Time.get_ticks_usec() - t0 - render_us) / 1000.0


## Uma ImageTexture por página e um AtlasTexture por quadro (thread principal). Em pixel art a textura
## fica no tamanho da arte e é só desenhada maior: não gasta memória de vídeo com a ampliação.
static func build_sprite_frames(images: Array, meta: Dictionary) -> SpriteFrames:
	var textures: Array[ImageTexture] = []
	var pixel_size := int(meta.get("pixel_size", 0))
	for img: Image in images:
		var tex := ImageTexture.create_from_image(img)
		if pixel_size > 0:
			tex.set_size_override(img.get_size() * pixel_size)
		textures.append(tex)
	var cw := float(meta.cell[0])
	var chh := float(meta.cell[1])
	var frames := SpriteFrames.new()
	for id: String in meta.animations:
		var a: Dictionary = meta.animations[id]
		frames.add_animation(id)
		frames.set_animation_speed(id, float(a.fps))
		frames.set_animation_loop(id, bool(a.loop))
		for i in int(a.frames):
			var atlas := AtlasTexture.new()
			atlas.atlas = textures[int(a.page)]
			atlas.region = Rect2(i * cw, int(a.row) * chh, cw, chh)
			frames.add_frame(id, atlas)
	if frames.has_animation("default"):
		frames.remove_animation("default")
	frames.set_meta("palito", meta)
	return frames
