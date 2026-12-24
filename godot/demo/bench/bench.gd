extends SceneTree
## Benchmark do baking: 20 personagens aleatórios em vetor e em pixel art, tempo médio de render (SVG),
## raster (com a conversão para pixels) e SpriteFrames, e o tempo com cache. Com janela, mede também 200 personagens animados na tela.
## Uso: godot --headless --path godot/demo -s res://bench/bench.gd   (sem --headless para o teste de tela)

const COUNT := 20
const HEIGHT := 128
const ON_SCREEN := 200
const CACHE := "user://palito_bench_cache/"


func _initialize() -> void:
	_run.call_deferred()


## Faz o baking de COUNT personagens aleatórios (sempre os mesmos) e imprime as médias.
func _measure(baker: PalitoBaker, label: String, opts: Dictionary) -> Array[SpriteFrames]:
	var o := opts.merged({"threaded": false})
	var rng := RandomNumberGenerator.new()
	rng.seed = 42
	var sums := {"render": 0.0, "raster": 0.0, "frames": 0.0, "total": 0.0, "cached": 0.0}
	var bytes := 0
	var out: Array[SpriteFrames] = []
	for i in COUNT:
		var d := PalitoCharacterData.random(baker.catalog, rng)
		d.name = "bench_%d" % i
		var f := await baker.bake(d, o)
		for k in ["render", "raster", "frames", "total"]:
			sums[k] += float(baker.last_stats[k])
		bytes += (f.get_frame_texture(f.get_animation_names()[0], 0) as AtlasTexture).atlas.get_image().get_data_size()
		out.append(f)
		await baker.bake(d, o)
		sums.cached += float(baker.last_stats.total)
	var meta: Dictionary = out[0].get_meta("palito")
	print("  %s, height %d, célula %s" % [label, opts.height, meta.cell])
	print("    render SVG   %.1f ms" % (sums.render / COUNT))
	print("    raster       %.1f ms" % (sums.raster / COUNT))
	print("    SpriteFrames %.2f ms" % (sums.frames / COUNT))
	print("    total s/ cache %.1f ms" % (sums.total / COUNT))
	print("    total c/ cache %.1f ms" % (sums.cached / COUNT))
	print("    memória por folha %.2f MB (RGBA)" % (bytes / float(COUNT) / 1048576.0))
	return out


func _run() -> void:
	await process_frame
	var cat := PalitoLibrary.catalog()
	var baker := PalitoBaker.new(cat, CACHE)
	baker.cache.clear()
	var anims := baker.resolve_animations(PackedStringArray(), "side")
	print("Palito bench: %d personagens, %d animações, Godot %s" % [COUNT, anims.size(), Engine.get_version_info().string])
	var all_frames := await _measure(baker, "vetor", {"height": HEIGHT})
	await _measure(baker, "pixel art", {"height": 178, "pixel_size": 2})
	await _measure(baker, "pixel art, 16 cores", {"height": 178, "pixel_size": 2, "pixel_colors": 16})
	var rng := RandomNumberGenerator.new()
	rng.seed = 42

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
