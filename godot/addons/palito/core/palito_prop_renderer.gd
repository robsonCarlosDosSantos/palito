class_name PalitoPropRenderer
extends RefCounted
## Gerador de objetos de cenário: port 1:1 de packages/core/src/prop.ts (docs/PROPS.md).
## Mudou um, mude o outro e os goldens (tests/golden/props). Atenção: int / int trunca no GDScript;
## por isso as medidas são float e as divisões usam 2.0, 7.0…

const PROP_VERSION := 1
const TWO32 := 4294967296
## Tipos de objeto, na ordem de PROP_KINDS do TS: a posição entra no sorteio.
const KINDS: Array[String] = [
	"crate", "barrel", "chest", "lamp", "bench", "bin", "hydrant", "mailbox", "cone", "sign", "vending",
	"car", "planter", "tree", "bush", "rock", "log", "mushroom", "campfire", "tent", "fence",
]

const INK := PalitoMath.INK
const LW := PalitoMath.LW
const WOOD: Array = ["#8a5a3b", "#a8694a", "#6b4430", "#c98a5a"]
const STEEL: Array = ["#3d4150", "#4a4e5a", "#6b7280"]
const PAINT: Array = ["#e8443a", "#ff8a3d", "#ffd23f", "#4cb86a", "#2f8f9d", "#3f6fa8", "#6b5bd2", "#e85d9e", "#e7e3da"]
const LEAF: Array = ["#4cb86a", "#3f8a5a", "#8bc34a", "#2f8f9d", "#ff8a3d", "#e85d9e"]


# ---------- entrada ----------

## Problemas do prop.json (vazio quando válido).
static func prop_problems(prop: Dictionary) -> PackedStringArray:
	var out := PackedStringArray()
	if not KINDS.has(str(prop.get("kind", ""))):
		out.append('objeto desconhecido: "%s"' % prop.get("kind", ""))
		return out
	var n: Variant = prop.get("seed")
	if not (n is int or n is float) or float(n) != floorf(float(n)) or n < 0 or n >= TWO32:
		out.append("semente inválida: %s" % n)
	return out


## Espalha os bits (finalizador do MurmurHash3): sementes vizinhas não podem dar objetos parecidos.
static func _mix(n: int) -> int:
	var h := n & 0xffffffff
	h = ((h ^ (h >> 16)) * 0x85ebca6b) & 0xffffffff
	h = ((h ^ (h >> 13)) * 0xc2b2ae35) & 0xffffffff
	return h ^ (h >> 16)


## Sorteio de um objeto: depende do tipo (posição em KINDS) e da semente.
static func prop_rng(kind_index: int, prop_seed: int) -> PalitoStageRenderer.Rng:
	return PalitoStageRenderer.Rng.new(_mix((prop_seed + (kind_index + 1) * 1000003) % TWO32))


## Desenha um objeto: {svg, box: [x, y, w, h], solid: [x, y, w, h] ou null}, na escala do personagem,
## com x = 0 no meio e y = 0 no chão. Vazio se o prop for inválido.
static func draw_prop(prop: Dictionary) -> Dictionary:
	var problems := prop_problems(prop)
	if not problems.is_empty():
		push_error("Palito: %s" % "; ".join(problems))
		return {}
	var rng := prop_rng(KINDS.find(str(prop.kind)), int(prop.seed))
	return _draw(str(prop.kind), rng, prop.get("lit", false) == true)


## SVG na escala pedida (pixels por unidade): {svg, size: Vector2i, origin: Vector2i, solid}.
## A imagem tem tamanho inteiro e o ponto do chão (origin) cai num pixel inteiro.
static func render_prop(prop: Dictionary, scale: float = 1.0) -> Dictionary:
	var d := draw_prop(prop)
	if d.is_empty():
		return {}
	var b: Array = d.box
	var left := ceili(-b[0] * scale)
	var up := ceili(-b[1] * scale)
	var w := left + ceili((b[0] + b[2]) * scale)
	var h := up + ceili((b[1] + b[3]) * scale)
	var size := [PalitoMath.fmt(w / scale), PalitoMath.fmt(h / scale)]
	var svg := '<svg xmlns="http://www.w3.org/2000/svg" viewBox="%s %s %s %s" width="%s" height="%s">%s</svg>' % [
		PalitoMath.fmt(-left / scale), PalitoMath.fmt(-up / scale), size[0], size[1], size[0], size[1], d.svg]
	return {"svg": svg, "size": Vector2i(w, h), "origin": Vector2i(left, up), "solid": d.solid}


static func _draw(kind: String, rng: PalitoStageRenderer.Rng, lit: bool) -> Dictionary:
	match kind:
		"crate":
			return _crate(rng)
		"barrel":
			return _barrel(rng)
		"chest":
			return _chest(rng)
		"lamp":
			return _lamp(rng, lit)
		"bench":
			return _bench(rng)
		"bin":
			return _bin(rng)
		"hydrant":
			return _hydrant(rng)
		"mailbox":
			return _mailbox(rng)
		"cone":
			return _cone(rng)
		"sign":
			return _sign(rng)
		"vending":
			return _vending(rng, lit)
		"car":
			return _car(rng, lit)
		"planter":
			return _planter(rng)
		"tree":
			return _tree(rng)
		"bush":
			return _bush(rng)
		"rock":
			return _rock(rng)
		"log":
			return _log(rng)
		"mushroom":
			return _mushroom(rng)
		"campfire":
			return _campfire(rng)
		"tent":
			return _tent(rng)
	return _fence(rng)


# ---------- primitivas (mesmo texto do TS) ----------

static func _border(sw: float) -> String:
	if sw <= 0.0:
		return ""
	return ' stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"' % [INK, PalitoMath.num(sw)]


static func _opacity(alpha: String) -> String:
	return ' opacity="%s"' % alpha if alpha != "" else ""


static func _ell(x: float, y: float, rx: float, ry: float, fill: String, sw: float = LW, alpha: String = "") -> String:
	return '<ellipse cx="%s" cy="%s" rx="%s" ry="%s" fill="%s"%s%s/>' % [PalitoMath.fmt(x), PalitoMath.fmt(y), PalitoMath.fmt(rx), PalitoMath.fmt(ry), fill, _border(sw), _opacity(alpha)]


