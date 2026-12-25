class_name PalitoRenderer
extends RefCounted
## Renderizador: (catálogo, personagem, pose, vista) → SVG. Port 1:1 de packages/core/src/render.ts.
## Contrato: docs/RENDERING_SPEC.md §5–9. Todas as funções são estáticas e seguras em threads.

const RENDERER_VERSION := 1
const MAX_TEXTURE := 16384
const FACE_T := "translate(121 0) scale(.72 1) translate(-100 0)"
const DEFAULT_WAIST := "M83 202 H117 V219 H83 Z"
const ARM_W := 7.0
const LEG_W := 8.0
const CATEGORY_ORDER: Array[String] = ["species", "hair", "hat", "face", "top", "bottom", "shoes", "item"]

## [slot, transform] em ordem crescente de z. transform: "" | "head" | "face".
const SLOTS: Array = [
	["hair_back", "head"],
	["hood_back", ""],
	["arm_far", ""],
	["arm_far_garment", ""],
	["leg_far", ""],
	["shoe_far", ""],
	["leg_far_garment", ""],
	["torso", ""],
	["leg_near", ""],
	["shoe_near", ""],
	["bottom", ""],
	["top", ""],
	["body_accessory", ""],
	["held_item", ""],
	["arm_near", ""],
	["arm_near_garment", ""],
	["head", "head"],
	["face", "face"],
	["face_overlay", "face"],
	["hair_front", "head"],
	["eyewear", "face"],
	["hat", "head"],
]
## Vista frontal: braços e pernas saem dos lados, os braços atrás da blusa. O rosto não é comprimido.
const FRONT_SLOTS: Array = [
	["hair_back", "head"],
	["hood_back", ""],
	["leg_far", ""],
	["leg_near", ""],
	["shoe_far", ""],
	["shoe_near", ""],
	["torso", ""],
	["leg_far_garment", ""],
	["bottom", ""],
	["arm_far", ""],
	["arm_far_garment", ""],
	["held_item", ""],
	["arm_near", ""],
	["arm_near_garment", ""],
	["top", ""],
	["body_accessory", ""],
	["head", "head"],
	["face", "head"],
	["face_overlay", "head"],
	["hair_front", "head"],
	["eyewear", "head"],
	["hat", "head"],
]
## Inclinação fixa do item na vista frontal, qualquer que seja a pose do braço.
const FRONT_ITEM_ANGLE := 20.0
const FAR_SLOTS: Array[String] = ["arm_far", "arm_far_garment", "leg_far", "shoe_far", "leg_far_garment"]


## Acha a peça pelo id ou por um alias. Devolve {} se não existir.
static func find_asset(cat: Dictionary, id: String) -> Dictionary:
	var assets: Dictionary = cat.assets
	if assets.has(id):
		return assets[id]
	for a: Dictionary in assets.values():
		if id in a.get("aliases", []):
			return a
	return {}


## Peças equipadas na ordem de desenho: [{id, asset, color}].
static func equipped_parts(cat: Dictionary, ch: Dictionary) -> Array[Dictionary]:
	var parts: Dictionary = ch.parts
	var picks: Array = []
	for c in CATEGORY_ORDER:
		var p = parts.get(c)
		if p is Dictionary:
			picks.append(p)
	for a in parts.get("accessories", []):
		picks.append(a)
	var out: Array[Dictionary] = []
	for p: Dictionary in picks:
		var asset := find_asset(cat, p.id)
		if asset.is_empty():
			push_error('Palito: peça desconhecida: "%s"' % p.id)
			continue
		var color: String = p.get("color", asset.get("default_color", PalitoMath.INK))
		out.append({"id": p.id, "asset": asset, "color": color})
	return out


static func _slot_colors(slot: String, layer_type: String, color: String, skin: String, view: String) -> Dictionary:
	if view == "front" or not slot in FAR_SLOTS:
		return {"color": color, "detail": PalitoMath.det(color), "skin": skin, "light": PalitoMath.light(color)}
	var c := PalitoMath.dk(color)
	var detail := PalitoMath.dk(PalitoMath.det(color)) if layer_type == "sleeve" or layer_type == "legwear" else PalitoMath.det(c)
	return {"color": c, "detail": detail, "skin": PalitoMath.dk(skin), "light": PalitoMath.light(c)}


