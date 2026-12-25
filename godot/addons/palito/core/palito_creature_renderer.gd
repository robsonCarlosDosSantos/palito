class_name PalitoCreatureRenderer
extends PalitoDraw
## Gerador de criaturas com animação: port 1:1 de packages/core/src/creature.ts (docs/CREATURES.md).
## Mudou um, mude o outro e os goldens (tests/golden/creatures). Atenção: int / int trunca no GDScript;
## por isso as medidas são float e as divisões usam 2.0, 15.0…

const CREATURE_VERSION := 1
## Tipos, na ordem de CREATURE_KINDS do TS: a posição entra no sorteio. board: prancheta [x, y, w, h];
## idle e walk: duração do ciclo, em segundos.
const KINDS: Array[Dictionary] = [
	{"id": "slime", "board": [-128.0, -224.0, 256.0, 248.0], "idle": 1.4, "walk": 0.9},
	{"id": "flyer", "board": [-160.0, -280.0, 320.0, 304.0], "idle": 0.6, "walk": 0.45},
	{"id": "crawler", "board": [-160.0, -256.0, 320.0, 280.0], "idle": 1.6, "walk": 0.6},
	{"id": "beast", "board": [-192.0, -232.0, 384.0, 256.0], "idle": 1.8, "walk": 0.7},
	{"id": "monster", "board": [-172.0, -272.0, 344.0, 296.0], "idle": 1.6, "walk": 0.8},
	{"id": "bot", "board": [-184.0, -240.0, 368.0, 264.0], "idle": 1.4, "walk": 0.6},
]
## Animações, na ordem da folha. seconds 0 = depende do tipo.
const ACTS: Array[Dictionary] = [
	{"id": "idle", "frames": 10, "loop": true, "seconds": 0.0},
	{"id": "walk", "frames": 12, "loop": true, "seconds": 0.0},
	{"id": "attack", "frames": 8, "loop": false, "seconds": 0.5},
	{"id": "hurt", "frames": 4, "loop": false, "seconds": 0.25},
	{"id": "defeat", "frames": 8, "loop": false, "seconds": 0.6},
]
const COLUMNS := 7

const VIVID: Array = ["#e8443a", "#ff8a3d", "#ffd23f", "#4cb86a", "#2f8f9d", "#3f6fa8", "#6b5bd2", "#e85d9e", "#8bc34a", "#9aa0a6"]
const FUR: Array = ["#8a5a3b", "#d9a27a", "#6b4430", "#e7e3da", "#9aa0a6", "#ff9f4a", "#4a4e5a", "#c98a5a"]
const METAL: Array = ["#b9c4d0", "#9aa0a6", "#ffd23f", "#e8443a", "#4f7fb5", "#4cb86a", "#e7e3da"]
const BONE := "#f4efe0"
## Derrota do quadrúpede: dá um pulinho e desaba de barriga (1 = no chão).
const FLOP: Array = [[0.0, 0.0], [0.25, -0.25], [0.7, 1.0], [0.85, 0.9], [1.0, 1.0]]


# ---------- entrada ----------

static func kind_index(kind: String) -> int:
	return KINDS.find_custom(func(k: Dictionary) -> bool: return k.id == kind)


## Problemas do creature.json (vazio quando válido).
static func creature_problems(c: Dictionary) -> PackedStringArray:
	var out := PackedStringArray()
	if kind_index(str(c.get("kind", ""))) < 0:
		out.append('criatura desconhecida: "%s"' % c.get("kind", ""))
		return out
	var n: Variant = c.get("seed")
	if not (n is int or n is float) or float(n) != floorf(float(n)) or n < 0 or n >= TWO32:
		out.append("semente inválida: %s" % n)
	return out


## Sorteio de uma criatura: depende do tipo (posição em KINDS) e da semente.
static func creature_rng(index: int, creature_seed: int) -> PalitoStageRenderer.Rng:
	return PalitoStageRenderer.Rng.new(_mix((creature_seed + (index + 101) * 1000003) % TWO32))


## Duração de uma animação, em segundos.
static func act_seconds(kind: Dictionary, act: Dictionary) -> float:
	if act.seconds > 0.0:
		return act.seconds
	return kind.walk if act.id == "walk" else kind.idle


## Instante (0 a 1) de um quadro: o ciclo não repete o primeiro; as outras vão até o fim.
static func act_time(act: Dictionary, frame: int) -> float:
	return float(frame) / act.frames if act.loop else float(frame) / (act.frames - 1)


## Desenha uma criatura num instante (p, de 0 a 1) de uma animação: {svg, body: [x, y, w, h]}, na escala do
## personagem, com x = 0 no meio e y = 0 no chão. Vazio se a criatura for inválida.
static func draw_creature(c: Dictionary, act: String = "idle", p: float = 0.0) -> Dictionary:
	var problems := creature_problems(c)
	if not ACTS.any(func(a: Dictionary) -> bool: return a.id == act):
		problems.append('animação desconhecida: "%s"' % act)
	if not problems.is_empty():
		push_error("Palito: %s" % "; ".join(problems))
		return {}
	return _draw(str(c.kind), creature_rng(kind_index(str(c.kind)), int(c.seed)), act, p)


## Folha com todas as animações na escala pedida (pixels por unidade): {svg, size: Vector2i, cell: Vector2i,
## origin: Vector2i, acts: [{id, first, frames, loop, seconds}]}. Cada quadro tem tamanho inteiro e o ponto do
## chão (origin, dentro do quadro) cai num pixel inteiro.
static func render_sheet(c: Dictionary, scale: float = 1.0) -> Dictionary:
	var problems := creature_problems(c)
	if not problems.is_empty():
		push_error("Palito: %s" % "; ".join(problems))
		return {}
	var kind := KINDS[kind_index(str(c.kind))]
	var b: Array = kind.board
	var left := ceili(-b[0] * scale)
	var up := ceili(-b[1] * scale)
	var w := left + ceili((b[0] + b[2]) * scale)
	var h := up + ceili((b[1] + b[3]) * scale)
	var acts: Array[Dictionary] = []
	var s := PackedStringArray()
	var n := 0
	for act in ACTS:
		acts.append({"id": act.id, "first": n, "frames": act.frames, "loop": act.loop, "seconds": act_seconds(kind, act)})
		for i: int in act.frames:
			var x := ((n % COLUMNS) * w + left) / scale
			var y := (floorf(float(n) / COLUMNS) * h + up) / scale
			s.append(_group(_p("translate(%s %s)", [x, y]), draw_creature(c, act.id, act_time(act, i)).svg))
			n += 1
	var size := Vector2i(COLUMNS * w, ceili(float(n) / COLUMNS) * h)
	var box := [PalitoMath.fmt(size.x / scale), PalitoMath.fmt(size.y / scale)]
	var svg := '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s" width="%s" height="%s">%s</svg>' % [
		box[0], box[1], box[0], box[1], "".join(s)]
	return {"svg": svg, "size": size, "cell": Vector2i(w, h), "origin": Vector2i(left, up), "acts": acts}


