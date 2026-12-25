extends SceneTree
## Fumaça da demo: carrega a cena, anda, corre, pula e ataca com input simulado e verifica as animações.
## Com janela (não headless), salva capturas em user://demo_smoke_<n>.png.
## Uso: godot --path godot/demo -s res://tests/demo_smoke.gd

const ARENA := Vector2(250, 600)

var _seen := {}


func _initialize() -> void:
	_run.call_deferred()


func _wait(frames: int) -> void:
	for i in frames:
		await physics_frame
		var p := current_scene.get_node("Player")
		_seen[String(p.sprite.animation)] = true


## Põe o inimigo parado num trecho sem objetos nem outros inimigos, e o jogador à esquerda dele, pronto.
func _face_off(p: CharacterBody2D, enemy: CharacterBody2D, distance: float) -> void:
	enemy.speed = 0.0
	enemy.patrol = 0.0
	p.position = ARENA - Vector2(distance, 0)
	p.velocity = Vector2.ZERO
	await _wait(5)
	enemy.position = ARENA
	while p._stun > 0.0:
		await physics_frame
	p.position = ARENA - Vector2(distance, 0)
	p.velocity = Vector2.ZERO
	p.sprite.facing = 1


func _shot(n: int) -> void:
	if DisplayServer.get_name() == "headless":
		return
	await process_frame
	RenderingServer.force_draw()  # janela encoberta não redesenha sozinha
	var path := OS.get_user_data_dir() + "/demo_smoke_%d.png" % n
	root.get_texture().get_image().save_png(path)
	print("captura: " + path)


