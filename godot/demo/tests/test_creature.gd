extends RefCounted
## Criaturas: paridade TS × GDScript com tests/golden/creatures/<tipo>.svg (um quadro por linha, tolerância
## 0,11, incluindo o corpo), nó PalitoCreature e o inimigo da demo contra um jogador de verdade.

const GOLDEN := "res://tests/data/golden/creatures/"
const STATES := [2411308865, 3526890094, 2620835066]
const Parity := preload("res://tests/test_parity.gd")
const Enemy := preload("res://scenes/enemy.gd")

var total := 0
var failures := PackedStringArray()


func _check(ok: bool, msg: String) -> void:
	total += 1
	if not ok:
		failures.append(msg)


func run() -> Dictionary:
	# estados fixos em packages/core/test/creature.test.ts
	var got := []
	for a: Array in [[0, 1], [0, 2], [5, 4294967295]]:
		got.append(int(PalitoCreatureRenderer.creature_rng(a[0], a[1]).next() * PalitoCreatureRenderer.TWO32))
	_check(got == STATES, "sorteio: %s × %s" % [got, STATES])

	var files := Array(DirAccess.get_files_at(GOLDEN)).filter(func(f: String) -> bool: return f.ends_with(".svg"))
	_check(files.size() == PalitoCreatureRenderer.KINDS.size(), "%d goldens para %d tipos" % [files.size(), PalitoCreatureRenderer.KINDS.size()])
	for kind in PalitoCreatureRenderer.KINDS:
		_parity(kind.id)

	await _node()
	await _enemy()
	await _quit()
	return {"name": "criaturas", "total": total, "failures": failures}


func _parity(kind: String) -> void:
	var lines := FileAccess.get_file_as_string(GOLDEN + kind + ".svg").split("\n", false)
	var acts := PalitoCreatureRenderer.ACTS
	_check(lines.size() == 16 * acts.size() + 2, "%s: %d linhas" % [kind, lines.size()])
	for i in lines.size() - 2:
		@warning_ignore("integer_division")
		var seed_i := i / acts.size() + 1
		var act := acts[i % acts.size()]
		var frame: int = (seed_i - 1) % int(act.frames)
		var d := PalitoCreatureRenderer.draw_creature({"kind": kind, "seed": seed_i}, act.id, PalitoCreatureRenderer.act_time(act, frame))
		var line := lines[i + 1]
		var body := " ".join(PackedStringArray(d.body.map(PalitoMath.fmt)))
		var diff := Parity.compare(line, '%s id="%s">%s</g>' % [line.substr(0, line.find(" id=")), body, d.svg])
		_check(diff == "", "%s, semente %d, %s %d: %s" % [kind, seed_i, act.id, frame, diff])


func _bake(node: PalitoCreature) -> void:
	var tree := Engine.get_main_loop() as SceneTree
	await tree.process_frame
	var t0 := Time.get_ticks_msec()
	while not node.is_baked and Time.get_ticks_msec() - t0 < 10000:
		await tree.process_frame


func _node() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	var node := PalitoCreature.new()
	node.character_height = 178  # 2 unidades = 1 pixel
	_check(node.load_creature('{"format":"palito.creature/1","kind":"monster","seed":5}') and node.kind == "monster" and node.creature_seed == 5, "load_creature de texto JSON")
	_check(node.to_creature() == {"format": "palito.creature/1", "kind": "monster", "seed": 5}, "to_creature")
	node.facing = -1
	node.act("walk")  # antes de ficar pronta
	tree.root.add_child(node)
	await _bake(node)
	_check(node.is_baked and node.animation == &"walk" and node.is_playing() and node.scale.x == -1.0, "act antes da imagem, facing")
	for a in PalitoCreatureRenderer.ACTS:
		_check(node.sprite_frames.get_frame_count(a.id) == a.frames and node.sprite_frames.get_animation_loop(a.id) == a.loop, "animação %s" % a.id)
	_check(is_equal_approx(node.sprite_frames.get_animation_speed("walk"), 12 / 0.8), "velocidade do andar")

	# o quadro parado preenche o corpo e o pé encosta no chão
	var img := node.sprite_frames.get_frame_texture("idle", 0).get_image()
	var foot := Vector2i(-node.offset)
	var body := node.body_rect()
	var mid := Vector2i(foot + Vector2i(body.get_center()))
	_check(img.get_pixelv(mid).a > 0.9 and img.get_pixel(foot.x, foot.y + 8).a < 0.05, "corpo no meio, nada abaixo do chão")
	var col := node.body_shape()
	_check((col.shape as RectangleShape2D).size == body.size and is_equal_approx(body.end.y, 0.0), "body_shape")
	col.free()

	# criaturas iguais dividem a textura
	var twin := PalitoCreature.new()
	twin.character_height = 178
	twin.load_creature(JSON.stringify(node.to_creature()))
	tree.root.add_child(twin)
	await _bake(twin)
	_check(twin.sprite_frames == node.sprite_frames, "mesma semente, mesmos quadros")
	twin.free()

	node.pixel_size = 2
	node.pixel_colors = 4
	await _bake(node)
	var atlas: AtlasTexture = node.sprite_frames.get_frame_texture("attack", 4)
	var art := atlas.atlas.get_image()
	_check(Vector2i(atlas.atlas.get_size()) == art.get_size() * 2, "arte na metade do tamanho")
	var bad := 0
	for y in art.get_height():
		for x in art.get_width():
			var c := art.get_pixel(x, y)
			if c.a > 0.0 and not PalitoPixel.PALETTES[4].has("#" + c.to_html(false)):
				bad += 1
	_check(bad == 0 and node.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST and node.animation == &"walk", "pixel art: %d pixels fora da paleta" % bad)
	node.free()


