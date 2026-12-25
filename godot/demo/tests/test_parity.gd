extends RefCounted
## Paridade TS × GDScript: renderiza as fixtures e compara com os goldens do TS
## (tests/data, copiados por npm run sync:godot) com tolerância numérica de 0,11.

const TOLERANCE := 0.11
const FIXTURES := "res://tests/data/fixtures/"
const GOLDEN := "res://tests/data/golden/"

static var _num := RegEx.create_from_string("-?\\d+(\\.\\d+)?")


## Divide em [textos, números]: textos entre os números e os números em si.
static func tokenize(s: String) -> Array:
	var texts := PackedStringArray()
	var nums := PackedFloat64Array()
	var pos := 0
	for m in _num.search_all(s):
		texts.append(s.substr(pos, m.get_start() - pos))
		nums.append(m.get_string().to_float())
		pos = m.get_end()
	texts.append(s.substr(pos))
	return [texts, nums]


## "" se iguais; senão, descrição da primeira diferença com 80 caracteres de contexto.
static func compare(a: String, b: String) -> String:
	var ta := tokenize(a)
	var tb := tokenize(b)
	if ta[0].size() != tb[0].size():
		return "quantidade de números difere (%d × %d)%s" % [ta[1].size(), tb[1].size(), _context(a, b)]
	for i in ta[0].size():
		if ta[0][i] != tb[0][i]:
			return "texto difere: %s × %s" % [JSON.stringify(ta[0][i].left(80)), JSON.stringify(tb[0][i].left(80))]
	for i in ta[1].size():
		if absf(ta[1][i] - tb[1][i]) > TOLERANCE:
			return "número %d difere: %s × %s" % [i, ta[1][i], tb[1][i]]
	return ""


static func _context(a: String, b: String) -> String:
	var n := mini(a.length(), b.length())
	for i in n:
		if a[i] != b[i]:
			var from := maxi(0, i - 40)
			return "\n  esperado: …%s…\n  obtido:   …%s…" % [a.substr(from, 80), b.substr(from, 80)]
	return ""


func run() -> Dictionary:
	var cat := PalitoLibrary.catalog()
	var total := 0
	var failures := PackedStringArray()
	for f in DirAccess.get_files_at(FIXTURES):
		if not f.ends_with(".json"):
			continue
		var name := f.get_basename()
		var ch: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(FIXTURES + f))
		for g in DirAccess.get_files_at(GOLDEN + name):
			if not g.ends_with(".svg"):
				continue
			var base := g.get_basename()
			var sep := base.rfind("_")
			var anim_id := base.left(sep)
			var frame := base.substr(sep + 1).to_int()
			var view := "front" if anim_id.begins_with("front-") else "side"
			var anim: Dictionary = cat.animations[view][anim_id.trim_prefix("front-")]
			var expected := FileAccess.get_file_as_string(GOLDEN + name + "/" + g).strip_edges(false, true)
			var got := PalitoRenderer.render_svg(cat, ch, PalitoAnim.sample_frame(anim, frame), view, true)
			total += 1
			var diff := compare(expected, got)
			if diff != "":
				failures.append("%s/%s: %s" % [name, g, diff])
	return {"name": "paridade", "total": total, "failures": failures}
