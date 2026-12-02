# Cocos Creator verification

The acceptance environment was Cocos Creator 3.8.8 on Apple Silicon macOS. The verified build ID was `72cc5207d4f84a10dc191e8c945a81aace9f560f0e00c6ccdbf5f4195bd76775` in both the Creator main and scene processes. When reproducing the run, compare the loaded builds against `cocos-extension/dist/build-id.json`.

## Core contract and generated bindings

The pinned core exports 25 abstract base classes with 104 abstract members. Each of the 80 editor contract members maps to one distinct Cocos tool through paired `IFACE` and `FUNC` declarations. The other 24 members belong to four infrastructure contracts implemented in Python.

| Core contract | Python implementation |
| --- | --- |
| `IEditorBridge` | `CocosBridge` |
| `IPlugin` | `CatalogPlugin` |
| `IPluginConfig` | `PluginConfig` |
| `IPluginHost` | `PluginHost` |

The Python coverage test checks the installed core exports for missing or duplicate mappings and verifies that the infrastructure implementations are concrete. The plugins register trusted compiled domains when the server starts, own their registered commands, and use project-local namespaced configuration. A new editor generation triggers the domain reload callbacks on reconnect. Plugin tests cover registration ownership, failure isolation, and reload while the published schema remains frozen for the lifetime of the server.

`dsl/biome.project` pins the sibling `biome-dsl` toolchain and the constructs at `../../biome-game-engine-core-mcp/dsl/constructs`, relative to the manifest. The `TOOL` catalogs generate the Python MCP bindings, TypeScript editor tool specifications, and the documentation catalog. Tool tags such as `scene_ready` generate the editor preconditions. `access.logic` and `access.contract` compile the editor's decision policy for security, presets, and per-tool overrides. `dsl/project.lock` records the compiler lock and `dsl/content-lock.json` records hashes of generation inputs and outputs. The generator checks argument and effect expectations from the separate `*.core-data` records. Live fixture assertions check behavior against Creator state and persisted assets. [Generated tool catalog](tools.md)

## Build, unit tests, and DSL

Run from the repository root with the sibling repositories from [setup](../README.md#build-and-install) available. For the DSL check, use the revisions declared in `dsl/biome.project`. Put `biome-dsl` alongside this repository, or set `BIOME_DSL_ROOT` to the pinned checkout and use that path in the first command. Build its TypeScript workspace before invoking the generator.

```sh
(cd ../biome-dsl/implementations/typescript && npm ci && npm run build)
uv sync --project server --locked
(cd cocos-extension && npm ci && npm run build)
uv run --project server pytest server/tests -m 'not live' -q
(cd cocos-extension && npm test)
python3 dsl/generate.py --check
```

The suite passes 23 Python tests and 37 Node tests. `python3 dsl/generate.py --check` checks the locked generated outputs, including the policy compiled from `access.logic`, and the tool expectations. Run the same command without `--check` to regenerate the outputs after editing the DSL sources.

## Browser engine

Browser acceptance passed against the Creator 3.8.8 runtime. At depth 3 the `Main` fixture returned 4 nodes in 459 UTF-8 bytes. The capacity case returned 1,000 nodes, including the root, in 70,262 UTF-8 bytes and reported truncation. [Browser acceptance commands](../tests/engine-runtime/README.md)

## Native Creator and MCP stdio

From the repository root, create a disposable project and launch Cocos Creator 3.8.8. If using the Dashboard import flow, select the new project directory.

```sh
RUN_DIR="$(mktemp -d)"
PROJECT="$(node cocos-extension/scripts/prepare-fixture.cjs "$RUN_DIR/project")"
printf '%s\n' "$PROJECT"
open -na /Applications/CocosCreator/Creator/3.8.8/CocosCreator.app --args --project "$PROJECT"
```

Open `Main.scene` and wait for **Scene ready** in **Extension → Biome MCP → Status**. Keep the extension build fixed and the fixture free of manual edits throughout acceptance. The scripts change and save scenes in this copy.

Run the probe and validate its JSON report with `jq`. Both loaded build IDs must match the compiled artifact and `scene_ready` must be true before continuing.

```sh
BUILD_ID="$(node -p "require('./cocos-extension/dist/build-id.json').build_id")"
(cd cocos-extension && npm run acceptance -- --project "$PROJECT" --probe --report "$RUN_DIR/probe.json") &&
  jq -e --arg build "$BUILD_ID" '
    .outcome == "PROBE" and
    .hello.main_build_id == $build and
    .hello.scene_build_id == $build and
    .hello.scene_ready == true
  ' "$RUN_DIR/probe.json"
```

Once that check passes, run the formal sequence in order. Run Python unit tests first, then native Creator acceptance, then live MCP stdio.

```sh
uv run --project server pytest server/tests -m 'not live' -q &&
(cd cocos-extension && npm run acceptance -- --project "$PROJECT" --report "$RUN_DIR/native.json") &&
  jq -e '.outcome == "PASS" and (.successful_tools | length == 129)' "$RUN_DIR/native.json" &&
COCOS_MCP_PROJECT_PATH="$PROJECT" \
COCOS_MCP_EXPECTED_MAIN_BUILD_ID="$BUILD_ID" \
COCOS_MCP_EXPECTED_SCENE_BUILD_ID="$BUILD_ID" \
  uv run --project server pytest server/tests/live -m live -q
```

Native acceptance successfully called all 129 tools through the editor bridge. One full MCP SDK stdio scenario checked the published catalog and successfully called all 129 tools through the `cocos-mcp` CLI. The two lanes use shared scenario assertions for editor behavior, including the dirty-scene guard, save/reopen persistence, batch behavior, media assets, and policy rejections.

## Creator UI

With the disposable project open, open **Extension → Biome MCP → Status**. With no client attached, look for **Listening**. Connect a configured MCP client, call `get_editor_status`, and keep the client session open to see **Connected**. Record the generation from the tool result, click **Restart bridge**, then call `get_editor_status` again. An earlier manual UI run observed a new generation and a successful fresh handshake.

In a clean `Main.scene`, use `find_nodes` to find `FixtureParent`. Rename it through `rename_node` and use **Edit → Undo** in Creator without saving. Verify the original name through `get_node_properties` and confirm the scene is clean. The earlier manual UI run repeated this twice and confirmed that the scene file was unchanged.

Run the native and stdio suites with serial authoring. Creator can change the active scene between the bridge check and the write, so keep the fixture free of concurrent GUI edits.
