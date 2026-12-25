# Architecture

Setup, gates and known limits are in [README.md](README.md).

## Processes and transports

```text
MCP client or shell
   |  MCP over stdio, or CLI arguments
cbiome / cocos-mcp            Python      server/src/cocos_mcp
   |  TCP on 127.0.0.1, length-prefixed JSON
Creator main process          extension   cocos-extension/src/main.ts
   |  Editor.Message
Creator scene and asset-db    scene script cocos-extension/src/scene.ts
```

The extension listens; the Python side connects. `serve` defaults to the `compact` profile: `discover_tools`, `tool_help`, `read_game_tool`, `edit_game_tool`. `--profile full` lists every tool. `list`, `describe` and `skills` work without Creator.

## One request

`set_transform`, from either client:

1. `edit_game_tool` (MCP) or `cbiome call` reaches `AgentMCP.invoke` in `biome-mcp`, which checks the read or write effect.
2. The generated `set_transform` in `tools/_generated_server.py` calls `call_editor` (`tools/runtime.py`).
3. `CocosBridge.send` (`bridge.py`) takes its lock, connects if needed (discovery, then `hello`) and writes a frame `{id, cmd, args}`.
4. `Bridge.respond` (`session.ts`) requires a prior `hello` and runs the command in `EditorWork.execute` (`editor-work.ts`).
5. `dispatch` (`main.ts`) runs `validateArgs`, then `assertToolEnabled`, then `requireScene`, then the handler from `getHandlers`.
6. `updateProperties` (`scene-extra-editor.ts`) reads the node, opens an undo recording, sends `set-property` per field, reads the node again and compares (tolerance 0.00001). On mismatch it restores the old values.
7. The reply is `{id, result}` or `{id, error: {code, message}}`. `call_editor` turns it into an MCP result; PNG data becomes image content.

Frames are a 4-byte big-endian length plus UTF-8 JSON, at most 10,000,000 bytes (`transport.ts`). A result that is not an object is wrapped as `{value: ...}`.

Engine-side work, both reads and some writes, adds a hop: `scene()` in `main.ts` calls `execute-scene-script`, and `methods.dispatch` in `scene.ts` routes by prefix (`editor:`, `media:`, `world:`, `sceneextra:`, otherwise the core tree, find and property reads).

## Module map

Python, in [server/src/cocos_mcp](../server/src/cocos_mcp):

| File | Owns |
| --- | --- |
| `cli.py`, `server.py` | entry point, server assembly |
| `bridge.py`, `discovery.py` | connection, handshake, timeouts, unknown results, port records |
| `tools/runtime.py` | editor reply to MCP result |
| `plugins.py` | tool domain registration on the shared plugin host |
| `skills.py`, `batch-guide.md` | the `cocos-batch` skill, prompt `batch_guide` |

Extension, in [cocos-extension/src](../cocos-extension/src):

| File | Owns |
| --- | --- |
| `main.ts` | load and unload, readiness, validation, dispatch, handler merge |
| `session.ts`, `transport.ts`, `editor-work.ts`, `command-error.ts` | listener, framing, single work lane, errors |
| `scene.ts` | scene script entry, tree, find, properties |
| `editor-commands.ts` | asset reads, open and save scene, create, rename, delete node |
| `batch.ts` | `execute_batch` |
| `scene-extra.ts`, `scene-extra-editor.ts`, `scene-extra-verify.ts` | node property and transform writes, reparent, duplicate, prefab instances, hierarchy, paging, snapshots, asset links, assertions, `run_tests`, reference checks |
| `media-commands.ts`, `media-scene.ts`, `media-support.ts`, `media-timeline.ts` | components, materials, animation, timeline, particles, UI events |
| `world-editor.ts`, `world-scene.ts`, `world-input.ts` | 3D primitives, camera, light, bounds, picking |
| `editor-extra.ts`, `editor-extra-files.ts`, `editor-extra-runtime.ts`, `editor-extra-settings.ts`, `editor-extra-viewport.ts`, `editor-extra-scene.ts` | selection, undo, files, Game View, console, compile, access, project settings, MCP port, class introspection, screenshots |
| `panels/default/index.ts` | Status panel with Refresh and Restart bridge |

`cocos-extension/scripts/build.cjs` compiles the extension and stamps the build ID.

Dependency direction is DSL, then server and extension. The server never imports extension code; they share only generated specs and the wire protocol. [architecture.layers](../architecture.layers) records this rule; nothing enforces it.

## Connection invariants

