@tool
class_name PalitoCharacterData
extends Resource
## Personagem: só escolhas (ids e cores). Mesmo formato de character.json (docs/ARCHITECTURE.md).

const FORMAT := "palito.character/1"
const SINGLE_CATEGORIES: Array[String] = ["species", "hair", "hat", "face", "top", "bottom", "shoes", "item"]
const REQUIRED: Array[String] = ["face", "shoes"]

@export var name: String = ""
@export var body: String = "default"
@export var skin: Color = Color.WHITE
## {species?: {id, color}, hair: {id, color} | null, hat, face, top, bottom, shoes, item?, accessories: [{id, color?}]}
@export var parts: Dictionary = {}


static func from_json(text: String) -> PalitoCharacterData:
	var d: Variant = JSON.parse_string(text)
	if not d is Dictionary:
		push_error("Palito: JSON de personagem inválido")
		return null
	return from_dict(d)


static func from_dict(d: Dictionary) -> PalitoCharacterData:
	var c := PalitoCharacterData.new()
	c.name = str(d.get("name", ""))
	c.body = str(d.get("body", "default"))
	c.skin = Color.html(str(d.get("skin", "#ffffff")))
	c.parts = (d.get("parts", {}) as Dictionary).duplicate(true)
	return c


static func color_hex(c: Color) -> String:
	return "#%02x%02x%02x" % [roundi(c.r * 255.0), roundi(c.g * 255.0), roundi(c.b * 255.0)]


static func _clean_part(p: Variant) -> Variant:
	if not p is Dictionary:
		return null
	var out := {"id": str(p.id)}
	if p.has("color"):
		out["color"] = str(p.color).to_lower()
	return out


## Dicionário no formato de character.json (o que o renderizador recebe).
func to_dict() -> Dictionary:
	var p := {}
	for c in SINGLE_CATEGORIES:
		p[c] = _clean_part(parts.get(c))
	for c: String in ["species", "item"]:
		if p[c] == null:
			p.erase(c)  # opcionais: quem não usa continua com o mesmo JSON
	var acc: Array = []
	for a in parts.get("accessories", []):
		acc.append(_clean_part(a))
	p["accessories"] = acc
	var d := {"format": FORMAT}
	if name != "":
		d["name"] = name
	d["body"] = body
	d["skin"] = color_hex(skin)
	d["parts"] = p
	return d


func to_json() -> String:
	return JSON.stringify(to_dict(), "  ", false) + "\n"


## Chaves ordenadas, sem espaços e cores em #rrggbb minúsculo: base da chave de cache.
func canonical_json() -> String:
	return _canonical(to_dict())


static func _canonical(v: Variant) -> String:
	if v is Dictionary:
		var keys: Array = v.keys()
		keys.sort()
		var items := PackedStringArray()
		for k in keys:
			items.append(JSON.stringify(str(k)) + ":" + _canonical(v[k]))
		return "{" + ",".join(items) + "}"
	if v is Array:
		var items := PackedStringArray()
		for x in v:
			items.append(_canonical(x))
		return "[" + ",".join(items) + "]"
	return JSON.stringify(v)


## Lista de problemas (vazia = válido): id inexistente, categoria errada, cor inválida.
func validate(catalog: Dictionary) -> PackedStringArray:
	var errors := PackedStringArray()
	var hex := RegEx.create_from_string("^#[0-9a-f]{6}$")
	if not (catalog.get("bodies", {}) as Dictionary).has(body):
		errors.append('corpo desconhecido: "%s"' % body)
	for c in SINGLE_CATEGORIES:
		var p: Variant = parts.get(c)
		if p == null:
			if c in REQUIRED:
				errors.append('falta a peça obrigatória "%s"' % c)
			continue
		_check_part(catalog, p, c, hex, errors)
	for a in parts.get("accessories", []):
		_check_part(catalog, a, "accessory", hex, errors)
	for k in parts.keys():
		if not k in SINGLE_CATEGORIES and k != "accessories":
			errors.append('categoria desconhecida: "%s"' % k)
	return errors


