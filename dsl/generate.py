"""Generate or check the Cocos bindings using the pinned compiler project."""

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path
from pprint import pformat

DSL = Path(__file__).resolve().parent
ROOT = DSL.parent
SOURCE = DSL / "cocos-tools.biome"
EXPECTATIONS = DSL / "cocos-tool-expectations.core-data"
PYTHON = ROOT / "server/src/cocos_mcp/tools"
TYPESCRIPT = ROOT / "cocos-extension/src/generated"
sys.path.insert(0, str(ROOT.parent / "biome-game-engine-core-mcp/dsl"))
from product_codegen import content_lock, emit, read_tool_catalog, run_project

NO_DEFAULT = object()
HEADER = "Generated from dsl/cocos-tools.biome. Do not edit."
TS_TYPES = {"str": "string", "int": "int"}
PY_TYPES = {"str": "StrictStr", "int": "StrictInt"}


def project_specs(tools: list[dict]) -> dict:
    specs = {}
    for tool in tools:
        name = tool["name"]
        if not tool["forward"] or tool["cmd"] not in (None, name) or tool["level"] != "ALWAYS":
            raise ValueError(f"{name} must forward under its public name and be always available")
        args = {}
        for arg in tool["args"]:
            if arg["internal_name"] is not None:
                raise ValueError(f"{name} must preserve argument names")
            spec = {"type": TS_TYPES[arg["type"]], "required": arg["required"]}
            if not arg["required"]:
                spec["default"] = arg["default"]
            args[arg["name"]] = spec
        specs[name] = {"effect": tool["effect"], "args": args}
    return specs


def verify_expectations(specs: dict) -> None:
    toolchain = Path(os.environ.get("BIOME_DSL_ROOT", ROOT.parent / "biome-dsl"))
    cli = toolchain / "implementations/typescript/packages/biome/src/bin.mjs"
    records = json.loads(subprocess.check_output([
        os.environ.get("BIOME_NODE", "node"), str(cli.resolve()),
        "read", str(EXPECTATIONS), "--format", "json",
    ]))
    expected = {}
    for record in records:
        case = record["value"]
        name = case["id"]
        if record["tag"] != "TOOL" or name in expected:
            raise ValueError(f"Invalid or duplicate TOOL expectation: {name}")
        expected[name] = case
    for name in sorted(specs.keys() | expected.keys()):
        actual = specs.get(name)
        example = None if actual is None else {
            "id": name, "effect": actual["effect"],
            "args": [
                {"name": arg, **{key: value for key, value in spec.items() if key != "required"}}
                for arg, spec in actual["args"].items()
            ],
        }
        if example != expected.get(name):
            raise ValueError(f"Catalog expectation for {name}: expected {expected.get(name)!r}, got {example!r}")


def generate_server(tools: list[dict]) -> str:
    lines = [
        f"# {HEADER}", "from typing import Annotated", "",
        "from mcp.types import CallToolResult, ToolAnnotations",
        "from pydantic import Field, StrictInt, StrictStr", "",
        "from .runtime import call_editor", "", "",
        "def register_all(mcp, bridge) -> None:",
    ]
    for tool in tools:
        name = tool["name"]
        effect = tool["effect"]
        args = []
        for arg in tool["args"]:
            annotation = f'Annotated[{PY_TYPES[arg["type"]]}, Field(description={arg["description"]!r})]'
            default = "" if arg["required"] else f' = {arg["default"]!r}'
            args.append(f'{arg["name"]}: {annotation}{default}')
        values = ", ".join(f'{arg["name"]!r}: {arg["name"]}' for arg in tool["args"])
        lines.extend([
            "    @mcp.tool(",
            f'        description={tool["summary"]!r},',
            "        annotations=ToolAnnotations(",
            f'            readOnlyHint={effect == "RO"},',
            f'            destructiveHint={effect in {"RW", "DEL"}},',
            f'            idempotentHint={effect == "RW_IDEM"},',
            "            openWorldHint=False,",
            "        ),",
            "    )",
            f"    async def {name}({', '.join(args)}) -> CallToolResult:",
            f"        return await call_editor(bridge, {name!r}, {{{values}}})",
            "",
        ])
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", nargs="?", choices=("check",))
    parser.add_argument("--check", action="store_true")
    parser.add_argument("--native", action="store_true", help=argparse.SUPPRESS)
    options = parser.parse_args()
    check = options.check or options.mode == "check"
    if not options.native:
        return run_project(
            DSL, check=check, source=SOURCE, default_source=SOURCE,
            router=TYPESCRIPT, default_router=TYPESCRIPT, native_args=[],
        )
    tools = read_tool_catalog(SOURCE, NO_DEFAULT)
    specs = project_specs(tools)
    verify_expectations(specs)
    outputs = {
        PYTHON / "_generated_catalog.py": f"# {HEADER}\n\nTOOL_SPECS = {pformat(specs, sort_dicts=False)}\n",
        PYTHON / "_generated_server.py": generate_server(tools),
        TYPESCRIPT / "tool-specs.ts": (
            f"// {HEADER}\n\nexport const TOOL_SPECS = {json.dumps(specs, indent=2)} as const;\n"
            "export type ToolName = keyof typeof TOOL_SPECS;\n"
        ),
    }
    if not emit(outputs, check=check):
        return 1
    sources = [DSL / "biome.project", DSL / "project.lock", SOURCE, EXPECTATIONS, Path(__file__).resolve()]
    lock = content_lock(ROOT, sources, list(outputs))
    return int(not emit({DSL / "content-lock.json": lock}, check=check))


if __name__ == "__main__":
    sys.exit(main())