- **Project.** `COCOS_MCP_PROJECT_PATH` must resolve to the same string as the real path of the project open in Creator.
- **Discovery.** The extension writes `<project>/temp/biome-mcp/port-<generation>.json` atomically with mode 0600. `discover` returns the live records newest first, and the bridge tries each until a handshake succeeds. It ignores symlinked folders and deletes dead records.
- **Port.** The editor uses `COCOS_MCP_EDITOR_PORT`, else `port` from the project settings file, else an ephemeral port. `set_mcp_port` applies at the next bridge start.
- **Handshake.** `_verify_hello` checks protocol version 1, project path, generation and the scene status fields. It requires an editor version and a main build ID but does not check the version range. It compares build IDs only with the `COCOS_MCP_EXPECTED_*` variables.
- **Build ID.** A hash of the extension manifest, `tsconfig.json`, sources and build script, stamped into `main.js` and `scene.js`. If Creator holds two different builds, `scene_ready` is false. Reload the extension after a rebuild.
- **Timeouts.** Handshake 3 s and client command 30 s (`bridge.py`); editor operation 20 s (`session.ts`). Keep the client limit above the editor limit so the editor's answer arrives first.
- **Queue limits** (`session.ts`): 16 sockets; 4 queued commands per socket and 32 in total; a socket idle for 60 s before `hello` is dropped.

| Variable | Read by | Effect |
| --- | --- | --- |
| `COCOS_MCP_PROJECT_PATH` | server | project to drive; required for live calls |
| `COCOS_MCP_PORT` | server | use this port (1024 to 65535) instead of the newest record |
| `COCOS_MCP_EDITOR_PORT` | Creator | port the extension listens on |
| `COCOS_MCP_EXPECTED_MAIN_BUILD_ID`, `COCOS_MCP_EXPECTED_SCENE_BUILD_ID` | server | refuse any other build |

`biome-mcp` and `biome-game-engine-core-mcp` are Git dependencies pinned in `server/uv.lock`.

## Write invariants

- `EditorWork` runs one operation at a time for the whole extension. A second one gets `editor_busy` at once. `hello` and `get_editor_status` bypass the lane.
- The lane stays held until the Creator call settles, even after a timeout or disconnect. `editorWork` is module state in `main.ts`, so restarting the bridge keeps it.
- Call `work.beforeWrite()` before the first mutation. It decides between `editor_timeout` (no write started) and `unknown_outcome`.
- Capture the scene UUID, check it before and after the write, then read back what Creator holds where the API allows.
- Undo recordings (`begin-recording`) wrap rename, batch, node property and transform, camera, light and primitive edits. Node and prefab creation pass `snapshot: true`. The live suites assert undo for transforms, renames and batches.
- `execute_batch` takes 1 to 64 commands, without nesting. All are validated and access-checked first. Read-only batches return `mode: "read"`. Write batches accept `rename_node` and `set_node_active`, make one undo record and roll back on failure. `execute_batch` is itself `RW`, so `Strict` and `Minimal` block it, read-only batches included. Compact clients send even read batches through `edit_game_tool`.
- `open_scene` refuses a dirty scene. Scene edits stay unsaved until `save_scene` or a save in Creator; asset writes go to disk at once.

## Failures

| Symptom | Meaning | Do |
| --- | --- | --- |
| `No live Cocos Creator discovery record` | project not open, or extension off | open it, enable the extension |
| Mismatch of project, protocol, generation or build in `last_error` | wrong or stale editor | check the path; rebuild and reload |
| `not_ready` | no scene, or Creator still starting | open a scene, check builds |
| `invalid_argument`, `not_found`, `ambiguous_path` | bad input | fix it; prefer UUIDs |
| `tool_disabled` | project access settings | see Access policy |
| `dirty_scene` | unsaved scene | save first |
| `editor_busy` | an earlier operation holds the lane | wait; Restart bridge does not clear it. If the Creator call never settles, check the scene and restart Creator |
| `editor_timeout` | deadline passed with no write started, or `sync_compilation` did not settle | retry |
| `unknown_outcome` | a write may have happened | read the state before retrying |
| `UNKNOWN_MUTATION_RESULT` | connection lost or no reply during a write; no retry | read the state before retrying |
| `stale_cursor` | children changed during paging | restart without a cursor |
| `result_limit` | scan or result too large | narrow the request |
| `editor_error` | Creator refused or did not confirm | read the message and the console |

The other codes, `handshake_required`, `unknown_command` and `internal_error`, point to a protocol or extension bug. `get_editor_status` does not raise: it returns `state: "Down"` with `last_error`.

