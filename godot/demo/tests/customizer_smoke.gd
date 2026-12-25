extends SceneTree
## Fumaça da personalização (4.4): troca peças e cores pela UI, salva, confere o JSON e entra na demo
## com o personagem novo. Com janela, salva capturas em user://customizer_<n>.png.
## Uso: godot --path godot/demo -s res://tests/customizer_smoke.gd

const NAME := "Teste Fumaça"


func _initialize() -> void:
	_run.call_deferred()


func _shot(n: int) -> void:
	if DisplayServer.get_name() == "headless":
		return
	for i in 3:
		await process_frame
	var path := OS.get_user_data_dir() + "/customizer_%d.png" % n
	root.get_texture().get_image().save_png(path)
	print("captura: " + path)


func _wait_baked(c: Node) -> bool:
	var t := create_timer(10.0)
	while not c._sprite.is_baked and t.time_left > 0.0:
		await process_frame
	for i in 5:
		await process_frame
	return c._sprite.is_baked


func _press(c: Node, text: String) -> bool:
	for b in c._options.get_children():
		if b is Button and b.text == text and not b.is_queued_for_deletion():
			b.pressed.emit()
			return true
	return false


func _open_tab(c: Node, category: String) -> void:
	for i in c.TABS.size():
		if c.TABS[i][0] == category:
			c._tabs.current_tab = i


func _run() -> void:
	var saved := "user://characters/teste_fumaca.json"
	DirAccess.remove_absolute(saved)
	change_scene_to_file("res://scenes/customizer.tscn")
	await process_frame
	await process_frame
	var c := current_scene
	var fails := PackedStringArray()
	if not await _wait_baked(c):
		fails.append("pré-visualização não fez o baking")
	await _shot(0)

	_open_tab(c, "body")
	await process_frame
	if not _press(c, "Criança") or c.data.body != "child":
		fails.append("opção Criança não funcionou")
	await process_frame
	_open_tab(c, "species")
	await process_frame
	if not _press(c, "Gato"):
		fails.append("opção Gato não encontrada")
	await process_frame
	await _wait_baked(c)
	await _shot(3)
	_open_tab(c, "hat")
	await process_frame
	if not _press(c, "Cartola"):
		fails.append("opção Cartola não encontrada")
	c._colors.get_child(9).pressed.emit()  # 10ª cor da paleta
	await process_frame
	_open_tab(c, "colors")
	await process_frame
	if not _press(c, "Oceano") or not c.data.has_color_set(PalitoLibrary.catalog(), "ocean"):
		fails.append("conjunto Oceano não funcionou")
	await _wait_baked(c)
	await _shot(4)
	_open_tab(c, "hat")
	await process_frame
	c._colors.get_child(9).pressed.emit()  # o ajuste fino vale por cima do conjunto
	await process_frame
	_open_tab(c, "accessory")
	await process_frame
	_press(c, "Mochila")
	_open_tab(c, "skin")
	await process_frame
	c._colors.get_child(3).pressed.emit()
	c._name.text = NAME
	c._name.text_changed.emit(NAME)
	await process_frame
	await _wait_baked(c)
	await _shot(1)

	var path: String = c._save()
	var d := PalitoCharacterData.from_json(FileAccess.get_file_as_string(path))
	var cat := PalitoLibrary.catalog()
	if path != saved:
		fails.append("caminho salvo: " + path)
	elif d == null or not d.validate(cat).is_empty():
		fails.append("JSON salvo inválido")
	else:
		if d.parts.species.id != "cat":
			fails.append("tipo salvo: %s" % [d.parts.species])
		if d.parts.hat.id != "top_hat" or d.parts.hat.color != cat.palettes.general[9]:
			fails.append("chapéu salvo: %s" % [d.parts.hat])
		if not d.has_accessory("backpack"):
			fails.append("mochila não salva")
		if PalitoCharacterData.color_hex(d.skin) != cat.palettes.skin[3]:
			fails.append("pele salva: " + PalitoCharacterData.color_hex(d.skin))
		if d.name != NAME:
			fails.append("nome salvo: " + d.name)

	c._play()
	for i in 5:
		await process_frame
	var p: Node = current_scene.get_node_or_null("Player")
	var t := create_timer(10.0)
	while p and not p.sprite.is_baked and t.time_left > 0.0:
		await process_frame
	if p == null or p.sprite.character.name != NAME:
		fails.append("a demo não começou com o personagem salvo")
	await _shot(2)

	DirAccess.remove_absolute(saved)
	load("res://scenes/main.gd").start_path = ""
	print("PALITO_RESULT " + ("ok" if fails.is_empty() else "fail %s" % [fails]))
	quit(0 if fails.is_empty() else 1)
