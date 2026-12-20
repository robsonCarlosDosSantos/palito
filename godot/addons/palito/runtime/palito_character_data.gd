@tool
class_name PalitoCharacterData
extends Resource
## Personagem: só escolhas (ids e cores). Mesmo formato de character.json (docs/ARCHITECTURE.md).

const FORMAT := "palito.character/1"
const SINGLE_CATEGORIES: Array[String] = ["hair", "hat", "face", "top", "bottom", "shoes"]
const REQUIRED: Array[String] = ["face", "shoes"]

@export var name: String = ""
@export var body: String = "default"
@export var skin: Color = Color.WHITE
## {hair: {id, color} | null, hat, face, top, bottom, shoes, accessories: [{id, color?}]}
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
