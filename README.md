# Biome Cocos MCP

**Let an AI agent edit your open Cocos Creator scene. Check what really changed.**

Cocos Creator MCP server, editor extension and CLI for scenes and assets · Creator 3.8.8, tested on Apple Silicon macOS · Claude Code, other stdio MCP clients or a terminal · runs on your machine · free, MIT

[!["Right spot. Wrong angle. Now it fits." An amber gate with a CHECKPOINT sign stands flush on a ramp. Below it, the request "Rotate it 30 degrees around Z." and the values read from Creator: position 120, 40, 0 and rotation z 30.](docs/assets/film.svg)](docs/cli-examples.md#recorded-workflow)

Illustration of three requests from a recorded Claude Code run that used the CLI. The real node is empty; the gate and its surroundings are drawn. [See every request, command and reply](docs/cli-examples.md#recorded-workflow).

[Quickstart](#quickstart) · [Docs](https://german-krasnikov.github.io/biome-cocos-mcp/) · [Play Cocos browser games](https://german-krasnikov.github.io/biome-html/cocos/) · [Changelog](CHANGELOG.md)

## Quickstart

You need Cocos Creator 3.8.8, Git, [uv](https://docs.astral.sh/uv/getting-started/installation/) and Node.js with npm. uv fetches Python 3.11 or later if you have none. There is no packaged release yet, so you build from source. The commands are for zsh or bash; Windows and Linux are untested with Creator.

**1. Get the tool.** Creator can stay closed for this step.

```sh
git clone https://github.com/german-krasnikov/biome-cocos-mcp.git
cd biome-cocos-mcp
uv sync --project server --locked --no-dev
server/.venv/bin/cbiome describe set_transform
```

The last line prints the tool behind the move and the turn in the film. `RW_IDEM` marks an edit that gives the same result when you repeat it:

```text
set_transform(node_uuid:string, transform:dict) [RW_IDEM]
Update the specified local transform fields in one Creator undo recording.
```

**2. Open the sample scene.** Build the extension and make a throwaway project:

```sh
(cd cocos-extension && npm ci && npm run build)
export COCOS_MCP_PROJECT_PATH="$(node cocos-extension/scripts/prepare-fixture.cjs \
  "$(mktemp -d)/project")"
echo "$COCOS_MCP_PROJECT_PATH"
```

Add the printed folder in the Creator Dashboard. If the macOS file dialog hides it, press **Cmd+Shift+G** and paste the path. Open `assets/Main.scene`. In **Extension → Biome MCP → Status**, wait for **Scene ready**. If the menu is missing, enable `biome-mcp` in **Extension → Extension Manager**.

**3. Add a checkpoint.** In the same terminal:

```sh
server/.venv/bin/cbiome call create_node --json \
  '{"name":"Checkpoint","parent_uuid":"5db177e5-2cb1-5690-8010-fd1f6cfc962d"}'
```

Look in the **Hierarchy** panel: `Checkpoint` appears under `FixtureParent`. The node is empty, so there is no artwork to see in the viewport. Creator returns its ID, which will differ on your machine:

```text
{"uuid":"d6ar7efbNCwK6qpXw24k3l","name":"Checkpoint"}
```

The parent ID belongs to the sample scene, so the line works as pasted. Keep the node for the next section, or close the scene without saving to discard it.

**If it says `No live Cocos Creator discovery record`**, Creator is not running this project or the extension is off. Run `server/.venv/bin/cbiome doctor` and look for `"state": "Up"` and `"scene_ready": true`.

## Connect your AI client

**Claude Code.** Run this in the same folder and terminal:

```sh
claude mcp add --env COCOS_MCP_PROJECT_PATH="$COCOS_MCP_PROJECT_PATH" \
  --transport stdio cocos -- "$PWD/server/.venv/bin/cbiome" serve
```

Start `claude` in this folder, because the entry is stored for this folder only. With the sample scene open, ask:

> Move Checkpoint to (120, 40, 0), rotate it 30 degrees around Z, then read it back.

The answer should report position 120, 40, 0 and rotation z 30, as in the film.

`claude mcp list` shows `✔ Connected` when the client reaches the server. It does not prove that Creator is open; the `doctor` command above checks that. The bridge has no login, so read [what that means](#what-it-changes-and-what-you-can-undo) before you use it on real work.

**Other clients.** If yours reads `mcpServers` JSON, set both absolute paths:

```json
{
  "mcpServers": {
    "cocos": {
      "command": "/absolute/path/to/biome-cocos-mcp/server/.venv/bin/cbiome",
      "args": ["serve"],
      "env": { "COCOS_MCP_PROJECT_PATH": "/absolute/path/to/your-cocos-project" }
    }
  }
}
```

## What you can ask for

The names below match the sample scene. In [your own project](#use-your-own-project), use your own.

- **Find things.** "Which nodes are called Twin, and where are they in the tree?"
- **Place a prefab.** "Put the BiomeFixture prefab under FixtureParent." It adds a camera node.
- **Build in 3D.** "Add a red box under FixtureParent, 2 units wide." The color is saved as a new material in the project.
- **Check a layout.** "Disable Checkpoint, then check that it is inactive and still at (120, 40, 0)." Each check returns the actual value, the expected one and whether it passed.
- **Find what is broken.** "Check this scene for missing scripts and broken asset references." Save first: unsaved changes make the check incomplete.

The [tool catalog](docs/tools.md) lists every operation, including animation, particles and screenshots.

## Read the scene back, not an echo of your request

An AI can repeat your numbers without checking them. These values come from the [recorded run](docs/cli-examples.md#recorded-workflow):

```text
Request         Move it to (120, 40, 0).
Local position  120, 40, 0
World position  122, 43, 4
```

Nobody typed `122, 43, 4`. The parent node sits at (2, 3, 4), so Creator reports a different world position. An echo of the request could not contain it.

If Creator holds a different value after `set_node_property` or a transform edit, the call fails and the extension puts the old value back. If it cannot confirm that either, it reports an unknown outcome.

## How it works

[![You ask for a 30 degree turn. Biome sets it in the open Cocos Creator scene, reads the value back, compares both and answers with rotation z 30.](docs/assets/how-it-works.svg)](docs/creator-workflows.md)

1. You ask in your AI client, or type a `cbiome` command.
2. A local Python server passes the request over `127.0.0.1` to the extension inside Creator.
3. The extension changes the open scene through Creator's own scene messages.
4. For node properties and transforms, it reads the values again and compares them with the request.
5. The answer carries the value Creator kept, here `rotation z 30`. The gate and the ramp are drawn.

AI clients start with four MCP tools (search, help, read and edit) that reach the full catalog. The tool list then takes [under 600 tokens instead of about 15,000](docs/verification.md#compact-output-audit). To list every tool on its own, add `"--profile", "full"` after `"serve"`.

## Use your own project

This copies the extension you built in step 2. Close your project in Creator first. Check the path, because `mkdir` creates a mistyped folder without a warning. From the repository root:

```sh
export COCOS_MCP_PROJECT_PATH="/absolute/path/to/your-cocos-project"
mkdir -p "$COCOS_MCP_PROJECT_PATH/extensions/biome-mcp"
cp -R cocos-extension/package.json cocos-extension/dist cocos-extension/static \
  "$COCOS_MCP_PROJECT_PATH/extensions/biome-mcp/"
```

Reopen the project and wait for **Scene ready** again. If Claude Code still points to the sample, run `claude mcp remove cocos` and repeat the `claude mcp add` command. After an update, rebuild, copy the files again and reload the extension in the [Extension Manager](https://docs.cocos.com/creator/3.8/manual/en/editor/extension/extension-manager.html).

## What it changes and what you can undo

- **Saving.** Scene edits stay unsaved until you save in Creator or ask for `save_scene`. Material, clip and file edits write to the project at once.
- **Undo.** Creator's undo is tested for transforms, renames and rename-and-disable batches. Do not count on it for asset edits; keep the project in version control.
- **Deleting.** `delete_asset`, `remove_component` and `remove_track` are off by default. `delete_node` is on.
- **Access.** The bridge listens on `127.0.0.1` without a login, so any local program can connect. The `Strict` access level refuses edits, but a connected client can switch it off. It prevents accidents; it is not a lock.
- **During a write.** Pause your own edits. If the reply is lost, you get an unknown outcome and no automatic retry, so read the scene before you repeat it.
- **Not included.** It does not write TypeScript, build the game or edit a scene while Creator is closed.
- **Data.** Your AI client may send prompts and scene data to its provider.

## When another tool fits better

Choose Biome if you work in Creator 3.8.8, from an AI client or a terminal, and want node edits read back and compared. For Creator 3.8.0 to 3.8.7, or an install without a build step, look at [Funplay](https://github.com/FunplayAI/funplay-cocos-mcp) (MIT) or [vberAI Cocos MCP](https://github.com/DaxianLee/cocos-mcp-server) (its license forbids commercial use of the code). For COCOS 4, use the official [cocos-cli](https://github.com/cocos/cocos-cli). Checked 2026-12-25.

## Documentation

| Goal | Guide |
|---|---|
| See recorded commands and replies | [CLI examples](docs/cli-examples.md) |
| Page large scenes, batch edits, know the limits | [Creator workflows](docs/creator-workflows.md) |
| Look up a tool and its arguments | [Tool catalog](docs/tools.md) |
| See what was tested, and how | [Verification](docs/verification.md) |
| Change the code | [Developer guide](AI/README.md) |

## Contributing

Start with the [developer guide](AI/README.md). 28 Python and 53 Node tests run without Creator; the [verification guide](docs/verification.md) has the commands. Regenerating the tool definitions needs a private toolchain, so open an issue for those changes.

## More from Biome

| Repository | What it does |
|---|---|
| [biome-html](https://github.com/german-krasnikov/biome-html) | Play the browser games built with these engines |
| [unity-biome-mcp](https://github.com/german-krasnikov/unity-biome-mcp) | Edit and playtest an open Unity project from an AI client, a terminal or a chat in the editor |
| [biome-godot-mcp](https://github.com/german-krasnikov/biome-godot-mcp) | Read and edit an open Godot .NET scene from an AI client or a terminal |

## License

[MIT](LICENSE)
