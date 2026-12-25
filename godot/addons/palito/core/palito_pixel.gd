class_name PalitoPixel
extends RefCounted
## Pixel art: do desenho rasterizado (4×4 amostras por pixel) para pixels limpos. Contrato: docs/PIXEL_ART.md.
## Mesmo algoritmo de packages/core/src/pixel.ts: mudou um, mude o outro e os goldens no mesmo PR.
## Só usa Image e funções estáticas: pode rodar fora da thread principal.

## Versão da conversão. Suba quando a saída mudar (entra na chave de cache).
const PIXEL_VERSION := 1
## Amostras por lado de cada pixel final: o SVG é rasterizado 4 vezes maior que a arte.
const SAMPLES := 4
## Paletas reduzidas. A primeira cor é a do contorno; os 4 tons vão do escuro ao claro.
const PALETTES := {
	16: [
		"#1d1d22", "#ffffff", "#a0a6ae", "#3b4468", "#e8443a", "#ff8a3d", "#ffd23f", "#4cb86a",
		"#256b4d", "#3f6fa8", "#8fcbf0", "#6b5bd2", "#e85d9e", "#f0c8a0", "#c98e62", "#8a5a3b",
	],
	4: ["#16261c", "#3d6b4a", "#8fb56a", "#dcebb4"],
}
## Do pescoço (y 120) ao topo da cabeça (y 32), em unidades da prancheta.
const HEAD_REACH := 88.0
## Matriz de Bayer 4×4: a ordem em que os pontos da faixa de baixo do céu aparecem.
const BAYER: Array[int] = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
## #1d1d22 opaco como inteiro de 32 bits com sinal (bytes R, G, B, A na memória).
const INK_PX := 0xff221d1d - 0x100000000
## Quantos pixels lisos são pulados de uma vez.
const RUN := 16


## Paleta pedida, ou 0 (todas as cores) com um aviso se ela não existir.
static func valid_colors(colors: int) -> int:
	if colors == 0 or PALETTES.has(colors):
		return colors
	push_warning("Palito: pixel_colors deve ser 0, 16 ou 4 (veio %d): usando todas as cores" % colors)
	return 0


# ---------- tamanhos e pose ----------

## Altura da arte, em pixels, para o personagem ocupar target px de tela.
static func pixel_height(target: float, size: int) -> int:
	return maxi(1, floori(target / size + 0.5))


## Idem para cenários: múltiplo de 6, para a camada emendar e o chão cair num pixel inteiro.
static func stage_pixel_height(target: float, size: int) -> int:
	return maxi(6, ceili(target / (6.0 * size)) * 6)


## Encaixa a pose na grade: o corpo sobe e desce em pixels inteiros e a cabeça inclina em passos de
## 1 pixel no topo. Sem isso o rosto muda de desenho a cada quadro.
## bob: escala do sobe e desce do corpo (body_shape), que o renderizador aplica depois.
static func snap_pose(pose: Dictionary, height: float, bob: float = 1.0) -> Dictionary:
	var u := 356.0 / height
	var step := u / HEAD_REACH * 180.0 / PI
	var out := pose.duplicate()
	out.bob = PalitoMath.round_half_away(float(pose.bob) * bob / u) * u / bob
	out.tilt = PalitoMath.round_half_away(float(pose.tilt) / step) * step
	return out


# ---------- entrada ----------

## Rasteriza um SVG já convertido em pixel art. size: tamanho da arte; scale: px de arte por unidade.
## Devolve null se o SVG não puder ser lido.
static func rasterize(svg: String, scale: float, size: Vector2i, colors: int = 0, layer: String = "", sky: Array = []) -> Image:
	var img := Image.new()
	if img.load_svg_from_string(svg, scale * SAMPLES) != OK:
		return null
	if img.get_size() != size * SAMPLES:  # arredondamento do tamanho do SVG
		var fit := Image.create_empty(size.x * SAMPLES, size.y * SAMPLES, false, Image.FORMAT_RGBA8)
		fit.blit_rect(img, Rect2i(Vector2i.ZERO, img.get_size()), Vector2i.ZERO)
		img = fit
	return pixel_art(img, colors, layer, sky)


