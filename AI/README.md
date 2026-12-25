# Cocos contributor guide

This repository is a Cocos Creator extension plus a Python MCP server and CLI. They let an MCP client or a terminal inspect and edit the open scene and project assets in Creator 3.8.8 or a later 3.8 patch (`>=3.8.8 <3.9.0`). The two sides talk over a loopback TCP socket, and Creator owns the live scene and asset database.

Read [architecture.md](architecture.md) before changing the bridge, a write path or the tool catalog.

## Where things live

| To change | Edit |
| --- | --- |
| Tool names, arguments, effects, scene precondition | `dsl/*-tools.biome`, plus the matching `dsl/*-expectations.core-data` |
| Access rules | `dsl/access.logic`, `dsl/access.contract` |
| Presets, security levels, settings and file-extension allow-lists | `dsl/editor-policy.core-data` |
| Which writes can share an atomic batch | `dsl/batch-properties.core-data` |
| What a tool does in Creator | [cocos-extension/src](../cocos-extension/src) |
| Connection, discovery, timeouts, result translation | [server/src/cocos_mcp](../server/src/cocos_mcp) |
| CLI commands and MCP profiles | pinned `biome-mcp` and `biome-game-engine-core-mcp`, not this repository |
| Batch guide served to clients | `server/src/cocos_mcp/batch-guide.md` (tests run its JSON examples against a fake editor and expect exactly two) |
| Versions and dependency pins | `server/pyproject.toml`, `server/uv.lock`, `dsl/biome.project`, `cocos-extension/package.json` |
| User documentation | `README.md`, `docs/` |

## Generated files

Do not edit these. Change the [DSL sources](../dsl) and run `python3 dsl/generate.py`.

`dsl/content-lock.json` records hashes for:

- `server/src/cocos_mcp/tools/_generated_catalog.py`
- `server/src/cocos_mcp/tools/_generated_server.py`
- `cocos-extension/src/generated/tool-specs.ts`
- `cocos-extension/src/generated/batch-properties.ts`
- `cocos-extension/src/generated/editor-policy.ts`
- `cocos-extension/src/generated/access/access.mjs`
- `cocos-extension/src/generated/access/access.d.mts`
- `cocos-extension/src/generated/access/access.inputs.json`
- `docs/tools.md`

Also generated, not hashed and not imported by any code:

- `server/src/cocos_mcp/generated/access_policy.py`
- `server/src/cocos_mcp/tools/catalog_params.py`
- `server/src/cocos_mcp/tools/editor_catalog_params.py`

`dsl/content-lock.json` and `dsl/project.lock` are lock files; do not edit them by hand.

