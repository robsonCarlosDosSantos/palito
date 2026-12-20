class_name PalitoStageRenderer
extends RefCounted
## Gerador de cenários em camadas: port 1:1 de packages/core/src/stage.ts (docs/STAGES.md).
## Mudou um, mude o outro e os goldens (tests/golden/stages). Atenção: int / int trunca no GDScript;
## onde o TS divide, aqui se divide por float.

const STAGE_VERSION := 1
const STAGE_W := 1920
const STAGE_H := 720
const STAGE_GROUND := 600
const TWO32 := 4294967296

## Camadas, de trás para frente: id e fator de parallax (0 = parada na tela, 1 = anda com o mundo).
const LAYERS: Array[Dictionary] = [
	{"id": "sky", "scroll": 0.0},
	{"id": "clouds", "scroll": 0.1},
	{"id": "far", "scroll": 0.3},
	{"id": "mid", "scroll": 0.6},
	{"id": "near", "scroll": 0.85},
]


## Sorteio reproduzível: LCG de 32 bits, igual ao StageRng do TS.
class Rng:
	var s: int

	func _init(start: int) -> void:
		s = start % TWO32
		for i in 3:
			next()

	## Número em [0, 1).
	func next() -> float:
		s = (s * 1664525 + 1013904223) % TWO32
		return float(s) / float(TWO32)

	## Inteiro em [lo, hi].
	func int_in(lo: int, hi: int) -> int:
		return lo + int(floorf(next() * float(hi - lo + 1)))

	func pick(list: Array) -> Variant:
		return list[int_in(0, list.size() - 1)]


static func layer_rng(stage_seed: int, layer_index: int) -> Rng:
	return Rng.new((stage_seed + (layer_index + 1) * 1000003) % TWO32)


# Primitivas (mesmo texto do TS)

static func _rect(x: float, y: float, w: float, h: float, fill: String, rx: float = 0.0) -> String:
	var r := ' rx="%s"' % PalitoMath.fmt(rx) if rx > 0.0 else ""
	return '<rect x="%s" y="%s" width="%s" height="%s"%s fill="%s"/>' % [PalitoMath.fmt(x), PalitoMath.fmt(y), PalitoMath.fmt(w), PalitoMath.fmt(h), r, fill]


static func _box(x: float, y: float, w: float, h: float, fill: String, sw: float = PalitoMath.LW) -> String:
	return '<rect x="%s" y="%s" width="%s" height="%s" fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % [PalitoMath.fmt(x), PalitoMath.fmt(y), PalitoMath.fmt(w), PalitoMath.fmt(h), fill, PalitoMath.INK, PalitoMath.num(sw)]


static func _circle(cx: float, cy: float, r: float, fill: String, opacity: String = "") -> String:
	var o := ' opacity="%s"' % opacity if opacity != "" else ""
	return '<circle cx="%s" cy="%s" r="%s" fill="%s"%s/>' % [PalitoMath.fmt(cx), PalitoMath.fmt(cy), PalitoMath.fmt(r), fill, o]


## Círculos unidos com um contorno só por fora. circles: [[x, y, r], ...]
static func _blob(circles: Array, fill: String) -> String:
	var out := ""
	for c: Array in circles:
		out += _circle(c[0], c[1], c[2] + PalitoMath.LW, PalitoMath.INK)
	for c: Array in circles:
		out += _circle(c[0], c[1], c[2], fill)
	return out


## Desenha em x e, se passar da borda direita, de novo em x - STAGE_W.
static func _wrapped(x: float, w: float, draw: Callable) -> String:
	var out: String = draw.call(x)
	if x + w > STAGE_W:
		out += draw.call(x - STAGE_W)
	return out


# Camadas

static func _sky(t: Dictionary, time: String, rng: Rng) -> String:
	var sky: Array = t.sky
	var out := _rect(0, 0, STAGE_W, STAGE_H, sky[2]) + _rect(0, 0, STAGE_W, STAGE_H * 0.75, sky[1]) + _rect(0, 0, STAGE_W, STAGE_H * 0.45, sky[0])
	if time == "night":
		for i in 70:
			var sx := rng.next() * STAGE_W
			var sy := rng.next() * STAGE_H * 0.55
			out += _circle(sx, sy, rng.int_in(1, 2) + 0.5, "#f3f1e6")
	var x := 240 + rng.next() * (STAGE_W - 480)
	if time == "dusk":
		out += _circle(x, 430, 80, t.sun)
	elif time == "night":
		var y := 110 + rng.next() * 80
		out += _circle(x, y, 40, t.sun) + _circle(x + 18, y - 10, 36, sky[0])
	else:
		var y := 120 + rng.next() * 80
		out += _circle(x, y, 70, t.sun, ".25") + _circle(x, y, 50, t.sun)
	return out