## Converte um raster RGBA8 com 4×4 amostras por pixel (largura e altura ÷ 4).
## colors: 0 = todas, 16 ou 4. layer e sky (as 3 faixas do céu): só nos cenários.
static func pixel_art(src: Image, colors: int = 0, layer: String = "", sky: Array = []) -> Image:
	@warning_ignore("integer_division")
	var w := src.get_width() / SAMPLES
	@warning_ignore("integer_division")
	var h := src.get_height() / SAMPLES
	var px := _reduce(src, w, h)
	if colors != 0:
		px = _recolor(px, colors, layer, sky)
	if layer == "sky":
		_dither_sky(px, w, h, sky.map(func(c: String) -> int: return _opaque(pixel_color(c, colors, layer, sky))))
	return Image.create_from_data(w, h, false, Image.FORMAT_RGBA8, px.to_byte_array())


# ---------- votação ----------

static func _reduce(src: Image, w: int, h: int) -> PackedInt32Array:
	# Bloco liso: a amostra (2, 2), a (0, 1) e a média são iguais. As três imagens saem de funções
	# nativas; só os blocos que não são lisos passam pela votação, que é lenta em GDScript.
	var center: Image = src.duplicate()
	center.resize(w, h, Image.INTERPOLATE_NEAREST)
	var side := Image.create_empty(w * SAMPLES, h * SAMPLES, false, Image.FORMAT_RGBA8)
	side.blit_rect(src, Rect2i(0, 0, w * SAMPLES - 2, h * SAMPLES - 1), Vector2i(2, 1))
	side.resize(w, h, Image.INTERPOLATE_NEAREST)
	var mean: Image = src.duplicate()
	mean.shrink_x2()
	mean.shrink_x2()
	var c := center.get_data().to_int32_array()
	var e := side.get_data().to_int32_array()
	var m := mean.get_data().to_int32_array()
	var s := src.get_data().to_int32_array()
	var out := c.duplicate()
	var stride := w * SAMPLES
	for i in range(0, w * h, RUN):
		var j := mini(i + RUN, w * h)
		var run := c.slice(i, j)
		if run == e.slice(i, j) and run == m.slice(i, j):
			continue
		for k in range(i, j):
			var v := c[k]
			if v != e[k] or v != m[k]:
				@warning_ignore("integer_division")
				out[k] = _vote(s, ((k / w) * stride + k % w) * SAMPLES, stride)
	return out


## Cor mais votada do bloco. Empate: a que vem primeiro na ordem crescente dos inteiros.
static func _vote(s: PackedInt32Array, o: int, stride: int) -> int:
	var block := s.slice(o, o + SAMPLES)
	block.append_array(s.slice(o + stride, o + stride + SAMPLES))
	block.append_array(s.slice(o + 2 * stride, o + 2 * stride + SAMPLES))
	block.append_array(s.slice(o + 3 * stride, o + 3 * stride + SAMPLES))
	block.sort()  # alfa >= 128 é o bit de sinal: as amostras sólidas vêm primeiro
	var solid := block.bsearch(0)
	# metade ou mais de amostras sólidas: só elas votam; senão, só as outras (vazio, sombra, brilho)
	var i := 0
	var end := solid
	if solid * 2 < SAMPLES * SAMPLES:
		i = solid
		end = SAMPLES * SAMPLES
	var best := 0
	var votes := 0
	while i < end:
		var v := block[i]
		var j := block.bsearch(v, false)
		var n := (j - i) * (3 if v == INK_PX else 2)  # o contorno vale 1,5 voto: linhas finas não somem
		if n > votes:
			votes = n
			best = v
			if n >= (end - j) * 3:
				break  # ninguém mais alcança
		i = j
	return best


# ---------- paletas ----------

static func _rgb(hex: String) -> PackedInt32Array:
	var n := hex.substr(1).hex_to_int()
	return PackedInt32Array([(n >> 16) & 255, (n >> 8) & 255, n & 255])


static func _opaque(hex: String) -> int:
	var c := _rgb(hex)
	return (0xff000000 | (c[2] << 16) | (c[1] << 8) | c[0]) - 0x100000000


## Luz da cor (0 a 255.000), só com inteiros.
static func _lightness(c: PackedInt32Array) -> int:
	return c[0] * 299 + c[1] * 587 + c[2] * 114