func _check_part(catalog: Dictionary, p: Variant, category: String, hex: RegEx, errors: PackedStringArray) -> void:
	if not p is Dictionary or not p.has("id"):
		errors.append('%s: peça sem id' % category)
		return
	var asset := PalitoRenderer.find_asset(catalog, str(p.id))
	if asset.is_empty():
		errors.append('%s: peça desconhecida "%s"' % [category, p.id])
	elif asset.category != category:
		errors.append('%s: "%s" é da categoria %s' % [category, p.id, asset.category])
	if p.has("color") and hex.search(str(p.color)) == null:
		errors.append('%s: cor inválida "%s"' % [category, p.color])


# --- Edição (mesmas regras de apps/web/src/character.ts) ---

## Corpos do catálogo, com o padrão primeiro.
static func bodies_of(catalog: Dictionary) -> PackedStringArray:
	var out := PackedStringArray(["default"])
	for id: String in catalog.get("bodies", {}):
		if id != "default":
			out.append(id)
	return out


## Ids das peças de uma categoria, na ordem do catálogo.
static func assets_of(catalog: Dictionary, category: String) -> PackedStringArray:
	var out := PackedStringArray()
	for id: String in catalog.get("assets", {}):
		if catalog.assets[id].category == category:
			out.append(id)
	return out


## Etiqueta kind_* da peça ("" se não tem): as que têm a mesma formam um conjunto.
static func kind_of(catalog: Dictionary, id: String) -> String:
	for tag: String in PalitoRenderer.find_asset(catalog, id).get("tags", []):
		if tag.begins_with("kind_"):
			return tag
	return ""


## Tons de pele: os de gente e os dos conjuntos em uso.
func skin_palette(catalog: Dictionary) -> Array:
	var out: Array = (catalog.palettes.skin as Array).duplicate()
	for c in SINGLE_CATEGORIES:
		var part: Variant = parts.get(c)
		if part is Dictionary:
			for color: String in catalog.palettes.get(kind_of(catalog, part.id), []):
				if not color in out:
					out.append(color)
	return out


## Equipa a peça (ou remove, com id vazio), mantendo a cor atual se houver. Obrigatórias não somem.
func set_part(catalog: Dictionary, category: String, id: String) -> void:
	if id == "":
		if not category in REQUIRED:
			parts[category] = null
		return
	var asset := PalitoRenderer.find_asset(catalog, id)
	if asset.is_empty():
		push_error('Palito: peça desconhecida "%s"' % id)
		return
	var prev: Variant = parts.get(category)
	var part := {"id": id}
	if asset.colorable:
		part["color"] = prev.color if prev is Dictionary and prev.has("color") else str(asset.get("default_color", "#1d1d22"))
	parts[category] = part


## Cor de uma categoria, ou da pele com category "skin".
func set_color(category: String, color: String) -> void:
	if category == "skin":
		skin = Color.html(color)
	elif parts.get(category) is Dictionary and parts[category].has("color"):
		parts[category]["color"] = color.to_lower()


## Ids dos conjuntos de cores prontos, na ordem do catálogo.
static func color_sets_of(catalog: Dictionary) -> PackedStringArray:
	return PackedStringArray((catalog.get("color_sets", {}) as Dictionary).keys())


## Pinta roupas, chapéu, item e acessórios com um conjunto pronto ("forest", "team_blue"…).
## A pele, o tipo, o cabelo e o rosto ficam como estão.
func apply_color_set(catalog: Dictionary, id: String) -> void:
	var sets: Dictionary = catalog.get("color_sets", {})
	if not sets.has(id):
		push_error('Palito: conjunto de cores desconhecido "%s"' % id)
		return
	var colors: Dictionary = sets[id].colors
	for c: String in ["hat", "top", "bottom", "shoes", "item"]:
		_paint(catalog, parts.get(c), colors[c])
	for a: Variant in parts.get("accessories", []):
		_paint(catalog, a, colors.accessory)


static func _paint(catalog: Dictionary, part: Variant, color: String) -> void:
	if part is Dictionary and PalitoRenderer.find_asset(catalog, str(part.id)).get("colorable", false):
		part["color"] = color