static func _clouds(t: Dictionary, time: String, rng: Rng) -> String:
	var out := ""
	var n := 4 if time == "night" else 7
	var c: String = t.cloud
	for i in n:
		var x := rng.next() * STAGE_W
		var y := 70 + rng.next() * 220
		var s := 0.7 + rng.next() * 0.6
		out += _wrapped(x, 130 * s, func(cx: float) -> String:
			return _rect(cx, y, 130 * s, 32 * s, c, 16 * s) + _circle(cx + 34 * s, y + 4 * s, 28 * s, c) + _circle(cx + 72 * s, y - 6 * s, 38 * s, c) + _circle(cx + 104 * s, y + 8 * s, 24 * s, c))
	return out


static func _far(t: Dictionary, rng: Rng) -> String:
	var out := ""
	var x := 0
	var c: String = t.far
	while x < STAGE_W:
		var w := rng.int_in(70, 170)
		var h := rng.int_in(150, 340)
		var top := STAGE_GROUND - h
		var roof := rng.int_in(0, 3)
		out += _wrapped(x, w, func(bx: float) -> String:
			var s := _rect(bx, top, w, STAGE_H - top, c)
			if roof == 1:
				s += _rect(bx + w / 2.0 - 2, top - 44, 4, 44, c)
			elif roof == 2:
				s += _rect(bx + w * 0.2, top - 26, w * 0.6, 26, c)
			elif roof == 3:
				s += _rect(bx + w * 0.55, top - 18, w * 0.3, 18, c)
			return s)
		x += w - rng.int_in(0, 24)
	return out


static func _mid(t: Dictionary, rng: Rng) -> String:
	var out := ""
	var x := rng.int_in(0, 40)
	var palette: Array = t.mid
	var lit_chance: float = t.lit_chance
	var lit_color: String = t.lit
	var window: String = t.window
	while x < STAGE_W:
		var w := rng.int_in(150, 260)
		var floors := rng.int_in(3, 7)
		var h := floors * 56 + 30
		var top := STAGE_GROUND - h
		var color: String = rng.pick(palette)
		var cols := int(floorf((w - 24) / 38.0))
		var left := (w - (cols * 38 - 16)) / 2.0
		var lit: Array[bool] = []
		for i in (floors - 1) * cols:
			lit.append(rng.next() < lit_chance)
		var awning: String = rng.pick(palette) if rng.next() < 0.5 else ""
		var roof := rng.int_in(0, 2)
		out += _wrapped(x - 8, w + 16, func(ox: float) -> String:
			var bx := ox + 8
			var s := _box(bx, top, w, h + 8, color)
			s += _box(bx - 6, top - 10, w + 12, 14, PalitoMath.shade(color, -0.15))
			for f in floors - 1:
				for col in cols:
					s += _box(bx + left + col * 38, top + 24 + f * 56, 22, 28, lit_color if lit[f * cols + col] else window, 3)
			s += _box(bx + w / 2.0 - 16, STAGE_GROUND - 46, 32, 46, PalitoMath.shade(color, -0.3))
			if awning != "":
				s += _box(bx + 12, STAGE_GROUND - 66, w - 24, 12, awning)
			if roof == 1:
				s += _box(bx + w * 0.25, top - 54, 40, 34, PalitoMath.shade(color, -0.25))
				s += _box(bx + w * 0.25 + 6, top - 20, 6, 10, PalitoMath.INK, 2) + _box(bx + w * 0.25 + 28, top - 20, 6, 10, PalitoMath.INK, 2)
			elif roof == 2:
				s += _box(bx + w * 0.7, top - 62, 4, 52, PalitoMath.INK, 2) + _circle(bx + w * 0.7 + 2, top - 64, 5, "#e8443a")
			return s)
		x += w + rng.int_in(30, 90)
	return out


