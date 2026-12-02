# Generated from the Biome TOOL catalogs. Do not edit.
from typing import Annotated

from mcp.types import CallToolResult, ToolAnnotations
from pydantic import Field, JsonValue, StrictBool, StrictFloat, StrictInt, StrictStr

from .runtime import call_editor


def register_cocos(mcp, bridge) -> None:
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
    async def get_scene_tree(*, depth: Annotated[StrictInt, Field(description='Maximum depth from the root (0 returns only the root)')] = 3, format: Annotated[StrictStr, Field(description='json, text, or summary')] = 'json', root_id: Annotated[StrictStr, Field(description='Subtree root UUID; empty selects the scene')] = '', max_nodes: Annotated[StrictInt, Field(description='Maximum number of rows (1-1000)')] = 1000, include_ids: Annotated[StrictBool, Field(description='Include UUIDs in compact text')] = False) -> CallToolResult:
        return await call_editor(bridge, 'get_scene_tree', {'depth': depth, 'format': format, 'root_id': root_id, 'max_nodes': max_nodes, 'include_ids': include_ids})

    @mcp.tool(
        description='Find nodes by a glob matching their names.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def find_nodes(*, pattern: Annotated[StrictStr, Field(description='Name glob')]) -> CallToolResult:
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
    async def get_node_properties(*, node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')]) -> CallToolResult:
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
    async def list_assets(*, path: Annotated[StrictStr, Field(description='Asset DB folder URL')] = 'db://assets', pattern: Annotated[StrictStr, Field(description='Optional glob filter')] = '') -> CallToolResult:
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
    async def get_asset_info(*, asset_url: Annotated[StrictStr, Field(description='Asset DB URL or UUID')]) -> CallToolResult:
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
    async def open_scene(*, asset_url: Annotated[StrictStr, Field(description='Scene Asset DB URL or UUID')]) -> CallToolResult:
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
    async def create_node(*, name: Annotated[StrictStr, Field(description='New node name')], parent_uuid: Annotated[StrictStr, Field(description='Parent UUID, or empty for the scene root')] = '') -> CallToolResult:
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
    async def rename_node(*, node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')], name: Annotated[StrictStr, Field(description='New node name')]) -> CallToolResult:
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
    async def delete_node(*, node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'delete_node', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Run a validated batch of scene reads or atomic supported property edits.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def execute_batch(*, commands: Annotated[list[JsonValue], Field(description='Up to 64 objects with cmd and args; inspect get_capabilities for supported batch writes')]) -> CallToolResult:
        return await call_editor(bridge, 'execute_batch', {'commands': commands})

    @mcp.tool(
        description='List Cocos tools, native contract mappings and batch support by category.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_capabilities() -> CallToolResult:
        return await call_editor(bridge, 'get_capabilities', {})

    @mcp.tool(
        description='Inspect the exact arguments, defaults, category and effect of a Cocos tool.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def describe_tool(*, tool_name: Annotated[StrictStr, Field(description='Public tool name')]) -> CallToolResult:
        return await call_editor(bridge, 'describe_tool', {'tool_name': tool_name})


def register_editor(mcp, bridge) -> None:
    @mcp.tool(
        description='Undo one edit in the active Creator scene.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def undo() -> CallToolResult:
        return await call_editor(bridge, 'undo', {})

    @mcp.tool(
        description='Redo one edit in the active Creator scene.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def redo() -> CallToolResult:
        return await call_editor(bridge, 'redo', {})

    @mcp.tool(
        description='Return UUIDs currently selected in the Creator hierarchy.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_selection() -> CallToolResult:
        return await call_editor(bridge, 'get_selection', {})

    @mcp.tool(
        description='Select a scene node by UUID or exact hierarchy path.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def select_node(*, path: Annotated[StrictStr, Field(description='Node UUID or scene-relative path such as Parent/Child')]) -> CallToolResult:
        return await call_editor(bridge, 'select_node', {'path': path})

    @mcp.tool(
        description='Clear node selection in Creator.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def clear_selection() -> CallToolResult:
        return await call_editor(bridge, 'clear_selection', {})

    @mcp.tool(
        description='Frame a scene node in the Creator viewport.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def focus_node(*, node_uuid: Annotated[StrictStr, Field(description='UUID of a node in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'focus_node', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Inspect the registered class name, ancestry and serialized properties.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def describe_class(*, class_name: Annotated[StrictStr, Field(description='Exact registered Cocos class name')]) -> CallToolResult:
        return await call_editor(bridge, 'describe_class', {'class_name': class_name})

    @mcp.tool(
        description='List registered Cocos classes by base class.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_editor_classes(*, base_class: Annotated[StrictStr, Field(description='Registered Cocos base class')] = 'cc.Component', pattern: Annotated[StrictStr, Field(description='Optional substring in the class name')] = '') -> CallToolResult:
        return await call_editor(bridge, 'list_editor_classes', {'base_class': base_class, 'pattern': pattern})

    @mcp.tool(
        description='List supported Creator project settings and their types.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_project_settings() -> CallToolResult:
        return await call_editor(bridge, 'list_project_settings', {})

    @mcp.tool(
        description='Read a Creator project setting.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_project_setting(*, key: Annotated[StrictStr, Field(description='Name returned by list_project_settings')]) -> CallToolResult:
        return await call_editor(bridge, 'get_project_setting', {'key': key})

    @mcp.tool(
        description='Change a Creator project setting.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_project_setting(*, key: Annotated[StrictStr, Field(description='Name returned by list_project_settings')], value: Annotated[JsonValue, Field(description='Value of the listed setting type')]) -> CallToolResult:
        return await call_editor(bridge, 'set_project_setting', {'key': key, 'value': value})

    @mcp.tool(
        description='Read a bounded UTF-8 text file under project assets.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def read_file(*, path: Annotated[StrictStr, Field(description='Project asset path, relative to assets or a db://assets URL')]) -> CallToolResult:
        return await call_editor(bridge, 'read_file', {'path': path})

    @mcp.tool(
        description='Create or update a UTF-8 data file with Creator Asset Database.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def write_file(*, path: Annotated[StrictStr, Field(description='Project asset path, relative to assets or a db://assets URL')], content: Annotated[StrictStr, Field(description='UTF-8 data in a .json, .txt, .csv or .tsv file')]) -> CallToolResult:
        return await call_editor(bridge, 'write_file', {'path': path, 'content': content})

    @mcp.tool(
        description='List direct children of an assets directory.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_dir(*, path: Annotated[StrictStr, Field(description='Project assets directory')] = 'db://assets') -> CallToolResult:
        return await call_editor(bridge, 'list_dir', {'path': path})

    @mcp.tool(
        description='Find project asset files by a filename glob.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def search_files(*, pattern: Annotated[StrictStr, Field(description='Filename glob supporting * and ?')], in_path: Annotated[StrictStr, Field(description='Project asset directory')] = 'db://assets') -> CallToolResult:
        return await call_editor(bridge, 'search_files', {'pattern': pattern, 'in_path': in_path})

    @mcp.tool(
        description='Create a directory in Creator Asset Database.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def create_asset_folder(*, path: Annotated[StrictStr, Field(description='Project asset path, relative to assets or a db://assets URL')]) -> CallToolResult:
        return await call_editor(bridge, 'create_asset_folder', {'path': path})

    @mcp.tool(
        description='Copy a project asset via Creator Asset Database.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def copy_asset(*, source: Annotated[StrictStr, Field(description='Existing asset within db://assets')], destination: Annotated[StrictStr, Field(description='Unoccupied destination within db://assets with the same extension')]) -> CallToolResult:
        return await call_editor(bridge, 'copy_asset', {'source': source, 'destination': destination})

    @mcp.tool(
        description='Move a project asset via Creator Asset Database.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def move_asset(*, source: Annotated[StrictStr, Field(description='Existing asset within db://assets')], destination: Annotated[StrictStr, Field(description='Unoccupied destination within db://assets with the same extension')]) -> CallToolResult:
        return await call_editor(bridge, 'move_asset', {'source': source, 'destination': destination})

    @mcp.tool(
        description='Delete an individual asset through Creator Asset Database.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def delete_asset(*, path: Annotated[StrictStr, Field(description='Project asset path, relative to assets or a db://assets URL')]) -> CallToolResult:
        return await call_editor(bridge, 'delete_asset', {'path': path})

    @mcp.tool(
        description='Refresh Creator Asset Database at a project directory or file.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def refresh_assets(*, path: Annotated[StrictStr, Field(description='Project assets directory')] = 'db://assets') -> CallToolResult:
        return await call_editor(bridge, 'refresh_assets', {'path': path})

    @mcp.tool(
        description='Read recent entries from the Creator console.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_console_logs(*, count: Annotated[StrictInt, Field(description='Maximum number of entries to return')] = 50, level: Annotated[StrictStr, Field(description='all, log, info, warn, or error')] = 'all') -> CallToolResult:
        return await call_editor(bridge, 'get_console_logs', {'count': count, 'level': level})

    @mcp.tool(
        description='Mark the latest Creator console entry for later comparison.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def mark_console() -> CallToolResult:
        return await call_editor(bridge, 'mark_console', {})

    @mcp.tool(
        description='Read Creator console entries newer than a mark.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_console_logs_since(*, mark_id: Annotated[StrictStr, Field(description='ID returned by mark_console')]) -> CallToolResult:
        return await call_editor(bridge, 'get_console_logs_since', {'mark_id': mark_id})

    @mcp.tool(
        description='Start the Creator Game View preview.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def enter_play_mode() -> CallToolResult:
        return await call_editor(bridge, 'enter_play_mode', {})

    @mcp.tool(
        description='Stop the Creator Game View preview.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def exit_play_mode() -> CallToolResult:
        return await call_editor(bridge, 'exit_play_mode', {})

    @mcp.tool(
        description='Check whether Creator Game View preview is running or paused.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def is_playing() -> CallToolResult:
        return await call_editor(bridge, 'is_playing', {})

    @mcp.tool(
        description='Read the actual stopped, playing, or paused Game View state.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_play_state() -> CallToolResult:
        return await call_editor(bridge, 'get_play_state', {})

    @mcp.tool(
        description='Pause or resume the active Creator Game View preview.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def pause_play_mode(*, paused: Annotated[StrictBool, Field(description='Whether the preview should be paused')] = True) -> CallToolResult:
        return await call_editor(bridge, 'pause_play_mode', {'paused': paused})

    @mcp.tool(
        description='Read errors reported by the latest Creator script compilation.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_compile_errors() -> CallToolResult:
        return await call_editor(bridge, 'get_compile_errors', {})

    @mcp.tool(
        description='Determine whether Creator is compiling project scripts.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def is_compiling() -> CallToolResult:
        return await call_editor(bridge, 'is_compiling', {})

    @mcp.tool(
        description='Refresh project assets and wait for Creator script compilation to settle.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def sync_cocos(*, timeout: Annotated[StrictFloat, Field(description='Maximum wait in seconds')] = 15.0) -> CallToolResult:
        return await call_editor(bridge, 'sync_cocos', {'timeout': timeout})

    @mcp.tool(
        description='Capture PNG image data of the Creator scene viewport.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def screenshot() -> CallToolResult:
        return await call_editor(bridge, 'screenshot', {})

    @mcp.tool(
        description='Capture PNG image data of the Creator Game View viewport.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def screenshot_game() -> CallToolResult:
        return await call_editor(bridge, 'screenshot_game', {})

    @mcp.tool(
        description='Read the configured and active project MCP bridge ports.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_mcp_port() -> CallToolResult:
        return await call_editor(bridge, 'get_mcp_port', {})

    @mcp.tool(
        description='Persist the port for the next Creator bridge restart.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_mcp_port(*, port: Annotated[StrictInt, Field(description='TCP port or 0 for automatic allocation')]) -> CallToolResult:
        return await call_editor(bridge, 'set_mcp_port', {'port': port})

    @mcp.tool(
        description='Read the project MCP tool access level.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_mcp_security_level() -> CallToolResult:
        return await call_editor(bridge, 'get_mcp_security_level', {})

    @mcp.tool(
        description='Set the project MCP tool access level.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_mcp_security_level(*, level: Annotated[StrictStr, Field(description='Strict, Standard or AllowAll')]) -> CallToolResult:
        return await call_editor(bridge, 'set_mcp_security_level', {'level': level})

    @mcp.tool(
        description='Read effective access for a Creator MCP tool.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def is_mcp_tool_enabled(*, tool_name: Annotated[StrictStr, Field(description='Name of a Creator MCP tool')]) -> CallToolResult:
        return await call_editor(bridge, 'is_mcp_tool_enabled', {'tool_name': tool_name})

    @mcp.tool(
        description='Set a project MCP tool enable override.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_mcp_tool_enabled(*, tool_name: Annotated[StrictStr, Field(description='Name of a Creator MCP tool')], enabled: Annotated[StrictBool, Field(description='Whether the tool should be enabled')]) -> CallToolResult:
        return await call_editor(bridge, 'set_mcp_tool_enabled', {'tool_name': tool_name, 'enabled': enabled})

    @mcp.tool(
        description='List Creator MCP tool names.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_mcp_tool_names() -> CallToolResult:
        return await call_editor(bridge, 'get_mcp_tool_names', {})

    @mcp.tool(
        description='List Creator MCP tools grouped by category.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_mcp_catalog_categories() -> CallToolResult:
        return await call_editor(bridge, 'get_mcp_catalog_categories', {})

    @mcp.tool(
        description='Apply a project MCP tool preset and reset individual tool overrides.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def apply_mcp_tool_preset(*, preset: Annotated[StrictStr, Field(description='Minimal, Full or NoVisuals')]) -> CallToolResult:
        return await call_editor(bridge, 'apply_mcp_tool_preset', {'preset': preset})


def register_media(mcp, bridge) -> None:
    @mcp.tool(
        description='List components on a node.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_components(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'list_components', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Inspect the Creator Inspector properties of a component.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_component(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], component_uuid: Annotated[StrictStr, Field(description='Component UUID on this node')]) -> CallToolResult:
        return await call_editor(bridge, 'get_component', {'node_uuid': node_uuid, 'component_uuid': component_uuid})

    @mcp.tool(
        description='Add a registered component through the Creator scene editor.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def add_component(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], component_type: Annotated[StrictStr, Field(description='Registered component type or class ID')]) -> CallToolResult:
        return await call_editor(bridge, 'add_component', {'node_uuid': node_uuid, 'component_type': component_type})

    @mcp.tool(
        description='Remove a component through the Creator scene editor.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def remove_component(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], component_uuid: Annotated[StrictStr, Field(description='Component UUID on this node')]) -> CallToolResult:
        return await call_editor(bridge, 'remove_component', {'node_uuid': node_uuid, 'component_uuid': component_uuid})

    @mcp.tool(
        description='Edit a serializable Inspector property of a component.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_component_property(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], component_uuid: Annotated[StrictStr, Field(description='Component UUID on this node')], prop: Annotated[StrictStr, Field(description='Property name')], value: Annotated[JsonValue, Field(description='JSON property value')]) -> CallToolResult:
        return await call_editor(bridge, 'set_component_property', {'node_uuid': node_uuid, 'component_uuid': component_uuid, 'prop': prop, 'value': value})

    @mcp.tool(
        description='Enable or disable a component.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_component_enabled(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], component_uuid: Annotated[StrictStr, Field(description='Component UUID on this node')], enabled: Annotated[StrictBool, Field(description='Whether the component is enabled')]) -> CallToolResult:
        return await call_editor(bridge, 'set_component_enabled', {'node_uuid': node_uuid, 'component_uuid': component_uuid, 'enabled': enabled})

    @mcp.tool(
        description='Create a native Material asset with a built-in or project effect.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def create_material(*, path: Annotated[StrictStr, Field(description='Destination db://assets URL ending in .mtl')], shader: Annotated[StrictStr, Field(description='Built-in effect name or project Effect Asset URL or UUID')] = 'builtin-standard') -> CallToolResult:
        return await call_editor(bridge, 'create_material', {'path': path, 'shader': shader})

    @mcp.tool(
        description='Read a Material asset or the Material assigned to a renderer slot.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_material(*, path: Annotated[StrictStr, Field(description='Project Material URL or UUID, or empty for a renderer slot')] = '', object_path: Annotated[StrictStr, Field(description='Renderer node UUID or scene-relative path')] = '', slot: Annotated[StrictInt, Field(description='Zero-based renderer slot')] = 0) -> CallToolResult:
        return await call_editor(bridge, 'get_material', {'path': path, 'object_path': object_path, 'slot': slot})

    @mcp.tool(
        description='Save an effect property override to a native Material asset.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_material_property(*, path: Annotated[StrictStr, Field(description='Project Material Asset DB URL or UUID')], prop: Annotated[StrictStr, Field(description='Property name')], value: Annotated[JsonValue, Field(description='JSON property value')]) -> CallToolResult:
        return await call_editor(bridge, 'set_material_property', {'path': path, 'prop': prop, 'value': value})

    @mcp.tool(
        description='Assign an asset to an existing renderer slot.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def assign_material(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], material_path: Annotated[StrictStr, Field(description='Project Material URL or UUID')], slot: Annotated[StrictInt, Field(description='Zero-based renderer slot')] = 0) -> CallToolResult:
        return await call_editor(bridge, 'assign_material', {'object_path': object_path, 'material_path': material_path, 'slot': slot})

    @mcp.tool(
        description='List editable properties exposed by the Material effect.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_material_properties(*, path: Annotated[StrictStr, Field(description='Project Material Asset DB URL or UUID')]) -> CallToolResult:
        return await call_editor(bridge, 'list_material_properties', {'path': path})

    @mcp.tool(
        description='List native clips assigned to a node Animation component.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_animations(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'list_animations', {'object_path': object_path})

    @mcp.tool(
        description='Read clip settings and the native playback state.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_animation(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], name: Annotated[StrictStr, Field(description='Attached clip name')]) -> CallToolResult:
        return await call_editor(bridge, 'get_animation', {'object_path': object_path, 'name': name})

    @mcp.tool(
        description='Play an attached clip in the Creator scene engine.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def play_animation(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], name: Annotated[StrictStr, Field(description='Attached clip name')], speed: Annotated[StrictFloat, Field(description='Playback speed multiplier')] = 1.0) -> CallToolResult:
        return await call_editor(bridge, 'play_animation', {'object_path': object_path, 'name': name, 'speed': speed})

    @mcp.tool(
        description='Stop playback on a node Animation component.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def stop_animation(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'stop_animation', {'object_path': object_path})

    @mcp.tool(
        description='Save a clip speed, sample rate or wrap mode.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_animation_property(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], name: Annotated[StrictStr, Field(description='Attached clip name')], prop: Annotated[StrictStr, Field(description='Property name')], value: Annotated[JsonValue, Field(description='JSON property value')]) -> CallToolResult:
        return await call_editor(bridge, 'set_animation_property', {'object_path': object_path, 'name': name, 'prop': prop, 'value': value})

    @mcp.tool(
        description='Create an editable native AnimationClip asset.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def create_animation_clip(*, path: Annotated[StrictStr, Field(description='Destination db://assets URL ending in .anim')], name: Annotated[StrictStr, Field(description='Clip name, or empty to use the file stem')] = '') -> CallToolResult:
        return await call_editor(bridge, 'create_animation_clip', {'path': path, 'name': name})

    @mcp.tool(
        description='Assign an imported clip to an existing Animation component.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def attach_animation_clip(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], path: Annotated[StrictStr, Field(description='Project AnimationClip URL or UUID')], make_default: Annotated[StrictBool, Field(description='Set the clip as the default')] = False) -> CallToolResult:
        return await call_editor(bridge, 'attach_animation_clip', {'object_path': object_path, 'path': path, 'make_default': make_default})

    @mcp.tool(
        description='Inspect a native 2D or 3D particle component.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_particle_system(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'get_particle_system', {'object_path': object_path})

    @mcp.tool(
        description='Edit a serializable particle component property.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_particle_property(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], prop: Annotated[StrictStr, Field(description='Property name')], value: Annotated[JsonValue, Field(description='JSON property value')]) -> CallToolResult:
        return await call_editor(bridge, 'set_particle_property', {'object_path': object_path, 'prop': prop, 'value': value})

    @mcp.tool(
        description='Start native particle simulation in the Creator scene.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def play_particles(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'play_particles', {'object_path': object_path})

    @mcp.tool(
        description='Stop native particle emission or simulation.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def stop_particles(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'stop_particles', {'object_path': object_path})

    @mcp.tool(
        description='List tracks in the default editable AnimationClip.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_tracks(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'list_tracks', {'object_path': object_path})

    @mcp.tool(
        description='Add a native real or three-channel vector track to the default AnimationClip.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def add_track(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], track_type: Annotated[StrictStr, Field(description='real or vector3')], target: Annotated[StrictStr, Field(description='Property on root, or child/path#component#property with an empty component for a node property')]) -> CallToolResult:
        return await call_editor(bridge, 'add_track', {'object_path': object_path, 'track_type': track_type, 'target': target})

    @mcp.tool(
        description='Insert or replace a keyframe on a native clip track.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_keyframe(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], track: Annotated[StrictStr, Field(description='Track ID from list_tracks')], time: Annotated[StrictFloat, Field(description='Time in seconds')], value: Annotated[JsonValue, Field(description='JSON property value')]) -> CallToolResult:
        return await call_editor(bridge, 'set_keyframe', {'object_path': object_path, 'track': track, 'time': time, 'value': value})

    @mcp.tool(
        description='Read keyframe times and values from a native clip track.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_keyframes(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], track: Annotated[StrictStr, Field(description='Track ID from list_tracks')]) -> CallToolResult:
        return await call_editor(bridge, 'get_keyframes', {'object_path': object_path, 'track': track})

    @mcp.tool(
        description='Remove a track from the default AnimationClip.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def remove_track(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], track: Annotated[StrictStr, Field(description='Track ID from list_tracks')]) -> CallToolResult:
        return await call_editor(bridge, 'remove_track', {'object_path': object_path, 'track': track})

    @mcp.tool(
        description='Play the default clip from a specified time.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def play_timeline(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')], from_time: Annotated[StrictFloat, Field(description='Start time in seconds')] = 0.0) -> CallToolResult:
        return await call_editor(bridge, 'play_timeline', {'object_path': object_path, 'from_time': from_time})

    @mcp.tool(
        description='Stop playback of the default clip.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def stop_timeline(*, object_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative node path')]) -> CallToolResult:
        return await call_editor(bridge, 'stop_timeline', {'object_path': object_path})

    @mcp.tool(
        description='List serialized UI events exposed by components on the node.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_signals(*, node_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative path')]) -> CallToolResult:
        return await call_editor(bridge, 'list_signals', {'node_path': node_path})

    @mcp.tool(
        description='Add a persistent UI EventHandler pointing to an existing component callback.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def connect_signal(*, source: Annotated[StrictStr, Field(description='Source node UUID or unique scene-relative path')], signal: Annotated[StrictStr, Field(description='Event name from list_signals')], target: Annotated[StrictStr, Field(description='Target node UUID or unique scene-relative path')], method: Annotated[StrictStr, Field(description='Target component name and declared method separated by a period')]) -> CallToolResult:
        return await call_editor(bridge, 'connect_signal', {'source': source, 'signal': signal, 'target': target, 'method': method})

    @mcp.tool(
        description='Remove the matching persistent UI EventHandler.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def disconnect_signal(*, source: Annotated[StrictStr, Field(description='Source node UUID or unique scene-relative path')], signal: Annotated[StrictStr, Field(description='Event name from list_signals')], target: Annotated[StrictStr, Field(description='Target node UUID or unique scene-relative path')], method: Annotated[StrictStr, Field(description='Target component name and declared method separated by a period')]) -> CallToolResult:
        return await call_editor(bridge, 'disconnect_signal', {'source': source, 'signal': signal, 'target': target, 'method': method})

    @mcp.tool(
        description='Read persisted UI EventHandlers for a specific event.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_connections(*, node_path: Annotated[StrictStr, Field(description='Node UUID or unique scene-relative path')], signal: Annotated[StrictStr, Field(description='Event name from list_signals')]) -> CallToolResult:
        return await call_editor(bridge, 'get_connections', {'node_path': node_path, 'signal': signal})


def register_scene(mcp, bridge) -> None:
    @mcp.tool(
        description='Return the scene-relative path of a node, percent-escaping names and marking duplicate siblings.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_node_path(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'get_node_path', {'node_uuid': node_uuid})

    @mcp.tool(
        description='List a node’s ancestors from its parent to the scene root.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_node_ancestors(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'get_node_ancestors', {'node_uuid': node_uuid})

    @mcp.tool(
        description='List direct children of an active-scene node in hierarchy order.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_node_children(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'get_node_children', {'node_uuid': node_uuid})

    @mcp.tool(
        description='List descendants in hierarchy order up to a depth limit.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_node_descendants(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], depth: Annotated[StrictInt, Field(description='Maximum descent from this node, between 1 and 64')] = 8) -> CallToolResult:
        return await call_editor(bridge, 'get_node_descendants', {'node_uuid': node_uuid, 'depth': depth})

    @mcp.tool(
        description='Resolve an absolute scene-relative path to a node UUID.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def resolve_node_path(*, path: Annotated[StrictStr, Field(description='Percent-escaped path from get_node_path, or / for the root')]) -> CallToolResult:
        return await call_editor(bridge, 'resolve_node_path', {'path': path})

    @mcp.tool(
        description='Find active-scene nodes containing a registered component type.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def find_nodes_with_component(*, component_type: Annotated[StrictStr, Field(description='Registered Cocos class name such as cc.Camera')]) -> CallToolResult:
        return await call_editor(bridge, 'find_nodes_with_component', {'component_type': component_type})

    @mcp.tool(
        description='Describe a node’s hierarchy, activation, transforms, layer and component identities.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def describe_node(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'describe_node', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Return node-local position, Euler angles in degrees and scale.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_local_transform(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'get_local_transform', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Return world position, quaternion rotation and scale from Cocos.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_world_transform(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'get_world_transform', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Return local and world transforms and siblings within a world-space radius.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_spatial_context(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], radius: Annotated[StrictFloat, Field(description='Maximum world-space distance to siblings')] = 10.0) -> CallToolResult:
        return await call_editor(bridge, 'get_spatial_context', {'node_uuid': node_uuid, 'radius': radius})

    @mcp.tool(
        description='Update the specified local transform fields in one Creator undo recording.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_transform(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], transform: Annotated[dict[str, JsonValue], Field(description='Any of position, rotation (Euler degrees) and scale, each an XYZ array')]) -> CallToolResult:
        return await call_editor(bridge, 'set_transform', {'node_uuid': node_uuid, 'transform': transform})

    @mcp.tool(
        description='Restore local position and rotation to zero and scale to one.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def reset_node_transform(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'reset_node_transform', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Convert a world-space point into a node’s local coordinate system.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def transform_point_to_local(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], point: Annotated[list[JsonValue], Field(description='XYZ array of three numbers')]) -> CallToolResult:
        return await call_editor(bridge, 'transform_point_to_local', {'node_uuid': node_uuid, 'point': point})

    @mcp.tool(
        description='Convert a node-local point into world coordinates.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def transform_point_to_world(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], point: Annotated[list[JsonValue], Field(description='XYZ array of three numbers')]) -> CallToolResult:
        return await call_editor(bridge, 'transform_point_to_world', {'node_uuid': node_uuid, 'point': point})

    @mcp.tool(
        description='Read a Creator Inspector property of an active-scene node.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_node_property(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], property: Annotated[StrictStr, Field(description='One of name, active, layer, position, rotation, scale or mobility')]) -> CallToolResult:
        return await call_editor(bridge, 'get_node_property', {'node_uuid': node_uuid, 'property': property})

    @mcp.tool(
        description='Set a supported Creator Inspector property with undo recording.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_node_property(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], property: Annotated[StrictStr, Field(description='One of name, active, layer, position, rotation, scale or mobility')], value: Annotated[JsonValue, Field(description='Typed value, with vectors given as XYZ arrays and rotation in degrees')]) -> CallToolResult:
        return await call_editor(bridge, 'set_node_property', {'node_uuid': node_uuid, 'property': property, 'value': value})

    @mcp.tool(
        description='Set the node’s own activation flag with Creator undo support.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_node_active(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], active: Annotated[StrictBool, Field(description='Desired node-local activation')]) -> CallToolResult:
        return await call_editor(bridge, 'set_node_active', {'node_uuid': node_uuid, 'active': active})

    @mcp.tool(
        description='Move a node to another parent through Creator’s hierarchy editor.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def reparent_node(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], parent_uuid: Annotated[StrictStr, Field(description='Parent node UUID, or empty for the scene root')] = '', keep_world_transform: Annotated[StrictBool, Field(description='Preserve world-space transform during the move')] = True) -> CallToolResult:
        return await call_editor(bridge, 'reparent_node', {'node_uuid': node_uuid, 'parent_uuid': parent_uuid, 'keep_world_transform': keep_world_transform})

    @mcp.tool(
        description='Duplicate a node and its subtree with Creator undo support.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def duplicate_node(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'duplicate_node', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Instantiate a project prefab into the active scene through Creator.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def instance_scene(*, asset_url: Annotated[StrictStr, Field(description='Project Asset Database URL or UUID')], parent_uuid: Annotated[StrictStr, Field(description='Parent node UUID, or empty for the scene root')] = '') -> CallToolResult:
        return await call_editor(bridge, 'instance_scene', {'asset_url': asset_url, 'parent_uuid': parent_uuid})

    @mcp.tool(
        description='Run the allowlisted read-only Cocos node methods getSiblingIndex or isChildOf.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def call_method(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], method: Annotated[StrictStr, Field(description='getSiblingIndex or isChildOf')], target_uuid: Annotated[StrictStr, Field(description='Ancestor UUID required by isChildOf')] = '') -> CallToolResult:
        return await call_editor(bridge, 'call_method', {'node_uuid': node_uuid, 'method': method, 'target_uuid': target_uuid})

    @mcp.tool(
        description='Count scene nodes, inactive nodes, hierarchy depth and component types.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_scene_statistics() -> CallToolResult:
        return await call_editor(bridge, 'get_scene_statistics', {})

    @mcp.tool(
        description='Hash node hierarchy, local transforms, activation, layer and component identities.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_scene_fingerprint() -> CallToolResult:
        return await call_editor(bridge, 'get_scene_fingerprint', {})

    @mcp.tool(
        description='Capture node hierarchy, local transforms, activation, layer and component identities for later comparison.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def capture_scene_snapshot() -> CallToolResult:
        return await call_editor(bridge, 'capture_scene_snapshot', {})

    @mcp.tool(
        description='Compare a captured snapshot with the active scene and report added, removed and changed nodes.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def diff_scene_snapshot(*, snapshot: Annotated[dict[str, JsonValue], Field(description='Snapshot object returned by capture_scene_snapshot')]) -> CallToolResult:
        return await call_editor(bridge, 'diff_scene_snapshot', {'snapshot': snapshot})

    @mcp.tool(
        description='Check whether a UUID identifies a node in the active scene.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def verify_node_exists(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')]) -> CallToolResult:
        return await call_editor(bridge, 'verify_node_exists', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Compare a local node transform field against an expected XYZ vector.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def verify_node_transform(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], field: Annotated[StrictStr, Field(description='position, rotation_euler or scale')], expected: Annotated[list[JsonValue], Field(description='Expected XYZ vector; Euler rotation uses degrees')], tolerance: Annotated[StrictFloat, Field(description='Allowed absolute per-axis error')] = 0.001) -> CallToolResult:
        return await call_editor(bridge, 'verify_node_transform', {'node_uuid': node_uuid, 'field': field, 'expected': expected, 'tolerance': tolerance})

    @mcp.tool(
        description='Check whether a node has a component of the requested registered type.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def verify_node_component(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID in the active scene')], component_type: Annotated[StrictStr, Field(description='Registered Cocos class name such as cc.Camera')]) -> CallToolResult:
        return await call_editor(bridge, 'verify_node_component', {'node_uuid': node_uuid, 'component_type': component_type})

    @mcp.tool(
        description='Evaluate named node assertions against the active scene.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def verify_scene_contract(*, contract: Annotated[dict[str, JsonValue], Field(description='Map from test name to {node_uuid, expectation}; supported fields are exists, name, parent_uuid, active, component, position, rotation_euler and scale')]) -> CallToolResult:
        return await call_editor(bridge, 'verify_scene_contract', {'contract': contract})

    @mcp.tool(
        description='Run named assertions against the active Editor scene and retain the result for this extension session.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def run_tests(*, contract: Annotated[dict[str, JsonValue], Field(description='Map from test name to {node_uuid, expectation}; supported fields are exists, name, parent_uuid, active, component, position, rotation_euler and scale')], filter: Annotated[StrictStr, Field(description='Run test names containing this text; empty runs all')] = '', mode: Annotated[StrictStr, Field(description='Editor scene contract test mode')] = 'editor') -> CallToolResult:
        return await call_editor(bridge, 'run_tests', {'contract': contract, 'filter': filter, 'mode': mode})

    @mcp.tool(
        description='Get a scene-contract test result retained in this extension session.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_test_run(*, run_id: Annotated[StrictStr, Field(description='Run ID returned by run_tests')]) -> CallToolResult:
        return await call_editor(bridge, 'get_test_run', {'run_id': run_id})

    @mcp.tool(
        description='List summaries for the most recent twenty scene-contract test runs in this extension session.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def list_scene_test_runs() -> CallToolResult:
        return await call_editor(bridge, 'list_scene_test_runs', {})

    @mcp.tool(
        description='List direct dependency UUIDs indexed for a project asset.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_asset_dependencies(*, asset_url: Annotated[StrictStr, Field(description='Project Asset Database URL or UUID')], kind: Annotated[StrictStr, Field(description='Asset Database link kind: asset, script or all')] = 'all') -> CallToolResult:
        return await call_editor(bridge, 'get_asset_dependencies', {'asset_url': asset_url, 'kind': kind})

    @mcp.tool(
        description='List assets or scripts that directly use a project asset.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_asset_users(*, asset_url: Annotated[StrictStr, Field(description='Project Asset Database URL or UUID')], kind: Annotated[StrictStr, Field(description='Asset Database link kind: asset, script or all')] = 'all') -> CallToolResult:
        return await call_editor(bridge, 'get_asset_users', {'asset_url': asset_url, 'kind': kind})

    @mcp.tool(
        description='Summarize project asset import metadata and registered sub-assets.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_asset_meta_summary(*, asset_url: Annotated[StrictStr, Field(description='Project Asset Database URL or UUID')]) -> CallToolResult:
        return await call_editor(bridge, 'get_asset_meta_summary', {'asset_url': asset_url})

    @mcp.tool(
        description='Resolve a project asset UUID to its exact Asset Database URL.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def resolve_asset_url(*, asset_uuid: Annotated[StrictStr, Field(description='Expanded Creator asset UUID, optionally with a sub-asset ID')]) -> CallToolResult:
        return await call_editor(bridge, 'resolve_asset_url', {'asset_uuid': asset_uuid})

    @mcp.tool(
        description='List project assets of an exact registered type under a folder.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def filter_assets_by_type(*, asset_type: Annotated[StrictStr, Field(description='Exact asset type such as cc.SceneAsset')], path: Annotated[StrictStr, Field(description='Literal Asset Database folder URL')] = 'db://assets') -> CallToolResult:
        return await call_editor(bridge, 'filter_assets_by_type', {'asset_type': asset_type, 'path': path})

    @mcp.tool(
        description='Check project asset references in the active scene and count missing references as errors.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def validate_references() -> CallToolResult:
        return await call_editor(bridge, 'validate_references', {})

    @mcp.tool(
        description='Audit an active scene for broken asset references, missing scripts and hierarchy naming issues.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def scan_scene() -> CallToolResult:
        return await call_editor(bridge, 'scan_scene', {})

    @mcp.tool(
        description='Check active-scene asset references and Creator’s latest observed compilation status.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def verify_after_change() -> CallToolResult:
        return await call_editor(bridge, 'verify_after_change', {})


def register_world(mcp, bridge) -> None:
    @mcp.tool(
        description='Create a Cocos 3D primitive with a persistent mesh and material. Requested dimensions are applied as local scale.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=True,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def create_primitive_3d(*, name: Annotated[StrictStr, Field(description='New node name')], primitive: Annotated[StrictStr, Field(description='Shape: box, sphere, plane, cylinder or cone')] = 'box', parent_uuid: Annotated[StrictStr, Field(description='Parent node UUID, or empty for the scene root')] = '', size: Annotated[JsonValue, Field(description='Local XYZ dimensions as three positive numbers, or null for native size. Plane dimensions use X and Z.')] = None, color: Annotated[JsonValue, Field(description='RGBA byte array for a new project material, or null for the built-in material')] = None) -> CallToolResult:
        return await call_editor(bridge, 'create_primitive_3d', {'name': name, 'primitive': primitive, 'parent_uuid': parent_uuid, 'size': size, 'color': color})

    @mcp.tool(
        description="Inspect a node's Cocos Camera component and render target dimensions.",
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_camera_3d(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID hosting a Camera component')]) -> CallToolResult:
        return await call_editor(bridge, 'get_camera_3d', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Update Cocos Camera settings in one Creator undo recording.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_camera_3d(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID hosting a Camera component')], settings: Annotated[dict[str, JsonValue], Field(description='Fields: projection (perspective or orthographic), fov, ortho_height, near, far, priority, visibility')]) -> CallToolResult:
        return await call_editor(bridge, 'set_camera_3d', {'node_uuid': node_uuid, 'settings': settings})

    @mcp.tool(
        description="Inspect a node's Cocos light component, including native intensity and applicable range or spot angle.",
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_light_3d(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID hosting a supported light component')]) -> CallToolResult:
        return await call_editor(bridge, 'get_light_3d', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Update a Cocos light component in one Creator undo recording.',
        annotations=ToolAnnotations(
            readOnlyHint=False,
            destructiveHint=False,
            idempotentHint=True,
            openWorldHint=False,
        ),
    )
    async def set_light_3d(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID hosting a supported light component')], settings: Annotated[dict[str, JsonValue], Field(description='Fields: color (RGBA bytes), intensity (illuminance or luminance), range, spot_angle (degrees)')]) -> CallToolResult:
        return await call_editor(bridge, 'set_light_3d', {'node_uuid': node_uuid, 'settings': settings})

    @mcp.tool(
        description='Return mesh asset bounds in local space and the transformed scene-space axis-aligned bounds.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def get_mesh_bounds_3d(*, node_uuid: Annotated[StrictStr, Field(description='Node UUID hosting a MeshRenderer')]) -> CallToolResult:
        return await call_editor(bridge, 'get_mesh_bounds_3d', {'node_uuid': node_uuid})

    @mcp.tool(
        description='Project a world-space point into bottom-left-origin render target pixels using a scene camera.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def project_world_to_screen_3d(*, camera_uuid: Annotated[StrictStr, Field(description='Node UUID hosting the Camera component')], point: Annotated[list[JsonValue], Field(description='World-space XYZ array')]) -> CallToolResult:
        return await call_editor(bridge, 'project_world_to_screen_3d', {'camera_uuid': camera_uuid, 'point': point})

    @mcp.tool(
        description='Raycast rendered mesh triangles using bottom-left-origin render target pixels and return the nearest visible mesh hit.',
        annotations=ToolAnnotations(
            readOnlyHint=True,
            destructiveHint=False,
            idempotentHint=False,
            openWorldHint=False,
        ),
    )
    async def pick_scene_3d(*, camera_uuid: Annotated[StrictStr, Field(description='Node UUID hosting the Camera component')], x: Annotated[StrictFloat, Field(description='Render target X pixel')], y: Annotated[StrictFloat, Field(description='Render target Y pixel')]) -> CallToolResult:
        return await call_editor(bridge, 'pick_scene_3d', {'camera_uuid': camera_uuid, 'x': x, 'y': y})

DOMAIN_REGISTRARS = {
    'cocos': register_cocos,
    'editor': register_editor,
    'media': register_media,
    'scene': register_scene,
    'world': register_world,
}
