class_name PalitoChain
extends RefCounted
## Camada chain: capa e cabelo solto. Port 1:1 de packages/core/src/chain.ts.
## Contrato: docs/RENDERING_SPEC.md §6 (chain).

const FLOOR := 296.0


## Curva suave (Catmull-Rom em Bézier) que passa pelos pontos; não inclui o primeiro.
static func _smooth(p: Array[PackedFloat64Array]) -> String:
	var d := ""
	for i in p.size() - 1:
		var a := p[maxi(0, i - 1)]
		var b := p[i]
		var c := p[i + 1]
		var e := p[mini(p.size() - 1, i + 2)]
		d += " C%s %s %s %s %s %s" % [
			PalitoMath.fmt(b[0] + (c[0] - a[0]) / 6.0), PalitoMath.fmt(b[1] + (c[1] - a[1]) / 6.0),
			PalitoMath.fmt(c[0] - (e[0] - b[0]) / 6.0), PalitoMath.fmt(c[1] - (e[1] - b[1]) / 6.0),
			PalitoMath.fmt(c[0]), PalitoMath.fmt(c[1]),
		]
	return d


## Desenha a corrente. body (PalitoRenderer.body_shape) só quando ela é presa ao tronco: a capa
## acompanha o tronco e o comprimento até o chão. {} = presa à cabeça.
static func render(shape: Dictionary, sway: Array, flex: float, color: String, detail: String, body: Dictionary) -> String:
	var root := PalitoMath.pt(shape.root[0], shape.root[1])
	var length_scale := 1.0
	var width_scale := 1.0
	if not body.is_empty():
		var hip: float = body.hip[1]
		root = PalitoMath.pt(100.0 + (shape.root[0] - 100.0) * body.torso[0], hip + (shape.root[1] - 212.0) * body.torso[1])
		length_scale = (FLOOR - root[1]) / (FLOOR - shape.root[1])
		width_scale = body.torso[0]
	var n: int = shape.lengths.size()
	var angles := PackedFloat64Array()
	for i in n:
		angles.append(float(sway[i]) * flex)
	var joints: Array[PackedFloat64Array] = [root]
	for i in n:
		var a := angles[i] * PalitoMath.RAD
		var l: float = shape.lengths[i] * length_scale
		joints.append(PalitoMath.pt(joints[i][0] - sin(a) * l, joints[i][1] + cos(a) * l))
	var left: Array[PackedFloat64Array] = []
	var right: Array[PackedFloat64Array] = []
	for i in n + 1:
		var a := (angles[maxi(0, i - 1)] + angles[mini(n - 1, i)]) / 2.0 * PalitoMath.RAD
		var h: float = shape.widths[i] * width_scale / 2.0
		left.append(PalitoMath.pt(joints[i][0] - cos(a) * h, joints[i][1] - sin(a) * h))
		right.append(PalitoMath.pt(joints[i][0] + cos(a) * h, joints[i][1] + sin(a) * h))
	right.reverse()
	# barra arredondada
	var end := joints[n]
	var tip := angles[n - 1] * PalitoMath.RAD
	var sag: float = shape.widths[n] * width_scale * 0.2
	var d := "M%s %s%s Q%s %s %s %s%s Z" % [
		PalitoMath.fmt(left[0][0]), PalitoMath.fmt(left[0][1]), _smooth(left),
		PalitoMath.fmt(end[0] - sin(tip) * sag), PalitoMath.fmt(end[1] + cos(tip) * sag),
		PalitoMath.fmt(right[0][0]), PalitoMath.fmt(right[0][1]), _smooth(right),
	]
	# uma dobra no meio, que para antes da barra
	var fold := joints.slice(0, n)
	fold.append(PalitoMath.lerp_pt(joints[n - 1], end, 0.7))
	return PalitoMath.path(d, color) + '<path d="M%s %s%s" fill="none" stroke="%s" stroke-width="3" stroke-linecap="round"/>' % [
		PalitoMath.fmt(root[0]), PalitoMath.fmt(root[1]), _smooth(fold), detail,
	]
