class_name PalitoTask
extends RefCounted
## Roda um trabalho numa thread sem travar o jogo. Uso: await PalitoTask.run(job, "nome").
## Ao fechar o jogo, espera o que ainda estiver rodando: sem isso o Godot trava ou quebra na saída.

static var _running := {}


static func run(job: Callable, label: String) -> void:
	var task := WorkerThreadPool.add_task(job, false, label)
	_running[task] = true
	var tree := Engine.get_main_loop() as SceneTree
	if tree and not tree.root.tree_exiting.is_connected(_finish):
		tree.root.tree_exiting.connect(_finish)
	while _running.has(task) and not WorkerThreadPool.is_task_completed(task):
		if tree:
			await tree.process_frame
		else:
			OS.delay_msec(1)
	if _running.erase(task):
		WorkerThreadPool.wait_for_task_completion(task)


static func _finish() -> void:
	for task: int in _running:
		WorkerThreadPool.wait_for_task_completion(task)
	_running.clear()
