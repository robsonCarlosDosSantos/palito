extends RefCounted
## Paridade dos cenários TS × GDScript: gera as camadas dos goldens do TS
## (tests/data/golden/stages/<tema>_<hora>_<semente>/<camada>.svg) e compara com tolerância 0,11.
## Também confere os primeiros valores do sorteio, fixos em packages/core/test/stage.test.ts.

const GOLDEN := "res://tests/data/golden/stages/"
const Parity := preload("res://tests/test_parity.gd")


func run() -> Dictionary:
	var stages := PalitoLibrary.stages()
	var total := 0
	var failures := PackedStringArray()

	# Compara o estado inteiro (next() × 2^32): literais float no GDScript podem errar na última casa.
	var r := PalitoStageRenderer.Rng.new(42)
	var got := []
	for i in 3:
		got.append(int(r.next() * PalitoStageRenderer.TWO32))
	var big := PalitoStageRenderer.Rng.new(4294967295)
	got.append_array([int(big.next() * PalitoStageRenderer.TWO32), big.int_in(0, 9)])
	var want := [955863294, 1613448261, 110225632, 2709482403, 7]
	total += 1
	if got != want:
		failures.append("sorteio: %s × %s" % [got, want])

	for dir in DirAccess.get_directories_at(GOLDEN):
		# <tema>_<hora>_<semente>; o tema pode ter "_" no id
		var parts := dir.rsplit("_", true, 2)
		var stage := {"format": "palito.stage/1", "theme": parts[0], "time": parts[1], "seed": parts[2].to_int()}
		for f in DirAccess.get_files_at(GOLDEN + dir):
			if not f.ends_with(".svg"):
				continue
			var expected := FileAccess.get_file_as_string(GOLDEN + dir + "/" + f).strip_edges(false, true)
			var svg := PalitoStageRenderer.render_layer_svg(stages, stage, f.get_basename())
			total += 1
			var diff := Parity.compare(expected, svg)
			if diff != "":
				failures.append("%s/%s: %s" % [dir, f, diff])

	# Rasterização e nó PalitoStage (altura pequena, sem cache em disco)
	var stage := {"format": "palito.stage/1", "theme": "city", "time": "night", "seed": 7}
	var images: Array[Image] = await PalitoStage.bake_layers(stage, 90, false)
	total += 1
	if images.size() != PalitoStageRenderer.LAYERS.size() or images[0].get_size() != Vector2i(240, 90):
		failures.append("bake_layers: %d imagens, %s" % [images.size(), images[0].get_size() if images.size() > 0 else "-"])
	total += 1
	var near := images[4] if images.size() == 5 else null
	# calçada opaca embaixo, céu transparente em cima na camada da frente
	if near == null or near.get_pixel(120, 85).a < 0.99 or near.get_pixel(120, 5).a > 0.01:
		failures.append("camada near: calçada opaca embaixo e transparente em cima")
	total += 1
	if PalitoStage.cache_key(stages, stage, 90) != PalitoStage.cache_key(stages, stage.duplicate(), 90) or PalitoStage.cache_key(stages, stage, 90) == PalitoStage.cache_key(stages, stage, 91):
		failures.append("cache_key determinística e dependente da altura")

	var node := PalitoStage.new()
	node.use_cache = false
	node.target_height = 90
	total += 1
	if not node.load_stage(JSON.stringify(stage)) or node.time != "night" or node.stage_seed != 7:
		failures.append("load_stage de texto JSON")
	var tree := Engine.get_main_loop() as SceneTree
	tree.root.add_child(node)
	var t0 := Time.get_ticks_msec()
	while not node.is_baked and Time.get_ticks_msec() - t0 < 5000:
		await tree.process_frame
	total += 1
	var layers := node.get_children(true).filter(func(c: Node) -> bool: return c is Parallax2D)
	if not node.is_baked or layers.size() != 5 or node.get_child_count() != 0:
		failures.append("PalitoStage: baked=%s, %d camadas internas, %d filhos públicos" % [node.is_baked, layers.size(), node.get_child_count()])
	elif not is_equal_approx((layers[2] as Parallax2D).scroll_scale.x, 0.3) or (layers[2] as Parallax2D).repeat_size.x != 240.0:
		failures.append("PalitoStage: parallax da camada far")
	node.queue_free()
	return {"name": "cenários", "total": total, "failures": failures}
