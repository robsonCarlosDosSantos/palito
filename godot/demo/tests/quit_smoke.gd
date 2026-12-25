extends SceneTree
## Fecha o jogo com imagens ainda sendo geradas nas threads: não pode travar nem quebrar (PalitoTask).
## test_creature.gd roda este script em outro processo.


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	for i in 8:
		var creature := PalitoCreature.new()
		creature.kind = "monster"
		creature.creature_seed = 100 + i
		creature.character_height = 400
		root.add_child(creature)
		var prop := PalitoProp.new()
		prop.kind = "tree"
		prop.prop_seed = 100 + i
		prop.character_height = 1000
		root.add_child(prop)
	await process_frame
	await process_frame
	quit()