static func _fill_tokens(fragment: String, k: Dictionary) -> String:
	return fragment.replace("{{color}}", k.color).replace("{{detail}}", k.detail).replace("{{light}}", k.light).replace("{{skin}}", k.skin).replace("{{ink}}", PalitoMath.INK)


## A partir deste bob o corpo está perto do chão: vale o desenho "low" das peças compridas.
const LOW_BOB := 30.0


## Desenho da vista. Sem arte de frente, vale a lateral (rostos, itens e quase todos os chapéus).
static func _art_view(views: Dictionary, view: String) -> String:
	return "side" if view == "front" and not views.has(view) else view


static func _render_layer(layer: Dictionary, view: String, k: Dictionary, limbs: Dictionary, pose: Dictionary, body: String, shape: Dictionary) -> String:
	# o membro e a roupa dele engrossam juntos
	var extra: float = shape.limb_width[0 if String(layer.limb).begins_with("arm") else 1] if layer.has("limb") else 0.0
	var fit: Dictionary = layer.get("fits", {}).get(body, {})
	match String(layer.type):
		"svg":
			var low: bool = view == "side" and pose.bob >= LOW_BOB and layer.views.has("low")
			var v := "low" if low else _art_view(layer.views, view)
			var frag: String = fit.get(v, layer.views.get(v, ""))
			return _fill_tokens(frag, k) if frag != "" else ""
		"sleeve":
			var L: Array[PackedFloat64Array] = limbs[layer.limb]
			var s := PalitoMath.tube(PalitoMath.cut(L, 0.0, layer.length), layer.width + extra, k.color)
			if layer.has("cuff"):
				var cf: Dictionary = layer.cuff
				s += PalitoMath.tube(PalitoMath.cut(L, cf.from, cf.to), layer.width + extra + cf.extra_width, k.detail)
			return s
		"legwear":
			var L: Array[PackedFloat64Array] = limbs[layer.limb]
			# de frente, um contorno só para o cós e as duas pernas
			var legs: Array = [limbs.leg_far, L] if view == "front" else [L]
			var waist: String = fit.get("waist", layer.get("waist", DEFAULT_WAIST))
			var s := '<path d="%s" fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % [waist, PalitoMath.INK, PalitoMath.INK, PalitoMath.num(2.0 * PalitoMath.LW)]
			for leg: Array[PackedFloat64Array] in legs:
				s += PalitoMath.line(PalitoMath.cut(leg, 0.0, layer.length), layer.width + extra + 2.0 * PalitoMath.LW, PalitoMath.INK)
			s += '<path d="%s" fill="%s"/>' % [waist, k.color]
			for leg: Array[PackedFloat64Array] in legs:
				s += PalitoMath.line(PalitoMath.cut(leg, 0.0, layer.length), layer.width + extra, k.color)
			if layer.has("cuff"):
				var cf: Dictionary = layer.cuff
				for leg: Array[PackedFloat64Array] in legs:
					s += PalitoMath.tube(PalitoMath.cut(leg, cf.from, cf.to), layer.width + extra + cf.extra_width, k.detail)
			return s
		"foot":
			var frag: String = layer.views.get(_art_view(layer.views, view), "")
			if frag == "":
				return ""
			var e: PackedFloat64Array = limbs[layer.limb][2]
			# de frente, os pés apontam cada um para um lado
			var mirror := " scale(-1 1)" if view == "front" and layer.limb == "leg_far" else ""
			return '<g transform="translate(%s %s)%s">%s</g>' % [PalitoMath.fmt(e[0]), PalitoMath.fmt(e[1]), mirror, _fill_tokens(frag, k)]
		"bare_foot":
			var e: PackedFloat64Array = limbs[layer.limb][2]
			var pts: Array[PackedFloat64Array] = [e, PalitoMath.pt(e[0] + 8.0, e[1] + 2.0)]
			if view == "front":
				pts[1] = PalitoMath.pt(e[0] + (-7.0 if layer.limb == "leg_far" else 7.0), e[1] + 3.0)
			return PalitoMath.tube(pts, 8.0 + extra, k.skin)
		"chain":
			var chain: Dictionary = layer.shape.get(view, layer.shape.get("side", {}))
			if chain.is_empty():
				return ""
			var torso: Dictionary = shape if layer.slot == "hood_back" else {}
			return PalitoChain.render(chain, pose.get("sway", [0.0, 0.0, 0.0]), layer.get("flex", 1.0), k.color, k.detail, torso)
		"held_item":
			var frag: String = layer.views.get(_art_view(layer.views, view), "")
			if frag == "":
				return ""
			var e: PackedFloat64Array = limbs[layer.limb][2]
			var angle := item_angle(pose, layer.limb, view)
			return '<g transform="translate(%s %s) rotate(%s)">%s</g>' % [PalitoMath.fmt(e[0]), PalitoMath.fmt(e[1]), PalitoMath.fmt(angle), _fill_tokens(frag, k)]
	return ""


