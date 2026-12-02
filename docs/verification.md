# Cocos Creator verification

The verified environment was Cocos Creator 3.8.8 on Apple Silicon macOS. The reviewed extension build ID was `7067772a86` (prefix), with matching IDs in the Creator main and scene processes. Fresh builds should use the ID produced by that checkout. [Cocos engine node implementation at tag 3.8.8](https://raw.githubusercontent.com/cocos/cocos-engine/3.8.8/cocos/scene-graph/node.ts)

## Build, unit tests, and DSL

Run from the repository root with the sibling repositories from [setup](../README.md#build-and-install) available. For the DSL check, also put `biome-dsl` alongside this repository. If its TypeScript npm workspace has yet to be set up, install and build it with the first command. The generator uses that workspace's Biome CLI. Set `BIOME_DSL_ROOT` to point to a different toolchain checkout.

```sh
(cd ../biome-dsl/implementations/typescript && npm ci && npm run build)
uv sync --project server --locked
(cd cocos-extension && npm ci && npm run build)
uv run --project server pytest server/tests -m 'not live' -q
(cd cocos-extension && npm test)
python3 dsl/generate.py --check
```

Expected results are 19 Python tests, 21 Node tests, and a passing DSL check for generated bindings and tool expectations. These checks can run before Creator opens. The formal acceptance sequence below reruns the Python unit tests after verifying the loaded build.

## Browser engine

Follow the [browser acceptance commands](../tests/engine-runtime/README.md) with the compiled extension and the installed Creator 3.8.8 engine. The run loads the two fixture scenes and verifies reads against real Cocos runtime objects. At depth 3, `Main` returned 4 nodes in 459 UTF-8 bytes without truncation. The in-memory case with 1,000 children returned 1,000 nodes including the root in 70,100 UTF-8 bytes and reported truncation. These byte counts are fixture measurements.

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
COCOS_MCP_PROJECT_PATH="$PROJECT" \
COCOS_MCP_EXPECTED_MAIN_BUILD_ID="$BUILD_ID" \
COCOS_MCP_EXPECTED_SCENE_BUILD_ID="$BUILD_ID" \
  uv run --project server pytest server/tests/live -m live -q
```

Native acceptance passed with all eleven tools exercised through the editor bridge. The one live stdio scenario passed using the CLI entry point in the locked Python environment. The checks cover project and build identity, Asset DB lookup by URL and UUID, node edits, the dirty-scene guard, and persistence across scene reopen.

## Creator UI

With the disposable project open, open **Extension → Biome MCP → Status**. With no client attached, look for **Listening**. Connect a configured MCP client, call `get_editor_status`, and keep the client session open to see **Connected**. Record the generation from the tool result, click **Restart bridge**, then call `get_editor_status` again. The verified run observed a new generation and a successful fresh handshake.

In a clean `Main.scene`, use `find_nodes` to find `FixtureParent`. Rename it through `rename_node` and use **Edit → Undo** in Creator without saving. Verify the original name through `get_node_properties` and confirm the scene is clean. The verified run repeated this twice and confirmed that the scene file was unchanged.

The browser lane covers read handlers on runtime scene objects. Native and stdio acceptance cover editor operations under serial authoring. The UI check covers undo for rename and bridge recovery after a panel restart. Creator can change the active scene between the bridge's check and a write, so concurrent GUI edits are outside the verified workflow.
