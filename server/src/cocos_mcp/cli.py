"""Run the cocos MCP server or call a tool from the command line."""

from biome_mcp.cli.engine import engine_cli

from .bridge import CocosBridge
from .server import create_server
from .skills import BATCH_SKILL
from .tools._generated_catalog import TOOL_SPECS


def main() -> int:
    return engine_cli(create_server, CocosBridge, TOOL_SPECS, batch_skill=BATCH_SKILL)