## Giro do item na mão, em graus.
static func item_angle(pose: Dictionary, limb: String, view: String) -> float:
	return FRONT_ITEM_ANGLE if view == "front" else 90.0 - (pose[limb][0] + pose[limb][1])


## Medidas do corpo do personagem. Port de packages/core/src/body.ts.
static func body_shape(cat: Dictionary, ch: Dictionary) -> Dictionary:
	var bodies: Dictionary = cat.bodies
	var body: Dictionary = bodies.get(ch.get("body", "default"), bodies.get("default", {}))
	var torso: Array = body.get("torso", [1.0, 1.0])
	var hip: float = body.get("hip", 212.0)
	return {
		"bones": body.bones,
		"shoulder": PalitoMath.pt(100.0, hip + (144.0 - 212.0) * torso[1]),
		"hip": PalitoMath.pt(100.0, hip),
		"spread": [17.0 * torso[0], 10.0 * torso[0]],  # na vista frontal, do centro ao ombro e ao quadril
		"torso": torso,
		"head_y": hip + (140.0 - 212.0) * torso[1] - 140.0 + body.get("head", 0.0),
		"limb_width": body.get("limb_width", [0.0, 0.0]),
		"shadow": body.get("shadow", 1.0),
		"bob": (body.bones.leg[0] + body.bones.leg[1]) / 82.0,
	}


static func pose_limbs(cat: Dictionary, ch: Dictionary, pose: Dictionary, view: String = "side") -> Dictionary:
	var shape := body_shape(cat, ch)
	var arm: Array = shape.bones.arm
	var leg: Array = shape.bones.leg
	var shoulder: PackedFloat64Array = shape.shoulder
	var hip: PackedFloat64Array = shape.hip
	var ds: float = shape.spread[0] if view == "front" else 0.0
	var dh: float = shape.spread[1] if view == "front" else 0.0
	return {
		"arm_near": PalitoMath.limb(PalitoMath.pt(shoulder[0] + ds, shoulder[1]), pose.arm_near[0], pose.arm_near[1], arm[0], arm[1]),
		"arm_far": PalitoMath.limb(PalitoMath.pt(shoulder[0] - ds, shoulder[1]), pose.arm_far[0], pose.arm_far[1], arm[0], arm[1]),
		"leg_near": PalitoMath.limb(PalitoMath.pt(hip[0] + dh, hip[1]), pose.leg_near[0], pose.leg_near[1], leg[0], leg[1]),
		"leg_far": PalitoMath.limb(PalitoMath.pt(hip[0] - dh, hip[1]), pose.leg_far[0], pose.leg_far[1], leg[0], leg[1]),
	}


static func _hidden(list: Array, tags: Dictionary) -> bool:
	for t in list:
		if tags.has(t):
			return true
	return false