static func _circ(x: float, y: float, r: float, fill: String, sw: float = LW, alpha: String = "") -> String:
	return _ell(x, y, r, r, fill, sw, alpha)


static func _rect(x: float, y: float, w: float, h: float, fill: String, rx: float = 0.0, sw: float = LW) -> String:
	return '<rect x="%s" y="%s" width="%s" height="%s" rx="%s" fill="%s"%s/>' % [PalitoMath.fmt(x), PalitoMath.fmt(y), PalitoMath.fmt(w), PalitoMath.fmt(h), PalitoMath.fmt(rx), fill, _border(sw)]


static func _shape(d: String, fill: String, sw: float = LW, alpha: String = "") -> String:
	return '<path d="%s" fill="%s"%s%s/>' % [d, fill, _border(sw), _opacity(alpha)]


static func _stroke(d: String, color: String, w: float) -> String:
	return '<path d="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"/>' % [d, color, PalitoMath.num(w)]


## Traço colorido com contorno por fora.
static func _cord(d: String, color: String, w: float) -> String:
	return _stroke(d, INK, w + 2.0 * LW) + _stroke(d, color, w)


## Texto de um path: cada %s recebe um valor formatado por fmt.
static func _p(text: String, values: Array) -> String:
	return text % values.map(PalitoMath.fmt)


## Formas unidas com um contorno só por fora: [x, y, rx, ry] é elipse; [path, largura] é traço.
static func _merge(parts: Array, fill: String) -> String:
	var s := ""
	for b: Array in parts:
		s += _stroke(b[0], INK, b[1] + 2.0 * LW) if b.size() == 2 else _ell(b[0], b[1], b[2] + LW, b[3] + LW, INK, 0)
	for b: Array in parts:
		s += _stroke(b[0], fill, b[1]) if b.size() == 2 else _ell(b[0], b[1], b[2], b[3], fill, 0)
	return s


## Desenho centrado em x = 0. half e top: alcance do traço; sw × sh: caixa de colisão (0 = enfeite).
static func _made(svg: String, half: float, top: float, sw: float, sh: float) -> Dictionary:
	var w := ceilf(half)
	var h := ceilf(top)
	var solid: Variant = [-sw / 2.0, -sh, sw, sh] if sw > 0.0 else null
	return {"svg": svg, "box": [-w, -h, 2.0 * w, h + 4.0], "solid": solid}


# ---------- objetos: cada função sorteia sempre na mesma ordem; a luz (lit) só troca cores e brilhos ----------