static func _draw(kind: String, rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	match kind:
		"slime":
			return _slime(rng, act, p)
		"flyer":
			return _flyer(rng, act, p)
		"crawler":
			return _crawler(rng, act, p)
		"beast":
			return _beast(rng, act, p)
		"monster":
			return _monster(rng, act, p)
	return _bot(rng, act, p)


# ---------- movimento, peças comuns e criaturas ----------

## Valor em p numa lista de [instante, valor], em linha reta entre os pontos.
static func _track(p: float, keys: Array) -> float:
	for i in range(1, keys.size()):
		var a: Array = keys[i - 1]
		var b: Array = keys[i]
		if p <= b[0]:
			return a[1] + ((b[1] - a[1]) * (p - a[0])) / float(b[0] - a[0])
	return keys[-1][1]


## half e top: alcance do corpo; low: altura em que ele começa (0 = no chão).
static func _made(svg: String, half: float, top: float, low: float) -> Dictionary:
	return {"svg": svg, "body": [-half, -top, 2.0 * half, top - low]}


## Balanço de um ciclo; parado nas animações que não repetem.
static func _swing(act: String, p: float) -> float:
	return sin(p * TAU) if act == "idle" or act == "walk" else 0


## Quanto a criatura vai para a frente (ataque) ou para trás (dano).
static func _push(act: String, p: float) -> float:
	if act == "attack":
		return _track(p, [[0, 0], [0.3, -14], [0.55, 34], [0.7, 34], [1, 0]])
	if act == "hurt":
		return _track(p, [[0, -10], [0.34, -16], [1, 0]])
	return 0


## Passo: metade do ciclo no chão indo para trás, metade no ar indo para a frente.
static func _step_x(p: float, stride: float) -> float:
	var u: float = p - floorf(p)
	return (stride * (1 - 4 * u)) / 2.0 if u < 0.5 else (stride * (4 * u - 3)) / 2.0


static func _step_y(p: float, lift: float) -> float:
	var u: float = p - floorf(p)
	return 0 if u < 0.5 else -lift * sin(TAU * (u - 0.5))


static func _group(transform: String, s: String) -> String:
	return '<g transform="%s">%s</g>' % [transform, s]


## Corpo inteiro: avança no ataque e recua no dano, inclinando `lean` graus por unidade, e, na derrota,
## pula e gira `turn` graus em volta de (0, -cy) até descer `rest` e ficar deitado no chão.
static func _acted(s: String, act: String, p: float, lean: float, turn: float, cy: float, rest: float) -> String:
	if act == "attack" or act == "hurt":
		var d: float = _push(act, p)
		return _group(_p("translate(%s 0) rotate(%s)", [d, d * lean]), s)
	if act != "defeat":
		return s
	var u: float = minf(1, p / 0.8)
	return _group(_p("translate(0 %s) rotate(%s 0 %s)", [rest * u - (84 if turn > 90 else 46) * sin(PI * u), turn * u, -cy]), s)


static func _shadow(x: float, rx: float) -> String:
	return _ell(x, 4, rx, 6, "#000", 0, ".12")


## Cara conforme a animação: 0 normal, 1 bravo, 2 atordoado (olhos em X).
static func _mood(act: String, brow: float) -> float:
	if act == "attack":
		return 1
	return 2 if act == "hurt" or act == "defeat" else brow


## Olho branco com pupila para a frente; lid é a cor da pálpebra de bravo.
static func _eye(x: float, y: float, r: float, look: float, lid: String) -> String:
	var s: String = _circ(x, y, r, "#ffffff")
	if look == 2:
		var q: float = r * 0.42
		return s + _stroke(_p("M%s %s L%s %s M%s %s L%s %s", [x - q, y - q, x + q, y + q, x + q, y - q, x - q, y + q]), INK, 3.5)
	s += _circ(x + r * 0.3, y + r * 0.05, maxf(2.4, r * 0.42), INK, 0)
	if look == 1:
		s += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [x - r * 0.81, y - r * 0.58, x - r * 0.39, y - r * 1.17, x + r * 0.3, y - r * 0.96, x + r * 0.99, y - r * 0.74, x + r, y - r * 0.02]), lid)
	return s


## Boca: 0 sorriso, 1 e 2 aberta com dentes. most: altura máxima.
static func _mouth(x: float, y: float, w: float, type: float, most: float) -> String:
	if type == 0:
		return _stroke(_p("M%s %s Q%s %s %s %s", [x - w / 2.0, y, x, y + w * 0.35, x + w / 2.0, y]), INK, 3.5)
	var h: float = minf(most, w * (0.42 if type == 1 else 0.6))
	var s: String = _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Z", [x - w / 2.0, y, x, y + 5, x + w / 2.0, y, x + w * 0.42, y + h, x, y + h, x - w * 0.42, y + h, x - w / 2.0, y]), "#7a1f2b")
	var n: float = maxf(2, floorf(w / 15.0 + 0.5))
	for i in int(n):
		var a: float = x - w / 2.0 + (w / n) * (i + 0.25)
		var b: float = a + (w / n) * 0.55
		var c: float = (a + b) / 2.0
		var v: float = (c - x) / (w / 2.0)
		var top: float = y + 2.6 * (1 - v * v)
		s += _shape(_p("M%s %s L%s %s L%s %s Z", [a, top, c, top + minf(8, h * 0.6), b, top]), "#ffffff", 2)
	return s


## Perna de dois segmentos iguais do quadril ao pé; bend: 1 = joelho para a frente, -1 = para trás.
static func _leg(x: float, y: float, fx: float, fy: float, bend: float, c: String, w: float) -> String:
	var kx: float = (x + fx) / 2.0 + (fy - y) * 0.176 * bend
	var ky: float = (y + fy) / 2.0 - (fx - x) * 0.176 * bend
	return _cord(_p("M%s %s L%s %s L%s %s", [x, y, kx, ky, fx, fy]), c, w)