The generator needs two sibling checkouts at the revisions in [dsl/biome.project](../dsl/biome.project): `biome-game-engine-core-mcp` and the private `biome-dsl` toolchain. The [verification guide](../docs/verification.md#build-unit-tests-and-dsl) has the setup; build the toolchain first. `BIOME_DSL_ROOT` points to a toolchain elsewhere and `BIOME_NODE` picks the Node binary. **CI does not check generated drift.** Run `python3 dsl/generate.py --check` yourself.

## Set up

You need Git, [uv](https://docs.astral.sh/uv/), Python 3.11 or newer (uv can fetch it) and Node.js with npm. From the repository root:

```sh
uv sync --project server --locked
(cd cocos-extension && npm ci && npm run build)
export COCOS_MCP_PROJECT_PATH="$(node cocos-extension/scripts/prepare-fixture.cjs "$(mktemp -d)/project")"
server/.venv/bin/cbiome describe set_transform
```

`cbiome` and `cocos-mcp` are the same program. The last command works with Creator closed. For live calls, open the printed project in Creator, open `assets/Main.scene`, and run `server/.venv/bin/cbiome doctor`. It exits 1 until the state is `Up`.

Test writes only in a disposable copy like this one. `prepare-fixture.cjs` also takes `--3d` or `--wide-tree` before the directory.

## Tests and gates

These run without Creator.

| Check | Command | CI workflow |
| --- | --- | --- |
| Python | `uv run --project server --locked pytest server/tests -m 'not live' -q` | `verify.yml` |
| Extension (builds first) | `(cd cocos-extension && npm ci && npm test)` | `verify.yml` |
| Compact catalog token budget | see below | `verify.yml` |
| Documentation site | see [Build the public docs](#build-the-public-docs) | `pages.yml`, only for documentation paths |
| Generated drift | `python3 dsl/generate.py --check` | none |

The token budget needs a `biome-mcp` checkout next to this repository, at the revision in `server/uv.lock`:

```sh
uv run --project server --locked --with tiktoken==0.14.0 \
  python ../biome-mcp/tests/live_engine_efficiency.py cocos --catalog-only
```

These need Creator 3.8.8 and are not in CI. Run the ones that cover your change.

| Lane | Covers | Instructions |
| --- | --- | --- |
| Browser engine | compiled scene read handler on real Cocos objects | [engine-runtime](../tests/engine-runtime/README.md) |
| Native and MCP stdio | editor IPC, undo, save and reopen, all non-3D tools | [native acceptance](../docs/verification.md#native-creator-and-mcp-stdio) |
| 3D | the 3D tools over MCP stdio | [3D fixture](../docs/verification.md#native-3d-fixture) |

Offline tests use a fake TCP editor (`server/tests`) or a fake `Editor` object (`cocos-extension/test`). They do not prove Creator behaviour.

## Build the public docs

Keep the virtual environment outside the repository. CI uses Python 3.12.

```sh
DOCS_VENV="${TMPDIR:-/tmp}/cocos-docs-venv"
python3 -m venv "$DOCS_VENV"
. "$DOCS_VENV/bin/activate"
python -m pip install -r requirements-docs.txt
bash .github/scripts/build-pages.sh /tmp/biome-engine-docs
```

The build publishes `README.md` as Get started, this page as the developer guide, `tests/engine-runtime/README.md` as Browser acceptance, every Markdown page under `docs/` and the SVGs under `docs/assets/`. It also writes redirects under `html/`, then checks links and anchors. `architecture.md` is not published.

Rules for published pages (`.github/scripts/build_docs.py`):

- Link local files with inline Markdown only. HTML tags, reference-style links and root-relative paths are not rewritten or fail.
- The builder rewrites link syntax inside code samples too. A sample that looks like a Markdown link can fail the build.
- Markdown inside a `<details>` block shows as raw text on the site.
- Keep the `Quickstart` heading in `README.md`; pages under `docs/` link to it.

## Known limits

- Verified with Creator 3.8.8 on Apple Silicon macOS. Live editor use on Windows and Linux is unverified (CI runs only offline checks, on Linux); `_pid_is_live` in `server/src/cocos_mcp/discovery.py` relies on POSIX `os.kill(pid, 0)`.
- The loopback port has no login. Any local process can connect.
- `delete_asset`, `remove_component` and `remove_track` are off by default. `delete_node` is on. A connected client can change these settings, so they prevent accidents and are not a security boundary.
- One editor operation runs at a time. Manual edits in Creator during a write can race with it.
- **Restart bridge** does not release a stuck operation. Calls keep returning `editor_busy` until the Creator call settles; if it never does, restart Creator.
- Asset and settings writes make no undo record. Do not assume every scene write can be undone.
- `set_material_property`, `set_animation_property` and the timeline writes do not re-read the value from Creator.
- `verify_after_change` passes only on a saved scene, after the extension has observed a script compile.
- `set_component_property` cannot assign asset or node references.

## Index

- [Architecture](architecture.md): processes, request path, invariants, failures, adding a tool.
- [Verification guide](../docs/verification.md): core contract coverage and live acceptance.
- [Creator workflows](../docs/creator-workflows.md): CLI, profiles, paging, recovery.
- [Tool catalog](../docs/tools.md): generated list of every tool.
- [Changelog](../CHANGELOG.md)
