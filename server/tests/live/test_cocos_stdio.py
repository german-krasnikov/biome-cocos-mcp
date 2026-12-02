"""Acceptance against the disposable Creator project through installed MCP stdio."""

import json
import os
from pathlib import Path
from uuid import uuid4

import pytest

from ..stdio import call, expect_error, tool_session

pytestmark = pytest.mark.live
MAIN_SCENE = "db://assets/Main.scene"
OTHER_SCENE = "db://assets/Other.scene"
MAIN_UUID = "9c52a956-a3ee-5c66-9219-550e95968a22"
OTHER_UUID = "4fa0c820-429c-5f5a-b680-4466e1d93c7f"
CANONICAL_PROJECT = (Path(__file__).resolve().parents[3] / "test-project").resolve()


async def assert_editor_identity(session, project, main_build, scene_build):
    status = await call(session, "get_editor_status")
    assert status["state"] == "Up", status
    assert status["project_path"] == str(project), status
    assert status["editor_version"] == "3.8.8", status
    assert status["protocol_version"] == 1, status
    assert status["scene_ready"] is True, status
    assert status["main_build_id"] == main_build, status
    assert status["scene_build_id"] == scene_build, status
    assert status["generation"] and 1024 <= status["port"] <= 65535, status
    print(f"Verified Creator identity: {status}")


async def assert_fixture_reads(session, main, other):
    tools = {tool.name: tool for tool in (await session.list_tools()).tools}
    assert set(tools) == {
        "get_editor_status", "get_scene_tree", "find_nodes", "get_node_properties",
        "list_assets", "get_asset_info", "open_scene", "save_scene", "create_node",
        "rename_node", "delete_node",
    }
    assert tools["get_scene_tree"].input_schema["properties"]["depth"]["default"] == 3
    assert tools["list_assets"].input_schema["properties"]["path"]["default"] == "db://assets"
    assets = await call(session, "list_assets")
    assert {main, other} <= {asset["url"] for asset in assets["assets"]}
    main_info = await call(session, "get_asset_info", asset_url=main)
    assert main_info["url"] == main and main_info["type"] == "cc.SceneAsset"
    assert main_info["uuid"] == MAIN_UUID
    assert (await call(session, "get_asset_info", asset_url=other))["uuid"] == OTHER_UUID
    main_by_uuid = await call(session, "get_asset_info", asset_url=main_info["uuid"])
    assert main_by_uuid == main_info
    opened = await call(session, "open_scene", asset_url=main_info["uuid"])
    assert opened["url"] == main
    tree = await call(session, "get_scene_tree", depth=0)
    assert tree["scene_uuid"] == opened["uuid"] == main_info["uuid"]
    assert tree["root"]["children"] == []
    twins = (await call(session, "find_nodes", pattern="Tw?n"))["nodes"]
    assert len(twins) == 2 and len({node["uuid"] for node in twins}) == 2
    parent, = (await call(session, "find_nodes", pattern="FixtureParent"))["nodes"]
    properties = await call(session, "get_node_properties", node_uuid=parent["uuid"])
    assert properties["name"] == "FixtureParent" and properties["uuid"] == parent["uuid"]
    assert set(properties["rotation_euler"]) == {"x", "y", "z"}
    await expect_error(session, "get_scene_tree", "depth", depth=True)
    return parent["uuid"]


async def assert_fixture_writes(session, main, other, parent):
    tag = f"BiomeStdio{uuid4().hex}"
    renamed = f"{tag}Renamed"
    node_uuid = None
    try:
        created = await call(session, "create_node", name=tag, parent_uuid=parent)
        node_uuid = created["uuid"]
        assert created["name"] == tag
        await expect_error(session, "open_scene", "dirty_scene", asset_url=other)
        updated = await call(session, "rename_node", node_uuid=node_uuid, name=renamed)
        assert updated == {"uuid": node_uuid, "name": renamed}
        assert (await call(session, "save_scene"))["url"] == main
        assert (await call(session, "open_scene", asset_url=other))["url"] == other
        await expect_error(session, "get_node_properties", "not_found", node_uuid=node_uuid)
        await call(session, "open_scene", asset_url=main)
        assert (await call(session, "get_node_properties", node_uuid=node_uuid))["name"] == renamed
        assert await call(session, "delete_node", node_uuid=node_uuid) == {"uuid": node_uuid}
        await call(session, "save_scene")
        await call(session, "open_scene", asset_url=other)
        await call(session, "open_scene", asset_url=main)
        await expect_error(session, "get_node_properties", "not_found", node_uuid=node_uuid)
    finally:
        # Reconcile a lost write response by looking for the run's unique name.
        tree = await call(session, "get_scene_tree", depth=0)
        expected = await call(session, "get_asset_info", asset_url=main)
        if tree["scene_uuid"] != expected["uuid"]:
            await call(session, "open_scene", asset_url=main)
        leftovers = (await call(session, "find_nodes", pattern=f"{tag}*"))["nodes"]
        for node in leftovers:
            await call(session, "delete_node", node_uuid=node["uuid"])
        await call(session, "save_scene")
        assert (await call(session, "find_nodes", pattern=f"{tag}*"))["nodes"] == []


async def test_editor_workflow_over_installed_stdio():
    required = ("COCOS_MCP_PROJECT_PATH", "COCOS_MCP_EXPECTED_MAIN_BUILD_ID", "COCOS_MCP_EXPECTED_SCENE_BUILD_ID")
    assert all(os.environ.get(key) for key in required), f"Set {', '.join(required)} for the live fixture"
    project = Path(os.environ[required[0]]).resolve()
    assert not project.is_relative_to(CANONICAL_PROJECT), "Use a disposable copy of test-project"
    main = os.environ.get("COCOS_MCP_LIVE_SCENE", MAIN_SCENE)
    other = os.environ.get("COCOS_MCP_LIVE_OTHER_SCENE", OTHER_SCENE)
    for url, uuid in ((main, MAIN_UUID), (other, OTHER_UUID)):
        assert url.startswith("db://assets/") and url.endswith(".scene"), url
        relative_url = url.removeprefix("db://assets/")
        meta = (project / "assets" / f"{relative_url}.meta").resolve()
        assert meta.is_relative_to(project / "assets"), meta
        assert json.loads(meta.read_text(encoding="utf-8"))["uuid"] == uuid, meta

    async with tool_session({required[0]: str(project)}) as session:
        await assert_editor_identity(session, project, os.environ[required[1]], os.environ[required[2]])
        parent = await assert_fixture_reads(session, main, other)
        await assert_fixture_writes(session, main, other, parent)
