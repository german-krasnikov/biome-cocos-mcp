// Generated from dsl/cocos-tools.biome. Do not edit.

export const TOOL_SPECS = {
  "get_editor_status": {
    "effect": "RO",
    "args": {}
  },
  "get_scene_tree": {
    "effect": "RO",
    "args": {
      "depth": {
        "type": "int",
        "required": false,
        "default": 3
      }
    }
  },
  "find_nodes": {
    "effect": "RO",
    "args": {
      "pattern": {
        "type": "string",
        "required": true
      }
    }
  },
  "get_node_properties": {
    "effect": "RO",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    }
  },
  "list_assets": {
    "effect": "RO",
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
    }
  },
  "get_asset_info": {
    "effect": "RO",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      }
    }
  },
  "open_scene": {
    "effect": "RW",
    "args": {
      "asset_url": {
        "type": "string",
        "required": true
      }
    }
  },
  "save_scene": {
    "effect": "RW",
    "args": {}
  },
  "create_node": {
    "effect": "RW",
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
    }
  },
  "rename_node": {
    "effect": "RW_IDEM",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      },
      "name": {
        "type": "string",
        "required": true
      }
    }
  },
  "delete_node": {
    "effect": "DEL",
    "args": {
      "node_uuid": {
        "type": "string",
        "required": true
      }
    }
  }
} as const;
export type ToolName = keyof typeof TOOL_SPECS;
