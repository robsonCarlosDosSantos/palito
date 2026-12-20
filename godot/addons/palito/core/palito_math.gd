class_name PalitoMath
extends RefCounted
## Matemática e primitivas de texto. Port 1:1 de packages/core/src/math.ts.
## Contrato: docs/RENDERING_SPEC.md §1–4. Mudou aqui, mude no TS e nos goldens.

const INK := "#1d1d22"
const LW := 4.0
const RAD := PI / 180.0


## 1 casa decimal, meio para longe de zero, sem "-0.0".
static func fmt(v: float) -> String:
	var r: float = signf(v) * floorf(absf(v) * 10.0 + 0.5) / 10.0
	if r == 0.0:
		r = 0.0
	return "%.1f" % r


## Largura de traço: inteiro sem casas ("15"); senão, via fmt.
static func num(w: float) -> String:
	if w == floorf(w):
		return str(int(w))
	return fmt(w)


static func _channels(h: String) -> PackedInt32Array:
	var n: int = h.substr(1).hex_to_int()
	return PackedInt32Array([(n >> 16) & 255, (n >> 8) & 255, n & 255])


static func lum(h: String) -> float:
	var c := _channels(h)
	return (c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114) / 255.0


static func _round_half_away(v: float) -> float:
	return signf(v) * floorf(absf(v) + 0.5)


static func shade(h: String, a: float) -> String:
	var out := "#"
	for v in _channels(h):
		var s: float = v + (255.0 - v) * a if a > 0.0 else v * (1.0 + a)
		out += "%02x" % int(clampf(_round_half_away(s), 0.0, 255.0))
	return out


## Tom de detalhe (barras, fitas, solas).
static func det(h: String) -> String:
	return shade(h, -0.16) if lum(h) > 0.55 else shade(h, 0.22)


## Tom "de trás".
static func dk(h: String) -> String:
	return shade(h, -0.2)


## Sola do tênis.
static func light(h: String) -> String:
	return "#e7e3da" if lum(h) > 0.85 else "#ffffff"


## Pontos são PackedFloat64Array [x, y]: Vector2 é float32 e mudaria o arredondamento.
static func pt(x: float, y: float) -> PackedFloat64Array:
	return PackedFloat64Array([x, y])


static func lerp_pt(a: PackedFloat64Array, b: PackedFloat64Array, t: float) -> PackedFloat64Array:
	return pt(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


## [origem, cotovelo/joelho, mão/pé]. Ângulos em graus, 0 = para baixo, + = para a frente.
static func limb(o: PackedFloat64Array, a1: float, a2: float, l1: float, l2: float) -> Array[PackedFloat64Array]:
	var k := pt(o[0] + sin(a1 * RAD) * l1, o[1] + cos(a1 * RAD) * l1)
	var e := pt(k[0] + sin((a1 + a2) * RAD) * l2, k[1] + cos((a1 + a2) * RAD) * l2)
	return [o, k, e]


## Trecho de um membro, t em [0, 2].
static func cut(L: Array[PackedFloat64Array], t0: float, t1: float) -> Array[PackedFloat64Array]:
	var out: Array[PackedFloat64Array] = [_at(L, t0)]
	if t0 < 1.0 and 1.0 < t1:
		out.append(L[1])
	out.append(_at(L, t1))
	return out


static func _at(L: Array[PackedFloat64Array], t: float) -> PackedFloat64Array:
	return lerp_pt(L[0], L[1], t) if t <= 1.0 else lerp_pt(L[1], L[2], t - 1.0)


static func points(pts: Array[PackedFloat64Array]) -> String:
	var parts := PackedStringArray()
	for p in pts:
		parts.append(fmt(p[0]) + "," + fmt(p[1]))
	return " ".join(parts)


static func line(pts: Array[PackedFloat64Array], w: float, c: String) -> String:
	return '<polyline points="%s" fill="none" stroke="%s" stroke-width="%s" stroke-linecap="round" stroke-linejoin="round"/>' % [points(pts), c, num(w)]


static func tube(pts: Array[PackedFloat64Array], w: float, c: String) -> String:
	return line(pts, w + 2.0 * LW, INK) + line(pts, w, c)


static func path(d: String, fill: String, sw: float = LW) -> String:
	return '<path d="%s" fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round" stroke-linecap="round"/>' % [d, fill, INK, num(sw)]