## O personagem já está com as cores do conjunto? Sem nada para pintar, nunca está.
func has_color_set(catalog: Dictionary, id: String) -> bool:
	var list: Array = (parts.get("accessories", []) as Array).duplicate()
	for c: String in ["hat", "top", "bottom", "shoes", "item"]:
		list.append(parts.get(c))
	if not list.any(func(p: Variant) -> bool: return p is Dictionary and PalitoRenderer.find_asset(catalog, str(p.id)).get("colorable", false)):
		return false
	var painted: PalitoCharacterData = from_dict(to_dict())
	painted.apply_color_set(catalog, id)
	return painted.canonical_json() == canonical_json()


func has_accessory(id: String) -> bool:
	for a in parts.get("accessories", []):
		if a.id == id:
			return true
	return false


## Liga/desliga um acessório; a lista fica em ordem alfabética de id.
func toggle_accessory(catalog: Dictionary, id: String) -> void:
	var list: Array = parts.get("accessories", []).duplicate(true)
	for i in list.size():
		if list[i].id == id:
			list.remove_at(i)
			parts["accessories"] = list
			return
	var asset := PalitoRenderer.find_asset(catalog, id)
	if asset.is_empty():
		push_error('Palito: peça desconhecida "%s"' % id)
		return
	var color := str(asset.get("default_color", "#1d1d22"))
	for a in list:
		if a.has("color"):
			color = a.color
			break
	list.append({"id": id, "color": color} if asset.colorable else {"id": id})
	list.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return str(a.id) < str(b.id))
	parts["accessories"] = list


func set_accessory_color(id: String, color: String) -> void:
	for a in parts.get("accessories", []):
		if a.id == id and a.has("color"):
			a.color = color.to_lower()


## Personagem sorteado com as peças e paletas do catálogo. Metade usa um conjunto de
## cores pronto. Um em cada quatro é de um conjunto kind_*
## (robô, gato…); os demais não usam peças de conjunto.
static func random(catalog: Dictionary, rng: RandomNumberGenerator) -> PalitoCharacterData:
	var cols: Array = catalog.get("palettes", {}).get("general", ["#1d1d22"])
	var skins: Array = (catalog.get("palettes", {}).get("skin", ["#ffffff"]) as Array).slice(0, 5)
	var pick := func(a: Array) -> Variant: return a[rng.randi() % a.size()]
	var part := func(category: String) -> Variant:
		var ids := Array(assets_of(catalog, category)).filter(func(id: String) -> bool: return kind_of(catalog, id) == "")
		if ids.is_empty():
			return null
		var id: String = pick.call(ids)
		return {"id": id, "color": pick.call(cols)} if catalog.assets[id].colorable else {"id": id}
	var d := PalitoCharacterData.new()
	d.skin = Color.html(pick.call(skins))
	var top: Variant = part.call("top")
	d.parts = {
		"hair": null if rng.randf() < 0.12 else part.call("hair"),
		"hat": null if rng.randf() < 0.5 else part.call("hat"),
		"face": part.call("face"),
		"top": top,
		"bottom": null if top is Dictionary and top.id == "dress" else part.call("bottom"),
		"shoes": part.call("shoes"),
		"accessories": [],
	}
	var special := rng.randf() < 0.25
	if special:
		var kinds := {}
		for id: String in catalog.assets:
			kinds[kind_of(catalog, id)] = true
		kinds.erase("")
		var kind: String = pick.call(kinds.keys())
		d.skin = Color.html(pick.call(catalog.palettes.get(kind, skins)))
		d.parts["hat"] = null
		for c in SINGLE_CATEGORIES:
			for id in assets_of(catalog, c):
				if kind_of(catalog, id) == kind:
					d.parts[c] = null
					d.set_part(catalog, c, id)
					if c == "species":
						d.parts["hair"] = null
	for id in assets_of(catalog, "accessory"):
		if rng.randf() < 0.22:
			d.toggle_accessory(catalog, id)
	var acc_color: String = pick.call(cols)
	d.set_all_accessory_colors(acc_color)
	if rng.randf() < 0.2:
		d.parts["item"] = part.call("item")
	if rng.randf() < 0.3:
		d.body = pick.call(Array(bodies_of(catalog).slice(1)))
	var sets := Array(color_sets_of(catalog))
	if not special and not sets.is_empty() and rng.randf() < 0.5:
		d.apply_color_set(catalog, pick.call(sets))
	return d


func set_all_accessory_colors(color: String) -> void:
	for a in parts.get("accessories", []):
		if a.has("color"):
			a.color = color
