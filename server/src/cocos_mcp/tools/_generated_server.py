# Generated from dsl/cocos-tools.biome. Do not edit.
from typing import Annotated

from mcp.types import CallToolResult, ToolAnnotations
from pydantic import Field, StrictInt, StrictStr

from .runtime import call_editor


def register_all(mcp, bridge) -> None:
    @mcp.tool(
        description='Check the connection and active Creator build.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_editor_status() -> CallToolResult:
        return await call_editor(bridge, 'get_editor_status', {})

    @mcp.tool(
        description='Inspect the active scene hierarchy.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_scene_tree(depth: Annotated[StrictInt, Field(description='Maximum depth from the root (0 returns only the root)')] = 3) -> CallToolResult:
        return await call_editor(bridge, 'get_scene_tree', {'depth': depth})

    @mcp.tool(
        description='Find nodes by a glob matching their names.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def find_nodes(pattern: Annotated[StrictStr, Field(description='Name glob')]) -> CallToolResult:
        return await call_editor(bridge, 'find_nodes', {'pattern': pattern})

    @mcp.tool(
        description='Inspect local transforms and components of a node.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_node_properties(node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'get_node_properties', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Browse assets below a project Asset DB folder.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_assets(path: Annotated[StrictStr, Field(description='Asset DB folder URL')] = 'db://assets', pattern: Annotated[StrictStr, Field(description='Optional glob filter')] = '') -> CallToolResult:
        return await call_editor(bridge, 'list_assets', {'path': path, 'pattern': pattern})

    @mcp.tool(
        description='Inspect a specific asset by URL or UUID.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_asset_info(asset_url: Annotated[StrictStr, Field(description='Asset DB URL or UUID')]) -> CallToolResult:
        return await call_editor(bridge, 'get_asset_info', {'asset_url': asset_url})

    @mcp.tool(
        description='Open a scene when the active scene has no unsaved changes.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def open_scene(asset_url: Annotated[StrictStr, Field(description='Scene Asset DB URL or UUID')]) -> CallToolResult:
        return await call_editor(bridge, 'open_scene', {'asset_url': asset_url})

    @mcp.tool(
        description='Persist the active scene through Creator.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def save_scene() -> CallToolResult:
        return await call_editor(bridge, 'save_scene', {})

    @mcp.tool(
        description='Add an empty node to the active scene.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def create_node(name: Annotated[StrictStr, Field(description='New node name')], parent_uuid: Annotated[StrictStr, Field(description='Parent UUID, or empty for the scene root')] = '') -> CallToolResult:
        return await call_editor(bridge, 'create_node', {'name': name, 'parent_uuid': parent_uuid})

    @mcp.tool(
        description='Change a node name in the active scene.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def rename_node(node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')], name: Annotated[StrictStr, Field(description='New node name')]) -> CallToolResult:
        return await call_editor(bridge, 'rename_node', {'node_uuid': node_uuid, 'name': name})

    @mcp.tool(
        description='Remove a node from the active scene.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def delete_node(node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'delete_node', {'node_uuid': node_uuid})
