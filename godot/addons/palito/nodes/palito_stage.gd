@tool
@icon("res://addons/palito/nodes/palito_character.svg")
class_name PalitoStage
extends Node2D
## Fundo em camadas com parallax, gerado de um stage.json (tema, hora, semente). Ver docs/STAGES.md.
## A posição do nó é o topo da calçada, na borda esquerda: um PalitoCharacter na mesma altura pisa no chão.
## Cada camada vira um Parallax2D (filho interno, não vai para a cena) que se repete na horizontal
## e segue a Camera2D ativa.

signal baked

## Arquivo stage.json da ferramenta web. Ao escolher, preenche theme, time e stage_seed.
@export_file("*.json") var stage_path: String = "":
	set(v):
		stage_path = v
		if v != "":
			load_stage(v)
@export var theme: String = "city":
	set(v):
		theme = v
		_queue_bake()
@export var time: String = "day":
	set(v):
		time = v
		_queue_bake()
## Semente do stage.json: a mesma semente sempre gera a mesma cidade.
@export_range(0, 4294967295, 1) var stage_seed: int = 42:
	set(v):
		stage_seed = v
		_queue_bake()
## Altura do cenário inteiro em pixels (o original tem 720; o chão fica a 600/720 dela).
@export_range(90, 2160, 1) var target_height: int = 720:
	set(v):
		target_height = v
		_queue_bake()
## Cópias de cada camada lado a lado (aumente se a tela for mais larga que o cenário).
@export_range(1, 8, 1) var repeat_times: int = 3:
	set(v):
		repeat_times = v
		for p in _layers:
			p.repeat_times = v
@export var use_cache: bool = true

var is_baked := false
var _layers: Array[Parallax2D] = []
var _generation := 0
var _queued := false


func _ready() -> void:
	_queue_bake()


## Lê um stage.json (res://, user:// ou texto JSON) e aplica tema, hora e semente.
func load_stage(path_or_json: String) -> bool:
	var text := path_or_json
	if not path_or_json.strip_edges().begins_with("{"):
		if not FileAccess.file_exists(path_or_json):
			push_error("Palito: cenário não encontrado: %s" % path_or_json)
			return false
		text = FileAccess.get_file_as_string(path_or_json)
	var data: Variant = JSON.parse_string(text)
	if not data is Dictionary or data.get("format") != "palito.stage/1":
		push_error("Palito: não é um stage.json (format palito.stage/1): %s" % path_or_json.left(80))
		return false
	var problems := PalitoStageRenderer.stage_problems(PalitoLibrary.stages(), data)
	if not problems.is_empty():
		push_error("Palito: cenário inválido: %s" % "; ".join(problems))
		return false
	theme = str(data.theme)
	time = str(data.time)
	stage_seed = int(data.seed)
	return true


## O stage como dicionário (o mesmo formato do stage.json).
func to_stage() -> Dictionary:
	return {"format": "palito.stage/1", "theme": theme, "time": time, "seed": stage_seed}


## Escala do original (720 de altura) para target_height.
func stage_scale() -> float:
	return float(target_height) / float(PalitoStageRenderer.STAGE_H)


## Largura de uma repetição do cenário, em pixels.
func stage_width() -> float:
	return PalitoStageRenderer.STAGE_W * stage_scale()


static func cache_key(stages: Dictionary, stage: Dictionary, height: int) -> String:
	var parts := PackedStringArray([
		"palito-stage", str(PalitoStageRenderer.STAGE_VERSION), str(stages.get("hash", "")),
		str(stage.theme), str(stage.time), str(stage.seed), str(height),
	])
	return "\n".join(parts).sha256_text()


## Rasteriza (ou lê do cache) as camadas na ordem de PalitoStageRenderer.LAYERS.
static func bake_layers(stage: Dictionary, height: int, use_cache: bool = true) -> Array[Image]:
	var stages := PalitoLibrary.stages()
	var empty: Array[Image] = []
	if stages.is_empty() or not PalitoStageRenderer.stage_problems(stages, stage).is_empty():
		push_error("Palito: cenário inválido: %s" % "; ".join(PalitoStageRenderer.stage_problems(stages, stage)))
		return empty
	var cache := PalitoCache.new()
	var key := cache_key(stages, stage, height)
	if use_cache:
		var entry := cache.load_entry(key)
		if not entry.is_empty() and entry.images.size() == PalitoStageRenderer.LAYERS.size():
			return entry.images
	var box := {}
	var scale := float(height) / float(PalitoStageRenderer.STAGE_H)
	var job := func() -> void:
		var images: Array[Image] = []
		for l: Dictionary in PalitoStageRenderer.LAYERS:
			var img := Image.new()
			var err := img.load_svg_from_string(PalitoStageRenderer.render_layer_svg(stages, stage, l.id), scale)
			if err != OK:
				box.error = err
				return
			images.append(img)
		box.images = images
	var task := WorkerThreadPool.add_task(job, false, "Palito stage")
	var tree := Engine.get_main_loop() as SceneTree
	while not WorkerThreadPool.is_task_completed(task):
		if tree:
			await tree.process_frame
		else:
			OS.delay_msec(1)
	WorkerThreadPool.wait_for_task_completion(task)
	if box.has("error"):
		push_error("Palito: falha ao rasterizar o cenário (erro %s)" % box.error)
		return empty
	var out: Array[Image] = box.images
	if use_cache:
		var pages := []
		for l: Dictionary in PalitoStageRenderer.LAYERS:
			pages.append({"layer": l.id})
		cache.save_entry(key, out, {"format": "palito.stage_cache/1", "stage": stage, "height": height, "pages": pages})
	return out


func _queue_bake() -> void:
	if _queued or not is_inside_tree():
		return
	_queued = true
	_bake.call_deferred()


func _bake() -> void:
	_queued = false
	_generation += 1
	var gen := _generation
	is_baked = false
	var images := await bake_layers(to_stage(), target_height, use_cache)
	if gen != _generation or images.is_empty():
		return
	for p in _layers:
		p.queue_free()
	_layers.clear()
	var k := stage_scale()
	for i in images.size():
		var l: Dictionary = PalitoStageRenderer.LAYERS[i]
		var p := Parallax2D.new()
		p.name = "Layer_%s" % l.id
		p.scroll_scale = Vector2(float(l.scroll), 1.0)
		p.repeat_size = Vector2(stage_width(), 0.0)
		p.repeat_times = repeat_times
		var s := Sprite2D.new()
		s.centered = false
		s.texture = ImageTexture.create_from_image(images[i])
		s.position = Vector2(0.0, -PalitoStageRenderer.STAGE_GROUND * k)
		p.add_child(s)
		add_child(p, false, Node.INTERNAL_MODE_FRONT)
		_layers.append(p)
	is_baked = true
	baked.emit()
