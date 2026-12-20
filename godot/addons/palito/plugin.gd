@tool
extends EditorPlugin
## Registra o autoload "Palito". O menu de pré-geração entra na tarefa 4.3.

const AUTOLOAD_NAME := "Palito"
const AUTOLOAD_PATH := "res://addons/palito/runtime/palito.gd"


func _enable_plugin() -> void:
	add_autoload_singleton(AUTOLOAD_NAME, AUTOLOAD_PATH)


func _disable_plugin() -> void:
	remove_autoload_singleton(AUTOLOAD_NAME)