## Distância entre cores, só com inteiros: RGB ponderado ("redmean") mais a diferença de matiz.
static func _distance(a: PackedInt32Array, b: PackedInt32Array) -> int:
	var r := a[0] - b[0]
	var g := a[1] - b[1]
	var bl := a[2] - b[2]
	var sum := a[0] + b[0]
	var rg := r - g
	var gb := g - bl
	# sem o último termo, pele na sombra vira cinza
	return (1024 + sum) * r * r + 2048 * g * g + (1534 - sum) * bl * bl + 4096 * (rg * rg + gb * gb)


static func _nearest(c: PackedInt32Array, colors: int, avoid: Array) -> String:
	var best := ""
	var least := 0
	for p: String in PALETTES[colors]:
		if p in avoid:
			continue
		var d := absi(_lightness(c) - _lightness(_rgb(p))) if colors == 4 else _distance(c, _rgb(p))
		if best == "" or d < least:
			least = d
			best = p
	return best


## Cor da paleta reduzida para uma cor do desenho (#rrggbb). Cada camada deixa de usar as cores que a
## fariam sumir no que está atrás ou se confundir com o contorno.
static func pixel_color(hex: String, colors: int, layer: String = "", sky: Array = []) -> String:
	if colors == 0:
		return hex
	var p: Array = PALETTES[colors]
	var c := _rgb(hex)
	var no_gray: Array = [p[2]] if colors == 16 else []  # cinza no céu: o halo do sol viraria um anel
	match layer:
		"sky":
			return _nearest(c, colors, no_gray)
		"clouds":
			return _nearest(c, colors, [_nearest(_rgb(sky[0]), colors, no_gray)])
		"far":
			return _nearest(c, colors, [_nearest(_rgb(sky[0]), colors, no_gray), _nearest(_rgb(sky[1]), colors, no_gray)])
	# personagem e camadas com contorno: só o que é tão escuro quanto ele usa a cor dele
	if _lightness(c) <= _lightness(_rgb(PalitoMath.INK)):
		return p[0]
	return _nearest(c, colors, [p[0]])


static func _recolor(px: PackedInt32Array, colors: int, layer: String, sky: Array) -> PackedInt32Array:
	var memo := {}
	var runs := {}  # cor → RUN pixels já convertidos: as áreas lisas andam de 16 em 16
	var out := PackedInt32Array()
	for i in range(0, px.size(), RUN):
		var part := px.slice(i, i + RUN)
		var first := part[0]
		if part.count(first) == RUN:
			if not runs.has(first):
				var full := PackedInt32Array()
				full.resize(RUN)
				full.fill(_recolor_px(first, colors, layer, sky, memo))
				runs[first] = full
			out.append_array(runs[first])
			continue
		for k in part.size():
			part[k] = _recolor_px(part[k], colors, layer, sky, memo)
		out.append_array(part)
	return out


static func _recolor_px(v: int, colors: int, layer: String, sky: Array, memo: Dictionary) -> int:
	if v >= 0:
		return 0  # alfa < 128 (sombra, brilho): não há meio-termo numa paleta reduzida
	if not memo.has(v):
		var hex := "#%02x%02x%02x" % [v & 255, (v >> 8) & 255, (v >> 16) & 255]
		memo[v] = _opaque(pixel_color(hex, colors, layer, sky))
	return memo[v]


# ---------- céu ----------

## Troca as divisas entre as 3 faixas do céu (45% e 75% da altura) por uma transição pontilhada.
static func _dither_sky(px: PackedInt32Array, w: int, h: int, sky: Array) -> void:
	@warning_ignore("integer_division")
	var limits: Array[int] = [(h * 9 + 10) / 20, (h * 3 + 2) / 4]
	@warning_ignore("integer_division")
	var r := maxi(1, (h + 10) / 20)
	for i in limits.size():
		var y0 := limits[i]
		var a: int = sky[i]
		var b: int = sky[i + 1]
		if a == b:
			continue
		for y in range(maxi(0, y0 - r), mini(h, y0 + r)):
			for x in w:
				var v := px[y * w + x]
				if v != a and v != b:
					continue  # sol, lua e estrelas ficam como estão
				var level := 2 * BAYER[(y % 4) * 4 + x % 4] + 1
				px[y * w + x] = b if 16 * (y - y0 + r) > level * r else a
