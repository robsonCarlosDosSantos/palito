class_name PalitoAnim
extends RefCounted
## Interpolação e amostragem de animações. Port 1:1 de packages/core/src/anim.ts.
## Uma pose é um Dictionary: bob, tilt, lean, shadow (float) e arm_near, arm_far, leg_near, leg_far ([a1, a2]);
## sway, só nas animações com vento, traz o ângulo de cada segmento das camadas chain.

const DEFAULT_FRAMES := 8
## Atraso de um segmento da corrente para o seguinte, em ciclos.
const SWAY_DELAY := 0.15
const SCALARS: Array[String] = ["bob", "tilt", "lean", "shadow"]
const LIMBS: Array[String] = ["arm_near", "arm_far", "leg_near", "leg_far"]


## Preenche campos omitidos herdando da chave anterior. Devolve [{t, pose}].
static func resolve_keys(keys: Array) -> Array[Dictionary]:
	assert(not keys.is_empty(), "animação sem chaves")
	var out: Array[Dictionary] = []
	var prev: Dictionary = {
		"bob": 0.0, "tilt": 0.0, "lean": 0.0, "shadow": 1.0,
		"arm_near": [0.0, 0.0], "arm_far": [0.0, 0.0], "leg_near": [0.0, 0.0], "leg_far": [0.0, 0.0],
	}
	for k: Dictionary in keys:
		var pose := {}
		for s in SCALARS:
			pose[s] = float(k.get(s, prev[s]))
		for l in LIMBS:
			var a: Array = k.get(l, prev[l])
			pose[l] = [float(a[0]), float(a[1])]
		out.append({"t": float(k["t"]), "pose": pose})
		prev = pose
	return out


static func _catmull(p0: float, p1: float, p2: float, p3: float, u: float) -> float:
	var u2 := u * u
	var u3 := u2 * u
	return 0.5 * (2.0 * p1 + (-p0 + p2) * u + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * u2 + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * u3)


static func _mix(a: Dictionary, b: Dictionary, c: Dictionary, d: Dictionary, mode: String, u: float) -> Dictionary:
	var out := {}
	for s in SCALARS:
		out[s] = _mix1(a[s], b[s], c[s], d[s], mode, u)
	for l in LIMBS:
		out[l] = [_mix1(a[l][0], b[l][0], c[l][0], d[l][0], mode, u), _mix1(a[l][1], b[l][1], c[l][1], d[l][1], mode, u)]
	return out


static func _mix1(a: float, b: float, c: float, d: float, mode: String, u: float) -> float:
	if mode == "linear":
		return b + (c - b) * u
	return _catmull(a, b, c, d, u)


## Pose no tempo normalizado t (0–1). Mesmo algoritmo do TS.
static func interpolate(keys: Array, t: float, interpolation: String, loop: bool) -> Dictionary:
	var ks := resolve_keys(keys)
	var n := ks.size()
	var first: Dictionary = ks[0]
	var last: Dictionary = ks[n - 1]
	if n == 1:
		return first.pose
	if loop:
		t = t - floorf(t)
	else:
		if t <= first.t:
			return first.pose
		if t >= last.t:
			return last.pose

	var i: int
	if t < first.t:
		i = n - 1
	else:
		i = 0
		while i + 1 < n and ks[i + 1].t <= t:
			i += 1
	if not loop and i == n - 1:
		return last.pose

	var j := (i + 1) % n
	var ti: float = ks[i].t
	var tj: float = ks[j].t
	var tt := t
	if j <= i:
		tj += 1.0
		if tt < ti:
			tt += 1.0
	var u := 0.0 if tj == ti else (tt - ti) / (tj - ti)

	var p1: Dictionary = ks[i].pose
	var p2: Dictionary = _at(ks, i + 1, loop)
	match interpolation:
		"step":
			return p1
		"linear":
			return _mix(p1, p1, p2, p2, "linear", u)
		_:
			return _mix(_at(ks, i - 1, loop), p1, p2, _at(ks, i + 2, loop), "smooth", u)


static func _at(ks: Array[Dictionary], k: int, loop: bool) -> Dictionary:
	var n := ks.size()
	if loop:
		return ks[((k % n) + n) % n].pose
	return ks[clampi(k, 0, n - 1)].pose


static func sample(anim: Dictionary, t: float) -> Dictionary:
	var pose := interpolate(anim.keys, t, anim.interpolation, anim.loop)
	if anim.has("sway"):
		pose.sway = sway_angles(anim.sway, t)
	return pose


## Ângulos dos segmentos: cada um repete o anterior com atraso, um pouco mais forte.
static func sway_angles(sway: Dictionary, t: float) -> Array[float]:
	var out: Array[float] = []
	for i in 3:
		out.append(sway.angle + sway.get("curl", 0.0) * i + sway.swing * (0.4 + 0.3 * i) * sin(TAU * (sway.get("cycles", 1.0) * t - SWAY_DELAY * i)))
	return out


static func frame_count(anim: Dictionary) -> int:
	return int(anim.get("frames", DEFAULT_FRAMES))


## Quadro i da folha: t = i / frames.
static func sample_frame(anim: Dictionary, i: int) -> Dictionary:
	return sample(anim, float(i) / float(frame_count(anim)))


## frames / duration, sem arredondar.
static func fps(anim: Dictionary) -> float:
	return float(frame_count(anim)) / float(anim.duration)