## Inimigo da demo: anda, vira na beirada, fere de lado e é derrotado com um pulo na cabeça.
func _enemy() -> void:
	var tree := Engine.get_main_loop() as SceneTree
	var at := Vector2(9000, 1000)
	var ground := StaticBody2D.new()
	var col := CollisionShape2D.new()
	col.shape = RectangleShape2D.new()
	(col.shape as RectangleShape2D).size = Vector2(400, 40)
	ground.add_child(col)
	ground.position = at + Vector2(0, 20)
	tree.root.add_child(ground)
	var enemy: CharacterBody2D = Enemy.new()
	enemy.setup("beast", 3, 96)
	enemy.speed = 600.0
	enemy.patrol = 0.0
	enemy.position = at
	tree.root.add_child(enemy)
	var facings := {}
	for i in 100:
		await tree.physics_frame
		facings[enemy.creature.facing] = true
	_check(facings.size() == 2 and absf(enemy.position.x - at.x) <= 210.0 and absf(enemy.position.y - at.y) < 2.0, "vira na beirada: %s" % enemy.position)

	enemy.speed = 0.0
	var player := FakePlayer.new()
	tree.root.add_child(player)
	player.position = enemy.position + Vector2(20, -10)
	for i in 4:
		await tree.physics_frame
	_check(player.hits == 1 and not enemy.defeated, "encostar de lado fere: %d" % player.hits)
	player.position = enemy.position + Vector2(0, -400)
	for i in 4:
		await tree.physics_frame
	player.velocity.y = 300.0
	player.position = enemy.position + Vector2(0, enemy.creature.body_rect().position.y - 6)
	for i in 4:
		await tree.physics_frame
	_check(enemy.defeated and player.velocity.y < 0.0 and player.hits == 1, "pulo na cabeça derrota")
	player.free()
	for i in 200:
		if not is_instance_valid(enemy):
			break
		await tree.physics_frame
	_check(not is_instance_valid(enemy), "o inimigo derrotado some")
	if is_instance_valid(enemy):
		enemy.free()
	ground.free()


## Fechar o jogo no meio da geração: outro processo tem que sair sozinho, com código 0.
func _quit() -> void:
	var args := ["--headless", "--path", ProjectSettings.globalize_path("res://"), "-s", "res://tests/quit_smoke.gd"]
	# com pipe, a saída dele não se mistura com a nossa: ao fechar no meio, o Godot avisa que restaram recursos
	# em uso, o que é esperado, e run-godot.ts trataria como erro
	var process := OS.execute_with_pipe(OS.get_executable_path(), args, false)
	var pid: int = process.get("pid", -1)
	var t0 := Time.get_ticks_msec()
	while OS.is_process_running(pid) and Time.get_ticks_msec() - t0 < 20000:
		await (Engine.get_main_loop() as SceneTree).process_frame
	var hung := OS.is_process_running(pid)
	if hung:
		OS.kill(pid)
	_check(not hung and OS.get_process_exit_code(pid) == 0, "fechar no meio da geração: %s" % ("travou" if hung else "código %d" % OS.get_process_exit_code(pid)))


class FakePlayer extends CharacterBody2D:
	var hits := 0

	func _init() -> void:
		add_to_group("player")
		var c := CollisionShape2D.new()
		c.shape = RectangleShape2D.new()
		(c.shape as RectangleShape2D).size = Vector2(20, 20)
		add_child(c)

	func hurt(_from: Vector2) -> void:
		hits += 1