static func _crate(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var q: float = rng.int_in(92, 132)
	var c: String = rng.pick(WOOD + ["#6b7280"])
	var t: int = rng.int_in(0, 3)
	var b: float = 17.0
	var m: float = q / 2.0
	var s: String = _rect(-m, -q, q, q - 1, PalitoMath.shade(c, -0.16), 3)
	if t == 0:
		s += _shape(_p("M%s %s L%s %s H%s V%s L%s %s H%s Z", [b - m, -b - 12, m - b - 12, b - q, m - b, b + 12 - q, b + 12 - m, -b, b - m]), c)
		s += _shape(_p("M%s %s L%s %s H%s V%s L%s %s H%s Z", [m - b, -b - 12, b + 12 - m, b - q, b - m, b + 12 - q, m - b - 12, -b, m - b]), c)
	elif t == 1:
		for u: float in [0.33, 0.55, 0.77]:
			s += _stroke(_p("M%s %s H%s", [b - m, q * u - q, m - b]), INK, 3.5)
	elif t == 2:
		s += _shape(_p("M0 %s L%s %s H%s V%s H%s V%s H%s Z", [-q * 0.75, q * 0.21, -q * 0.5, q * 0.08, -q * 0.26, -q * 0.08, -q * 0.5, -q * 0.21]), "#e8443a")
	else:
		s += _shape(_p("M0 %s L%s %s H%s Z", [-q * 0.78, q * 0.27, -q * 0.3, -q * 0.27]), "#ffd23f")
		s += _stroke(_p("M0 %s V%s", [-q * 0.6, -q * 0.48]), INK, 7) + _circ(0, -q * 0.38, 4, INK, 0)
	s += _rect(-m, -q, q, b, PalitoMath.shade(c, 0.12), 3) + _rect(-m, -b - 1, q, b, c, 3)
	s += _rect(-m, b - q, b, q - 2 * b - 1, c) + _rect(m - b, b - q, b, q - 2 * b - 1, c)
	for x: float in [8.5 - m, m - 8.5]:
		s += _circ(x, 8.5 - q, 2.6, INK, 0) + _circ(x, -9.5, 2.6, INK, 0)
	return _made(s, m + 3, q + 3, q, q)


static func _barrel(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var h: float = rng.int_in(108, 134)
	var w: float = rng.int_in(80, 98)
	var metal: bool = rng.int_in(0, 2) == 0
	var c: String = rng.pick(["#3f6fa8", "#e8443a", "#4cb86a", "#ffd23f"]) if metal else rng.pick(WOOD)
	var k: String = PalitoMath.shade(c, 0.22) if metal else "#6b7280"
	var bulge: float = 0.0 if metal else 9.0
	var dark: bool = rng.int_in(0, 1) == 1
	var full: bool = rng.int_in(0, 1) == 1
	var m: float = w / 2.0
	var s: String = _shape(_p("M%s %s Q%s %s %s -2 H%s Q%s %s %s %s Z", [6 - m, -h, -m - bulge, -h / 2.0, 6 - m, m - 6, m + bulge, -h / 2.0, m - 6, -h]), c)
	if not metal:
		s += _stroke(_p("M%s %s Q%s %s %s -8", [-w * 0.17, 8 - h, -w * 0.23, -h / 2.0, -w * 0.17]), PalitoMath.shade(c, -0.28), 3.5)
		s += _stroke(_p("M%s %s Q%s %s %s -8", [w * 0.17, 8 - h, w * 0.23, -h / 2.0, w * 0.17]), PalitoMath.shade(c, -0.28), 3.5)
	var over: float = 2.0 if metal else -1.0
	for u: float in [0.24, 0.76]:
		s += _rect(over - m, -h * u - 6, w - 2 * over, 12, k, 3)
	if metal:
		s += _shape(_p("M0 %s L15 %s H-15 Z", [-h * 0.64, -h * 0.4]), "#1d1d22" if dark else "#ffffff", 3)
	s += _ell(0, -h, m - 6, 9, PalitoMath.shade(c, 0.3 if metal else -0.2))
	if full:
		s += _ell(0, -h, m - 14, 5, "#8bc34a" if metal else "#4f7fb5", 0)
	return _made(s, m + 7, h + 12, w, h)


static func _chest(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var w: float = rng.int_in(122, 152)
	var h: float = rng.int_in(58, 72)
	var c: String = rng.pick(WOOD + ["#6b5bd2", "#e8443a"])
	var g: String = rng.pick(["#ffd23f", "#9aa0a6"])
	var open: bool = rng.int_in(0, 1) == 1
	var m: float = w / 2.0
	var s: String = ""
	if open:
		s += _shape(_p("M%s %s L%s %s H%s L%s %s Z", [-m, -h, 10 - m, -h - 50, m - 10, m, -h]), PalitoMath.shade(c, -0.35))
		for i in 8:
			s += _circ(20 - m + i * ((w - 40) / 7.0), -h - 5 - ((i * 5) % 4) * 4, 11, "#ffd23f")
		s += _shape(_p("M-8 %s L4 %s L16 %s L4 %s Z", [-h - 20, -h - 34, -h - 20, -h - 6]), "#7fe3ff")
	else:
		s += _shape(_p("M%s %s V%s C%s %s %s %s %s %s V%s Z", [-m, -h, -h - 14, -m, -h - 46, m, -h - 46, m, -h - 14, -h]), PalitoMath.shade(c, 0.1))
		s += _rect(-w * 0.34, -h - 34, 12, 34, g) + _rect(w * 0.34 - 12, -h - 34, 12, 34, g)
	s += _rect(-m, -h, w, h - 1, c, 4)
	s += _rect(-w * 0.34, -h, 12, h - 1, g) + _rect(w * 0.34 - 12, -h, 12, h - 1, g)
	s += _rect(-13, -h - 7, 26, 28, g, 4) + _circ(0, 6 - h, 4.4, INK, 0)
	return _made(s, m + 3, h + 53, w, h + (0 if open else 34))


static func _lamp(rng: PalitoStageRenderer.Rng, lit: bool) -> Dictionary:
	var c: String = rng.pick(STEEL)
	var h: float = rng.int_in(470, 560)
	var t: int = rng.int_in(0, 2)
	var on: String = "#ffe27a" if lit else "#e7e3da"
	var s: String = ""
	if lit and t == 0:
		s += _circ(0, -h - 34, 74, "#ffd23f", 0, ".22")
	if lit and t == 1:
		s += _circ(78, 6 - h, 74, "#ffd23f", 0, ".22")
	if lit and t == 2:
		s += _circ(-46, -h - 22, 74, "#ffd23f", 0, ".22") + _circ(46, -h - 22, 74, "#ffd23f", 0, ".22")
	if t == 1:
		s += _cord(_p("M0 %s Q0 %s 40 %s L74 %s", [4 - h, -h - 40, -h - 34, -h - 24]), c, 8)
	if t == 2:
		s += _cord(_p("M-46 %s Q-46 %s 0 %s Q46 %s 46 %s", [-h - 4, 34 - h, 34 - h, 34 - h, -h - 4]), c, 7)
	s += _rect(-6, -h, 12, h, c) + _shape("M-22 0 L-15 -26 H15 L22 0 Z", PalitoMath.shade(c, -0.15))
	s += _rect(-10, -h * 0.42, 20, 9, PalitoMath.shade(c, 0.15), 3)
	if t == 0:
		s += _shape(_p("M-19 %s L-28 %s H28 L19 %s Z", [-h - 8, -h - 58, -h - 8]), on) + _stroke(_p("M0 %s V%s", [-h - 58, -h - 8]), INK, 3)
		s += _shape(_p("M-36 %s L0 %s L36 %s Z", [-h - 56, -h - 86, -h - 56]), c) + _rect(-15, -h - 10, 30, 10, c, 3) + _circ(0, -h - 88, 5, c)
	elif t == 1:
		s += _shape(_p("M48 %s L112 %s L106 %s L50 %s Z", [-h - 34, -h - 18, -h - 4, -h - 16]), c)
		s += _shape(_p("M56 %s L102 %s Q80 %s 56 %s Z", [-h - 14, -h - 4, 14 - h, -h - 14]), on)
	else:
		s += _circ(-46, -h - 22, 22, on) + _circ(46, -h - 22, 22, on) + _shape(_p("M-9 %s L0 %s L9 %s Z", [-h, -h - 24, -h]), c)
	return _made(s, 153 if lit else 116, h + 109 if lit else h + 96, 0, 0)


static func _bench(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var w: float = rng.int_in(190, 260)
	var c: String = rng.pick(WOOD + ["#3f8a5a", "#e8443a"])
	var k: String = rng.pick(STEEL)
	var n: float = rng.int_in(2, 3)
	var arms: bool = rng.int_in(0, 1) == 1
	var s: String = ""
	for x: float in [26 - w / 2.0, w / 2.0 - 26]:
		s += _cord(_p("M%s -5 L%s -66 L%s %s", [x - 6, x, x - 14, -84 - n * 24]), k, 7) + _cord(_p("M%s -5 L%s -64", [x + 12, x + 8]), k, 7)
	for i in int(n):
		s += _rect(-w / 2.0, -88 - (i + 1) * 25, w, 19, PalitoMath.shade(c, -0.08) if i % 2 == 1 else c, 5)
	s += _rect(-w / 2.0 - 4, -78, w + 8, 18, PalitoMath.shade(c, 0.1), 5)
	if arms:
		for x: float in [10 - w / 2.0, w / 2.0 - 10]:
			s += _cord(_p("M%s -76 V-104 H%s", [x, x + 14]), k, 6)
	return _made(s, w / 2.0 + 12, 92 + n * 25, w, 80)


static func _bin(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var w: float = rng.int_in(68, 86)
	var h: float = rng.int_in(96, 118)
	var c: String = rng.pick(["#4cb86a", "#3f6fa8", "#ffd23f", "#e8443a", "#6b7280"])
	var t: int = rng.int_in(0, 2)
	var full: bool = rng.int_in(0, 2) == 0
	var m: float = w / 2.0
	var s: String = ""
	if t > 0 and full:
		s += _circ(-12, -h - 4, 13, "#e7e3da") + _rect(2, -h - 28, 14, 30, "#8fcbf0", 4)
		s += _shape(_p("M-30 %s L-22 %s L-6 %s Z", [2 - h, -h - 24, -h - 6]), "#ffb02e")
	s += _shape(_p("M%s %s H%s L%s -2 H%s Z", [-m, -h, m, m - 9, 9 - m]), c)
	for u: float in [-0.25, 0.0, 0.25]:
		s += _stroke(_p("M%s %s L%s -14", [w * u, 22 - h, w * u * 0.8]), PalitoMath.shade(c, -0.25), 3.5)
	if t == 0:
		s += _shape(_p("M%s %s C%s %s %s %s %s %s Z", [-m - 5, -h, -m, -h - 40, m, -h - 40, m + 5, -h]), PalitoMath.shade(c, 0.15))
		s += _rect(-w * 0.24, -h - 20, w * 0.48, 13, INK, 5, 0)
	else:
		s += _rect(-m - 5, -h - 6, w + 10, 15, PalitoMath.shade(c, 0.18), 5)
	s += _circ(0, -h * 0.48, 13, "#ffffff", 3)
	s += _shape(_p("M-7 %s L0 %s L7 %s Z", [5 - h * 0.48, -h * 0.48 - 8, 5 - h * 0.48]), PalitoMath.shade(c, -0.1), 0)
	return _made(s, m + 8, h + 34, w, h)


static func _hydrant(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var c: String = rng.pick(["#e8443a", "#ffd23f", "#3f6fa8", "#4cb86a"])
	var h: float = rng.int_in(96, 120)
	var d: String = PalitoMath.shade(c, -0.2)
	var l: String = PalitoMath.shade(c, 0.2)
	var s: String = _rect(-34, -14, 68, 14, d, 4) + _rect(-23, 22 - h, 46, h - 34, c, 4)
	s += _rect(-42, -h * 0.66, 18, 24, l, 4) + _rect(24, -h * 0.66, 18, 24, l, 4) + _rect(-30, 14 - h, 60, 13, d, 5)
	s += _shape(_p("M-22 %s C-20 %s 20 %s 22 %s Z", [14 - h, -h - 12, -h - 12, 14 - h]), c) + _rect(-7, -h - 16, 14, 13, d, 3)
	s += _circ(0, -h * 0.56, 13, l) + _circ(0, -h * 0.56, 4.5, INK, 0)
	s += _stroke("M-13 -30 V-24 M0 -30 V-24 M13 -30 V-24", d, 4)
	return _made(s, 45, h + 19, 60, h)


static func _mailbox(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var c: String = rng.pick(["#3f6fa8", "#e8443a", "#ffd23f", "#2f8f9d"])
	var h: float = rng.int_in(120, 150)
	var flag: bool = rng.int_in(0, 1) == 1
	var s: String = _rect(-8, -h, 16, h, rng.pick(WOOD))
	s += _shape(_p("M-46 %s V%s C-46 %s 46 %s 46 %s V%s Z", [8 - h, -h - 40, -h - 84, -h - 84, -h - 40, 8 - h]), c)
	s += _shape(_p("M16 %s V%s C16 %s 46 %s 46 %s V%s Z", [8 - h, -h - 38, -h - 62, -h - 62, -h - 38, 8 - h]), PalitoMath.shade(c, 0.2))
	s += _rect(-36, -h - 32, 34, 7, INK, 3, 0)
	if flag:
		s += _rect(-10, -h - 88, 5, 40, "#6b7280", 0, 3) + _rect(-10, -h - 90, 22, 15, "#ff8a3d", 2)
	else:
		s += _shape(_p("M-28 %s L-12 %s L-2 %s Z", [-h - 30, -h - 52, -h - 28]), "#ffffff", 3)
	return _made(s, 49, h + 93, 0, 0)


static func _cone(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var h: float = rng.int_in(78, 104)
	var c: String = rng.pick(["#ff8a3d", "#ff8a3d", "#e8443a"])
	var n: float = rng.int_in(1, 2)
	var s: String = _shape(_p("M-25 -10 L-6 %s Q0 %s 6 %s L25 -10 Z", [-h, -h - 6, -h]), c)
	for i in int(n):
		# faixa entre as alturas a e b (0 a 1); a meia largura vai de 25 a 6
		var a: float = 0.32 + i * 0.3
		var b: float = a + 0.15
		var wa: float = 25 - 19 * a
		var wb: float = 25 - 19 * b
		s += _shape(_p("M%s %s L%s %s H%s L%s %s Z", [-wa, -10 - (h - 10) * a, -wb, -10 - (h - 10) * b, wb, wa, -10 - (h - 10) * a]), "#ffffff", 3)
	s += _rect(-38, -12, 76, 12, PalitoMath.shade(c, -0.12), 4)
	return _made(s, 41, h + 6, 0, 0)


static func _sign(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var h: float = rng.int_in(210, 260)
	var t: int = rng.int_in(0, 3)
	var y: float = -h - 24
	var s: String = _rect(-5, -h, 10, h, "#9aa0a6")
	if t == 0:
		s += _circ(0, y, 42, "#e8443a") + _circ(0, y, 28, "#ffffff", 0)
		s += _stroke(_p("M-21 %s L21 %s", [y - 21, y + 21]), "#e8443a", 9)
	elif t == 1:
		s += _shape(_p("M0 %s L50 %s H-50 Z", [y - 48, y + 36]), "#ffd23f")
		s += _stroke(_p("M0 %s V%s", [y - 18, y + 8]), INK, 10) + _circ(0, y + 23, 5.6, INK, 0)
	elif t == 2:
		s += _shape(_p("M-18 %s H18 L44 %s V%s L18 %s H-18 L-44 %s V%s Z", [y - 44, y - 18, y + 18, y + 44, y + 18, y - 18]), "#e8443a")
		s += _rect(-28, y - 8, 56, 16, "#ffffff", 3, 0)
	else:
		s += _rect(-40, y - 40, 80, 80, "#3f6fa8", 10)
		s += _shape(_p("M-24 %s H2 V%s L28 %s L2 %s V%s H-24 Z", [y - 8, y - 24, y, y + 24, y + 8]), "#ffffff", 0)
	return _made(s, 53, h + 75, 0, 0)


static func _vending(rng: PalitoStageRenderer.Rng, lit: bool) -> Dictionary:
	var c: String = rng.pick(["#e8443a", "#3f6fa8", "#6b5bd2", "#2f8f9d", "#ff8a3d"])
	var w: float = rng.int_in(116, 136)
	var h: float = rng.int_in(216, 246)
	var m: float = w / 2.0
	var gw: float = w - 48
	var cols: float = floorf(gw / 21.0)
	var ph: float = (h - 104) / 3.0
	var s: String = _rect(6 - m, -10, 14, 10, INK, 0, 0) + _rect(m - 20, -10, 14, 10, INK, 0, 0)
	s += _rect(-m, -h, w, h - 8, c, 9) + _rect(9 - m, 34 - h, gw, h - 104, "#fff3b0" if lit else "#cfe7f5", 4)
	s += _rect(9 - m, 10 - h, w - 18, 16, PalitoMath.shade(c, 0.45), 4)
	for r in 3:
		for i in int(cols):
			var sold: bool = rng.next() < 0.12
			var can: String = rng.pick(PAINT)
			if not sold:
				s += _rect(15 - m + i * ((gw - 6) / cols), 36 - h + (r + 0.24) * ph, 12, ph * 0.62, can, 4, 2.5)
		s += _stroke(_p("M%s %s H%s", [11 - m, 32 - h + (r + 1) * ph, gw + 7 - m]), INK, 3)
	s += _rect(14 - m, -58, gw - 10, 28, INK, 5, 0) + _rect(m - 32, 44 - h, 21, 26, INK, 3, 0) + _rect(m - 28, 49 - h, 13, 7, "#4cb86a", 1, 0)
	for i in 3:
		s += _circ(m - 26, 86 - h + i * 12, 3.2, "#ffffff", 0) + _circ(m - 16, 86 - h + i * 12, 3.2, "#ffffff", 0)
	return _made(s, m + 3, h + 3, w, h)


static func _car(rng: PalitoStageRenderer.Rng, lit: bool) -> Dictionary:
	var c: String = rng.pick(PAINT)
	var t: int = rng.int_in(0, 2)
	var length: float = rng.int_in(430, 480) if t == 2 else rng.int_in(400, 470)
	var roof: float = 98 if t == 2 else rng.int_in(62, 78)
	var stripe: bool = rng.int_in(0, 2) == 0
	var glass: String = "#4f5f7a" if lit else "#cfe7f5"
	var y: float = -34.0
	var x0: float = -length / 2.0
	var x1: float = length / 2.0
	var t0: float = y - 74 if t == 2 else y - 64  # linha da cintura
	var top: float = t0 - roof
	# cabine: base e topo, de trás para a frente (carro, perua curta, van)
	var a: float = x0 + 26 if t == 0 else x0 + 72 if t == 1 else x0 + 10
	var b: float = x0 + 74 if t == 0 else x0 + 128 if t == 1 else x0 + 22
	var d: float = x1 - 168 if t == 0 else x1 - 188 if t == 1 else x1 - 104
	var e: float = x1 - 104 if t == 0 else x1 - 122 if t == 1 else x1 - 58
	var mx: float = (b + d) / 2.0
	var s: String = ""
	if lit:
		s += _shape(_p("M%s %s L%s %s V%s Z", [x1 - 4, t0 + 24, x1 + 150, t0 - 2, t0 + 86]), "#ffd23f", 0, ".22")
	s += _shape(_p("M%s %s L%s %s H%s L%s %s Z", [a, t0 + 4, b, top, d, e, t0 + 4]), PalitoMath.shade(c, 0.12))
	s += _shape(_p("M%s %s L%s %s H%s V%s Z", [a + 22, t0 + 1, b + 5, top + 12, mx - 6, t0 + 1]), glass)
	s += _shape(_p("M%s %s V%s H%s L%s %s Z", [mx + 7, t0 + 1, top + 12, d - 4, e - 20, t0 + 1]), glass)
	s += _shape(_p("M%s %s V%s Q%s %s %s %s H%s L%s %s Q%s %s %s %s V%s Q%s %s %s %s H%s Q%s %s %s %s Z", [x0, y - 6, t0 + 22, x0, t0, x0 + 24, t0, e, x1 - 24, t0 + 9, x1, t0 + 14, x1, t0 + 36, y - 6, x1, y + 8, x1 - 14, y + 8, x0 + 14, x0, y + 8, x0, y - 6]), c)
	if stripe:
		s += _rect(x0 + 10, y - 26, length - 26, 9, "#ffffff", 0, 0)
	s += _stroke(_p("M%s %s V%s M%s %s V%s", [mx, t0 + 4, y + 2, e - 10, t0 + 4, y + 2]), PalitoMath.shade(c, -0.3), 3)
	s += _rect(mx - 34, t0 + 15, 20, 6, INK, 3, 0) + _rect(e - 44, t0 + 15, 20, 6, INK, 3, 0)
	s += _rect(x1 - 20, t0 + 22, 18, 17, "#fff3b0" if lit else "#ffffff", 5) + _rect(x0 + 2, t0 + 16, 13, 20, "#e8443a", 4)
	s += _rect(x0 - 5, y - 10, length + 10, 13, "#9aa0a6", 6)
	for x: float in [x0 + 88, x1 - 88]:
		s += _circ(x, -38, 38, "#2c2f3a") + _circ(x, -38, 20, "#e7e3da", 3.5) + _circ(x, -38, 4.5, INK, 0)
	return _made(s, length / 2.0 + (150 if lit else 8), 3 - top, length - 30, -t0)


static func _planter(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var c: String = rng.pick(["#c96b3f", "#e7e3da", "#3f6fa8", "#6b7280", "#e8443a"])
	var w: float = rng.int_in(64, 92)
	var h: float = rng.int_in(50, 72)
	var t: int = rng.int_in(0, 3)
	var m: float = w / 2.0
	var s: String = ""
	if t == 0:
		# cacto
		var k: String = "#4cb86a"
		var p: float = rng.int_in(80, 130)
		s += _merge([[0, -h - p * 0.42, 21, p * 0.56], [_p("M0 %s H34 V%s", [-h - p * 0.4, -h - p * 0.72]), 17], [_p("M0 %s H-32 V%s", [-h - p * 0.22, -h - p * 0.5]), 15]], k)
		s += _stroke(_p("M-7 %s V%s M8 %s V%s", [-h - p * 0.76, -h - 12, -h - p * 0.76, -h - 12]), PalitoMath.shade(k, -0.25), 3)
		s += _circ(0, -h - p - 2, 8, "#e85d9e")
	elif t == 1:
		# arbusto florido
		s += _merge([[-20, -h - 18, 24, 24], [20, -h - 20, 25, 25], [0, -h - 46, 28, 28]], rng.pick(["#4cb86a", "#3f8a5a"]))
		for i in 5:
			s += _circ(-26 + i * 13, -h - 22 - ((i * 17) % 34), 6, rng.pick(["#e85d9e", "#ffd23f", "#ffffff", "#e8443a"]), 3)
	elif t == 2:
		# folhas compridas
		for it: Array in [[-46, 66], [46, 66], [-24, 92], [24, 92], [0, 106]]:
			var x: float = it[0]
			var p: float = it[1]
			s += _shape(_p("M-7 %s Q%s %s %s %s Q%s %s 7 %s Z", [-h, x * 0.5 - 13, -h - p * 0.6, x, -h - p, x * 0.5 + 13, -h - p * 0.5, -h]), "#3f8a5a" if p == 92 else "#4cb86a")
	else:
		# flores
		for it: Array in [[-22, 60, "#e8443a"], [4, 84, "#ffd23f"], [26, 56, "#e85d9e"]]:
			var x: float = it[0]
			var p: float = it[1]
			var k: String = it[2]
			s += _cord(_p("M%s %s Q%s %s %s %s", [x * 0.5, 4 - h, x * 0.6, -h - p * 0.5, x, -h - p]), "#4cb86a", 3)
			s += _merge([[x - 9, -h - p, 8, 8], [x + 9, -h - p, 8, 8], [x, -h - p - 9, 8, 8], [x, 9 - h - p, 8, 8]], k)
			s += _circ(x, -h - p, 5.5, "#8a5a3b", 0)
	s += _shape(_p("M%s %s H%s L%s -2 H%s Z", [4 - m, 8 - h, m - 4, m - 13, 13 - m]), c) + _rect(-m - 2, -h - 4, w + 4, 16, PalitoMath.shade(c, 0.15), 4)
	return _made(s, 54, h + (143 if t == 0 else 111), w, h + 4)


static func _tree(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var t: int = rng.int_in(0, 4)
	var h: float = rng.int_in(420, 620)
	var k: String = rng.pick(WOOD)
	var g: String = rng.pick(LEAF)
	var w: float = rng.int_in(34, 48)
	var pine: String = rng.pick(["#3f8a5a", "#2f8f9d", "#4cb86a"])
	var snow: bool = rng.int_in(0, 2) == 0
	var s: String = ""
	if t == 0:
		s += _rect(-w / 2.0, -h * 0.24, w, h * 0.24, k)
		for i in 3:
			var y: float = -h * (0.14 + i * 0.23)
			var q: float = h * 0.23 * (1 - i * 0.22)
			var tip: float = y - h * 0.4
			s += _shape(_p("M%s %s Q%s %s 0 %s Q%s %s %s %s Q%s %s 0 %s Q%s %s %s %s Z", [-q, y, -q * 0.4, y - h * 0.14, tip, q * 0.4, y - h * 0.14, q, y, q * 0.5, y + 15, y + 3, -q * 0.5, y + 15, -q, y]), PalitoMath.shade(pine, 0.08) if i == 1 else pine)
			if snow:
				s += _shape(_p("M%s %s Q%s %s 0 %s Q%s %s %s %s Q%s %s 0 %s Q%s %s %s %s Z", [-q * 0.24, tip + h * 0.14, -q * 0.1, tip + h * 0.07, tip, q * 0.1, tip + h * 0.07, q * 0.24, tip + h * 0.14, q * 0.1, tip + h * 0.1, tip + h * 0.15, -q * 0.1, tip + h * 0.1, -q * 0.24, tip + h * 0.14]), "#ffffff")
		return _made(s, h * 0.23 + 3, h + 3, 0, 0)
	if t == 4:
		# árvore seca
		var c: String = PalitoMath.shade(k, -0.1)
		s += _cord(_p("M0 %s L-66 %s L-82 %s M-44 %s L-94 %s", [-h * 0.4, -h * 0.6, -h * 0.76, -h * 0.54, -h * 0.56]), c, 13)
		s += _cord(_p("M4 %s L58 %s L62 %s M44 %s L98 %s", [-h * 0.36, -h * 0.58, -h * 0.76, -h * 0.52, -h * 0.6]), c, 13)
		s += _shape(_p("M%s 0 Q%s -20 %s %s L-14 %s L-4 %s L%s %s Q%s -20 %s 0 Z", [-w * 0.7, -w * 0.3, -w * 0.3, -h * 0.5, -h * 0.84, -h * 0.84, w * 0.3, -h * 0.5, w * 0.3, w * 0.7]), c)
		s += _ell(3, -h * 0.24, 8, 13, INK, 0)
		return _made(s, 109, h * 0.84 + 3, 0, 0)
	var r: float = h * 0.2
	s += _shape(_p("M%s 0 Q%s -20 %s %s H%s Q%s -20 %s 0 Z", [-w * 0.75, -w * 0.4, -w * 0.36, -h * 0.5, w * 0.36, w * 0.4, w * 0.75]), k)
	s += _stroke(_p("M%s -60 V-104 M%s -128 V-158", [-w * 0.1, w * 0.12]), PalitoMath.shade(k, -0.3), 3.5)
	s += _merge([[0, r - h, r, r], [-r * 0.95, -h * 0.62, r * 0.8, r * 0.8], [r * 0.95, -h * 0.6, r * 0.84, r * 0.84], [0, -h * 0.56, r * 0.9, r * 0.9]], g)
	s += _circ(-r * 0.4, -h * 0.84, r * 0.3, PalitoMath.shade(g, 0.16), 0) + _circ(-r * 0.8, -h * 0.7, r * 0.22, PalitoMath.shade(g, 0.16), 0)
	if t == 2:
		# frutas
		for it: Array in [[-0.9, 0.58], [-0.3, 0.7], [0.4, 0.8], [0.95, 0.62], [0.2, 0.56], [-0.5, 0.86]]:
			var x: float = it[0]
			var y: float = it[1]
			s += _circ(x * r, -h * y, 11, "#ffd23f" if g == "#ff8a3d" else "#e8443a") + _stroke(_p("M%s %s L%s %s", [x * r, -h * y - 11, x * r + 3, -h * y - 18]), INK, 3)
	if t == 3:
		# florzinhas
		for i in 9:
			s += _circ((((i * 37) % 100) / 50.0 - 1) * r, -h * (0.54 + ((i * 29) % 40) / 100.0), 6.5, "#ffffff", 0)
	return _made(s, r * 1.8 + 5, h + 5, 0, 0)


static func _bush(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var c: String = rng.pick(LEAF)
	var n: float = rng.int_in(2, 4)
	var q: float = rng.int_in(28, 42)
	var t: int = rng.int_in(0, 2)
	var parts: Array = []
	var s: String = ""
	for i in int(n):
		var x: float = (i - (n - 1) / 2.0) * q * 1.18
		var y: float = -q * 1.12 if i % 2 == 1 else -q * 0.86
		var r: float = q * 1.06 if i % 2 == 1 else q * 0.86
		parts.append([x, y, r, r])
		s += _stroke(_p("M%s %s Q%s %s %s %s", [x - q * 0.4, y - q * 0.3, x - q * 0.1, y - q * 0.62, x + q * 0.24, y - q * 0.4]), PalitoMath.shade(c, 0.28), 4)
	# base reta entre a primeira e a última bola
	var e: float = ((n - 1) / 2.0) * q * 1.18
	parts.append([_p("M%s %s H%s", [-e, -q * 0.4, e]), q * 0.8])
	s = _merge(parts, c) + s
	if t > 0:
		for i in int(n * 3):
			s += _circ((((i * 62) % 100) / 100.0 - 0.5) * n * q * 0.75, -q * (0.35 + ((i * 47) % 100) / 100.0), 6.5, "#e8443a" if t == 1 else "#ffffff", 3)
	return _made(s, q * (n * 0.59 + 0.5) + 5, q * 2.18 + 5, 0, 0)


static func _rock(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var w: float = rng.int_in(86, 180)
	var h: float = rng.int_in(54, 112)
	var c: String = rng.pick(["#9aa0a6", "#8a8f98", "#a89c8a", "#6b7280"])
	var a: float = rng.next()
	var moss: bool = rng.int_in(0, 1) == 1
	var px: float = w * (0.06 + a * 0.1)  # pico
	var py: float = -h * (0.7 - a * 0.1)  # ombro direito
	var d: String = _p("M%s -2 L%s %s L%s %s L%s %s L%s %s L%s %s L%s -2 Z", [-w / 2.0, -w * 0.45, -h * (0.42 + a * 0.2), -w * 0.2, -h * 0.92, px, -h, w * 0.36, py, w / 2.0, -h * 0.24, w * 0.47])
	var s: String = _shape(d, c)
	s += _shape(_p("M%s %s L%s %s L%s %s L%s %s Z", [-w * 0.2, -h * 0.92, px, -h, w * 0.36, py, w * 0.04, -h * 0.62]), PalitoMath.shade(c, 0.25), 0)
	s += _stroke(_p("M%s %s L%s %s M%s %s L%s %s", [w * 0.04, -h * 0.62, -w * 0.06, -h * 0.3, w * 0.04, -h * 0.62, w * 0.22, -h * 0.36]), PalitoMath.shade(c, -0.28), 3.5)
	s += _shape(d, "none")
	if moss:
		s += _shape(_p("M%s %s L%s %s L%s %s L%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Z", [-w * 0.27, -h * 0.8, -w * 0.2, -h * 0.95, px, -h - 3, w * 0.2, -h * 0.86, w * 0.12, -h * 0.68, w * 0.04, -h * 0.82, -w * 0.04, -h * 0.62, -w * 0.1, -h * 0.8, -w * 0.2, -h * 0.62, -w * 0.27, -h * 0.8]), "#4cb86a")
	return _made(s, w / 2.0 + 3, h + 6, w * 0.84, h * 0.9)


static func _log(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var w: float = rng.int_in(170, 260)
	var r: float = rng.int_in(26, 36)
	var c: String = rng.pick(WOOD)
	var t: int = rng.int_in(0, 2)
	var x1: float = w / 2.0 - r
	var s: String = _rect(-w / 2.0, -2 * r, w - r, 2 * r, c, r * 0.6)
	s += _stroke(_p("M%s %s H%s M%s %s H%s M%s %s H%s", [26 - w / 2.0, -r * 1.5, w * 0.02, -w * 0.16, -r * 0.95, w * 0.22, 34 - w / 2.0, -r * 0.5, -w * 0.06]), PalitoMath.shade(c, -0.28), 3.5)
	s += _ell(x1, -r, r * 0.72, r, PalitoMath.shade(c, 0.35)) + _ell(x1, -r, r * 0.4, r * 0.58, PalitoMath.shade(c, -0.05), 0)
	s += _ell(x1, -r, r * 0.3, r * 0.45, PalitoMath.shade(c, 0.35), 0) + _ell(x1, -r, r * 0.12, r * 0.18, PalitoMath.shade(c, -0.1), 0)
	if t == 0:
		s += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Z", [-w * 0.36, 2 - 2 * r, -w * 0.3, -2 * r - 13, -w * 0.2, -2 * r - 5, -w * 0.1, -2 * r - 13, -w * 0.02, 2 - 2 * r, -w * 0.1, 16 - 2 * r, -w * 0.18, 9 - 2 * r, -w * 0.28, 18 - 2 * r, -w * 0.36, 2 - 2 * r]), "#4cb86a")
	else:
		for it: Array in [[-w * 0.3, 1], [-w * 0.16, 0.7]]:
			var x: float = it[0]
			var q: float = it[1]
			s += _rect(x - 5 * q, -2 * r - 18 * q, 10 * q, 20 * q, "#f4efe0", 2)
			s += _shape(_p("M%s %s C%s %s %s %s %s %s Z", [x - 17 * q, -2 * r - 16 * q, x - 17 * q, -2 * r - 36 * q, x + 17 * q, -2 * r - 36 * q, x + 17 * q, -2 * r - 16 * q]), "#e8443a" if t == 1 else "#ffd23f")
	return _made(s, w / 2.0 + 3, 2 * r + 34, w, 2 * r)


static func _toadstool(x: float, h: float, c: String) -> String:
	var m: float = h * 0.46
	var s: String = _shape(_p("M%s %s Q%s %s %s -1 H%s Q%s %s %s %s Z", [x - h * 0.13, -h * 0.62, x - h * 0.1, -h * 0.2, x - h * 0.2, x + h * 0.2, x + h * 0.1, -h * 0.2, x + h * 0.13, -h * 0.62]), "#f4efe0")
	s += _shape(_p("M%s %s C%s %s %s %s %s %s Q%s %s %s %s Z", [x - m, -h * 0.54, x - m, -h * 1.14, x + m, -h * 1.14, x + m, -h * 0.54, x, -h * 0.42, x - m, -h * 0.54]), c)
	s += _circ(x - m * 0.4, -h * 0.72, h * 0.075, "#ffffff", 0) + _circ(x + m * 0.2, -h * 0.84, h * 0.09, "#ffffff", 0) + _circ(x + m * 0.54, -h * 0.64, h * 0.06, "#ffffff", 0)
	return s


static func _mushroom(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var n: float = rng.int_in(1, 3)
	var c: String = rng.pick(["#e8443a", "#ff8a3d", "#6b5bd2", "#e85d9e", "#2f8f9d", "#8a5a3b"])
	var h: float = rng.int_in(62, 128)
	var s: String = ""
	if n > 1:
		s += _toadstool(-h * 0.52, h * 0.62, c)
	if n > 2:
		s += _toadstool(h * 0.5, h * 0.48, c)
	s += _toadstool(0, h, c)
	return _made(s, h * (0.81 if n > 1 else 0.46) + 3, h + 3, 0, 0)


static func _campfire(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var c: String = rng.pick(WOOD)
	var h: float = rng.int_in(74, 108)
	var s: String = _circ(0, -h * 0.75, h * 0.75, "#ffd23f", 0, ".18")
	s += _shape(_p("M-32 -16 C-46 %s -16 %s -18 %s C2 %s -2 %s 6 %s C16 %s 42 %s 32 -16 Z", [-h * 0.5, -h * 0.56, -h * 0.86, -h * 0.8, -h * 0.98, -h * 1.16, -h * 0.86, -h * 0.6]), "#ff8a3d")
	s += _shape(_p("M-16 -14 C-22 %s -4 %s 0 %s C8 %s 22 %s 16 -14 Z", [-h * 0.36, -h * 0.4, -h * 0.66, -h * 0.42, -h * 0.36]), "#ffd23f", 0)
	s += _cord("M-44 -10 L40 -24", c, 13) + _cord("M44 -10 L-40 -24", PalitoMath.shade(c, 0.12), 13)
	for it: Array in [[-54, 14], [-28, 11], [0, 12], [28, 11], [54, 14]]:
		var x: float = it[0]
		var q: float = it[1]
		s += _ell(x, -q * 0.62, q, q * 0.74, "#8a8f98" if q == 14 else "#9aa0a6")
	return _made(s, h * 0.75 if h * 0.75 > 70 else 70, h * 1.5, 0, 0)


static func _tent(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var c: String = rng.pick(["#ff8a3d", "#4cb86a", "#3f6fa8", "#e8443a", "#ffd23f"])
	var w: float = rng.int_in(270, 350)
	var h: float = rng.int_in(170, 220)
	var band: bool = rng.int_in(0, 1) == 1
	var m: float = w / 2.0
	var x: float = -w * 0.06  # cumeeira
	var front: String = _p("M%s 0 L%s %s L%s 0 Z", [-m, x, -h, w * 0.24])
	var s: String = _stroke(_p("M%s -4 L%s 0 M%s -4 L%s 0", [4 - m, -m - 30, m - 4, m + 30]), INK, 4)
	s += _shape(_p("M%s 0 L%s %s H%s L%s 0 Z", [-m, x, -h, w * 0.12, m]), PalitoMath.shade(c, -0.18)) + _shape(front, c)
	if band:
		s += _shape(_p("M%s %s L%s %s L%s %s L%s %s Z", [-w * 0.36, -h * 0.32, -w * 0.26, -h * 0.55, w * 0.074, -h * 0.55, w * 0.143, -h * 0.32]), "#ffffff", 0)
	s += _shape(_p("M%s 0 L%s %s L%s 0 Z", [-w * 0.2, -w * 0.055, -h * 0.66, w * 0.06]), INK)
	s += _shape(_p("M%s %s L%s 0 H%s Q%s %s %s %s Z", [-w * 0.055, -h * 0.66, w * 0.06, w * 0.12, w * 0.06, -h * 0.24, -w * 0.055, -h * 0.66]), PalitoMath.shade(c, 0.25))
	s += _shape(front, "none") + _stroke(_p("M%s %s V%s", [x, -h, -h - 34]), INK, 5)
	s += _shape(_p("M%s %s L%s %s L%s %s Z", [x, -h - 34, x + 32, -h - 24, x, -h - 13]), "#ffd23f")
	return _made(s, m + 33, h + 38, 0, 0)


static func _fence(rng: PalitoStageRenderer.Rng) -> Dictionary:
	var n: float = rng.int_in(4, 7)
	var c: String = rng.pick(WOOD + ["#ffffff", "#ffffff"])
	var pointed: bool = rng.int_in(0, 1) == 1
	var h: float = rng.int_in(96, 126)
	var w: float = n * 38
	var s: String = ""
	for u: float in [0.34, 0.72]:
		s += _rect(-w / 2.0 - 6, -h * u - 7, w + 12, 14, PalitoMath.shade(c, -0.12), 3)
	for i in int(n):
		var x: float = 7 - w / 2.0 + i * 38
		var q: float = h - ((i * 7) % 3) * 4
		if pointed:
			s += _shape(_p("M%s -1 V%s L%s %s L%s %s V-1 Z", [x, 14 - q, x + 12, -q, x + 24, 14 - q]), c)
		else:
			s += _rect(x, -q, 24, q - 1, c, 4)
		s += _circ(x + 12, -h * 0.34, 2.4, INK, 0) + _circ(x + 12, -h * 0.72, 2.4, INK, 0)
	return _made(s, w / 2.0 + 9, h + 3, w, h * 0.9)