static func _slime(rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	var c: String = rng.pick(VIVID)
	var w0: float = rng.int_in(46, 72)
	var h0: float = rng.int_in(66, 112)
	var eyes: float = rng.int_in(0, 3)
	var grin: float = rng.int_in(0, 2)
	var top: float = rng.int_in(0, 4)
	var spots: float = rng.int_in(0, 3)
	var er: float = rng.int_in(9, 13)
	var brow: float = rng.int_in(0, 1)
	var sx: float = 1.0
	var sy: float = 1.0
	var up: float = 0.0
	if act == "idle":
		sy = 1 + 0.05 * sin(p * TAU)
		sx = 1 - 0.04 * sin(p * TAU)
	elif act == "walk":
		if p > 0.22 and p < 0.78:
			var air: float = ((p - 0.22) / 0.56) * PI
			up = sin(air) * 46
			sy = 1 + 0.16 * absf(cos(air))
			sx = 1 - 0.12 * absf(cos(air))
		else:
			var down: float = sin((minf(p, 1 - p) / 0.22) * PI)
			sy = 1 - 0.22 * down
			sx = 1 + 0.18 * down
	elif act == "attack":
		sy = _track(p, [[0, 1], [0.3, 0.72], [0.55, 1.2], [0.7, 1.1], [1, 1]])
		sx = _track(p, [[0, 1], [0.3, 1.16], [0.55, 0.92], [0.7, 0.96], [1, 1]])
		up = _track(p, [[0, 0], [0.3, 0], [0.55, 24], [0.8, 0], [1, 0]])
	elif act == "hurt":
		sy = _track(p, [[0, 0.74], [0.34, 0.84], [1, 1]])
		sx = _track(p, [[0, 1.18], [0.34, 1.1], [1, 1]])
	else:
		sy = _track(p, [[0, 0.8], [0.25, 1.15], [0.8, 0.22], [1, 0.22]])
		sx = _track(p, [[0, 1.1], [0.25, 0.9], [0.8, 1.42], [1, 1.42]])
	var w: float = w0 * sx
	var h: float = h0 * sy
	var look: float = _mood(act, brow)
	var s: String = ""
	if top == 1:
		s += _shape(_p("M%s %s L%s %s L%s %s Z", [-w * 0.42, -h * 0.86, -w * 0.62, -h * 1.24, -w * 0.12, -h * 0.98]), BONE)
		s += _shape(_p("M%s %s L%s %s L%s %s Z", [w * 0.14, -h * 0.98, w * 0.5, -h * 1.28, w * 0.46, -h * 0.86]), BONE)
	elif top == 2:
		s += _stroke(_p("M0 %s Q-6 %s 6 %s", [-h * 0.98, -h * 1.2, -h * 1.3]), INK, 6)
		s += _shape(_p("M6 %s Q26 %s 44 %s Q24 %s 6 %s Z", [-h * 1.28, -h * 1.5, -h * 1.28, -h * 1.12, -h * 1.28]), "#4cb86a")
	elif top == 3:
		for u: float in [-0.3, 0.2]:
			s += _stroke(_p("M%s %s L%s %s", [w * u, -h * 0.94, w * u * 1.8, -h * 1.24]), INK, 6)
			s += _circ(w * u * 1.8, -h * 1.26, 7, PalitoMath.shade(c, 0.35))
	s += _shape(_p("M%s -6 C%s %s %s %s 0 %s C%s %s %s %s %s -6 Q%s 2 %s 0 Q%s -7 %s 0 Q%s 5 0 0 Q%s -6 %s 0 Q%s 5 %s 0 Q%s 1 %s -6 Z", [-w, -w * 1.02, -h * 0.62, -w * 0.62, -h, -h, w * 0.62, -h, w * 1.02, -h * 0.62, w, w * 0.96, w * 0.8, w * 0.6, w * 0.4, w * 0.2, -w * 0.2, -w * 0.4, -w * 0.6, -w * 0.8, -w * 0.97, -w]), c)
	s += _group(_p("rotate(28 %s %s)", [-w * 0.5, -h * 0.68]), _ell(-w * 0.5, -h * 0.68, w * 0.11, h * 0.13, PalitoMath.shade(c, 0.5), 0))
	for i in int(spots):
		s += _circ(-w * (0.62 - i * 0.24), -h * (0.2 + ((i * 7) % 3) * 0.1), 4 + ((i * 5) % 4), PalitoMath.shade(c, -0.16), 0)
	var x: float = w * 0.3
	var y: float = -h * 0.58
	if eyes == 0:
		s += _eye(x, y, er * 1.5, look, c)
	elif eyes < 3:
		s += _eye(x - er * 1.15, y, er, look, c) + _eye(x + er * 1.25, y, er * 0.92, look, c)
	else:
		s += _eye(x - er * 1.3, y + 3, er * 0.8, look, c) + _eye(x + er * 1.3, y + 3, er * 0.8, look, c) + _eye(x, y - er * 1.3, er * 0.95, look, c)
	s += _mouth(x, -h * 0.3, w * 0.62, 2 if act == "attack" else grin, h * 0.3 - 7)
	return _made(_shadow(_push(act, p), w * (0.95 - up / 180.0)) + _group(_p("translate(%s %s)", [_push(act, p), -up]), s), w0, h0, 0)


static func _wing(type: float, w: float, c: String) -> String:
	if type == 0:
		return _shape(_p("M0 0 C%s %s %s %s %s %s Q%s %s %s %s Q%s %s %s %s Q%s %s %s %s Z", [-w * 0.2, -w * 0.62, -w * 0.62, -w * 0.8, -w, -w * 0.62, -w * 0.86, -w * 0.3, -w * 0.9, -w * 0.06, -w * 0.66, -w * 0.24, -w * 0.52, w * 0.08, -w * 0.32, -w * 0.12, -w * 0.12, w * 0.2]), c)
	if type == 1:
		return _shape(_p("M0 0 C%s %s %s %s %s %s C%s %s %s %s 0 0 Z", [-w * 0.1, -w * 0.7, -w * 0.7, -w * 0.95, -w * 0.74, -w * 0.5, -w * 0.76, -w * 0.2, -w * 0.3, w * 0.02]), c)
	return _shape(_p("M4 0 C%s %s %s %s %s %s L%s %s L%s %s L%s %s L%s %s L%s %s Q%s %s 6 %s Z", [-w * 0.1, -w * 0.5, -w * 0.5, -w * 0.74, -w * 0.96, -w * 0.66, -w * 0.76, -w * 0.46, -w * 0.86, -w * 0.38, -w * 0.6, -w * 0.24, -w * 0.68, -w * 0.12, -w * 0.34, w * 0.02, -w * 0.16, w * 0.18, w * 0.1]), c)


static func _flyer(rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	var type: float = rng.int_in(0, 2)
	var c: String = rng.pick(["#6b5bd2", "#4a4e5a", "#8a5a3b", "#e8443a", "#2f8f9d"] if type == 0 else ["#ffd23f", "#ff8a3d", "#8bc34a", "#e8443a"] if type == 1 else VIVID)
	var r: float = rng.int_in(28, 38)
	var w: float = rng.int_in(66, 92)
	var ears: float = rng.int_in(0, 1)
	var er: float = rng.int_in(8, 11)
	var grin: float = rng.int_in(0, 1)
	var brow: float = rng.int_in(0, 1)
	var look: float = _mood(act, brow)
	var flap: float = sin(p * TAU * (2 if act == "attack" else 1))
	var x: float = _push(act, p)
	var y: float = -148 + _swing(act, p) * (9 if act == "walk" else 6)
	var tilt: float = 8.0 if act == "walk" else 0.0
	if act == "attack":
		y += maxf(0, x)
		tilt = x * 0.6
	elif act == "hurt":
		tilt = x
	elif act == "defeat":
		# de cabeça para baixo, apoiado nas orelhas ou antenas
		var low: float = r * (1.45 if type == 1 else 1.6 if ears == 1 else 1) + 3
		y = _track(p, [[0, -148], [0.15, -170], [0.8, -low], [0.9, -low - 12], [1, -low]])
		tilt = -180 * minf(1, p / 0.55)
	var angle: float = -80 if act == "defeat" else flap * 30 if type == 1 else flap * 42 - 14
	var near: String = "#e6f4fb" if type == 1 else PalitoMath.shade(c, -0.08)
	var s: String = _group(_p("translate(8 %s) rotate(%s)", [-r * 0.55, angle + 14]), _wing(type, w, PalitoMath.dk("#cfe7f5" if type == 1 else c)))
	if type == 0:
		if ears == 1:
			s += _shape(_p("M%s %s L%s %s L%s %s Z", [-r * 0.5, -r * 0.72, -r * 0.44, -r * 1.62, r * 0.16, -r * 0.92]), c)
			s += _shape(_p("M%s %s L%s %s L%s %s Z", [r * 0.18, -r * 0.94, r * 0.66, -r * 1.56, r * 0.74, -r * 0.62]), c)
		s += _circ(0, 0, r, c) + _ell(r * 0.2, r * 0.5, r * 0.52, r * 0.34, PalitoMath.shade(c, 0.3), 0)
	elif type == 1:
		s += _shape(_p("M%s 2 L%s 8 L%s 12 Z", [-r * 1.15, -r * 1.75, -r * 1.1]), INK) + _ell(-4, 0, r * 1.22, r * 0.95, c)
		s += _stroke(_p("M%s %s Q%s 0 %s %s M%s %s Q%s 0 %s %s", [-r * 0.34, -r * 0.8, -r * 0.1, -r * 0.34, r * 0.82, -r * 0.86, -r * 0.6, -r * 0.66, -r * 0.86, r * 0.62]), INK, 8)
		s += _stroke(_p("M%s %s Q%s %s %s %s", [r * 0.5, -r * 0.76, r * 0.7, -r * 1.4, r * 1.1, -r * 1.42]), INK, 4) + _circ(r * 1.12, -r * 1.42, 4, INK, 0)
	else:
		s += _shape(_p("M%s -4 L%s -12 L%s 2 L%s 14 L%s 12 Z", [-r * 0.8, -r * 1.9, -r * 1.6, -r * 1.85, -r * 0.7]), PalitoMath.dk(c))
		if ears == 1:
			s += _stroke(_p("M%s %s Q%s %s %s %s M%s %s Q%s %s %s %s", [r * 0.1, -r, r * 0.1, -r * 1.5, r * 0.5, -r * 1.56, r * 0.3, -r * 0.9, r * 0.4, -r * 1.3, r * 0.8, -r * 1.3]), INK, 5)
		s += _circ(0, 0, r, c) + _ell(r * 0.2, r * 0.5, r * 0.52, r * 0.34, PalitoMath.shade(c, 0.3), 0)
		s += _shape(_p("M%s -2 L%s 6 L%s 14 Z", [r * 0.72, r * 1.62, r * 0.68]), "#ffb02e")
	if type == 2:
		s += _eye(r * 0.36, -r * 0.3, er * 1.05, look, c)
	else:
		s += _eye(r * 0.14, -r * 0.2, er, look, c) + _eye(r * 0.14 + er * 2.15, -r * 0.2, er * 0.86, look, c)
		if type == 1:
			s += _mouth(r * 0.5, r * 0.36, r * 0.55, 1 if act == "attack" else grin, r * 0.4)
		else:
			s += _stroke(_p("M%s %s Q%s %s %s %s", [r * 0.1, r * 0.34, r * 0.44, r * 0.56, r * 0.78, r * 0.34]), INK, 3.5)
			s += _shape(_p("M%s %s L%s %s L%s %s Z", [r * 0.24, r * 0.42, r * 0.33, r * 0.72, r * 0.42, r * 0.47]), "#ffffff", 2)
			s += _shape(_p("M%s %s L%s %s L%s %s Z", [r * 0.52, r * 0.46, r * 0.6, r * 0.72, r * 0.68, r * 0.41]), "#ffffff", 2)
	s += _group(_p("translate(-6 %s) rotate(%s)", [-r * 0.3, angle]), _wing(type, w, near))
	return _made(_group(_p("translate(%s %s) rotate(%s)", [x, y, tilt]), s), r, 148 + r, 148 - r)


static func _crawler_legs(act: String, p: float, pairs: float, y: float, far: bool, c: String, w: float) -> String:
	var s: String = ""
	for i in int(pairs):
		var u: float = i / (pairs - 1) - 0.5
		var q: float = p + (i % 2) * 0.5 + (0.5 if far else 0) + i * 0.06
		var hip: float = 6 + u * 40
		var lift: float = _step_y(q, 15) if act == "walk" else 0
		var foot: float = 6 + u * 170 + (10 if far else 0) + (_step_x(q, 30) if act == "walk" else 0)
		var kx: float = (hip + foot) / 2.0 + u * 26
		s += _cord(_p("M%s %s L%s %s L%s %s", [hip, y + 4, kx, y - 26 - absf(u) * 6 + lift * 0.4, foot, lift - 5]), PalitoMath.dk(c) if far else c, w)
	return s


static func _crawler(rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	var type: float = rng.int_in(0, 2)
	var c: String = rng.pick(["#4a4e5a", "#8a5a3b", "#6b5bd2", "#e8443a", "#2f8f9d"] if type == 0 else VIVID)
	var more: float = rng.int_in(3, 4)
	var a: float = rng.int_in(30, 42)
	var hr: float = rng.int_in(18, 24)
	var tall: float = rng.int_in(38, 58)
	var pat: float = rng.int_in(0, 2)
	var brow: float = rng.int_in(0, 1)
	var look: float = _mood(act, brow)
	var pairs: float = 4 if type == 0 else more
	var y: float = 2.5 * _swing(act, p * 2 if act == "walk" else p) - tall
	var w: float = 6.0 if type == 1 else 5.0
	var s: String = _crawler_legs(act, p, pairs, y, true, c, w)
	if type == 0:
		s += _ell(-a * 0.72, y - a * 0.42, a, a * 0.86, c)
		if pat == 1:
			s += _shape(_p("M%s %s H%s L%s %s H%s Z", [-a * 0.72 - 9, y - a * 0.86, 9 - a * 0.72, -a * 0.72 - 9, y - a * 0.12, 9 - a * 0.72]), PalitoMath.shade(c, 0.45), 0)
		if pat == 2:
			s += _stroke(_p("M%s %s Q%s %s %s %s M%s %s Q%s %s %s %s", [-a * 1.2, y - a * 0.94, -a * 1.02, y - a * 0.4, -a * 1.22, y + a * 0.1, -a * 0.72, y - a * 1.1, -a * 0.5, y - a * 0.4, -a * 0.72, y + a * 0.28]), PalitoMath.shade(c, 0.35), 6)
		s += _crawler_legs(act, p, pairs, y, false, c, w) + _circ(26, y + 2, hr + 3, c)
		s += _eye(18, y - 3, 7, look, c) + _eye(35, y - 3, 7, look, c)
		s += _circ(17, y - 15, 3, "#ffffff", 2) + _circ(29, y - 16, 3, "#ffffff", 2)
		s += _shape(_p("M17 %s L20 %s L25 %s Z", [y + 11, y + 22, y + 11]), "#ffffff", 2.5) + _shape(_p("M30 %s L34 %s L38 %s Z", [y + 11, y + 22, y + 9]), "#ffffff", 2.5)
	elif type == 1:
		s += _crawler_legs(act, p, pairs, y, false, c, w)
		var snap: float = _push(act, p) * 0.6 if act == "attack" else _swing(act, p) * 5
		for m: float in [-1, 1]:
			var x: float = 6 + m * (a + 26)
			var v: float = y - 30 - m * snap
			s += _cord(_p("M%s %s L%s %s L%s %s", [6 + m * a * 0.8, y - 2, x + m * 4, y - 10, x, v + 6]), c, 7)
			s += _shape(_p("M%s %s C%s %s %s %s %s %s L%s %s L%s %s C%s %s %s %s %s %s Z", [x + m * 10, v + 8, x + m * 24, v - 14, x + m * 8, v - 32, x - m * 4, v - 30, x + m * 2, v - 12, x - m * 12, v - 24, x - m * 24, v - 8, x - m * 14, v + 10, x + m * 10, v + 8]), c)
		s += _stroke(_p("M0 %s V%s M22 %s V%s", [y - 14, y - 38, y - 14, y - 38]), INK, 6)
		s += _eye(0, y - 42, 9, look, c) + _eye(22, y - 42, 8.4, look, c) + _ell(6, y, a + 14, a * 0.62, c)
		s += _stroke(_p("M4 %s Q14 %s 24 %s", [y + 5, y + 12, y + 4]), INK, 3.5)
		if pat > 0:
			for x: float in [-24, -13, -2]:
				s += _circ(x, y - 8, 3.6, PalitoMath.shade(c, -0.2), 0)
	else:
		s += _crawler_legs(act, p, pairs, y, false, c, w)
		s += _circ(a + 8, y - 2, hr, PalitoMath.dk(c)) + _shape(_p("M%s %s C%s %s %s %s %s %s Z", [-a - 8, y + 14, -a - 12, y - a * 1.35, a + 6, y - a * 1.35, a + 8, y + 14]), c)
		s += _stroke(_p("M-2 %s Q4 %s 0 %s", [y - a * 0.95, y - 10, y + 12]), INK, 3.5)
		if pat > 0:
			for it: Array in [[-0.6, -0.16, 6], [-0.28, -0.6, 5], [0.36, -0.52, 5], [0.5, -0.02, 6]]:
				var x: float = it[0]
				var v: float = it[1]
				var q: float = it[2]
				s += _circ(a * x, y + a * v, q, INK if pat == 1 else PalitoMath.shade(c, 0.4), 0)
		s += _stroke(_p("M%s %s Q%s %s %s %s", [a + 14, y - hr, a + 20, y - hr - 20, a + 36, y - hr - 18]), INK, 4)
		s += _eye(a + 14, y - 5, 8.5, look, PalitoMath.dk(c)) + _stroke(_p("M%s %s Q%s %s %s %s", [a + 12, y + 9, a + 18, y + 13, a + 24, y + 8]), INK, 3.5)
	var top: float = tall + a * 1.3 if type == 0 else tall + 52 if type == 1 else tall + a
	return _made(_shadow(_push(act, p), 74) + _acted(s, act, p, 0.08, 180, top / 2.0, 0), a + 24, top, 0)


static func _beast_leg(act: String, p: float, x: float, y: float, long: float, back: bool, c: String, w: float) -> String:
	var flop: float = _track(p, FLOP) * long * 0.8 if act == "defeat" else 0
	var fx: float = x + (_step_x(p, long * 0.72) if act == "walk" else 0) + (-3 - flop if back else 2 + flop)
	var fy: float = (_step_y(p, long * 0.22) if act == "walk" else 0) - w * 0.45 - 2
	return _leg(x, y, fx, fy, -1 if back else 1, c, w) + _ell(fx + 4, fy + w * 0.05, w * 0.82, w * 0.5, PalitoMath.shade(c, -0.12))


static func _beast(rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	var furry: float = rng.int_in(0, 3)
	var c: String = rng.pick(FUR if furry > 0 else VIVID)
	var wide: float = rng.int_in(76, 116)
	var t: float = rng.int_in(38, 56)
	var long: float = rng.int_in(44, 78)
	var ear: float = rng.int_in(0, 3)
	var tail: float = rng.int_in(0, 3)
	var pat: float = rng.int_in(0, 3)
	var r: float = rng.int_in(23, 30)
	var snout: float = rng.int_in(12, 26)
	var neck: float = rng.int_in(14, 44)
	var horn: float = rng.int_in(0, 5)
	var mane: bool = rng.int_in(0, 4) == 0
	var k: float = _swing(act, p)
	var w: float = maxf(11, t * 0.27)
	var flop: float = _track(p, FLOP) if act == "defeat" else 0
	var y: float = flop * (long - t * 0.18) - long - t * 0.36 - (absf(k) * 4 if act == "walk" else k * 1.6)
	var x0: float = -wide / 2.0
	var x1: float = wide / 2.0
	var belly: String = PalitoMath.shade(c, 0.32)
	var far: String = PalitoMath.dk(c)
	var hip: float = y + t * 0.16
	var hx: float = x1 + neck * 0.72
	var hy: float = minf(-r - 2, y - t * 0.28 - neck * (0.9 - maxf(0, flop) * 0.7) + k * 2)
	var s: String = _beast_leg(act, p + 0.5, x1 - 8, hip, long, false, far, w) + _beast_leg(act, p, x0 + 12, hip, long, true, far, w)
	var wag: float = k * (9 if act == "walk" else 6)
	var tx: float = x0 - t * 0.3
	var ty: float = minf(y - t * 0.2, -54 if tail == 3 else -20)
	if tail == 0:
		s += _cord(_p("M%s %s Q%s %s %s %s", [tx + 14, ty, tx - 18, ty - 4, tx - 24, ty - 34 + wag]), c, 8)
	elif tail == 1:
		s += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [tx + 16, ty - 4, tx - 22, ty - 34 + wag, tx - 44, ty - 16 + wag, tx - 30, ty + 14, tx + 14, ty + 12]), c)
		s += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [tx - 42, ty - 16 + wag, tx - 35, ty - 2 + wag * 0.6, tx - 22, ty + 1, tx - 30, ty - 14, tx - 26, ty - 22 + wag]), "#ffffff", 0)
	elif tail == 2:
		s += _circ(tx + 2, ty - 6, 10, belly)
	else:
		s += _stroke(_p("M%s %s Q%s %s %s %s", [tx + 12, ty, tx - 12, ty + 4, tx - 14, ty + 34 + wag]), INK, 8) + _ell(tx - 14, ty + 40 + wag, 7, 11, PalitoMath.shade(c, -0.35))
	if mane:
		s += _circ(hx - 4, hy + 4, r * 1.42, PalitoMath.shade(c, -0.3))
	s += _merge([[_p("M%s %s L%s %s", [x0, y, x1, y]), t], [_p("M%s %s L%s %s", [x1 - 4, y - 2, hx - 2, hy + 4]), maxf(24, t * 0.62)], [hx, hy, r, r]], c)
	if mane:
		s += _circ(hx, hy, r, c)
	s += _ell(0, y + t * 0.32, wide * 0.42, t * 0.13, belly, 0)
	if pat == 1:
		for i in 4:
			var v: float = x0 + 8 + (i * wide) / 4.2
			s += _stroke(_p("M%s %s Q%s %s %s %s", [v, y - t * 0.42, v + 5, y - t * 0.2, v - 1, y]), PalitoMath.shade(c, -0.35), 6)
	if pat == 2:
		for i in 5:
			s += _circ(x0 + 2 + (i * wide) / 4.4, y - t * (0.06 if i % 2 == 1 else 0.27), 5 + (i % 3), PalitoMath.shade(c, -0.25), 0)
	if ear == 0:
		s += _shape(_p("M%s %s L%s %s L%s %s Z", [hx - r * 0.86, hy - r * 0.5, hx - r * 0.7, hy - r * 1.62, hx - r * 0.02, hy - r * 0.95]), c)
		s += _shape(_p("M%s %s L%s %s L%s %s Z", [hx + r * 0.1, hy - r * 0.98, hx + r * 0.5, hy - r * 1.56, hx + r * 0.68, hy - r * 0.7]), c)
	elif ear == 1:
		s += _circ(hx - r * 0.62, hy - r * 0.86, r * 0.36, c) + _circ(hx + r * 0.46, hy - r * 0.92, r * 0.32, c)
		s += _circ(hx - r * 0.62, hy - r * 0.86, r * 0.15, PalitoMath.shade(c, 0.3), 0)
	elif ear == 2:
		s += _group(_p("rotate(-10 %s %s)", [hx - r * 0.3, hy - r * 1.5]), _ell(hx - r * 0.3, hy - r * 1.5, r * 0.26, r * 0.84, c))
		s += _group(_p("rotate(10 %s %s)", [hx + r * 0.28, hy - r * 1.5]), _ell(hx + r * 0.28, hy - r * 1.5, r * 0.24, r * 0.78, c))
	s += _ell(hx + r * 0.72 + snout * 0.3, hy + r * 0.3, snout * 0.75, r * 0.42, belly) + _ell(hx + r * 0.72 + snout * 0.95, hy + r * 0.12, 5.4, 4.2, INK, 0)
	if act == "attack":
		s += _mouth(hx + r * 0.66 + snout * 0.3, hy + r * 0.42, r * 0.5 + snout * 0.7, 2, 20)
	else:
		s += _stroke(_p("M%s %s Q%s %s %s %s", [hx + r * 0.6, hy + r * 0.5, hx + r * 0.8 + snout * 0.3, hy + r * 0.68, hx + r * 0.7 + snout * 0.75, hy + r * 0.4]), INK, 3)
	var ex: float = hx + r * 0.3
	var ey: float = hy - r * 0.22
	if act == "hurt" or act == "defeat":
		s += _stroke(_p("M%s %s L%s %s M%s %s L%s %s", [ex - 5, ey - 5, ex + 5, ey + 5, ex + 5, ey - 5, ex - 5, ey + 5]), INK, 4)
	else:
		s += _ell(ex, ey, 3.8, 6, INK, 0) + _circ(ex + 1, ey - 2.6, 1.5, "#ffffff", 0)
		if act == "attack":
			s += _stroke(_p("M%s %s L%s %s", [ex - 8, ey - 11, ex + 7, ey - 5]), INK, 4)
	if horn == 0:
		s += _shape(_p("M%s %s L%s %s L%s %s Z", [hx + r * 0.24, hy - r * 0.9, hx + r * 1.02, hy - r * 2.1, hx + r * 0.68, hy - r * 0.72]), "#ffd23f")
	if horn == 1:
		s += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [hx - r * 0.1, hy - r * 0.94, hx - r * 0.5, hy - r * 1.7, hx + r * 0.24, hy - r * 1.96, hx - r * 0.02, hy - r * 1.5, hx + r * 0.3, hy - r * 0.94]), BONE)
	if ear == 3:
		s += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [hx - r * 0.5, hy - r * 0.9, hx - r * 1.42, hy - r * 0.6, hx - r * 1.02, hy + r * 0.62, hx - r * 0.48, hy + r * 0.5, hx - r * 0.12, hy - r * 0.72]), PalitoMath.shade(c, -0.25))
	s += _beast_leg(act, p + 0.5, x0 + 4, hip, long, true, c, w) + _beast_leg(act, p, x1 - 2, hip, long, false, c, w)
	s += _ell(x0 + 4, y + t * 0.12, w * 0.6, t * 0.2, c, 0) + _ell(x1 - 2, y + t * 0.12, w * 0.6, t * 0.2, c, 0)
	var top: float = long + t * 0.64 + neck * 0.9 + r
	return _made(_shadow(_push(act, p), wide * 0.72) + _acted(s, "" if act == "defeat" else act, p, 0.08, 0, 0, 0), wide / 2.0 + t * 0.4, top, 0)


