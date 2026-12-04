# Biome Cocos MCP

Use an MCP client to inspect and edit Cocos Creator scenes and assets, control editor preview, author media, and verify scene changes. The Python server speaks MCP over stdio and connects to the Creator extension over local TCP. The tested editor configuration is **Cocos Creator 3.8.8 on macOS (Apple Silicon)**.

[Play the browser demos](https://german-krasnikov.github.io/biome-cocos-mcp/html/) · [Standalone HTML files](html/)

For the shared engine core, use revision `f29fdb1` from [biome-game-engine-core-mcp](https://github.com/german-krasnikov/biome-game-engine-core-mcp/tree/f29fdb1f11b754695e6c1a9683ed8e71379258af). CI checks out biome-mcp 0.2.0 at `51fc3ccaf403` and the shared engine core at the revision above.

## Build and install

Use Python 3.11 or newer, `uv`, and Node.js with npm. Put the `biome-mcp` and `biome-game-engine-core-mcp` checkouts alongside this repository. Run these commands from this repository's root.

```sh
uv sync --project server --locked --reinstall-package biome-mcp
(cd cocos-extension && npm ci && npm run build)
uv tool install --editable ./server --with ../biome-mcp --with ../biome-game-engine-core-mcp
cocos-mcp list
```

Use the sibling `biome-mcp` checkout for version 0.2.0, which uses FastMCP 4.2.6. Reinstall that local package when updating an existing environment.

The last command lists engine tool names. If your shell cannot find the installed command, locate it with `uv tool dir --bin`. The locked project environment also provides `server/.venv/bin/cocos-mcp` on macOS.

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

## CLI and MCP profiles

By default, `cocos-mcp serve` advertises four MCP tools. Search the catalog with `discover_tools`, inspect a signature with `tool_help`, and dispatch by effect with `read_game_tool` or `edit_game_tool`. Set the client's arguments to `["serve", "--profile", "full"]` to advertise the individual typed engine tools used by existing clients.

Run `cocos-mcp skills` to list installed skills and `cocos-mcp skills cocos-batch` to read the batch guide offline. Both MCP profiles publish the guide as the native skill `skill://cocos-batch/SKILL.md`, the `batch_guide` prompt, and the `biome://skills/cocos-batch` resource.

```sh
cocos-mcp list 3d
cocos-mcp describe get_camera_3d
cocos-mcp tree --depth 2 --limit 20 --ids
cocos-mcp call get_editor_status '{}' --fields state --etag
cocos-mcp call screenshot '{}' --image ./capture.png
```

`list` and `describe` work offline. `tree` and `call` use the configured live project. Tree output defaults to bounded text with native IDs. For labels only, use `--no-ids` or `include_ids: false`. Use `--root`, `--depth`, and `--limit` to narrow the tree, `--summary` for counts, or `--json` for structured output.

Use `tree --children --root ID --limit 50 --json` to page a wide branch. Pass the returned `next_cursor` to `--cursor` with the same root. If sibling membership or order changes, start again with an empty cursor. Use the scene UUID to page its top-level nodes.

Read calls can select top-level result keys with `--fields` or MCP's `fields`. Text row limits default to 50. To check for changes, repeat the same read and options with the returned ETag as `--if-none-match` or MCP's `if_none_match`. The bridge performs the read and returns a short `not_modified` result when the selected output matches. Call `execute_batch` for read-only batches or for atomic property batches of `rename_node` and `set_node_active`. Screenshots arrive as MCP image content. With the CLI, `--image` writes to a new file and stdout reports image metadata.

## Tools

The [generated tool catalog](docs/tools.md) describes 137 engine tools. The original catalogs cover 129 editor, scene, asset, and media operations. The 3D domain adds eight.

Tools marked `scene_ready` require an active scene. Depth 0 returns just the root. The tree caps results at 1,000 nodes, including the root.

The 3D tools work with native Creator nodes identified by UUID and their `Camera`, light, and `MeshRenderer` components. Primitive creation uses a built-in mesh, with an optional project material asset for a custom color. Use Creator's `save_scene` and `open_scene` tools to persist and reopen native `.scene` assets. Bounds are axis-aligned. Projection and triangle picking use bottom-left-origin render target pixels and an enabled camera with a render target. The [3D verification fixture](docs/verification.md#native-3d-fixture) shows how to launch the Observatory scene.

The editor applies project security levels, presets, and per-tool overrides at call time. Use `is_mcp_tool_enabled` to check availability. The MCP schema stays stable when these settings change or when the bridge reconnects.

The Cocos implementation has the following limits.

- Timeline editing covers editable native `AnimationClip` assets with numeric and `Vec3` tracks. Signal tools work with serialized Cocos UI event bindings.
- `run_tests` runs named scene assertions in the editor and retains a bounded history for the current editor process.
- File tools are confined to ordinary paths under `db://assets`. Text writes are limited to `.json`, `.txt`, `.csv`, and `.tsv`. Copy, move, and delete operate on individual registered asset files.
- `validate_references` reports incomplete coverage on a dirty scene, where it can inspect live properties. Save the scene to include serialized asset references in the check.

Run writes serially and pause manual scene changes while each write is in flight. Creator's scene checks and edit commands are separate operations, so changing scenes or editing through the GUI during a write can race with the tool. After `unknown_outcome` or a lost response during a write, reconnect and inspect the active scene or saved asset before deciding whether to retry. If Creator reports `editor_busy`, wait for the in-flight operation to settle. If the editor stays stalled, check its state and use **Restart bridge** once you have reconciled any pending edits.

See the verification guide for core contract coverage, the disposable fixture, and commands for native Creator and MCP stdio acceptance. [Verification guide](docs/verification.md)
