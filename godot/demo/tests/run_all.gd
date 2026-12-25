extends SceneTree
## Roda todos os testes do addon. Uso: npm run test:godot
## Imprime "PALITO_RESULT ok" no fim só se tudo passou; sai com código 1 em caso de falha.

const SUITES: Array[String] = [
	"res://tests/test_parity.gd",
	"res://tests/test_stage_parity.gd",
	"res://tests/test_prop.gd",
	"res://tests/test_creature.gd",
	"res://tests/test_pixel.gd",
	"res://tests/test_runtime.gd",
	"res://tests/raster/test_bake.gd",
]


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	await process_frame
	var failed := 0
	for path in SUITES:
		var suite: Object = load(path).new()
		var t0 := Time.get_ticks_msec()
		var r: Dictionary = await suite.run()
		var fails: PackedStringArray = r.failures
		var ok := fails.is_empty() and int(r.total) > 0
		print("%s %s %d/%d (%d ms)" % ["PASS" if ok else "FAIL", r.name, int(r.total) - fails.size(), int(r.total), Time.get_ticks_msec() - t0])
		for f in fails.slice(0, 10):
			print("  - " + f)
		if fails.size() > 10:
			print("  … e mais %d" % (fails.size() - 10))
		if not ok:
			failed += 1
	if failed == 0:
		print("PALITO_RESULT ok")
		quit(0)
	else:
		print("PALITO_RESULT fail (%d suíte(s))" % failed)
		quit(1)
