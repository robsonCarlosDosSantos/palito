extends RefCounted
## Pixel art: paridade exata com o TS (tests/data/golden/pixel/<caso>/: in.png → 0.png, 16.png e 4.png),
## baking, cache e os nós PalitoCharacter e PalitoStage.

const GOLDEN := "res://tests/data/golden/pixel/"
const CACHE_DIR := "user://palito_test_cache/"
const STAGE := {"format": "palito.stage/1", "theme": "city", "time": "dusk", "seed": 7}

var _fails := PackedStringArray()
var _total := 0


func _check(cond: bool, what: String) -> void:
	_total += 1
	if not cond:
		_fails.append(what)


static func _png(path: String) -> Image:
	var img := Image.new()
	img.load_png_from_buffer(FileAccess.get_file_as_bytes(path))
	img.convert(Image.FORMAT_RGBA8)
	return img


static func _colors(img: Image) -> Dictionary:
	var out := {}
	for v in img.get_data().to_int32_array():
		out[v] = true
	return out


func _wait_baked(node: Node) -> bool:
	var tree := Engine.get_main_loop() as SceneTree
	var t0 := Time.get_ticks_msec()
	await tree.process_frame  # o bake é adiado para o fim do quadro
	while not node.is_baked and Time.get_ticks_msec() - t0 < 10000:
		await tree.process_frame
	return node.is_baked


