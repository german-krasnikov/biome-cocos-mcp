# Cocos Creator CLI examples

Follow the [README setup](../README.md#quickstart), open `assets/Main.scene` from the disposable fixture, and export `COCOS_MCP_PROJECT_PATH`. The output below came from Cocos Creator 3.8.8. The UUIDs are for this fixture. Use the UUIDs returned by your own project when running an instance-specific command.

## Claude Code via Bash

![Claude Code-style workflow replay](assets/cli-claude-code.svg)

Illustrated Claude Code workflow based on verified CLI results. Prompts are paraphrased.

## Claude Desktop-style replay

![Illustrative Claude Desktop-style replay](assets/cli-claude.svg)

Illustrated Claude Desktop-style conversation showing the same CLI-verified workflow. This is not a recording of an MCP session.

## System-shell walkthrough

![Verified system-shell walkthrough](assets/cli-terminal.svg)

A system-shell walkthrough. The installed CLI has no built-in interactive prompt.

## Captured Claude Code Bash calls

These five calls came from one Claude Code 2.1.337 print-mode session with
Bash enabled and no MCP servers. The transcript shows the actual commands and
tool results, not a simulated assistant response.

<details>
<summary>Prepare a disposable capture workspace</summary>

Follow the quickstart and open only the disposable fixture described above.
For these captures the installed CLI was linked into an otherwise empty
directory. From the repository root:

```sh
DEMO_DIR="$(mktemp -d)"
ln -s "$PWD/server/.venv/bin/cocos-mcp" "$DEMO_DIR/cocos-mcp"
cd "$DEMO_DIR"
```

Keep `COCOS_MCP_PROJECT_PATH` set to the disposable copy of the bundled project with `Main.scene` open. The rename is not saved. Close the scene without saving after the demo. Fixture UUIDs are not portable to other projects.

</details>

<details>
<summary>1. Read the native scene hierarchy</summary>

```sh
./cocos-mcp tree --depth 2 --limit 20 --no-ids
```

```text
Main
  FixtureParent
    Twin
  Twin
```

</details>

<details>
<summary>2. Find both nodes with the same Twin name</summary>

```sh
./cocos-mcp call find_nodes '{"pattern":"Twin"}'
```

```text
nodes: uuid	name	path
b26e2535-56bb-536e-bc7c-7030c368f404	Twin	FixtureParent/Twin
5d5c6e5f-b41e-50bd-b66b-b4d6db51918e	Twin	Twin
truncated: false
```

</details>

<details>
<summary>3. Rename the fixture parent in the disposable scene</summary>

```sh
./cocos-mcp call rename_node '{"node_uuid":"5db177e5-2cb1-5690-8010-fd1f6cfc962d","name":"DemoAnchor"}'
```

```text
uuid: 5db177e5-2cb1-5690-8010-fd1f6cfc962d
name: DemoAnchor
```

</details>

<details>
<summary>4. Verify the new DemoAnchor path</summary>

```sh
./cocos-mcp call find_nodes '{"pattern":"DemoAnchor"}'
```

```text
nodes: uuid	name	path
5db177e5-2cb1-5690-8010-fd1f6cfc962d	DemoAnchor	DemoAnchor
truncated: false
```

</details>

<details>
<summary>5. Verify the asset type for Main.scene</summary>

```sh
./cocos-mcp call get_asset_info '{"asset_url":"db://assets/Main.scene"}' --fields name,type,url
```

```text
name: Main.scene
type: cc.SceneAsset
url: db://assets/Main.scene
```

</details>

<details>
<summary>1. Read the scene hierarchy</summary>

```sh
server/.venv/bin/cocos-mcp tree --depth 2 --limit 20 --no-ids
```

```text
Main
  FixtureParent
    Twin
  Twin
```

</details>


<details>
<summary>2. Distinguish two nodes named Twin</summary>

```sh
server/.venv/bin/cocos-mcp call find_nodes '{"pattern":"Twin"}'
```

```text
nodes: uuid	name	path
b26e2535-56bb-536e-bc7c-7030c368f404	Twin	FixtureParent/Twin
5d5c6e5f-b41e-50bd-b66b-b4d6db51918e	Twin	Twin
truncated: false
```

</details>


<details>
<summary>3. Read the parent node position</summary>

```sh
server/.venv/bin/cocos-mcp call get_node_properties   '{"node_uuid":"5db177e5-2cb1-5690-8010-fd1f6cfc962d"}' --fields name,position
```

```text
name: FixtureParent
position: x: 2
y: 3
z: 4
```

</details>


<details>
<summary>4. List the scene assets</summary>

```sh
server/.venv/bin/cocos-mcp call list_assets '{"pattern":"*.scene"}'
```

```text
assets: uuid	url	type	name
9c52a956-a3ee-5c66-9219-550e95968a22	db://assets/Main.scene	cc.SceneAsset	Main.scene
4fa0c820-429c-5f5a-b680-4466e1d93c7f	db://assets/Other.scene	cc.SceneAsset	Other.scene
truncated: false
```

</details>


<details>
<summary>5. Check the asset type before using a scene URL</summary>

```sh
server/.venv/bin/cocos-mcp call get_asset_info   '{"asset_url":"db://assets/Main.scene"}' --fields name,type,url
```

```text
name: Main.scene
type: cc.SceneAsset
url: db://assets/Main.scene
```

</details>

## Captured MCP responses

The CLI can add presentation labels or format a result differently. These are
the actual text responses behind the illustrative chat replay.

<details>
<summary>Read the scene hierarchy</summary>

```text
Main
  FixtureParent
    Twin
  Twin
```

</details>

<details>
<summary>Distinguish two nodes named Twin</summary>

```text
nodes: uuid	name	path
b26e2535-56bb-536e-bc7c-7030c368f404	Twin	FixtureParent/Twin
5d5c6e5f-b41e-50bd-b66b-b4d6db51918e	Twin	Twin
truncated: false
```

</details>

<details>
<summary>Read the parent node position</summary>

```text
name: FixtureParent
position: x: 2
y: 3
z: 4
```

</details>

<details>
<summary>List the scene assets</summary>

```text
assets: uuid	url	type	name
9c52a956-a3ee-5c66-9219-550e95968a22	db://assets/Main.scene	cc.SceneAsset	Main.scene
4fa0c820-429c-5f5a-b680-4466e1d93c7f	db://assets/Other.scene	cc.SceneAsset	Other.scene
truncated: false
```

</details>

<details>
<summary>Check the asset type before using a scene URL</summary>

```text
name: Main.scene
type: cc.SceneAsset
url: db://assets/Main.scene
```

</details>
