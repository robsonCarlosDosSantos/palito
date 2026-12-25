extends RefCounted
## Baker, cache, PalitoCharacterData e PalitoCharacter.

const CACHE_DIR := "user://palito_test_cache/"

var _fails := PackedStringArray()
var _total := 0


func _check(cond: bool, what: String) -> void:
	_total += 1
	if not cond:
		_fails.append(what)


func _load(name: String) -> PalitoCharacterData:
	return PalitoCharacterData.from_json(FileAccess.get_file_as_string("res://tests/data/fixtures/%s.json" % name))


func run() -> Dictionary:
	var cat := PalitoLibrary.catalog()
	var tree := Engine.get_main_loop() as SceneTree

	# --- Scripts da demo carregam (erros de parse aparecem no log e o runner falha) ---
	for path in ["res://addons/palito/plugin.gd", "res://addons/palito/editor/palito_pregen.gd", "res://scenes/main.gd", "res://scenes/player.gd", "res://scenes/customizer.gd", "res://tests/customizer_smoke.gd", "res://bench/bench.gd", "res://tests/demo_smoke.gd"]:
		_check(load(path) is GDScript, "carrega " + path)

	var cust: GDScript = load("res://scenes/customizer.gd")
	_check(cust.slugify("Zé da Silva!") == "ze_da_silva" and cust.slugify("  ") == "meu_personagem", "slugify do nome do arquivo")

	# --- PalitoCharacterData ---
	var leo := _load("leo")
	var src: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://tests/data/fixtures/leo.json"))
	_check(leo.to_dict() == src, "to_dict reproduz o character.json")
	_check(PalitoCharacterData.from_json(leo.to_json()).to_dict() == src, "to_json ida e volta")
	_check(leo.canonical_json().begins_with('{"body":"default","format":"palito.character/1","name":"Léo","parts":{"accessories":[]'), "canonical_json ordena chaves: " + leo.canonical_json().left(90))
	_check(leo.validate(cat).is_empty(), "fixture válida: %s" % [leo.validate(cat)])
	var bad := _load("leo")
	bad.parts.face = {"id": "nope"}
	bad.parts.hat = {"id": "happy", "color": "#FFF"}
	bad.parts.erase("shoes")
	var errs := bad.validate(cat)
	_check(errs.size() == 4, "validate acha 4 problemas: %s" % [errs])
	_check(" ".join(errs).contains('peça desconhecida "nope"'), "id inexistente")
	_check(" ".join(errs).contains("é da categoria face"), "categoria errada")
	_check(" ".join(errs).contains('cor inválida "#FFF"'), "cor inválida")

	# --- Edição (mesmas regras da web) ---
	var ed := _load("leo")
	ed.set_part(cat, "hat", "cap")
	_check(ed.parts.hat == {"id": "cap", "color": cat.assets.cap.default_color}, "chapéu novo vem com a cor padrão")
	ed.set_color("hat", "#3F6FA8")
	ed.set_part(cat, "hat", "beanie")
	_check(ed.parts.hat == {"id": "beanie", "color": "#3f6fa8"}, "trocar de peça mantém a cor")
	ed.set_part(cat, "face", "")
	_check(ed.parts.face != null, "rosto é obrigatório")
	ed.set_part(cat, "hat", "")
	_check(ed.parts.hat == null, "chapéu pode sair")
	ed.toggle_accessory(cat, "scarf")
	ed.toggle_accessory(cat, "backpack")
	_check(ed.parts.accessories.map(func(a: Dictionary) -> String: return a.id) == ["backpack", "scarf"], "acessórios em ordem de id")
	_check(ed.parts.accessories[0].color == ed.parts.accessories[1].color, "acessório novo herda a cor do outro")
	ed.toggle_accessory(cat, "scarf")
	_check(not ed.has_accessory("scarf") and ed.has_accessory("backpack"), "desliga acessório")
	ed.set_color("skin", "#8a5a3b")
	_check(PalitoCharacterData.color_hex(ed.skin) == "#8a5a3b", "cor da pele")
	_check(not ed.to_dict().parts.has("species"), "sem tipo, o JSON não ganha chave nova")
	ed.set_part(cat, "top", "ribs")  # sem cor própria: o conjunto não mexe
	var hair_color: Variant = ed.parts.hair.duplicate() if ed.parts.get("hair") is Dictionary else null
	ed.apply_color_set(cat, "team_blue")
	_check(ed.to_dict().parts.shoes.color == cat.color_sets.team_blue.colors.shoes and not ed.to_dict().parts.top.has("color") and ed.parts.get("hair") == hair_color, "apply_color_set pinta só as roupas coloríveis")
	_check(ed.has_color_set(cat, "team_blue") and not ed.has_color_set(cat, "ocean") and ed.validate(cat).is_empty(), "has_color_set reconhece o conjunto")
	ed.set_part(cat, "species", "cat")
	_check(ed.to_dict().parts.species == {"id": "cat", "color": "#f7a8b8"}, "set_part liga o tipo")
	_check(ed.skin_palette(cat).has("#ff9f4a") and not leo.skin_palette(cat).has("#ff9f4a"), "tons do conjunto só com ele em uso")
	_check(not ed.to_dict().parts.has("item"), "mãos livres: o JSON não ganha chave nova")
	ed.set_part(cat, "item", "sword")
	_check(ed.to_dict().parts.item == {"id": "sword", "color": "#3f6fa8"}, "set_part põe o item na mão")
	_check(ed.validate(cat).is_empty(), "personagem editado continua válido")
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	var ok_random := true
	var seen_kinds := {}
	for i in 150:
		var r := PalitoCharacterData.random(cat, rng)
		if not r.validate(cat).is_empty():
			ok_random = false
		var kinds := {}
		for c in PalitoCharacterData.SINGLE_CATEGORIES:
			if r.parts.get(c) is Dictionary:
				kinds[PalitoCharacterData.kind_of(cat, r.parts[c].id)] = true
		kinds.erase("")
		seen_kinds.merge(kinds)
		if kinds.size() > 1:
			ok_random = false
	_check(ok_random, "150 personagens sorteados são válidos e não misturam conjuntos")
	_check(seen_kinds.size() == 8, "o sorteio alcança os 8 conjuntos: %s" % [seen_kinds.keys()])

	# --- Baker e cache ---
	var baker := PalitoBaker.new(cat, CACHE_DIR)
	baker.cache.clear()
	var frames := await baker.bake(leo, {"height": 128})
	_check(frames != null, "bake devolve SpriteFrames")
	if frames != null:
		var meta: Dictionary = frames.get_meta("palito")
		var anims := baker.resolve_animations(PackedStringArray(), "side")
		_check(Array(frames.get_animation_names()).size() == anims.size(), "uma animação por linha (%d)" % anims.size())
		_check(not frames.has_animation("default"), "sem a animação default")
		_check(frames.get_frame_count("walk") == 8, "walk com 8 quadros")
		_check(is_equal_approx(frames.get_animation_speed("walk"), 8.0 / 0.9), "fps = frames / duration")
		_check(meta.cell == [80, 128], "célula 80 × 128: %s" % [meta.cell])
		var atlas := frames.get_frame_texture("walk", 3) as AtlasTexture
		var row := anims.find("walk")
		_check(atlas.region == Rect2(3 * 80, row * 128, 80, 128), "região do quadro: %s" % atlas.region)
		_check(atlas.atlas.get_width() >= 8 * 80 - 1 and atlas.atlas.get_height() >= anims.size() * 128 - 1, "tamanho da folha")
		_check(not baker.last_stats.cached, "primeiro bake sem cache")
		var key: String = baker.last_stats.key
		_check(FileAccess.file_exists(CACHE_DIR + key + ".png") and FileAccess.file_exists(CACHE_DIR + key + ".json"), "cache salvo em disco")
		var again := await baker.bake(leo, {"height": 128})
		_check(baker.last_stats.cached and again != null, "segundo bake vem do cache")
		_check(baker.last_stats.key == key, "mesma chave para o mesmo personagem")
		var other := _load("leo")
		other.skin = Color("#a8694a")
		_check(baker.cache_key(other, anims, 128, "side") != key, "a chave muda com o personagem")
		_check(baker.cache_key(leo, anims, 96, "side") != key, "a chave muda com a altura")
	print("PALITO_EXPECT_ERROR: Palito: personagem inválido")
	_check(await baker.bake(bad, {}) == null, "personagem inválido não gera folha")

	# --- Pré-geração (4.3): folhas em baked_dir são usadas sem baking e sem escrever no cache ---
	const PREGEN := "user://palito_pregen_test/"
	PalitoCache.new(PREGEN).clear()
	var pre: Dictionary = await PalitoPregen.run("res://tests/data/fixtures", [96] as Array[int], PREGEN, PackedStringArray(["idle", "walk"]))
	_check(pre.errors.is_empty() and pre.baked == DirAccess.get_files_at("res://tests/data/fixtures").size(), "pré-gera todas as fixtures: %d, erros %s" % [pre.baked, pre.errors])
	var before := DirAccess.get_files_at(CACHE_DIR).size()
	baker.cache.baked_dir = PREGEN
	var pre_frames := await baker.bake(leo, {"height": 96, "animations": PackedStringArray(["idle", "walk"])})
	_check(pre_frames != null and baker.last_stats.cached, "usa a folha pré-gerada")
	_check(DirAccess.get_files_at(CACHE_DIR).size() == before, "nada escrito no cache do usuário")
	baker.cache.baked_dir = ""
	var missing: Dictionary = await PalitoPregen.run("res://nao_existe", [96] as Array[int], PREGEN)
	_check(missing.errors.size() == 1, "pasta inexistente vira erro")
	PalitoCache.new(PREGEN).clear()

	# Limpeza por tamanho: com limite 1 byte, apaga tudo.
	_check(baker.cache.cleanup(1) >= 2, "cleanup apaga os mais antigos")
	_check(DirAccess.get_files_at(CACHE_DIR).is_empty(), "pasta vazia após cleanup")

	# Páginas acima de 16384 px (só metadados; rasterizar seria pesado demais para o teste).
	var sheet := PalitoRenderer.render_sheet(cat, leo.to_dict(), PackedStringArray(["idle", "walk"]), "side", 8400.0)
	_check(sheet.pages.size() == 2 and sheet.meta.animations.walk.page == 1 and sheet.meta.animations.walk.row == 0, "paginação por animação")
	var img_a := Image.create(16, 32, false, Image.FORMAT_RGBA8)
	var img_b := Image.create(16, 32, false, Image.FORMAT_RGBA8)
	var paged := PalitoBaker.build_sprite_frames([img_a, img_b], {"cell": [2, 32], "origin": [1, 30], "animations": {"a": {"page": 0, "row": 0, "frames": 8, "fps": 8.0, "loop": true}, "b": {"page": 1, "row": 0, "frames": 2, "fps": 4.0, "loop": false}}})
	var tb := paged.get_frame_texture("b", 1) as AtlasTexture
	_check(tb.atlas != (paged.get_frame_texture("a", 0) as AtlasTexture).atlas and tb.region == Rect2(2, 0, 2, 32), "uma textura por página")
	_check(not paged.get_animation_loop("b"), "loop vem dos metadados")

	# --- PalitoCharacter ---
	var node := PalitoCharacter.new()
	node.target_height = 96
	node.character = _load("kai")
	tree.root.add_child(node)
	var timeout := tree.create_timer(10.0)
	while not node.is_baked and timeout.time_left > 0.0:
		await tree.process_frame
	_check(node.is_baked, "PalitoCharacter emite baked em até 10 s")
	if node.is_baked:
		var s := 96.0 / 356.0
		_check(not node.centered and node.offset.is_equal_approx(-Vector2(110.0 * s, 336.0 * s)), "offset põe o pé na posição do nó: %s" % node.offset)
		_check(node.is_playing() and node.animation == &"idle", "toca a animação inicial")
		node.facing = -1
		_check(node.scale.x == -1.0, "facing = -1 espelha com scale.x")
		node.facing = 1
		_check(node.attack_animation() == &"punch", "sem item, soco")
		await _hand(node, cat)
	node.queue_free()
	baker.cache.clear()
	PalitoCache.new().cleanup()  # não deixa o cache padrão crescer por causa do teste
	return {"name": "runtime", "total": _total, "failures": _fails}


