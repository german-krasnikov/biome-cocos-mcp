// Generated from the Biome TOOL catalogs. Do not edit.

export const TOOL_SPECS = {
  "get_editor_status": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Check the connection and active Creator build.",
    "args": {},
    "contract": null
  },
  "get_scene_tree": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect the active scene hierarchy.",
    "args": {
      "depth": {
        "type": "int",
        "required": false,
        "default": 3
      },
      "format": {
        "type": "string",
        "required": false,
        "default": "json"
      },
      "root_id": {
        "type": "string",
        "required": false,
        "default": ""
      },
      "max_nodes": {
        "type": "int",
        "required": false,
        "default": 1000
      },
      "include_ids": {
        "type": "bool",
        "required": false,
        "default": false
      }
    },
    "contract": "scene_graph.get_tree"
  },
  "find_nodes": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Find nodes by a glob matching their names.",
    "args": {
      "pattern": {
        "type": "string",
        "required": true
      }
    },
    "contract": "scene_graph.find_nodes"
  },
  "get_node_properties": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect local transforms and components of a node.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": "property_system.get_properties"
  },
  "list_assets": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Browse assets below a project Asset DB folder.",
    "args": {
      "path": {
        "type": "string",
        "required": false,
        "default": "db://assets"
      },
      "pattern": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": "asset_manager.list_assets"
  },
  "get_asset_info": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Inspect a specific asset by URL or UUID.",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      }
    },
    "contract": "asset_manager.get_asset_info"
  },
  "open_scene": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Open a scene when the active scene has no unsaved changes.",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      }
    },
    "contract": "scene_graph.open_scene"
  },
  "save_scene": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Persist the active scene through Creator.",
    "args": {},
    "contract": "scene_graph.save_scene"
  },
  "create_node": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Add an empty node to the active scene.",
    "args": {
      "name": {
        "type": "string",
        "required": true
      },
      "parent_uuid": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": "scene_graph.create_node"
  },
  "rename_node": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Change a node name in the active scene.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "name": {
        "type": "string",
        "required": true
      }
    },
    "contract": "node_ops.rename"
  },
  "delete_node": {
    "category": "SCENE",
    "effect": "DEL",
    "needs_scene": true,
    "summary": "Remove a node from the active scene.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": "scene_graph.delete_node"
  },
  "execute_batch": {
    "category": "BATCH",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Run a validated batch of scene reads or atomic supported property edits.",
    "args": {
      "commands": {
        "type": "list",
        "required": true
      }
    },
    "contract": "batch_system.execute_batch"
  },
  "get_capabilities": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List Cocos tools, native contract mappings and batch support by category.",
    "args": {},
    "contract": null
  },
  "describe_tool": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Inspect the exact arguments, defaults, category and effect of a Cocos tool.",
    "args": {
      "tool_name": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "undo": {
    "category": "EDITOR",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Undo one edit in the active Creator scene.",
    "args": {},
    "contract": "editor_ops.undo"
  },
  "redo": {
    "category": "EDITOR",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Redo one edit in the active Creator scene.",
    "args": {},
    "contract": null
  },
  "get_selection": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Return UUIDs currently selected in the Creator hierarchy.",
    "args": {},
    "contract": "editor_ops.get_selection"
  },
  "select_node": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Select a scene node by UUID or exact hierarchy path.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "editor_ops.select_node"
  },
  "clear_selection": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Clear node selection in Creator.",
    "args": {},
    "contract": null
  },
  "focus_node": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Frame a scene node in the Creator viewport.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "describe_class": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect the registered class name, ancestry and serialized properties.",
    "args": {
      "class_name": {
        "type": "string",
        "required": true
      }
    },
    "contract": "editor_ops.describe_class"
  },
  "list_editor_classes": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List registered Cocos classes by base class.",
    "args": {
      "base_class": {
        "type": "string",
        "required": false,
        "default": "cc.Component"
      },
      "pattern": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": null
  },
  "list_project_settings": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List supported Creator project settings and their types.",
    "args": {},
    "contract": null
  },
  "get_project_setting": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read a Creator project setting.",
    "args": {
      "key": {
        "type": "string",
        "required": true
      }
    },
    "contract": "project_settings.get_setting"
  },
  "set_project_setting": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Change a Creator project setting.",
    "args": {
      "key": {
        "type": "string",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": "project_settings.set_setting"
  },
  "read_file": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read a bounded UTF-8 text file under project assets.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "filesystem.read_file"
  },
  "write_file": {
    "category": "ASSETS",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Create or update a UTF-8 data file with Creator Asset Database.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      },
      "content": {
        "type": "string",
        "required": true
      }
    },
    "contract": "filesystem.write_file"
  },
  "list_dir": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List direct children of an assets directory.",
    "args": {
      "path": {
        "type": "string",
        "required": false,
        "default": "db://assets"
      }
    },
    "contract": "filesystem.list_dir"
  },
  "search_files": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Find project asset files by a filename glob.",
    "args": {
      "pattern": {
        "type": "string",
        "required": true
      },
      "in_path": {
        "type": "string",
        "required": false,
        "default": "db://assets"
      }
    },
    "contract": "filesystem.search_files"
  },
  "create_asset_folder": {
    "category": "ASSETS",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Create a directory in Creator Asset Database.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "copy_asset": {
    "category": "ASSETS",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Copy a project asset via Creator Asset Database.",
    "args": {
      "source": {
        "type": "string",
        "required": true
      },
      "destination": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "move_asset": {
    "category": "ASSETS",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Move a project asset via Creator Asset Database.",
    "args": {
      "source": {
        "type": "string",
        "required": true
      },
      "destination": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "delete_asset": {
    "category": "ASSETS",
    "effect": "DEL",
    "needs_scene": false,
    "summary": "Delete an individual asset through Creator Asset Database.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "refresh_assets": {
    "category": "ASSETS",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Refresh Creator Asset Database at a project directory or file.",
    "args": {
      "path": {
        "type": "string",
        "required": false,
        "default": "db://assets"
      }
    },
    "contract": null
  },
  "get_console_logs": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read recent entries from the Creator console.",
    "args": {
      "count": {
        "type": "int",
        "required": false,
        "default": 50
      },
      "level": {
        "type": "string",
        "required": false,
        "default": "all"
      }
    },
    "contract": "console_log.get_logs"
  },
  "mark_console": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Mark the latest Creator console entry for later comparison.",
    "args": {},
    "contract": "console_log.mark"
  },
  "get_console_logs_since": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read Creator console entries newer than a mark.",
    "args": {
      "mark_id": {
        "type": "string",
        "required": true
      }
    },
    "contract": "console_log.get_since"
  },
  "enter_play_mode": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Start the Creator Game View preview.",
    "args": {},
    "contract": "play_mode.enter"
  },
  "exit_play_mode": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Stop the Creator Game View preview.",
    "args": {},
    "contract": "play_mode.exit"
  },
  "is_playing": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Check whether Creator Game View preview is running or paused.",
    "args": {},
    "contract": "play_mode.is_playing"
  },
  "get_play_state": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read the actual stopped, playing, or paused Game View state.",
    "args": {},
    "contract": "play_mode.get_state"
  },
  "pause_play_mode": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Pause or resume the active Creator Game View preview.",
    "args": {
      "paused": {
        "type": "bool",
        "required": false,
        "default": true
      }
    },
    "contract": null
  },
  "get_compile_errors": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read errors reported by the latest Creator script compilation.",
    "args": {},
    "contract": "compile_system.get_errors"
  },
  "is_compiling": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Determine whether Creator is compiling project scripts.",
    "args": {},
    "contract": "compile_system.is_compiling"
  },
  "sync_compilation": {
    "category": "EDITOR",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Refresh project assets and wait for Creator script compilation to settle.",
    "args": {
      "timeout": {
        "type": "float",
        "required": false,
        "default": 15.0
      }
    },
    "contract": "compile_system.sync"
  },
  "screenshot": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Capture PNG image data of the Creator scene viewport.",
    "args": {},
    "contract": "viewport_capture.screenshot"
  },
  "screenshot_game": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Capture PNG image data of the Creator Game View viewport.",
    "args": {},
    "contract": "viewport_capture.screenshot_game"
  },
  "get_mcp_port": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read the configured and active project MCP bridge ports.",
    "args": {},
    "contract": "editor_settings.get_port"
  },
  "set_mcp_port": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Persist the port for the next Creator bridge restart.",
    "args": {
      "port": {
        "type": "int",
        "required": true
      }
    },
    "contract": "editor_settings.set_port"
  },
  "get_mcp_security_level": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read the project MCP tool access level.",
    "args": {},
    "contract": "editor_settings.get_security_level"
  },
  "set_mcp_security_level": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Set the project MCP tool access level.",
    "args": {
      "level": {
        "type": "string",
        "required": true
      }
    },
    "contract": "editor_settings.set_security_level"
  },
  "is_mcp_tool_enabled": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Read effective access for a Creator MCP tool.",
    "args": {
      "tool_name": {
        "type": "string",
        "required": true
      }
    },
    "contract": "editor_settings.is_tool_enabled"
  },
  "set_mcp_tool_enabled": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Set a project MCP tool enable override.",
    "args": {
      "tool_name": {
        "type": "string",
        "required": true
      },
      "enabled": {
        "type": "bool",
        "required": true
      }
    },
    "contract": "editor_settings.set_tool_enabled"
  },
  "get_mcp_tool_names": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List Creator MCP tool names.",
    "args": {},
    "contract": "editor_settings.get_tool_names"
  },
  "get_mcp_catalog_categories": {
    "category": "EDITOR",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List Creator MCP tools grouped by category.",
    "args": {},
    "contract": "editor_settings.get_catalog_categories"
  },
  "apply_mcp_tool_preset": {
    "category": "EDITOR",
    "effect": "RW_IDEM",
    "needs_scene": false,
    "summary": "Apply a project MCP tool preset and reset individual tool overrides.",
    "args": {
      "preset": {
        "type": "string",
        "required": true
      }
    },
    "contract": "editor_settings.apply_preset"
  },
  "list_components": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List components on a node.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "get_component": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect the Creator Inspector properties of a component.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "component_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "add_component": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Add a registered component through the Creator scene editor.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "component_type": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "remove_component": {
    "category": "SCENE",
    "effect": "DEL",
    "needs_scene": true,
    "summary": "Remove a component through the Creator scene editor.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "component_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "set_component_property": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Edit a serializable Inspector property of a component.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "component_uuid": {
        "type": "string",
        "required": true
      },
      "prop": {
        "type": "string",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": null
  },
  "set_component_enabled": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Enable or disable a component.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "component_uuid": {
        "type": "string",
        "required": true
      },
      "enabled": {
        "type": "bool",
        "required": true
      }
    },
    "contract": null
  },
  "create_material": {
    "category": "MATERIALS",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Create a native Material asset with a built-in or project effect.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      },
      "shader": {
        "type": "string",
        "required": false,
        "default": "builtin-standard"
      }
    },
    "contract": "material_system.create_material"
  },
  "get_material": {
    "category": "MATERIALS",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Read a Material asset or the Material assigned to a renderer slot.",
    "args": {
      "path": {
        "type": "string",
        "required": false,
        "default": ""
      },
      "object_path": {
        "type": "string",
        "required": false,
        "default": ""
      },
      "slot": {
        "type": "int",
        "required": false,
        "default": 0
      }
    },
    "contract": "material_system.get_material"
  },
  "set_material_property": {
    "category": "MATERIALS",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Save an effect property override to a native Material asset.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      },
      "prop": {
        "type": "string",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": "material_system.set_material_property"
  },
  "assign_material": {
    "category": "MATERIALS",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Assign an asset to an existing renderer slot.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "material_path": {
        "type": "string",
        "required": true
      },
      "slot": {
        "type": "int",
        "required": false,
        "default": 0
      }
    },
    "contract": "material_system.assign_material"
  },
  "list_material_properties": {
    "category": "MATERIALS",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List editable properties exposed by the Material effect.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "material_system.list_material_properties"
  },
  "list_animations": {
    "category": "ANIMATION",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List native clips assigned to a node Animation component.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "animation_system.list_animations"
  },
  "get_animation": {
    "category": "ANIMATION",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Read clip settings and the native playback state.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "name": {
        "type": "string",
        "required": true
      }
    },
    "contract": "animation_system.get_animation"
  },
  "play_animation": {
    "category": "ANIMATION",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Play an attached clip in the Creator scene engine.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "name": {
        "type": "string",
        "required": true
      },
      "speed": {
        "type": "float",
        "required": false,
        "default": 1.0
      }
    },
    "contract": "animation_system.play_animation"
  },
  "stop_animation": {
    "category": "ANIMATION",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Stop playback on a node Animation component.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "animation_system.stop_animation"
  },
  "set_animation_property": {
    "category": "ANIMATION",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Save a clip speed, sample rate or wrap mode.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "name": {
        "type": "string",
        "required": true
      },
      "prop": {
        "type": "string",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": "animation_system.set_animation_property"
  },
  "create_animation_clip": {
    "category": "ANIMATION",
    "effect": "RW",
    "needs_scene": false,
    "summary": "Create an editable native AnimationClip asset.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      },
      "name": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": null
  },
  "attach_animation_clip": {
    "category": "ANIMATION",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Assign an imported clip to an existing Animation component.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "path": {
        "type": "string",
        "required": true
      },
      "make_default": {
        "type": "bool",
        "required": false,
        "default": false
      }
    },
    "contract": null
  },
  "get_particle_system": {
    "category": "VFX",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect a native 2D or 3D particle component.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "vfx_system.get_particle_system"
  },
  "set_particle_property": {
    "category": "VFX",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Edit a serializable particle component property.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "prop": {
        "type": "string",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": "vfx_system.set_particle_property"
  },
  "play_particles": {
    "category": "VFX",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Start native particle simulation in the Creator scene.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "vfx_system.play_particles"
  },
  "stop_particles": {
    "category": "VFX",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Stop native particle emission or simulation.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "vfx_system.stop_particles"
  },
  "list_tracks": {
    "category": "TIMELINE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List tracks in the default editable AnimationClip.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "timeline_system.list_tracks"
  },
  "add_track": {
    "category": "TIMELINE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Add a native real or three-channel vector track to the default AnimationClip.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "track_type": {
        "type": "string",
        "required": true
      },
      "target": {
        "type": "string",
        "required": true
      }
    },
    "contract": "timeline_system.add_track"
  },
  "set_keyframe": {
    "category": "TIMELINE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Insert or replace a keyframe on a native clip track.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "track": {
        "type": "string",
        "required": true
      },
      "time": {
        "type": "float",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": "timeline_system.set_keyframe"
  },
  "get_keyframes": {
    "category": "TIMELINE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Read keyframe times and values from a native clip track.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "track": {
        "type": "string",
        "required": true
      }
    },
    "contract": "timeline_system.get_keyframes"
  },
  "remove_track": {
    "category": "TIMELINE",
    "effect": "DEL",
    "needs_scene": true,
    "summary": "Remove a track from the default AnimationClip.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "track": {
        "type": "string",
        "required": true
      }
    },
    "contract": "timeline_system.remove_track"
  },
  "play_timeline": {
    "category": "TIMELINE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Play the default clip from a specified time.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      },
      "from_time": {
        "type": "float",
        "required": false,
        "default": 0.0
      }
    },
    "contract": "timeline_system.play_timeline"
  },
  "stop_timeline": {
    "category": "TIMELINE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Stop playback of the default clip.",
    "args": {
      "object_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "timeline_system.stop_timeline"
  },
  "list_signals": {
    "category": "SIGNALS",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List serialized UI events exposed by components on the node.",
    "args": {
      "node_path": {
        "type": "string",
        "required": true
      }
    },
    "contract": "signal_system.list_signals"
  },
  "connect_signal": {
    "category": "SIGNALS",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Add a persistent UI EventHandler pointing to an existing component callback.",
    "args": {
      "source": {
        "type": "string",
        "required": true
      },
      "signal": {
        "type": "string",
        "required": true
      },
      "target": {
        "type": "string",
        "required": true
      },
      "method": {
        "type": "string",
        "required": true
      }
    },
    "contract": "signal_system.connect_signal"
  },
  "disconnect_signal": {
    "category": "SIGNALS",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Remove the matching persistent UI EventHandler.",
    "args": {
      "source": {
        "type": "string",
        "required": true
      },
      "signal": {
        "type": "string",
        "required": true
      },
      "target": {
        "type": "string",
        "required": true
      },
      "method": {
        "type": "string",
        "required": true
      }
    },
    "contract": "signal_system.disconnect_signal"
  },
  "get_connections": {
    "category": "SIGNALS",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Read persisted UI EventHandlers for a specific event.",
    "args": {
      "node_path": {
        "type": "string",
        "required": true
      },
      "signal": {
        "type": "string",
        "required": true
      }
    },
    "contract": "signal_system.get_connections"
  },
  "get_node_path": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Return the scene-relative path of a node, percent-escaping names and marking duplicate siblings.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "get_node_ancestors": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List a node\u2019s ancestors from its parent to the scene root.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "get_node_children": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List direct children of an active-scene node in hierarchy order.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "page_size": {
        "type": "int",
        "required": false,
        "default": 200
      },
      "cursor": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": null
  },
  "get_node_descendants": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List descendants in hierarchy order up to a depth limit.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "depth": {
        "type": "int",
        "required": false,
        "default": 8
      }
    },
    "contract": null
  },
  "resolve_node_path": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Resolve an absolute scene-relative path to a node UUID.",
    "args": {
      "path": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "find_nodes_with_component": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Find active-scene nodes containing a registered component type.",
    "args": {
      "component_type": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "describe_node": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Describe a node\u2019s hierarchy, activation, transforms, layer and component identities.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": "node_ops.describe"
  },
  "get_local_transform": {
    "category": "TRANSFORM",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Return node-local position, Euler angles in degrees and scale.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "get_world_transform": {
    "category": "TRANSFORM",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Return world position, quaternion rotation and scale from Cocos.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "get_spatial_context": {
    "category": "TRANSFORM",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Return local and world transforms and siblings within a world-space radius.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "radius": {
        "type": "float",
        "required": false,
        "default": 10.0
      }
    },
    "contract": "transform_system.get_spatial_context"
  },
  "set_transform": {
    "category": "TRANSFORM",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Update the specified local transform fields in one Creator undo recording.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "transform": {
        "type": "dict",
        "required": true
      }
    },
    "contract": "transform_system.set_transform"
  },
  "reset_node_transform": {
    "category": "TRANSFORM",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Restore local position and rotation to zero and scale to one.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "transform_point_to_local": {
    "category": "TRANSFORM",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Convert a world-space point into a node\u2019s local coordinate system.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "point": {
        "type": "list",
        "required": true
      }
    },
    "contract": null
  },
  "transform_point_to_world": {
    "category": "TRANSFORM",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Convert a node-local point into world coordinates.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "point": {
        "type": "list",
        "required": true
      }
    },
    "contract": null
  },
  "get_node_property": {
    "category": "PROPERTIES",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Read a Creator Inspector property of an active-scene node.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "property": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "set_node_property": {
    "category": "PROPERTIES",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Set a supported Creator Inspector property with undo recording.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "property": {
        "type": "string",
        "required": true
      },
      "value": {
        "type": "any",
        "required": true
      }
    },
    "contract": "property_system.set_property"
  },
  "set_node_active": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Set the node\u2019s own activation flag with Creator undo support.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "active": {
        "type": "bool",
        "required": true
      }
    },
    "contract": null
  },
  "reparent_node": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Move a node to another parent through Creator\u2019s hierarchy editor.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "parent_uuid": {
        "type": "string",
        "required": false,
        "default": ""
      },
      "keep_world_transform": {
        "type": "bool",
        "required": false,
        "default": true
      }
    },
    "contract": "node_ops.reparent"
  },
  "duplicate_node": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Duplicate a node and its subtree with Creator undo support.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": "node_ops.duplicate"
  },
  "instance_scene": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Instantiate a project prefab into the active scene through Creator.",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      },
      "parent_uuid": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": "scene_graph.instance_scene"
  },
  "call_method": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Run the allowlisted read-only Cocos node methods getSiblingIndex or isChildOf.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "method": {
        "type": "string",
        "required": true
      },
      "target_uuid": {
        "type": "string",
        "required": false,
        "default": ""
      }
    },
    "contract": "node_ops.call_method"
  },
  "get_scene_statistics": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Count scene nodes, inactive nodes, hierarchy depth and component types.",
    "args": {},
    "contract": null
  },
  "get_scene_fingerprint": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Hash node hierarchy, local transforms, activation, layer and component identities.",
    "args": {},
    "contract": null
  },
  "capture_scene_snapshot": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Capture node hierarchy, local transforms, activation, layer and component identities for later comparison.",
    "args": {},
    "contract": null
  },
  "diff_scene_snapshot": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Compare a captured snapshot with the active scene and report added, removed and changed nodes.",
    "args": {
      "snapshot": {
        "type": "dict",
        "required": true
      }
    },
    "contract": null
  },
  "verify_node_exists": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Check whether a UUID identifies a node in the active scene.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "verify_node_transform": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Compare a local node transform field against an expected XYZ vector.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "field": {
        "type": "string",
        "required": true
      },
      "expected": {
        "type": "list",
        "required": true
      },
      "tolerance": {
        "type": "float",
        "required": false,
        "default": 0.001
      }
    },
    "contract": null
  },
  "verify_node_component": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Check whether a node has a component of the requested registered type.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "component_type": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "verify_scene_contract": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Evaluate named node assertions against the active scene.",
    "args": {
      "contract": {
        "type": "dict",
        "required": true
      }
    },
    "contract": null
  },
  "run_tests": {
    "category": "TESTING",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Run named assertions against the active Editor scene and retain the result for this extension session.",
    "args": {
      "contract": {
        "type": "dict",
        "required": true
      },
      "filter": {
        "type": "string",
        "required": false,
        "default": ""
      },
      "mode": {
        "type": "string",
        "required": false,
        "default": "editor"
      }
    },
    "contract": "testing_system.run_tests"
  },
  "get_test_run": {
    "category": "TESTING",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Get a scene-contract test result retained in this extension session.",
    "args": {
      "run_id": {
        "type": "string",
        "required": true
      }
    },
    "contract": "testing_system.get_test_run"
  },
  "list_scene_test_runs": {
    "category": "TESTING",
    "effect": "RO",
    "needs_scene": true,
    "summary": "List summaries for the most recent twenty scene-contract test runs in this extension session.",
    "args": {},
    "contract": null
  },
  "get_asset_dependencies": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List direct dependency UUIDs indexed for a project asset.",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      },
      "kind": {
        "type": "string",
        "required": false,
        "default": "all"
      }
    },
    "contract": null
  },
  "get_asset_users": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List assets or scripts that directly use a project asset.",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      },
      "kind": {
        "type": "string",
        "required": false,
        "default": "all"
      }
    },
    "contract": null
  },
  "get_asset_meta_summary": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Summarize project asset import metadata and registered sub-assets.",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "resolve_asset_url": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "Resolve a project asset UUID to its exact Asset Database URL.",
    "args": {
      "asset_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "filter_assets_by_type": {
    "category": "ASSETS",
    "effect": "RO",
    "needs_scene": false,
    "summary": "List project assets of an exact registered type under a folder.",
    "args": {
      "asset_type": {
        "type": "string",
        "required": true
      },
      "path": {
        "type": "string",
        "required": false,
        "default": "db://assets"
      }
    },
    "contract": null
  },
  "validate_references": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Check project asset references in the active scene and count missing references as errors.",
    "args": {},
    "contract": "verify_system.validate_references"
  },
  "scan_scene": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Audit an active scene for broken asset references, missing scripts and hierarchy naming issues.",
    "args": {},
    "contract": "verify_system.scan_scene"
  },
  "verify_after_change": {
    "category": "VERIFY",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Check active-scene asset references and Creator\u2019s latest observed compilation status.",
    "args": {},
    "contract": "verify_system.verify_after_change"
  },
  "create_primitive_3d": {
    "category": "SCENE",
    "effect": "RW",
    "needs_scene": true,
    "summary": "Create a Cocos 3D primitive with a persistent mesh and material. Requested dimensions are applied as local scale.",
    "args": {
      "name": {
        "type": "string",
        "required": true
      },
      "primitive": {
        "type": "string",
        "required": false,
        "default": "box"
      },
      "parent_uuid": {
        "type": "string",
        "required": false,
        "default": ""
      },
      "size": {
        "type": "any",
        "required": false,
        "default": null
      },
      "color": {
        "type": "any",
        "required": false,
        "default": null
      }
    },
    "contract": null
  },
  "get_camera_3d": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect a node's Cocos Camera component and render target dimensions.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "set_camera_3d": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Update Cocos Camera settings in one Creator undo recording.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "settings": {
        "type": "dict",
        "required": true
      }
    },
    "contract": null
  },
  "get_light_3d": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Inspect a node's Cocos light component, including native intensity and applicable range or spot angle.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "set_light_3d": {
    "category": "SCENE",
    "effect": "RW_IDEM",
    "needs_scene": true,
    "summary": "Update a Cocos light component in one Creator undo recording.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "settings": {
        "type": "dict",
        "required": true
      }
    },
    "contract": null
  },
  "get_mesh_bounds_3d": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Return mesh asset bounds in local space and the transformed scene-space axis-aligned bounds.",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    },
    "contract": null
  },
  "project_world_to_screen_3d": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Project a world-space point into bottom-left-origin render target pixels using a scene camera.",
    "args": {
      "camera_uuid": {
        "type": "string",
        "required": true
      },
      "point": {
        "type": "list",
        "required": true
      }
    },
    "contract": null
  },
  "pick_scene_3d": {
    "category": "SCENE",
    "effect": "RO",
    "needs_scene": true,
    "summary": "Raycast rendered mesh triangles using bottom-left-origin render target pixels and return the nearest visible mesh hit.",
    "args": {
      "camera_uuid": {
        "type": "string",
        "required": true
      },
      "x": {
        "type": "float",
        "required": true
      },
      "y": {
        "type": "float",
        "required": true
      }
    },
    "contract": null
  }
} as const;
export type ToolName = keyof typeof TOOL_SPECS;
export const RETIRED_TOOL_NAMES: Readonly<Record<string, ToolName>> = {
  "sync_cocos": "sync_compilation"
};
export const TOOL_DOMAINS = {
  "get_editor_status": "cocos",
  "get_scene_tree": "cocos",
  "find_nodes": "cocos",
  "get_node_properties": "cocos",
  "list_assets": "cocos",
  "get_asset_info": "cocos",
  "open_scene": "cocos",
  "save_scene": "cocos",
  "create_node": "cocos",
  "rename_node": "cocos",
  "delete_node": "cocos",
  "execute_batch": "cocos",
  "get_capabilities": "cocos",
  "describe_tool": "cocos",
  "undo": "editor",
  "redo": "editor",
  "get_selection": "editor",
  "select_node": "editor",
  "clear_selection": "editor",
  "focus_node": "editor",
  "describe_class": "editor",
  "list_editor_classes": "editor",
  "list_project_settings": "editor",
  "get_project_setting": "editor",
  "set_project_setting": "editor",
  "read_file": "editor",
  "write_file": "editor",
  "list_dir": "editor",
  "search_files": "editor",
  "create_asset_folder": "editor",
  "copy_asset": "editor",
  "move_asset": "editor",
  "delete_asset": "editor",
  "refresh_assets": "editor",
  "get_console_logs": "editor",
  "mark_console": "editor",
  "get_console_logs_since": "editor",
  "enter_play_mode": "editor",
  "exit_play_mode": "editor",
  "is_playing": "editor",
  "get_play_state": "editor",
  "pause_play_mode": "editor",
  "get_compile_errors": "editor",
  "is_compiling": "editor",
  "sync_compilation": "editor",
  "screenshot": "editor",
  "screenshot_game": "editor",
  "get_mcp_port": "editor",
  "set_mcp_port": "editor",
  "get_mcp_security_level": "editor",
  "set_mcp_security_level": "editor",
  "is_mcp_tool_enabled": "editor",
  "set_mcp_tool_enabled": "editor",
  "get_mcp_tool_names": "editor",
  "get_mcp_catalog_categories": "editor",
  "apply_mcp_tool_preset": "editor",
  "list_components": "media",
  "get_component": "media",
  "add_component": "media",
  "remove_component": "media",
  "set_component_property": "media",
  "set_component_enabled": "media",
  "create_material": "media",
  "get_material": "media",
  "set_material_property": "media",
  "assign_material": "media",
  "list_material_properties": "media",
  "list_animations": "media",
  "get_animation": "media",
  "play_animation": "media",
  "stop_animation": "media",
  "set_animation_property": "media",
  "create_animation_clip": "media",
  "attach_animation_clip": "media",
  "get_particle_system": "media",
  "set_particle_property": "media",
  "play_particles": "media",
  "stop_particles": "media",
  "list_tracks": "media",
  "add_track": "media",
  "set_keyframe": "media",
  "get_keyframes": "media",
  "remove_track": "media",
  "play_timeline": "media",
  "stop_timeline": "media",
  "list_signals": "media",
  "connect_signal": "media",
  "disconnect_signal": "media",
  "get_connections": "media",
  "get_node_path": "scene",
  "get_node_ancestors": "scene",
  "get_node_children": "scene",
  "get_node_descendants": "scene",
  "resolve_node_path": "scene",
  "find_nodes_with_component": "scene",
  "describe_node": "scene",
  "get_local_transform": "scene",
  "get_world_transform": "scene",
  "get_spatial_context": "scene",
  "set_transform": "scene",
  "reset_node_transform": "scene",
  "transform_point_to_local": "scene",
  "transform_point_to_world": "scene",
  "get_node_property": "scene",
  "set_node_property": "scene",
  "set_node_active": "scene",
  "reparent_node": "scene",
  "duplicate_node": "scene",
  "instance_scene": "scene",
  "call_method": "scene",
  "get_scene_statistics": "scene",
  "get_scene_fingerprint": "scene",
  "capture_scene_snapshot": "scene",
  "diff_scene_snapshot": "scene",
  "verify_node_exists": "scene",
  "verify_node_transform": "scene",
  "verify_node_component": "scene",
  "verify_scene_contract": "scene",
  "run_tests": "scene",
  "get_test_run": "scene",
  "list_scene_test_runs": "scene",
  "get_asset_dependencies": "scene",
  "get_asset_users": "scene",
  "get_asset_meta_summary": "scene",
  "resolve_asset_url": "scene",
  "filter_assets_by_type": "scene",
  "validate_references": "scene",
  "scan_scene": "scene",
  "verify_after_change": "scene",
  "create_primitive_3d": "world",
  "get_camera_3d": "world",
  "set_camera_3d": "world",
  "get_light_3d": "world",
  "set_light_3d": "world",
  "get_mesh_bounds_3d": "world",
  "project_world_to_screen_3d": "world",
  "pick_scene_3d": "world"
} as const;