static func _near(t: Dictionary, rng: Rng) -> String:
	var ground: String = t.ground
	var tree: String = t.tree
	var lamp: String = t.lamp
	var line_color := PalitoMath.shade(ground, -0.12)
	var out := _rect(0, STAGE_GROUND, STAGE_W, STAGE_H - STAGE_GROUND, ground)
	var lx := 40
	while lx < STAGE_W:
		out += _rect(lx, STAGE_GROUND + 10, 3, STAGE_H - STAGE_GROUND - 10, line_color)
		lx += 80
	out += _rect(0, STAGE_GROUND, STAGE_W, 10, PalitoMath.shade(ground, -0.25))
	var glow: bool = float(t.lit_chance) > 0.0
	var g := STAGE_GROUND
	var x := rng.int_in(20, 120)
	while x < STAGE_W:
		var kind := rng.int_in(0, 3)
		var w: int
		if kind == 0:
			w = 90
			out += _wrapped(x, w, func(px: float) -> String:
				return _box(px + 37, g - 92, 16, 94, "#8a5a3b") + _blob([[px + 45, g - 128, 40], [px + 20, g - 100, 28], [px + 70, g - 100, 28]], tree))
		elif kind == 1:
			w = 60
			out += _wrapped(x, w, func(px: float) -> String:
				var s := _circle(px + 41, g - 150, 46, lamp, ".25") if glow else ""
				s += _box(px + 8, g - 172, 8, 174, "#3d4150")
				s += _box(px + 8, g - 172, 30, 8, "#3d4150")
				s += _box(px + 30, g - 166, 22, 12, lamp)
				return s)
		elif kind == 2:
			w = 90
			var bush := PalitoMath.shade(tree, -0.1)
			out += _wrapped(x, w, func(px: float) -> String:
				return _blob([[px + 22, g - 14, 22], [px + 46, g - 22, 26], [px + 70, g - 12, 20]], bush))
		else:
			w = 80
			out += _wrapped(x, w, func(px: float) -> String:
				return _box(px + 8, g - 26, 6, 28, "#3d4150") + _box(px + 66, g - 26, 6, 28, "#3d4150") + _box(px, g - 60, 80, 10, "#8a5a3b") + _box(px, g - 36, 80, 10, "#8a5a3b"))
		x += w + rng.int_in(60, 220)
	return out


## Problemas do stage em relação aos temas (vazio quando válido). Mesmas mensagens do TS.
static func stage_problems(stages: Dictionary, stage: Dictionary) -> PackedStringArray:
	var themes: Dictionary = stages.get("themes", {})
	var theme_id := str(stage.get("theme", ""))
	if not themes.has(theme_id):
		return PackedStringArray(['tema desconhecido: "%s"' % theme_id])
	var time := str(stage.get("time", ""))
	if not (themes[theme_id].times as Dictionary).has(time):
		return PackedStringArray(['hora "%s" não existe no tema "%s"' % [time, theme_id]])
	var sd: Variant = stage.get("seed")
	if not (sd is int or sd is float) or float(sd) != floorf(float(sd)) or float(sd) < 0 or float(sd) >= TWO32:
		return PackedStringArray(["semente inválida: %s" % str(sd)])
	return PackedStringArray()


## Conteúdo de uma camada (sem o <svg>). Erro e "" se o stage for inválido.
static func render_layer(stages: Dictionary, stage: Dictionary, layer: String) -> String:
	var problems := stage_problems(stages, stage)
	if not problems.is_empty():
		push_error("Palito: cenário inválido: %s" % "; ".join(problems))
		return ""
	var t: Dictionary = stages.themes[stage.theme].times[stage.time]
	var index := -1
	for i in LAYERS.size():
		if LAYERS[i].id == layer:
			index = i
	if index < 0:
		push_error('Palito: camada desconhecida: "%s"' % layer)
		return ""
	var rng := layer_rng(int(stage.seed), index)
	match layer:
		"sky":
			return _sky(t, stage.time, rng)
		"clouds":
			return _clouds(t, stage.time, rng)
		"far":
			return _far(t, rng)
		"mid":
			return _mid(t, rng)
		_:
			return _near(t, rng)


## Uma camada como SVG completo (STAGE_W × STAGE_H).
static func render_layer_svg(stages: Dictionary, stage: Dictionary, layer: String) -> String:
	return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d" width="%d" height="%d">%s</svg>' % [STAGE_W, STAGE_H, STAGE_W, STAGE_H, render_layer(stages, stage, layer)]
