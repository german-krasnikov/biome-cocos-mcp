# Batch scene commands in Cocos Creator

Use `execute_batch` with a `commands` array of 1–64 objects. Each object has a tool name in `cmd` and an optional `args` object. Use literal arguments. Results follow command order.

## Read the scene

In the full MCP profile call `execute_batch` with these arguments.

```json
{"commands":[{"cmd":"get_scene_tree","args":{"depth":1,"format":"json","max_nodes":20}},{"cmd":"get_scene_tree","args":{"depth":0,"format":"json","max_nodes":1}}]}
```

In the compact profile pass those arguments as `args` to `edit_game_tool` with `tool: "execute_batch"` and `output: "json"`. The dispatcher classifies the batch tool as a write even when all commands are reads.

```sh
cocos-mcp call execute_batch '{"commands":[{"cmd":"get_scene_tree","args":{"depth":1,"format":"json","max_nodes":20}},{"cmd":"get_scene_tree","args":{"depth":0,"format":"json","max_nodes":1}}]}' --json
```

## Edit and undo on a disposable scene

Pick an editable, non-root node UUID from the tree. Call `get_node_properties` with that `node_uuid` to record its current name and local activation. Use `get_capabilities` to check the available writes.

```json
{"commands":[{"cmd":"rename_node","args":{"node_uuid":"NODE_UUID","name":"BatchTemporary"}},{"cmd":"set_node_active","args":{"node_uuid":"NODE_UUID","active":false}}]}
```

Replace both occurrences of `NODE_UUID` and send the batch as above. Cocos requires separate read and write batches. A successful write returns `mode: "atomic"` and creates one undo record. Verify with `get_node_properties`, call `undo` once, then check that the original values returned. In compact MCP use `read_game_tool` for inspection and `edit_game_tool` for undo. When a write reports `unknown_outcome`, re-read the scene and history before deciding whether to retry.