## hand_transform() tem que cair no desenho: o centro da estrela da varinha é amarelo em qualquer pose.
func _hand(node: PalitoCharacter, cat: Dictionary) -> void:
	node.character = node.character.duplicate(true)
	node.character.set_part(cat, "item", "sword")
	_check(node.attack_animation() == &"attack_sword", "espada, golpe")
	node.character.set_part(cat, "item", "wand")
	_check(node.attack_animation() == &"shoot", "varinha, tiro")
	node.target_height = 356
	await node.baked
	_check(absf(node.standing_height() - 264.0) < 0.01, "altura do corpo padrão: %s" % node.standing_height())
	_check_hand(node)
	var child: PalitoCharacterData = node.character.duplicate(true)
	child.body = "child"
	node.character = child
	await node.baked
	_check(node.standing_height() < 230.0, "a criança é mais baixa: %s" % node.standing_height())
	_check_hand(node)
	node.view = "front"
	await node.baked
	_check(node.sprite_frames.has_animation(&"talk") and not node.sprite_frames.has_animation(&"walk"), "de frente, só as animações da vista")
	_check(node.animation == &"idle", "trocar de vista volta para idle: %s" % node.animation)
	_check_hand(node, [&"idle", &"talk", &"wave", &"cheer"])
	node.view = "side"
	await node.baked
	_check(node.sprite_frames.has_animation(&"walk"), "volta para a vista lateral")


func _check_hand(node: PalitoCharacter, anims: Array[StringName] = [&"idle", &"run", &"attack_sword", &"shoot"]) -> void:
	node.pause()
	var wrong := PackedStringArray()
	for anim in anims:
		for i in node.sprite_frames.get_frame_count(anim):
			node.animation = anim
			node.frame = i
			var at := node.hand_transform() * Vector2(17, 0) - node.offset
			var tex := node.sprite_frames.get_frame_texture(anim, i) as AtlasTexture
			var c := tex.get_image().get_pixelv(Vector2i(at.floor()))
			if c.to_html(false) != "ffd23f":
				wrong.append("%s[%d] %s" % [anim, i, c.to_html()])
	_check(wrong.is_empty(), "hand_transform acompanha a mão (%s): %s" % [node.character.body, ", ".join(wrong)])
