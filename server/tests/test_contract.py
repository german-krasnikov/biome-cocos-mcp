import pytest
from cocos_mcp.bridge import CocosBridge
from cocos_mcp.server import create_server


async def test_offline_server_lists_tools_and_explains_waiting(tmp_path):
    server = create_server(CocosBridge(project_path=tmp_path))
    tools = {tool.name: tool for tool in await server.list_tools()}
    assert set(tools) == {
        "get_editor_status", "get_scene_tree", "find_nodes", "get_node_properties",
        "list_assets", "get_asset_info", "open_scene", "save_scene", "create_node",
        "rename_node", "delete_node",
    }
    assert tools["get_scene_tree"].input_schema["properties"]["depth"]["default"] == 3
    assert tools["get_scene_tree"].input_schema["additionalProperties"] is False
    result = await server.call_tool("get_editor_status", {})
    status = result.structured_content
    assert status["state"] == "Down"
    assert str(tmp_path.resolve()) == status["project_path"]
    assert "discovery" in status["last_error"]


@pytest.mark.parametrize("args", [{"depth": True}, {"depth": 3.0}, {"unknown": 1}])
async def test_invalid_depth_is_rejected_before_editor_contact(tmp_path, args):
    server = create_server(CocosBridge(project_path=tmp_path))
    with pytest.raises(Exception, match="depth|unknown"):
        await server.call_tool("get_scene_tree", args)
