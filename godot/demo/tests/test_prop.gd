extends RefCounted
## Objetos de cenário: paridade TS × GDScript com tests/golden/props/<tipo>.svg (uma linha por semente,
## tolerância 0,11, incluindo a área e a caixa de colisão), nó PalitoProp e colisão com um corpo de verdade.

const GOLDEN := "res://tests/data/golden/props/"
const STATES := [2146381610, 197711085, 1975666100]
const Parity := preload("res://tests/test_parity.gd")

var total := 0
var failures := PackedStringArray()


func _check(ok: bool, msg: String) -> void:
	total += 1
	if not ok:
		failures.append(msg)


func run() -> Dictionary:
	# estados fixos em packages/core/test/prop.test.ts
	var got := []
	for a: Array in [[0, 1], [0, 2], [20, 4294967295]]:
		got.append(int(PalitoPropRenderer.prop_rng(a[0], a[1]).next() * PalitoPropRenderer.TWO32))
	_check(got == STATES, "sorteio: %s × %s" % [got, STATES])

	var files := Array(DirAccess.get_files_at(GOLDEN)).filter(func(f: String) -> bool: return f.ends_with(".svg"))
	_check(files.size() == PalitoPropRenderer.KINDS.size(), "%d goldens para %d tipos" % [files.size(), PalitoPropRenderer.KINDS.size()])
	for kind in PalitoPropRenderer.KINDS:
		_parity(kind)

	await _node()
	await _collision()
	return {"name": "objetos", "total": total, "failures": failures}


func _parity(kind: String) -> void:
	var lines := FileAccess.get_file_as_string(GOLDEN + kind + ".svg").split("\n", false)
	for i in range(1, lines.size() - 1):
		var d := PalitoPropRenderer.draw_prop({"kind": kind, "seed": i, "lit": i % 4 == 0})
		var rects := PackedStringArray()
		for r: Variant in [d.box, d.solid]:
			rects.append("none" if r == null else " ".join(PackedStringArray(r.map(PalitoMath.fmt))))
		var head := lines[i].substr(0, lines[i].find(" id="))
		var diff := Parity.compare(lines[i], '%s id="%s">%s</g>' % [head, " | ".join(rects), d.svg])
		_check(diff == "", "%s, semente %d: %s" % [kind, i, diff])
	_check(lines.size() == 26, "%s: %d linhas" % [kind, lines.size()])


func _bake(node: PalitoProp) -> void:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	var t0 := Time.get_ticks_msec()
	while not node.is_baked and Time.get_ticks_msec() - t0 < 5000:
		await tree.process_frame


func _node() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	var node := PalitoProp.new()
	node.character_height = 356  # 1 unidade = 1 pixel
	_check(node.load_prop('{"format":"palito.prop/1","kind":"car","seed":5,"lit":true}') and node.kind == "car" and node.prop_seed == 5 and node.lit, "load_prop de texto JSON")
	_check(node.to_prop() == {"format": "palito.prop/1", "kind": "car", "seed": 5, "lit": true}, "to_prop")
	tree.root.add_child(node)
	await _bake(node)
	_check(node.is_baked and node.get_child_count() == 0 and node.get_child_count(true) == 2, "sprite e corpo internos")
	var sprite: Sprite2D = node._sprite
	var img := sprite.texture.get_image()
	var ox := int(-sprite.offset.x)
	var oy := int(-sprite.offset.y)
	# pneu encosta no chão, nada abaixo dele, farol aceso (translúcido) só na frente
	var len2 := int(node.solid_rect().size.x / 2.0) + 15
	_check(img.get_pixel(ox - len2 + 88, oy - 3).a > 0.9 and img.get_pixel(ox - len2 + 88, oy + 3).a < 0.1, "roda no chão")
	var beam := img.get_pixel(ox + len2 + 60, oy - 65).a
	_check(beam > 0.1 and beam < 0.4 and img.get_pixel(ox - len2 - 60, oy - 65).a < 0.01, "farol: %.2f" % beam)
	node.facing = -1
	_check(sprite.scale.x == -1.0, "facing espelha o sprite")

	# pixel art: arte na metade do tamanho, ampliada 2×, com as cores da paleta
	node.pixel_size = 2
	node.pixel_colors = 4
	node.kind = "crate"
	await _bake(node)
	var art := node._sprite.texture.get_image()
	var bad := 0
	for y in art.get_height():
		for x in art.get_width():
			var c := art.get_pixel(x, y)
			if c.a > 0.0 and not PalitoPixel.PALETTES[4].has("#" + c.to_html(false)):
				bad += 1
	_check(bad == 0 and node._sprite.scale == Vector2(-2, 2) and node._sprite.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST, "pixel art: %d pixels fora da paleta" % bad)

	node.kind = "tree"
	await _bake(node)
	await tree.process_frame
	_check(node.get_child_count(true) == 1 and not node.solid_rect().has_area(), "árvore é enfeite, sem corpo")
	node.free()


## Um personagem cai no caixote e para em cima; andando, para do lado.
func _collision() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	var node := PalitoProp.new()
	node.character_height = 192
	node.position = Vector2(5000, 1000)
	tree.root.add_child(node)
	var r := node.solid_rect()
	var mover := CharacterBody2D.new()
	var col := CollisionShape2D.new()
	col.shape = RectangleShape2D.new()
	(col.shape as RectangleShape2D).size = Vector2(10, 10)
	mover.add_child(col)
	mover.position = node.position + Vector2(0, r.position.y - 40)
	tree.root.add_child(mover)
	await tree.physics_frame
	await tree.physics_frame
	var hit := mover.move_and_collide(Vector2(0, 200))
	var top := node.position.y + r.position.y - 5.0
	_check(hit != null and absf(mover.position.y - top) < 0.5, "cai em cima do caixote: %.1f × %.1f" % [mover.position.y, top])
	mover.position = node.position + Vector2(-200, -20)
	hit = mover.move_and_collide(Vector2(400, 0))
	var side := node.position.x + r.position.x - 5.0
	_check(hit != null and absf(mover.position.x - side) < 1.0, "para do lado do caixote: %.1f × %.1f" % [mover.position.x, side])
	node.solid = false
	await tree.physics_frame
	await tree.physics_frame
	mover.position = node.position + Vector2(-200, -20)
	_check(mover.move_and_collide(Vector2(400, 0)) == null, "solid = false deixa passar")
	mover.free()
	node.free()
