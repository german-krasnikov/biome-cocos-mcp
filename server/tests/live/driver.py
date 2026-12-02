"""Drive the shared Creator fixture scenarios through an MCP SDK session."""
import asyncio
import json
import re
from pathlib import Path

from cocos_mcp.tools._generated_catalog import TOOL_DOMAINS


async def exercise_catalog(session):
    script = Path(__file__).resolve().parents[3] / "tests/live-domains.cjs"
    process = await asyncio.create_subprocess_exec(
        "node", str(script), stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        limit=10_000_000,
    )
    seen = set()
    try:
        async with asyncio.timeout(420):
            while line := await process.stdout.readline():
                request = json.loads(line)
                if "successful_tools" in request:
                    seen = set(request["successful_tools"])
                    break
                result = await session.call_tool(request["cmd"], request["args"])
                if result.is_error:
                    message = " ".join(getattr(item, "text", "") for item in result.content)
                    match = re.search(r": ([a-z_]+): ", message)
                    reply = {"error": message, "code": match[1] if match else "tool_error"}
                else:
                    data = result.structured_content
                    images = [item for item in result.content if item.type == "image"]
                    if images:
                        assert len(images) == 1 and images[0].mime_type == "image/png"
                        data = {**data, "data": images[0].data}
                    reply = {"result": data}
                process.stdin.write((json.dumps(reply) + "\n").encode())
                await process.stdin.drain()
            assert await process.wait() == 0
            expected = {name for name, domain in TOOL_DOMAINS.items() if domain != "world"}
            assert seen == expected, {"missing": sorted(expected - seen), "unexpected": sorted(seen - expected)}
            print(f"Verified {len(seen)} public tools via MCP stdio")
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()