Main size caps: tree 1,000 nodes and depth 64 (`scene.ts`), asset lists 500 (`editor-commands.ts`), text files 1 MB (`editor-extra-files.ts`).

## Node addressing

Core and transform tools take node UUIDs. Component, material, animation, timeline, particle and signal locators also accept a scene-relative path of raw names (`nodeAt` in `media-scene.ts`). `get_node_path` returns a different, percent-escaped form with `~N` for duplicate names; `resolve_node_path` reads that form.

## Access policy

The extension alone enforces it (`assertToolEnabled`). Tool lists and schemas still show disabled tools.

- Settings live in `<project>/.biome-mcp-settings.json`. Defaults: security `Standard`, preset `Full`.
- Security: `Strict` allows reads only; `Standard` blocks deletes except `delete_node` and tools enabled by override; `AllowAll` blocks nothing by level.
- Presets: `Full`; `Minimal` allows reads only; `NoVisuals` blocks `screenshot` and `screenshot_game`.
- Order in `dsl/access.logic`: recovery, `Strict`, protected delete, override allow, override deny, `Minimal`, `NoVisuals`. An override cannot enable a write under `Strict`.
- Always reachable: `get_mcp_*`, `set_mcp_*`, `is_mcp_tool_enabled`, `apply_mcp_tool_preset`, `get_editor_status`. Applying a preset clears overrides.
- File tools stay under `db://assets`, refuse links, dot files and `.meta` files, and write only `.json`, `.txt`, `.csv` and `.tsv`.

## Creator internals

Check these when you change the supported Creator version.

- `editor-extra-viewport.ts`: webview template and preload paths, Electron `webContents`.
- `editor-extra-runtime.ts`: `editor-preview-set-play`, `change-platform`, `programming:*` broadcasts.
- `world-input.ts`: built-in mesh and material asset IDs.
- `scene.ts`: `load` adds `Editor.App.path/node_modules` to `module.paths` for the scene script's `require` calls.
- `media-support.ts`, `media-timeline.ts`: serialized asset JSON and Inspector dump shapes.

## Add a tool

1. Add a `TOOL` block to `dsl/<domain>-tools.biome` with `FORWARD` and `LEVEL ALWAYS`. The `TOOL` line also sets the effect: `RO` reads, `RW` or `RW_IDEM` writes, `DEL` deletes (off under `Standard`). The effect drives access rules, `UNKNOWN_MUTATION_RESULT`, read batches and MCP annotations, so never mark a write `RO`. Add `TAG scene_ready` if it needs a scene. Declare `IFACE` and `FUNC` together or not at all; `server/tests/test_core_coverage.py` requires one tool per core contract member.
2. Add its `TOOL` row to the domain's expectations file (`cocos-tool-expectations.core-data` for the `cocos` domain). Generation fails without it.
3. Run `python3 dsl/generate.py`.
4. Add the handler to the matching `*Commands` map. The TypeScript build fails while a tool has none (`getHandlers` returns `Record<ToolName, Handler>`).
5. Put scene-side code behind a prefix. Keep the static imports of `scene.ts` to `command-error`; the browser lane rejects others.
6. Add a live scenario: `tests/live-domains.cjs` requires every non-3D tool to run, and `tests/live_world_3d.py` every 3D tool.
7. A write can join `execute_batch` only if it takes `node_uuid` and sets one primitive node property: add an `EDIT` row (tool, field, argument) to `dsl/batch-properties.core-data`. The batch sets the property itself and does not call your handler. Anything else needs new code in `batch.ts`. A tool that captures the viewport needs a `VISUAL` row in `dsl/editor-policy.core-data`.
8. Update the tool counts in `docs/creator-workflows.md` and `docs/verification.md`, and add a line to `CHANGELOG.md`.
9. Run both offline test commands and `python3 dsl/generate.py --check`, reload the rebuilt extension and restart the MCP server.

A new domain is a new `<domain>-tools.biome` with its expectations file; the generator creates its registrar.

**Remove or rename a tool.** Most public names are fixed by `public_names.json` in the pinned core (`test_public_catalog_uses_shared_names`), which also supplies the retired-name map for stored overrides. Change the core first, then move the pin.

## Move the core pin

Change `server/pyproject.toml` and `dsl/biome.project`, run `uv lock --project server`, then `python3 dsl/generate.py`; the manifest is a hashed generation input. The `biome-mcp` revision follows the core. CI checks out both dependencies at the revisions in `server/uv.lock`.