static func _monster_arm(x: float, y: float, a: float, c: String) -> String:
	var ex: float = x + 4 + a * 0.4
	var hx: float = ex + 16 + a * 0.5
	var hy: float = y + 40 - absf(a) * 0.6
	return _cord(_p("M%s %s L%s %s L%s %s", [x, y, ex, y + 26 - absf(a) * 0.2, hx, hy]), c, 11) + _shape(_p("M%s %s L%s %s L%s %s L%s %s L%s %s Z", [hx - 6, hy + 4, hx - 2, hy + 15, hx + 3, hy + 5, hx + 9, hy + 13, hx + 9, hy]), BONE, 2.5)


static func _monster_leg(act: String, p: float, x: float, y: float, c: String) -> String:
	var fx: float = x + (_step_x(p, 46) if act == "walk" else 0)
	var fy: float = (_step_y(p, 18) if act == "walk" else 0) - 9
	return _leg(x, y, fx, fy, 1, c, 14) + _ell(fx + 6, fy, 15, 7.5, PalitoMath.shade(c, -0.14))


static func _monster(rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	var c: String = rng.pick(VIVID)
	var w: float = rng.int_in(42, 62)
	var h: float = rng.int_in(100, 150)
	var long: float = rng.int_in(24, 46)
	var eyes: float = rng.int_in(0, 3)
	var horn: float = rng.int_in(0, 3)
	var spikes: float = rng.int_in(0, 1)
	var belly: float = rng.int_in(0, 1)
	var er: float = rng.int_in(11, 16)
	var pat: float = rng.int_in(0, 2)
	var grin: float = rng.int_in(1, 2)
	var k: float = _swing(act, p)
	var look: float = _mood(act, 1 if horn == 1 else 0)
	var y0: float = -long - (absf(k) * 6 if act == "walk" else k * 2)
	var lean: String = _p("rotate(%s 0 %s)", [4 + k * 2 if act == "walk" else 0, y0])
	var reach: float = absf(_push(act, p)) * 1.1 if act == "attack" else k * (24 if act == "walk" else 5)
	var t: float = y0 - h
	var back: float = reach if act == "attack" else -reach
	var b: String = _monster_arm(w * 0.72, y0 - h * 0.52, back, PalitoMath.dk(c))
	if spikes == 1:
		for i in 4:
			var u: float = 0.2 + i * 0.2
			var x: float = -w * (0.72 + 0.34 * sin(u * PI))
			b += _shape(_p("M%s %s L%s %s L%s %s Z", [x + 12, t + h * u - 11, x - 13, t + h * u - 4, x + 10, t + h * u + 12]), PalitoMath.shade(c, -0.3))
	if horn == 1:
		b += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [-w * 0.5, t + 16, -w * 0.98, t - 8, -w * 0.74, t - 36, -w * 0.6, t - 8, -w * 0.08, t + 4]), BONE)
		b += _shape(_p("M%s %s Q%s %s %s %s Q%s %s %s %s Z", [w * 0.2, t + 4, w * 0.66, t - 8, w * 0.72, t - 36, w, t - 6, w * 0.6, t + 18]), BONE)
	elif horn == 2:
		b += _shape(_p("M-9 %s L6 %s L19 %s Z", [t + 6, t - 34, t + 6]), "#ffd23f")
	elif horn == 3:
		for u: float in [-0.34, 0.01, 0.34]:
			b += _stroke(_p("M%s %s Q%s %s %s %s", [w * u, t + 8, w * u * 1.3, t - 14, w * u * 1.9 - 6, t - 24]), INK, 6)
	b += _shape(_p("M%s %s C%s %s %s %s %s %s C%s %s %s %s %s %s C%s %s %s %s %s %s C%s %s %s %s %s %s Z", [-w * 0.62, t + h * 0.24, -w * 0.6, t - 6, w * 0.62, t - 6, w * 0.7, t + h * 0.24, w * 0.84, t + h * 0.5, w * 1.12, t + h * 0.66, w, t + h * 0.88, w * 0.9, t + h * 1.04, -w * 0.9, t + h * 1.04, -w, t + h * 0.86, -w * 1.1, t + h * 0.62, -w * 0.7, t + h * 0.5, -w * 0.62, t + h * 0.24]), c)
	if belly == 1:
		b += _ell(w * 0.26, t + h * 0.79, w * 0.58, h * 0.16, PalitoMath.shade(c, 0.35), 0)
	if pat == 1:
		for it: Array in [[-0.6, 0.62, 6], [-0.42, 0.46, 5], [-0.68, 0.8, 5], [-0.3, 0.7, 4]]:
			var u: float = it[0]
			var v: float = it[1]
			var q: float = it[2]
			b += _circ(w * u, t + h * v, q, PalitoMath.shade(c, -0.18), 0)
	if pat == 2:
		for v: float in [0.4, 0.56, 0.72]:
			b += _stroke(_p("M%s %s Q%s %s %s %s", [-w * 0.7, t + h * v, -w * 0.5, t + h * v + 5, -w * 0.32, t + h * v]), PalitoMath.shade(c, -0.25), 6)
	var x: float = w * 0.16
	var y: float = t + h * 0.24
	if eyes < 2:
		b += _eye(x + 6, y, er * 1.35, look, c)
	elif eyes == 2:
		b += _eye(x - er * 0.7, y, er, look, c) + _eye(x + er * 1.45, y, er * 0.88, look, c)
	else:
		b += _eye(x - er, y + 4, er * 0.72, look, c) + _eye(x + er * 1.5, y + 4, er * 0.72, look, c) + _eye(x + er * 0.25, y - er * 0.72, er * 0.86, look, c)
	b += _mouth(w * 0.24, t + h * 0.42, w * 0.98, 2 if act == "attack" else grin, h * 0.3)
	var s: String = _monster_leg(act, p + 0.5, w * 0.36, y0 - 12, PalitoMath.dk(c)) + _group(lean, b) + _monster_leg(act, p, -w * 0.34, y0 - 12, c) + _group(lean, _monster_arm(-w * 0.3, y0 - h * 0.52, reach, c))
	var cy: float = (long + h) / 2.0
	return _made(_shadow(_push(act, p), w * 1.02) + _acted(s, act, p, 0.28, -90, cy, cy - w * 1.1), w, long + h, 0)


