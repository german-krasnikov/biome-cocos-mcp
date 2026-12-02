# Biome Cocos MCP

Use an MCP client to inspect the active Cocos Creator scene, look up project assets, and make basic scene edits. The Python server speaks MCP over stdio and connects to the Creator extension over local TCP. The tested editor configuration is **Cocos Creator 3.8.8 on macOS (Apple Silicon)**.

## Build and install

Use Python 3.11 or newer, `uv`, and Node.js with npm. Put the `biome-mcp` and `biome-game-engine-core-mcp` checkouts alongside this repository. Run these commands from this repository's root.

```sh
uv sync --project server --locked
(cd cocos-extension && npm ci && npm run build)
uv tool install --editable ./server --with ../biome-mcp --with ../biome-game-engine-core-mcp
cocos-mcp list
```

The last command prints the available tools. If your shell cannot find the installed command, locate it with `uv tool dir --bin`. The locked project environment also provides `server/.venv/bin/cocos-mcp` on macOS.

## Connect an existing Creator project

1. Close the project in Creator. Set `PROJECT` to the absolute path of its root directory. For a first installation, copy the built extension into the project's `extensions` directory. [Creator extension installation guide](https://docs.cocos.com/creator/3.8/manual/en/editor/extension/install.html)

   ```sh
   PROJECT="/absolute/path/to/your-cocos-project"
   mkdir -p "$PROJECT/extensions/biome-mcp"
   cp -R cocos-extension/package.json cocos-extension/dist cocos-extension/static \
     "$PROJECT/extensions/biome-mcp/"
   ```

   For a development setup, you can symlink the built extension directory into the project. Run this with `extensions/biome-mcp` absent.

   ```sh
   mkdir -p "$PROJECT/extensions"
   ln -s "$PWD/cocos-extension" "$PROJECT/extensions/biome-mcp"
   ```

2. Open the project and a scene in Creator. If needed, enable `biome-mcp` in **Extension → Extension Manager**. Open **Extension → Biome MCP → Status**. **Listening** means the bridge is ready to accept a client. After a rebuild, refresh a copied installation and reload the extension in Extension Manager. [Creator Extension Manager](https://docs.cocos.com/creator/3.8/manual/en/editor/extension/extension-manager.html)
3. Check discovery and the handshake with `COCOS_MCP_PROJECT_PATH="$PROJECT" cocos-mcp doctor`. A successful probe prints JSON with `state: "Up"`. With a scene open, look for `scene_ready: true`. The probe closes its connection when it exits.
4. Add a stdio server to your MCP client. For clients that use an `mcpServers` JSON object, replace both absolute paths below.

   ```json
   {
     "mcpServers": {
       "cocos": {
         "command": "/absolute/path/to/cocos-mcp",
         "args": ["serve"],
         "env": {
           "COCOS_MCP_PROJECT_PATH": "/absolute/path/to/your-cocos-project"
         }
       }
     }
   }
   ```

The bridge listens on loopback and publishes its current endpoint under `temp/biome-mcp/` in the project. Use automatic discovery for normal operation. `COCOS_MCP_PORT` is an optional client-side override for a known editor port. The Status panel shows **Connected** while a handshaken client is attached. **Restart bridge** replaces the listener and discovery generation. A fresh client call can then discover and handshake with the new listener.

## Tools

| Tool | Purpose |
| --- | --- |
| `get_editor_status` | Check the project connection, loaded builds, and scene readiness. |
| `get_scene_tree(depth=3)` | Read the active hierarchy. Depth 0 returns just the root. The response caps the tree at 1,000 nodes, including the root. |
| `find_nodes(pattern)` | Match node names with a glob such as `Player*`. |
| `get_node_properties(node_uuid)` | Read a node's local transforms and components. |
| `list_assets(path="db://assets", pattern="")` | Browse project assets under a folder, with an optional glob. |
| `get_asset_info(asset_url)` | Look up an asset by Asset DB URL or UUID. |
| `open_scene(asset_url)` | Open a scene by Asset DB URL or UUID. Save pending changes first. |
| `save_scene()` | Persist the active scene through Creator. |
| `create_node(name, parent_uuid="")` | Add an empty node under the given parent, or under the scene root when omitted. |
| `rename_node(node_uuid, name)` | Rename a node in the active scene. |
| `delete_node(node_uuid)` | Remove a node from the active scene. |

For a first read, call `get_editor_status`, then `get_scene_tree` with `{"depth":1}`. Use UUIDs from that scene when inspecting or editing nodes.

Run writes serially and pause manual scene changes while each write is in flight. Creator's scene checks and edit commands are separate operations, so changing scenes or editing through the GUI during a write can race with the tool. After `unknown_outcome` or a lost response during a write, reconnect and inspect the active scene or saved asset before deciding whether to retry. If Creator reports `editor_busy`, wait for the in-flight operation to settle. If the editor stays stalled, check its state and use **Restart bridge** once you have reconciled any pending edits.

See [verification](docs/verification.md) for the disposable fixture, reproduction commands, and verified scope.
