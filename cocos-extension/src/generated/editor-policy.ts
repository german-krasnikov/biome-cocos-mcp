// Generated from the Biome TOOL catalogs. Do not edit.
export const EDITOR_POLICY = [
  {
    "tag": "SETTING",
    "value": {
      "key": "general.designResolution.width",
      "type": "int",
      "min": 1,
      "max": 16384
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "general.designResolution.height",
      "type": "int",
      "min": 1,
      "max": 16384
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "general.designResolution.fitWidth",
      "type": "bool"
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "general.designResolution.fitHeight",
      "type": "bool"
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "general.highQuality",
      "type": "bool"
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "general.downloadMaxConcurrency",
      "type": "int",
      "min": 1,
      "max": 256
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.gravity.x",
      "type": "float",
      "min": -100000,
      "max": 100000
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.gravity.y",
      "type": "float",
      "min": -100000,
      "max": 100000
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.gravity.z",
      "type": "float",
      "min": -100000,
      "max": 100000
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.allowSleep",
      "type": "bool"
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.sleepThreshold",
      "type": "float",
      "min": 0,
      "max": 10000
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.autoSimulation",
      "type": "bool"
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.fixedTimeStep",
      "type": "float",
      "min": 1e-06,
      "max": 1
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "physics.maxSubSteps",
      "type": "int",
      "min": 1,
      "max": 1000
    }
  },
  {
    "tag": "SETTING",
    "value": {
      "key": "fbx.material.smart",
      "type": "bool"
    }
  },
  {
    "tag": "PRESET",
    "value": {
      "name": "Full",
      "selection": "all"
    }
  },
  {
    "tag": "PRESET",
    "value": {
      "name": "Minimal",
      "selection": "read_only"
    }
  },
  {
    "tag": "PRESET",
    "value": {
      "name": "NoVisuals",
      "selection": "no_visuals"
    }
  },
  {
    "tag": "SECURITY",
    "value": {
      "name": "Strict",
      "effect_filter": "read_only"
    }
  },
  {
    "tag": "SECURITY",
    "value": {
      "name": "Standard",
      "effect_filter": "protect_delete"
    }
  },
  {
    "tag": "SECURITY",
    "value": {
      "name": "AllowAll",
      "effect_filter": "all"
    }
  },
  {
    "tag": "WRITE_EXTENSION",
    "value": {
      "extension": ".json"
    }
  },
  {
    "tag": "WRITE_EXTENSION",
    "value": {
      "extension": ".txt"
    }
  },
  {
    "tag": "WRITE_EXTENSION",
    "value": {
      "extension": ".csv"
    }
  },
  {
    "tag": "WRITE_EXTENSION",
    "value": {
      "extension": ".tsv"
    }
  },
  {
    "tag": "VISUAL",
    "value": {
      "tool": "screenshot"
    }
  },
  {
    "tag": "VISUAL",
    "value": {
      "tool": "screenshot_game"
    }
  }
] as const;