func _run() -> void:
	change_scene_to_file("res://scenes/main.tscn")
	await process_frame
	await process_frame
	var p: CharacterBody2D = current_scene.get_node("Player")
	var t := create_timer(15.0)
	while not p.sprite.is_baked and t.time_left > 0.0:
		await process_frame
	if not p.sprite.is_baked:
		print("PALITO_RESULT fail (sem baking)")
		quit(1)
		return
	await _wait(40)
	await _shot(0)
	var start := p.position
	var villager: AnimatedSprite2D = current_scene.get_node("Villager")  # sem citar PalitoCharacter: este script compila antes do autoload
	while not villager.is_baked and t.time_left > 0.0:
		await process_frame
	p.position = villager.position + Vector2(100, 0)
	await _wait(60)
	await _shot(7)
	var talked: bool = villager.view == "front" and villager.animation == &"talk"
	p.position = start
	await _wait(10)
	var x0 := p.position.x
	Input.action_press("move_right")
	await _wait(30)
	await _shot(1)
	Input.action_press("run")
	await _wait(40)
	Input.action_press("jump")
	await _wait(10)
	await _shot(2)
	Input.action_release("jump")
	await _wait(50)
	Input.action_release("run")
	Input.action_release("move_right")
	Input.action_press("move_left")
	await _wait(20)
	var facing_left: bool = p.sprite.facing == -1
	Input.action_release("move_left")
	await _wait(60)
	await _shot(3)
	# troca de personagem
	var ev := InputEventAction.new()
	ev.action = "switch_character"
	ev.pressed = true
	Input.parse_input_event(ev)
	await _wait(5)
	var t2 := create_timer(15.0)
	while (not p.sprite.is_baked or p.sprite.character.name != "Nina") and t2.time_left > 0.0:
		await process_frame
	await _wait(20)
	await _shot(4)
	# ataques: Tom acerta de longe com a pistola; Iara, de perto com a espada
	var andou := p.position.x - x0
	var beaten := PackedStringArray()
	var missed := false
	# a capa voa: a Cora corre
	current_scene._select(9)
	await p.sprite.baked
	Input.action_press("move_right")
	Input.action_press("run")
	await _wait(30)
	await _shot(8)
	Input.action_release("run")
	Input.action_release("move_right")
	# agachar: cabe embaixo da plataforma baixa, não levanta lá dentro e sai engatinhando
	for enemy in get_nodes_in_group("enemies"):
		enemy.process_mode = Node.PROCESS_MODE_DISABLED  # a gosma patrulha bem ali
	while p._stun > 0.0:
		await physics_frame
	p.position = Vector2(300, 600)
	p.velocity = Vector2.ZERO
	await _wait(5)
	Input.action_press("crouch")
	await _wait(5)
	var still := p.position.x
	Input.action_press("move_right")
	await _wait(20)
	var crouched: bool = p.sprite.animation == &"crouch" and absf(p.position.x - still) < 2.0
	await _shot(9)
	p.position = Vector2(560, 600)  # embaixo da plataforma de x 420 a 640
	await _wait(3)
	Input.action_release("crouch")
	await _wait(10)
	crouched = crouched and p.sprite.animation == &"crouch"
	await _wait(110)
	crouched = crouched and p.position.x > 660.0 and p.sprite.animation != &"crouch"
	Input.action_release("move_right")
	for enemy in get_nodes_in_group("enemies"):
		enemy.process_mode = Node.PROCESS_MODE_INHERIT
	print("agachou: ", crouched, " (x ", roundf(p.position.x), ")")
	# encostar de lado machuca, sem empurrar o inimigo
	var hurt := false
	for enemy in get_nodes_in_group("enemies"):
		if not is_instance_valid(enemy) or enemy.creature.kind != "crawler":
			continue
		await _face_off(p, enemy, 110.0)
		var foe_x: float = enemy.position.x
		Input.action_press("move_right")
		for i in 90:
			await physics_frame
			hurt = hurt or p._stun > 0.0
		hurt = hurt and absf(enemy.position.x - foe_x) < 5.0
		Input.action_release("move_right")
		enemy.queue_free()  # libera o trecho para os próximos
	print("inimigo machuca ao encostar: ", hurt)
	# (a gosma é a mais baixa: o tiro precisa pegar nela também)
	# (a rasteira passa por baixo do voador, que depois cai com um tiro)
	for a: Array in [[6, "flyer", 240.0], [6, "slime", 240.0], [5, "monster", 90.0], [5, "bot", 65.0]]:
		current_scene._select(a[0])
		await p.sprite.baked
		for enemy in get_nodes_in_group("enemies"):
			if not is_instance_valid(enemy) or enemy.creature.kind != a[1]:
				continue
			if a[1] == "flyer":
				await _face_off(p, enemy, 65.0)
				Input.action_press("crouch")
				await _wait(3)
				p.attack()
				await _wait(30)
				Input.action_release("crouch")
				missed = p._attack == &"" and not enemy.defeated
			await _face_off(p, enemy, a[2])
			if a[1] == "bot":
				Input.action_press("crouch")  # agachada, a Iara dá uma rasteira mesmo com a espada
			await _wait(5)
			Input.action_press("attack")
			await _wait(1)
			Input.action_release("attack")
			await _wait(14)
			await _shot(a[0])
			await _wait(25)
			Input.action_release("crouch")
			if not is_instance_valid(enemy) or enemy.defeated:
				beaten.append(a[1])
			if is_instance_valid(enemy):
				enemy.queue_free()
	var need := ["idle", "walk", "run", "jump_up", "jump_fall", "land", "crouch", "sweep", "attack_sword", "shoot"]
	var missing := need.filter(func(a: String) -> bool: return not _seen.has(a))
	print("conversou de frente: ", talked)
	print("derrotados: ", beaten, "; rasteira passou por baixo do voador: ", missed)
	print("animações vistas: ", _seen.keys())
	print("andou %.0f px, virou para a esquerda: %s, personagem: %s" % [andou, facing_left, p.sprite.character.name])
	var ok: bool = missing.is_empty() and andou > 100.0 and facing_left and beaten.size() == 4 and talked and hurt and crouched and missed
	print("PALITO_RESULT " + ("ok" if ok else "fail (faltam %s)" % [missing]))
	quit(0 if ok else 1)
