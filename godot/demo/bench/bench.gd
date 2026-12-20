extends SceneTree
## Benchmark do baking: 20 personagens aleatórios, tempo médio de render (SVG), raster e SpriteFrames,
## e o tempo com cache. Com janela, mede também 200 personagens animados na tela.
## Uso: godot --headless --path godot/demo -s res://bench/bench.gd   (sem --headless para o teste de tela)

const COUNT := 20
const HEIGHT := 128
const ON_SCREEN := 200
const CACHE := "user://palito_bench_cache/"


func _initialize() -> void:
	_run.call_deferred()


static func random_character(cat: Dictionary, rng: RandomNumberGenerator) -> PalitoCharacterData:
	var by_cat := {}
	for id: String in cat.assets:
		var c: String = cat.assets[id].category
		if not by_cat.has(c):
			by_cat[c] = []
		by_cat[c].append(id)
	var cols: Array = cat.palettes.general
	var part := func(c: String) -> Variant:
		var ids: Array = by_cat.get(c, [])
		var id: String = ids[rng.randi() % ids.size()]
		return {"id": id, "color": cols[rng.randi() % cols.size()]} if cat.assets[id].colorable else {"id": id}
	var d := PalitoCharacterData.new()
	d.name = "bench"
	d.skin = Color(cat.palettes.skin[rng.randi() % 5])
	d.parts = {
		"hair": part.call("hair"), "hat": part.call("hat") if rng.randf() < 0.5 else null,
		"face": part.call("face"), "top": part.call("top"), "bottom": part.call("bottom"),
		"shoes": part.call("shoes"), "accessories": [],
	}
	for id: String in by_cat.get("accessory", []):
		if rng.randf() < 0.22:
			d.parts.accessories.append({"id": id, "color": cols[rng.randi() % cols.size()]} if cat.assets[id].colorable else {"id": id})
	return d


func _run() -> void:
	await process_frame
	var cat := PalitoLibrary.catalog()
	var baker := PalitoBaker.new(cat, CACHE)
	baker.cache.clear()
	var rng := RandomNumberGenerator.new()
	rng.seed = 42
	var anims := baker.resolve_animations(PackedStringArray(), "side")
	var sums := {"render": 0.0, "raster": 0.0, "frames": 0.0, "total": 0.0, "cached": 0.0}
	var bytes := 0
	var all_frames: Array[SpriteFrames] = []
	for i in COUNT:
		var d := random_character(cat, rng)
		d.name = "bench_%d" % i
		var f := await baker.bake(d, {"height": HEIGHT, "threaded": false})
		for k in ["render", "raster", "frames", "total"]:
			sums[k] += float(baker.last_stats[k])
		var tex := (f.get_frame_texture(anims[0], 0) as AtlasTexture).atlas
		bytes += tex.get_width() * tex.get_height() * 4
		all_frames.append(f)
		await baker.bake(d, {"height": HEIGHT, "threaded": false})
		sums.cached += float(baker.last_stats.total)
	var meta: Dictionary = all_frames[0].get_meta("palito")
	print("Palito bench: %d personagens, %d animações, height %d, célula %s, Godot %s" % [COUNT, anims.size(), HEIGHT, meta.cell, Engine.get_version_info().string])
	print("  render SVG   %.1f ms" % (sums.render / COUNT))
	print("  raster       %.1f ms" % (sums.raster / COUNT))
	print("  SpriteFrames %.2f ms" % (sums.frames / COUNT))
	print("  total s/ cache %.1f ms" % (sums.total / COUNT))
	print("  total c/ cache %.1f ms" % (sums.cached / COUNT))
	print("  memória por folha %.2f MB (RGBA)" % (bytes / float(COUNT) / 1048576.0))

	if DisplayServer.get_name() != "headless":
		var holder := Node2D.new()
		root.add_child(holder)
		var vp := root.get_visible_rect().size
		for i in ON_SCREEN:
			var s := AnimatedSprite2D.new()
			s.sprite_frames = all_frames[i % all_frames.size()]
			s.centered = false
			s.position = Vector2(rng.randf_range(0, vp.x - 80), rng.randf_range(0, vp.y - 128))
			s.play(anims[i % anims.size()])
			holder.add_child(s)
		for i in 60:
			await process_frame
		var times := PackedFloat64Array()
		var last := Time.get_ticks_usec()
		for i in 300:
			await process_frame
			var now := Time.get_ticks_usec()
			times.append((now - last) / 1000.0)
			last = now
		times.sort()
		var avg := 0.0
		for t in times:
			avg += t
		print("  %d na tela: quadro médio %.2f ms, p95 %.2f ms (%.0f FPS)" % [ON_SCREEN, avg / times.size(), times[int(times.size() * 0.95)], 1000.0 / (avg / times.size())])
	baker.cache.clear()
	print("PALITO_RESULT ok")
	quit(0)
