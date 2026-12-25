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


static func _slot_colors(slot: String, layer_type: String, color: String, skin: String) -> Dictionary:
	if not slot in FAR_SLOTS:
		return {"color": color, "detail": PalitoMath.det(color), "skin": skin, "light": PalitoMath.light(color)}
	var c := PalitoMath.dk(color)
	var detail := PalitoMath.dk(PalitoMath.det(color)) if layer_type == "sleeve" or layer_type == "legwear" else PalitoMath.det(c)
	return {"color": c, "detail": detail, "skin": PalitoMath.dk(skin), "light": PalitoMath.light(c)}


static func _fill_tokens(fragment: String, k: Dictionary) -> String:
	return fragment.replace("{{color}}", k.color).replace("{{detail}}", k.detail).replace("{{light}}", k.light).replace("{{skin}}", k.skin).replace("{{ink}}", PalitoMath.INK)


static func _render_layer(layer: Dictionary, view: String, k: Dictionary, limbs: Dictionary, pose: Dictionary) -> String:
	match String(layer.type):
		"svg":
			var frag: String = layer.views.get(view, "")
			return _fill_tokens(frag, k) if frag != "" else ""
		"sleeve":
			var L: Array[PackedFloat64Array] = limbs[layer.limb]
			var s := PalitoMath.tube(PalitoMath.cut(L, 0.0, layer.length), layer.width, k.color)
			if layer.has("cuff"):
				var cf: Dictionary = layer.cuff
				s += PalitoMath.tube(PalitoMath.cut(L, cf.from, cf.to), layer.width + cf.extra_width, k.detail)
			return s
		"legwear":
			var L: Array[PackedFloat64Array] = limbs[layer.limb]
			var p := PalitoMath.cut(L, 0.0, layer.length)
			var waist: String = layer.get("waist", DEFAULT_WAIST)
			var s := '<path d="%s" fill="%s" stroke="%s" stroke-width="%s" stroke-linejoin="round"/>' % [waist, PalitoMath.INK, PalitoMath.INK, PalitoMath.num(2.0 * PalitoMath.LW)]
			s += PalitoMath.line(p, layer.width + 2.0 * PalitoMath.LW, PalitoMath.INK)
			s += '<path d="%s" fill="%s"/>' % [waist, k.color]
			s += PalitoMath.line(p, layer.width, k.color)
			if layer.has("cuff"):
				var cf: Dictionary = layer.cuff
				s += PalitoMath.tube(PalitoMath.cut(L, cf.from, cf.to), layer.width + cf.extra_width, k.detail)
			return s
		"foot":
			var frag: String = layer.views.get(view, "")
			if frag == "":
				return ""
			var e: PackedFloat64Array = limbs[layer.limb][2]
			return '<g transform="translate(%s %s)">%s</g>' % [PalitoMath.fmt(e[0]), PalitoMath.fmt(e[1]), _fill_tokens(frag, k)]
		"bare_foot":
			var e: PackedFloat64Array = limbs[layer.limb][2]
			var pts: Array[PackedFloat64Array] = [e, PalitoMath.pt(e[0] + 8.0, e[1] + 2.0)]
			return PalitoMath.tube(pts, 8.0, k.skin)
		"held_item":
			var frag: String = layer.views.get(view, "")
			if frag == "":
				return ""
			var e: PackedFloat64Array = limbs[layer.limb][2]
			var a: Array = pose[layer.limb]
			return '<g transform="translate(%s %s) rotate(%s)">%s</g>' % [PalitoMath.fmt(e[0]), PalitoMath.fmt(e[1]), PalitoMath.fmt(90.0 - (a[0] + a[1])), _fill_tokens(frag, k)]
	return ""