static func _wheel(x: float, turn: float) -> String:
	return _circ(x, -23, 21, "#3d4150") + _circ(x, -23, 9, "#9aa0a6", 3) + _group(_p("rotate(%s %s -23)", [turn, x]), _stroke(_p("M%s -38 V-8 M%s -23 H%s", [x, x - 15, x + 15]), INK, 3))


static func _bot(rng: PalitoStageRenderer.Rng, act: String, p: float) -> Dictionary:
	var c: String = rng.pick(METAL)
	var c2: String = rng.pick(["#e8443a", "#ffd23f", "#4cb86a", "#7fe3ff", "#ff8a3d"])
	var w: float = rng.int_in(66, 104)
	var h: float = rng.int_in(48, 78)
	var base: float = rng.int_in(0, 2)
	var head: float = rng.int_in(0, 2)
	var tool: float = rng.int_in(0, 2)
	var type: float = rng.int_in(0, 2)
	var ant: float = rng.int_in(0, 1)
	var k: float = _swing(act, p)
	var jig: float = absf(sin(p * TAU * 2)) * 2 if act == "walk" else 1.5 + k * 1.5
	var off: bool = act == "hurt" or act == "defeat"
	var y: float = -36 - jig
	var s: String = ""
	if base == 0:
		var turn: float = p * 360 if act == "walk" else 0
		s += _wheel(-w * 0.32, turn) + _wheel(w * 0.32, turn)
	elif base == 1:
		s += _rect(-w * 0.62, -38, w * 1.24, 36, "#3d4150", 18)
		for u: float in [-0.36, 0.01, 0.36]:
			s += _circ(w * u, -20, 9, "#9aa0a6", 3)
		var slide: float = (p * 2 - floorf(p * 2)) * 14 if act == "walk" else 0
		for i in 4:
			s += _rect(slide - w * 0.42 + i * w * 0.2, -36, 6, 5, INK, 1, 0)
	else:
		y = -8 if act == "defeat" else -56 - k * 5
		if not off:
			s += _shape(_p("M-14 %s L0 %s L14 %s Z", [y + 2, y + 24 + k * 7, y + 2]), "#ff8a3d")
			s += _shape(_p("M-6 %s L0 %s L6 %s Z", [y + 2, y + 13 + k * 4, y + 2]), "#ffd23f", 0)
	var t: float = y - h
	s += _rect(-w / 2.0, t, w, h, c, 10) + _rect(8 - w / 2.0, t + h - 20, w * 0.34, 10, c2, 3, 3)
	s += _stroke(_p("M%s %s H%s M%s %s H%s", [w * 0.06, t + h - 18, w * 0.36, w * 0.06, t + h - 10, w * 0.36]), INK, 3)
	s += _circ(7 - w / 2.0, t + 7, 2.2, INK, 0) + _circ(w / 2.0 - 7, t + 7, 2.2, INK, 0)
	var x: float = w * 0.1
	var v: float = t + h * 0.3
	var top: float = t
	if head == 0:
		s += _rect(x - 6, t - 9, 12, 12, "#3d4150") + _rect(x - 25, t - 44, 50, 36, PalitoMath.shade(c, 0.2), 8)
		v = t - 26
		top = t - 44
	elif head == 1:
		s += _shape(_p("M%s %s C%s %s %s %s %s %s Z", [x - 28, t, x - 28, t - 40, x + 28, t - 40, x + 28, t]), PalitoMath.shade(c, 0.2))
		v = t - 13
		top = t - 29
	if ant == 1:
		s += _stroke(_p("M%s %s Q%s %s %s %s", [x - 12, top, x - 14, top - 12, x - 14 + k * 4, top - 20]), INK, 4) + _circ(x - 14 + k * 4, top - 23, 6, c2)
	var light: String = "#ff3b30" if act == "attack" else c2
	if off:
		s += _rect(x - 17, v - 8, 38, 16, INK, 7, 0)
		for u: float in [-6, 9]:
			s += _stroke(_p("M%s %s L%s %s M%s %s L%s %s", [x + u - 4, v - 4, x + u + 4, v + 4, x + u + 4, v - 4, x + u - 4, v + 4]), "#9aa0a6", 2.5)
	elif type == 0:
		s += _rect(x - 17, v - 8, 38, 16, INK, 7, 0) + _rect(x + (k * 6 - 2 if act == "idle" else 6), v - 4, 9, 8, light, 2, 0)
	elif type == 1:
		s += _circ(x + 6, v, 11.5, "#ffffff") + _circ(x + 9, v, 5, light, 3)
	else:
		s += _rect(x - 17, v - 8, 38, 16, INK, 7, 0) + _rect(x - 9, v - 4, 7, 8, light, 1, 0) + _rect(x + 7, v - 4, 7, 8, light, 1, 0)
	var ax: float = w * 0.5 + (maxf(0, _push(act, p)) * 0.4 if act == "attack" else 0)
	var ay: float = t + h * 0.62 + (k * 7 if tool == 0 else 0)
	if tool == 0:
		s += _cord(_p("M%s %s L%s %s L%s %s", [w * 0.3, t + h * 0.62, ax + 16, ay + 6, ax + 34, ay - 8]), "#6b7280", 7)
		s += _shape(_p("M%s %s C%s %s %s %s %s %s L%s %s L%s %s C%s %s %s %s %s %s Z", [ax + 30, ay - 2, ax + 26, ay - 24, ax + 46, ay - 28, ax + 52, ay - 22, ax + 42, ay - 14, ax + 56, ay - 8, ax + 54, ay + 4, ax + 38, ay + 8, ax + 30, ay - 2]), c2)
	elif tool == 1:
		s += _rect(w * 0.14, ay - 5, ax - w * 0.14 + 26, 14, "#6b7280", 4) + _rect(ax + 22, ay - 8, 10, 20, c2, 3)
		if act == "attack" and p > 0.45 and p < 0.75:
			s += _circ(ax + 44, ay + 2, 13, "#ffd23f") + _circ(ax + 44, ay + 2, 6, "#ffffff", 0)
	var back: float = w * 0.32 + 23 if base == 0 else w * 0.62 + 2 if base == 1 else w / 2.0 + 2
	var cy: float = (h + 80 if head == 0 else h + 60) / 2.0
	var tall: float = h + (56 if base == 2 else 36) + (44 if head == 0 else 29 if head == 1 else 0)
	return _made(_shadow(_push(act, p), w * (0.42 if base == 2 else 0.62)) + _acted(s, act, p, 0.28, -90, cy, cy - back), w / 2.0, tall, 0)