## Conteúdo de cada slot (sem o <g>).
static func render_slots(cat: Dictionary, ch: Dictionary, pose: Dictionary, view: String = "side") -> Dictionary:
	var limbs := pose_limbs(cat, ch, pose, view)
	var shape := body_shape(cat, ch)
	var sx: float = shape.torso[0]
	var sy: float = shape.torso[1]
	var arm_w: float = ARM_W + shape.limb_width[0]
	var leg_w: float = LEG_W + shape.limb_width[1]
	var parts := equipped_parts(cat, ch)
	var tags := {}
	for p in parts:
		for t in p.asset.get("tags", []):
			tags[t] = true
	var skin: String = ch.skin
	var front := view == "front"
	var skin_far := skin if front else PalitoMath.dk(skin)
	var half: float = (14.0 if front else 11.0) * sx  # meia largura do tronco nu
	var out := {}

	_add(out, "arm_far", PalitoMath.tube(limbs.arm_far, arm_w, skin_far))
	_add(out, "leg_far", PalitoMath.tube(limbs.leg_far, leg_w, skin_far))
	var neck: Array[PackedFloat64Array] = [PalitoMath.pt(100.0, 112.0 + shape.head_y), PalitoMath.pt(100.0, 140.0 + shape.head_y)]
	_add(out, "torso", PalitoMath.tube(neck, 7.0, skin) + '<rect x="%s" y="%s" width="%s" height="%s" rx="%s" fill="%s" stroke="%s" stroke-width="%s"/>' % [PalitoMath.num(100.0 - half), PalitoMath.num(shape.hip[1] - 78.0 * sy), PalitoMath.num(2.0 * half), PalitoMath.num(84.0 * sy), PalitoMath.num(minf(12.0 if front else 10.0, half)), skin, PalitoMath.INK, PalitoMath.num(PalitoMath.LW)])
	_add(out, "leg_near", PalitoMath.tube(limbs.leg_near, leg_w, skin))
	_add(out, "arm_near", PalitoMath.tube(limbs.arm_near, arm_w, skin))
	_add(out, "head", '<circle cx="100" cy="76" r="44" fill="%s" stroke="%s" stroke-width="%s"/>' % [skin, PalitoMath.INK, PalitoMath.num(PalitoMath.LW)])

	for p in parts:
		var asset: Dictionary = p.asset
		if _hidden(asset.get("hidden_by", []), tags):
			continue
		for layer: Dictionary in asset.layers:
			if _hidden(layer.get("hidden_by", []), tags):
				continue
			var k := _slot_colors(layer.slot, layer.type, p.color, skin, view)
			_add(out, layer.slot, _render_layer(layer, view, k, limbs, pose, ch.get("body", "default"), shape))
	return out


static func _add(out: Dictionary, slot: String, s: String) -> void:
	if s != "":
		out[slot] = out.get(slot, "") + s


## Personagem numa pose: sombra + grupo do corpo, sem o <svg> externo.
static func render_character(cat: Dictionary, ch: Dictionary, pose: Dictionary, view: String = "side", ids: bool = false) -> String:
	var slots := render_slots(cat, ch, pose, view)
	var shape := body_shape(cat, ch)
	var head := "rotate(%s 100 120)" % PalitoMath.fmt(pose.tilt)
	if shape.head_y != 0.0:
		head = "translate(0 %s) %s" % [PalitoMath.fmt(shape.head_y), head]
	var out := '<ellipse cx="100" cy="305" rx="%s" ry="%s" fill="#000" opacity=".12"/>' % [PalitoMath.fmt(42.0 * pose.shadow * shape.shadow), PalitoMath.fmt(6.0 * pose.shadow)]
	out += '<g transform="rotate(%s 100 300) translate(0 %s)">' % [PalitoMath.fmt(pose.lean), PalitoMath.fmt(pose.bob * shape.bob)]
	for entry: Array in (FRONT_SLOTS if view == "front" else SLOTS):
		var slot: String = entry[0]
		if not slots.has(slot):
			continue
		var id := ' id="%s"' % slot if ids else ""
		var t := ""
		if entry[1] == "head":
			t = ' transform="%s"' % head
		elif entry[1] == "face":
			t = ' transform="%s %s"' % [head, FACE_T]
		out += "<g%s%s>%s</g>" % [id, t, slots[slot]]
	return out + "</g>"