func run() -> Dictionary:
	var cat := PalitoLibrary.catalog()
	var stages := PalitoLibrary.stages()
	var tree := Engine.get_main_loop() as SceneTree

	# --- Paridade: mesma entrada, mesmos pixels ---
	var cases := DirAccess.get_directories_at(GOLDEN)
	_check(cases.size() >= 10, "goldens de pixel art presentes (%d)" % cases.size())
	for name in cases:
		var src := _png(GOLDEN + name + "/in.png")
		var layer := ""
		var sky := []
		if name.begins_with("stage_"):  # stage_<tema>_<hora>_<camada>
			var parts := name.trim_prefix("stage_").rsplit("_", true, 2)
			layer = parts[2]
			sky = stages.themes[parts[0]].times[parts[1]].sky
		for colors: int in [0, 16, 4]:
			var want := _png(GOLDEN + "%s/%d.png" % [name, colors])
			var got := PalitoPixel.pixel_art(src, colors, layer, sky)
			var a := got.get_data().to_int32_array()
			var b := want.get_data().to_int32_array()
			var bad := 0
			for i in mini(a.size(), b.size()):
				bad += int(a[i] != b[i])
			_check(got.get_size() == want.get_size() and bad == 0, "%s/%d.png: %s × %s, %d pixels diferentes" % [name, colors, got.get_size(), want.get_size(), bad])

	# --- Tamanhos e pose ---
	_check(PalitoPixel.pixel_height(178, 2) == 89 and PalitoPixel.pixel_height(100, 3) == 33 and PalitoPixel.pixel_height(32, 100) == 1, "pixel_height")
	_check(PalitoPixel.stage_pixel_height(720, 3) == 240 and PalitoPixel.stage_pixel_height(1080, 7) == 156, "stage_pixel_height: múltiplo de 6 que cobre o alvo")
	var pose := PalitoPixel.snap_pose({"bob": -5.7, "tilt": 0.4, "lean": 7.3}, 89.0)
	_check(is_equal_approx(pose.bob, -4.0) and pose.tilt == 0.0 and pose.lean == 7.3, "snap_pose: %s" % [pose])

	# --- Baker e cache ---
	var baker := PalitoBaker.new(cat, CACHE_DIR)
	baker.cache.clear()
	var leo := PalitoCharacterData.from_json(FileAccess.get_file_as_string("res://tests/data/fixtures/leo.json"))
	var anims := baker.resolve_animations(PackedStringArray(), "side")
	var old_key := "\n".join(PackedStringArray(["palito", "1", cat.hash, leo.canonical_json(), ",".join(anims), "128", "side"])).sha256_text()
	_check(baker.cache_key(leo, anims, 128, "side") == old_key, "em vetor a chave de cache não mudou")
	var keys := {}
	for opts: Array in [[0, 0], [2, 0], [2, 16], [2, 4], [3, 0]]:
		keys[baker.cache_key(leo, anims, 178, "side", opts[0], opts[1])] = true
	_check(keys.size() == 5, "a chave muda com o tamanho do pixel e com a paleta")

	var opts := {"height": 178, "pixel_size": 2, "pixel_colors": 16}
	var frames := await baker.bake(leo, opts)
	_check(frames != null, "bake em pixel art")
	if frames != null:
		var meta: Dictionary = frames.get_meta("palito")
		_check(meta.cell == [110, 178] and meta.origin == [56.0, 168.0] and meta.pixel_size == 2, "medidas em px de tela: %s" % [meta])
		var row := anims.find("walk")
		var atlas := frames.get_frame_texture("walk", 3) as AtlasTexture
		_check(atlas.region == Rect2(3 * 110, row * 178, 110, 178), "região do quadro: %s" % atlas.region)
		var img := atlas.atlas.get_image()
		_check(img.get_size() * 2 == Vector2i(atlas.atlas.get_size()) and img.get_height() == anims.size() * 89, "textura no tamanho da arte: %s, desenhada em %s" % [img.get_size(), atlas.atlas.get_size()])
		var palette := {0: true}
		for c: String in PalitoPixel.PALETTES[16]:
			palette[PalitoPixel._opaque(c)] = true
		_check(_colors(img).keys().all(func(c: int) -> bool: return palette.has(c)), "só cores da paleta de 16")
		_check(frames.get_frame_count("walk") == 8 and is_equal_approx(frames.get_animation_speed("walk"), 8.0 / 0.9), "quadros e fps iguais aos do vetor")
		var again := await baker.bake(leo, opts)
		var cached := (again.get_frame_texture("walk", 3) as AtlasTexture)
		_check(baker.last_stats.cached and cached.region == atlas.region and cached.atlas.get_size() == atlas.atlas.get_size(), "igual quando vem do cache")
		_check(cached.atlas.get_image().get_data() == img.get_data(), "mesmos pixels quando vem do cache")
	# paleta que não existe: avisa e usa todas as cores
	_check(await baker.bake(leo, {"height": 89, "pixel_size": 1, "pixel_colors": 7, "animations": PackedStringArray(["idle"])}) != null, "paleta desconhecida usa todas as cores")

	# --- PalitoCharacter ---
	var node := PalitoCharacter.new()
	node.use_cache = false
	node.animations = PackedStringArray(["idle"])
	node.target_height = 178
	node.pixel_size = 2
	node.character = leo
	tree.root.add_child(node)
	_check(await _wait_baked(node), "PalitoCharacter em pixel art")
	_check(node.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST, "filtro nearest ligado pelo nó")
	_check(node.offset == Vector2(-56, -168) and node.cell_size() == Vector2(110, 178), "pé na posição do nó: %s, célula %s" % [node.offset, node.cell_size()])
	_check(node._get_configuration_warnings().is_empty(), "89 pixels de altura não dão aviso")
	node.target_height = 96
	_check(node._get_configuration_warnings().size() == 1, "48 pixels de altura dão aviso no editor")
	node.pixel_size = 0
	node.is_baked = false
	_check(await _wait_baked(node), "volta para vetor")
	_check(node.texture_filter == CanvasItem.TEXTURE_FILTER_PARENT_NODE and node._get_configuration_warnings().is_empty(), "filtro devolvido ao voltar para vetor")
	_check(node.cell_size() == Vector2(60, 96), "célula do vetor: %s" % node.cell_size())
	node.queue_free()

	# --- PalitoStage ---
	_check(PalitoStage.cache_key(stages, STAGE, 90) == "\n".join(PackedStringArray(["palito-stage", "1", stages.hash, "city", "dusk", "7", "90"])).sha256_text(), "em vetor a chave do cenário não mudou")
	_check(PalitoStage.cache_key(stages, STAGE, 90, 2) != PalitoStage.cache_key(stages, STAGE, 90), "a chave do cenário muda com o tamanho do pixel")
	var layers: Array[Image] = await PalitoStage.bake_layers(STAGE, 200, false, 2, 4)  # 100 → 102, múltiplo de 6
	_check(layers.size() == 5 and layers[0].get_size() == Vector2i(272, 102), "camadas no tamanho da arte: %s" % [layers[0].get_size()])
	var tones := {0: true}
	for c: String in PalitoPixel.PALETTES[4]:
		tones[PalitoPixel._opaque(c)] = true
	_check(layers.all(func(l: Image) -> bool: return _colors(l).keys().all(func(c: int) -> bool: return tones.has(c))), "só os 4 tons")
	# paleta que não existe: avisa e usa todas as cores, como no personagem
	var odd: Array[Image] = await PalitoStage.bake_layers(STAGE, 90, false, 1, 7)
	_check(odd.size() == 5 and _colors(odd[3]).size() > 4, "cenário com paleta desconhecida usa todas as cores")
	var stage := PalitoStage.new()
	stage.use_cache = false
	stage.load_stage(JSON.stringify(STAGE))
	stage.target_height = 200
	stage.pixel_size = 2
	tree.root.add_child(stage)
	_check(await _wait_baked(stage), "PalitoStage em pixel art")
	var near := stage.get_children(true).back() as Parallax2D
	var sprite := near.get_child(0) as Sprite2D
	_check(near.repeat_size == Vector2(544, 0) and sprite.texture.get_size() == Vector2(544, 204), "camada ampliada 2×: %s, %s" % [near.repeat_size, sprite.texture.get_size()])
	_check(sprite.position.is_equal_approx(Vector2(0, -170)) and sprite.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST, "chão na posição do nó: %s" % sprite.position)
	# a primeira linha abaixo do nó já é calçada, em toda a largura
	var art := sprite.texture.get_image()
	var solid := true
	for x in art.get_width():
		solid = solid and art.get_pixel(x, 85).a == 1.0
	_check(solid and art.get_pixel(3, 5).a == 0.0, "calçada começa na linha do nó")
	stage.queue_free()
	baker.cache.clear()
	return {"name": "pixel art", "total": _total, "failures": _fails}
