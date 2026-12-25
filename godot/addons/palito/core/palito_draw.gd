class_name PalitoDraw
extends RefCounted
## Primitivas de texto SVG dos geradores por semente (objetos e criaturas): port 1:1 de packages/core/src/draw.ts.
## Mudou aqui, mude no TS e nos goldens. Formato em docs/PROPS.md.

const TWO32 := 4294967296
const INK := PalitoMath.INK
const LW := PalitoMath.LW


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


## Espalha os bits (finalizador do MurmurHash3): sementes vizinhas não podem dar objetos parecidos.
static func _mix(n: int) -> int:
	var h := n & 0xffffffff
	h = ((h ^ (h >> 16)) * 0x85ebca6b) & 0xffffffff
	h = ((h ^ (h >> 13)) * 0xc2b2ae35) & 0xffffffff
	return h ^ (h >> 16)
