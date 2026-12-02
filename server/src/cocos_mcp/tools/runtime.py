"""Translate editor protocol outcomes to MCP tool results."""

import json

from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import CallToolResult, TextContent

from ..bridge import CocosBridge, EditorCommandError


async def call_editor(bridge: CocosBridge, cmd: str, args: dict) -> CallToolResult:
    try:
        if cmd == "get_editor_status":
            result = await bridge.probe_status()
        else:
            result = await bridge.send(cmd, args)
    except (ConnectionError, EditorCommandError, ValueError) as exc:
        raise ToolError(str(exc)) from exc
    return CallToolResult(
        content=[TextContent(type="text", text=json.dumps(result, ensure_ascii=False, separators=(",", ":")))],
        structured_content=result,
    )