static func render_svg(cat: Dictionary, ch: Dictionary, pose: Dictionary, view: String = "side", ids: bool = false) -> String:
	return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 220 356" width="220" height="356">' + render_character(cat, ch, pose, view, ids) + "</svg>"


static func _sheet_page(cat: Dictionary, ch: Dictionary, anims: Array, s: float, view: String, ids: bool, snap: bool) -> Dictionary:
	var bob: float = body_shape(cat, ch).bob
	var cw := ceili(220.0 * s)
	var chh := ceili(356.0 * s)
	var cols := 0
	for a: Dictionary in anims:
		cols = maxi(cols, PalitoAnim.frame_count(a))
	var ux := cw / s
	var uy := chh / s
	var W := cols * ux
	var H := anims.size() * uy
	var parts := PackedStringArray()
	parts.append('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -40 %s %s" width="%s" height="%s">' % [PalitoMath.fmt(W), PalitoMath.fmt(H), PalitoMath.fmt(W), PalitoMath.fmt(H)])
	for row in anims.size():
		var anim: Dictionary = anims[row]
		for i in PalitoAnim.frame_count(anim):
			parts.append('<g transform="translate(%s %s)">' % [PalitoMath.fmt(i * ux), PalitoMath.fmt(row * uy)])
			var pose := PalitoAnim.sample_frame(anim, i)
			parts.append(render_character(cat, ch, PalitoPixel.snap_pose(pose, 356.0 * s, bob) if snap else pose, view, ids))
			parts.append("</g>")
	parts.append("</svg>")
	return {"svg": "".join(parts), "size": [cols * cw, anims.size() * chh]}


## Folha de sprites (§8–9): {scale, pages: [{svg, size}], meta}. anim_ids vazio = todas da vista, em ordem alfabética.
## snap encaixa as poses na grade de pixels (modo pixel art, ver docs/PIXEL_ART.md).
static func render_sheet(cat: Dictionary, ch: Dictionary, anim_ids: PackedStringArray, view: String, height: float, ids: bool = false, snap: bool = false) -> Dictionary:
	var all: Dictionary = cat.animations.get(view, {})
	var list := anim_ids
	if list.is_empty():
		list = PackedStringArray(all.keys())
		list.sort()
	var anims: Array = []
	for id in list:
		if not all.has(id):
			push_error('Palito: animação desconhecida: "%s" (vista %s)' % [id, view])
			continue
		anims.append(all[id])
	assert(not anims.is_empty(), "nenhuma animação para a folha")
	var s := height / 356.0
	var cw := ceili(220.0 * s)
	var chh := ceili(356.0 * s)
	var cols := 0
	for a: Dictionary in anims:
		cols = maxi(cols, PalitoAnim.frame_count(a))
	var paged := cols * cw > MAX_TEXTURE or anims.size() * chh > MAX_TEXTURE
	var groups: Array = []
	if paged:
		for a in anims:
			groups.append([a])
	else:
		groups.append(anims)
	var pages: Array = []
	var page_meta: Array = []
	for g: Array in groups:
		var page := _sheet_page(cat, ch, g, s, view, ids, snap)
		pages.append(page)
		page_meta.append({"size": page.size})
	var anim_meta := {}
	for i in anims.size():
		var a: Dictionary = anims[i]
		anim_meta[a.id] = {
			"page": i if paged else 0,
			"row": 0 if paged else i,
			"frames": PalitoAnim.frame_count(a),
			"fps": PalitoAnim.fps(a),
			"loop": bool(a.loop),
		}
	return {
		"scale": s,
		"pages": pages,
		"meta": {
			"format": "palito.sheet/1",
			"renderer": RENDERER_VERSION,
			"catalog_hash": cat.hash,
			"cell": [cw, chh],
			"origin": [110.0 * s, 336.0 * s],
			"pages": page_meta,
			"animations": anim_meta,
		},
	}
