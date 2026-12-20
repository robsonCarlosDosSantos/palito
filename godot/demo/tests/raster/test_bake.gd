extends RefCounted
## Raster no Godot: baking de 2 fixtures em height 128, comparado com PNGs de referência
## (res://tests/raster/ref/). Falha se mais de 0,5% dos pixels diferirem mais de 16/255.
## Atualizar referências (só quando a mudança for intencional): npm run test:godot -- --update-ref

const REF_DIR := "res://tests/raster/ref/"
const FIXTURES: Array[String] = ["leo", "kai"]
const HEIGHT := 128
const PIXEL_TOLERANCE := 16.0 / 255.0
const MAX_DIFF_RATIO := 0.005


static func diff_ratio(a: Image, b: Image) -> float:
	if a.get_size() != b.get_size():
		return 1.0
	var bad := 0
	for y in a.get_height():
		for x in a.get_width():
			var ca := a.get_pixel(x, y)
			var cb := b.get_pixel(x, y)
			if absf(ca.r - cb.r) > PIXEL_TOLERANCE or absf(ca.g - cb.g) > PIXEL_TOLERANCE or absf(ca.b - cb.b) > PIXEL_TOLERANCE or absf(ca.a - cb.a) > PIXEL_TOLERANCE:
				bad += 1
	return float(bad) / float(a.get_width() * a.get_height())


func run() -> Dictionary:
	var update := "--update-ref" in OS.get_cmdline_user_args()
	var fails := PackedStringArray()
	var baker := PalitoBaker.new(PalitoLibrary.catalog(), "user://palito_test_cache/")
	var anims := baker.resolve_animations(PackedStringArray(), "side")
	for name in FIXTURES:
		var data := PalitoCharacterData.from_json(FileAccess.get_file_as_string("res://tests/data/fixtures/%s.json" % name))
		var t0 := Time.get_ticks_usec()
		var sheet := PalitoRenderer.render_sheet(baker.catalog, data.to_dict(), anims, "side", HEIGHT)
		var t1 := Time.get_ticks_usec()
		var img := Image.new()
		var err := img.load_svg_from_string(sheet.pages[0].svg, sheet.scale)
		var t2 := Time.get_ticks_usec()
		print("  %s: render %.1f ms, raster %.1f ms, folha %dx%d" % [name, (t1 - t0) / 1000.0, (t2 - t1) / 1000.0, img.get_width(), img.get_height()])
		if err != OK:
			fails.append("%s: load_svg_from_string falhou (%d)" % [name, err])
			continue
		var ref_path := REF_DIR + name + ".png"
		if update:
			DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(REF_DIR))
			img.save_png(ProjectSettings.globalize_path(ref_path))
			print("  referência atualizada: " + ref_path)
			continue
		if not FileAccess.file_exists(ref_path):
			fails.append("%s: falta a referência %s (rode com --update-ref)" % [name, ref_path])
			continue
		var ref := Image.load_from_file(ProjectSettings.globalize_path(ref_path))
		ref.convert(img.get_format())
		var r := diff_ratio(img, ref)
		if r > MAX_DIFF_RATIO:
			fails.append("%s: %.2f%% dos pixels diferem (limite %.1f%%)" % [name, r * 100.0, MAX_DIFF_RATIO * 100.0])
	return {"name": "raster", "total": FIXTURES.size(), "failures": fails}