static func pose_limbs(cat: Dictionary, ch: Dictionary, pose: Dictionary) -> Dictionary:
	var bodies: Dictionary = cat.bodies
	var body: Dictionary = bodies.get(ch.get("body", "default"), bodies.get("default", {}))
	var arm: Array = body.bones.arm
	var leg: Array = body.bones.leg
	var shoulder := PalitoMath.pt(100.0, 144.0)
	var hip := PalitoMath.pt(100.0, 212.0)
	return {
		"arm_near": PalitoMath.limb(shoulder, pose.arm_near[0], pose.arm_near[1], arm[0], arm[1]),
		"arm_far": PalitoMath.limb(shoulder, pose.arm_far[0], pose.arm_far[1], arm[0], arm[1]),
		"leg_near": PalitoMath.limb(hip, pose.leg_near[0], pose.leg_near[1], leg[0], leg[1]),
		"leg_far": PalitoMath.limb(hip, pose.leg_far[0], pose.leg_far[1], leg[0], leg[1]),
	}


static func _hidden(list: Array, tags: Dictionary) -> bool:
	for t in list:
		if tags.has(t):
			return true
	return false


## Conteúdo de cada slot (sem o <g>).
static func render_slots(cat: Dictionary, ch: Dictionary, pose: Dictionary, view: String = "side") -> Dictionary:
	var limbs := pose_limbs(cat, ch, pose)
	var parts := equipped_parts(cat, ch)
	var tags := {}
	for p in parts:
		for t in p.asset.get("tags", []):
			tags[t] = true
	var skin: String = ch.skin
	var skin_far := PalitoMath.dk(skin)
	var out := {}

	_add(out, "arm_far", PalitoMath.tube(limbs.arm_far, ARM_W, skin_far))
	_add(out, "leg_far", PalitoMath.tube(limbs.leg_far, LEG_W, skin_far))
	var neck: Array[PackedFloat64Array] = [PalitoMath.pt(100.0, 112.0), PalitoMath.pt(100.0, 140.0)]
	_add(out, "torso", PalitoMath.tube(neck, 7.0, skin) + '<rect x="89" y="134" width="22" height="84" rx="10" fill="%s" stroke="%s" stroke-width="%s"/>' % [skin, PalitoMath.INK, PalitoMath.num(PalitoMath.LW)])
	_add(out, "leg_near", PalitoMath.tube(limbs.leg_near, LEG_W, skin))
	_add(out, "arm_near", PalitoMath.tube(limbs.arm_near, ARM_W, skin))
	_add(out, "head", '<circle cx="100" cy="76" r="44" fill="%s" stroke="%s" stroke-width="%s"/>' % [skin, PalitoMath.INK, PalitoMath.num(PalitoMath.LW)])

	for p in parts:
		var asset: Dictionary = p.asset
		if _hidden(asset.get("hidden_by", []), tags):
			continue
		for layer: Dictionary in asset.layers:
			if _hidden(layer.get("hidden_by", []), tags):
				continue
			var k := _slot_colors(layer.slot, layer.type, p.color, skin)
			_add(out, layer.slot, _render_layer(layer, view, k, limbs, pose))
	return out


static func _add(out: Dictionary, slot: String, s: String) -> void:
	if s != "":
		out[slot] = out.get(slot, "") + s


## Personagem numa pose: sombra + grupo do corpo, sem o <svg> externo.
static func render_character(cat: Dictionary, ch: Dictionary, pose: Dictionary, view: String = "side", ids: bool = false) -> String:
	var slots := render_slots(cat, ch, pose, view)
	var head := "rotate(%s 100 120)" % PalitoMath.fmt(pose.tilt)
	var out := '<ellipse cx="100" cy="305" rx="%s" ry="%s" fill="#000" opacity=".12"/>' % [PalitoMath.fmt(42.0 * pose.shadow), PalitoMath.fmt(6.0 * pose.shadow)]
	out += '<g transform="rotate(%s 100 300) translate(0 %s)">' % [PalitoMath.fmt(pose.lean), PalitoMath.fmt(pose.bob)]
	for entry: Array in SLOTS:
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
			parts.append(render_character(cat, ch, PalitoPixel.snap_pose(pose, 356.0 * s) if snap else pose, view, ids))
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
