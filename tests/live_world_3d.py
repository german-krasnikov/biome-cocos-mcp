"""Exercise the native world tool domain through installed MCP stdio on a disposable Creator project."""

import argparse
import asyncio
import base64
import json
import struct
import sys
from pathlib import Path
from uuid import uuid4

from cocos_mcp.tools._generated_catalog import TOOL_DOMAINS

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from server.tests.stdio import call, expect_error, tool_session

SCENE = "db://assets/Observatory.scene"
EMPTY = "db://assets/Empty.scene"
SCENE_UUID = "6183a64d-ce30-557e-8a2d-9bca9c64d1fc"
EMPTY_UUID = "c39c3c45-88d9-5c83-8997-24a9d70647f4"
PROJECT_UUID = "bd929d41-8084-5f2d-9e8a-6d0613211be8"
CAMERA = "4cf75eea-b22f-5718-ae50-3948eb445b85"
LIGHT = "9f8fe316-e80f-5b29-8f49-39a9dbd15306"
TOWER = "33fc36c0-25cf-5fb4-a4e2-ab3683184a6a"
BEACON = "b797012a-88e1-521e-8d5c-7624c3bf93bc"


def verify_disposable_project(project):
    canonical = (ROOT / "test-project-3d").resolve()
    assert not project.is_relative_to(canonical), "Use a disposable copy of test-project-3d"
    assets = (project / "assets").resolve()
    assert assets.is_relative_to(project), "The assets directory must belong to the disposable project"
    assert json.loads((project / "package.json").read_text())["uuid"] == PROJECT_UUID
    for name, uuid in (("Observatory", SCENE_UUID), ("Empty", EMPTY_UUID)):
        scene = assets / f"{name}.scene"
        meta = scene.with_suffix(".scene.meta")
        assert scene.resolve().is_relative_to(assets) and meta.resolve().is_relative_to(assets)
        assert json.loads(meta.read_text())["uuid"] == uuid


def assert_fields(actual, expected):
    assert {key: actual[key] for key in expected} == expected, actual


async def screenshot(session):
    result = await session.call_tool("screenshot", {})
    assert not result.is_error, result
    image, = [item for item in result.content if item.type == "image"]
    assert image.mime_type == "image/png"
    png = base64.b64decode(image.data, validate=True)
    assert png[:16] == b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR"
    width, height = struct.unpack(">2I", png[16:24])
    assert width >= 100 and height >= 100 and len(png) > 10_000
    assert_fields(result.structured_content, {"width": width, "height": height})
    return {"width": width, "height": height, "bytes": len(png)}


async def exercise(project, build):
    expected = {name for name, domain in TOOL_DOMAINS.items() if domain == "world"}
    verify_disposable_project(project)
    seen = set()
    async with tool_session({"COCOS_MCP_PROJECT_PATH": str(project)}) as session:
        tools = {tool.name for tool in (await session.list_tools()).tools}
        assert expected <= tools, expected - tools

        async def run(command, **args):
            result = await call(session, command, **args)
            if command in expected:
                seen.add(command)
            return result

        status = await run("get_editor_status")
        assert_fields(status, {
            "state": "Up", "scene_ready": True, "editor_version": "3.8.8",
            "project_path": str(project), "main_build_id": build, "scene_build_id": build,
        })
        for url, uuid in ((SCENE, SCENE_UUID), (EMPTY, EMPTY_UUID)):
            assert_fields(await run("get_asset_info", asset_url=url), {"uuid": uuid, "type": "cc.SceneAsset"})
        assert (await run("open_scene", asset_url=SCENE))["uuid"] == SCENE_UUID
        assert (await run("get_scene_tree", depth=0, format="json"))["root"]["uuid"] == SCENE_UUID
        for name, node in (("SurveyCamera", CAMERA), ("KeyLight", LIGHT), ("SignalTower", TOWER), ("Beacon", BEACON)):
            matches = (await run("find_nodes", pattern=name))["nodes"]
            assert [entry["uuid"] for entry in matches] == [node]

        initial_camera = await run("get_camera_3d", node_uuid=CAMERA)
        assert_fields(initial_camera, {"projection": "perspective", "node_uuid": CAMERA})
        initial_light = await run("get_light_3d", node_uuid=LIGHT)
        assert_fields(initial_light, {"node_uuid": LIGHT, "type": "cc.DirectionalLight", "intensity_property": "illuminance"})
        beacon = await run("get_mesh_bounds_3d", node_uuid=BEACON)
        assert beacon["mesh_uuid"].endswith("@17020")
        assert_fields(beacon["world"]["center"], {"y": 3.05})
        await expect_error(session, "set_camera_3d", "near must be less than far",
                           node_uuid=CAMERA, settings={"near": 10, "far": 1})
        await expect_error(session, "set_light_3d", "range is unavailable", node_uuid=LIGHT, settings={"range": 10})
        await expect_error(session, "get_mesh_bounds_3d", "not_found", node_uuid=CAMERA)
        await expect_error(session, "get_camera_3d", "not_found", node_uuid=BEACON)
        await expect_error(session, "pick_scene_3d", "within the camera viewport", camera_uuid=CAMERA, x=-1.0, y=0.0)

        name = f"BiomeWorld3D{uuid4().hex}"
        tint = [248, 31, 62, 255]
        size = [1.1, 1.3, 1.6]
        camera_settings = {"projection": "orthographic", "ortho_height": 6, "near": 0.3, "far": 120, "priority": 2}
        light_settings = {"color": [245, 235, 215, 255], "intensity": 70000}
        material_url = None

        async def verify_primitive(created):
            node = created["node_uuid"]
            world = await run("get_world_transform", node_uuid=node)
            assert_fields(world["position"], {"x": 1.5, "y": 2.4, "z": 2.5})
            bounds = await run("get_mesh_bounds_3d", node_uuid=node)
            assert bounds["mesh_uuid"] == created["mesh_uuid"]
            for axis, dimension in zip("xyz", size, strict=True):
                assert abs(bounds["world"]["half_extents"][axis] * 2 - dimension) < 1e-6, bounds
            material = await run("get_material", object_path=node)
            assert material["uuid"] == created["material_uuid"] and material["shader"] == "builtin-standard", material
            main_color = next(entry for entry in material["properties"] if entry["name"] == "mainColor" and entry["pass"] == 0)
            assert main_color["value"] == dict(zip("rgba", tint, strict=True)), main_color

        async def verify_pick(node):
            projected = await run("project_world_to_screen_3d", camera_uuid=CAMERA, point=[1.5, 2.4, 2.5])
            assert projected["visible"], projected
            pixel = {axis: projected["screen"][axis] for axis in "xy"}
            hit = (await run("pick_scene_3d", camera_uuid=CAMERA, **pixel))["hit"]
            assert hit and hit["node_uuid"] == node and hit["distance"] > 0, hit
            assert not (await run("project_world_to_screen_3d", camera_uuid=CAMERA, point=[0, 3.8, 15]))["visible"]

        try:
            await expect_error(session, "create_primitive_3d", "size dimensions", name=name, size=[1, 0, 1])
            created = await run("create_primitive_3d", name=name, primitive="box", parent_uuid=TOWER, size=size, color=tint)
            material_url = created["material_url"]
            assert material_url.startswith("db://assets/biome-primitive-")
            assert_fields(created, {"parent_uuid": TOWER, "name": name, "primitive": "box"})
            await run("set_transform", node_uuid=created["node_uuid"], transform={"position": [3, 2.4, 2.5]})
            await verify_primitive(created)
            await verify_pick(created["node_uuid"])
            assert (await run("save_scene"))["uuid"] == SCENE_UUID

            assert_fields(await run("set_camera_3d", node_uuid=CAMERA, settings=camera_settings), camera_settings)
            assert_fields(await run("set_light_3d", node_uuid=LIGHT, settings=light_settings), light_settings)
            await verify_pick(created["node_uuid"])
            await expect_error(session, "open_scene", "dirty_scene", asset_url=EMPTY)
            assert (await run("save_scene"))["uuid"] == SCENE_UUID
            assert (await run("open_scene", asset_url=EMPTY))["uuid"] == EMPTY_UUID
            await expect_error(session, "get_mesh_bounds_3d", "not_found", node_uuid=created["node_uuid"])
            assert (await run("open_scene", asset_url=SCENE))["uuid"] == SCENE_UUID
            assert_fields(await run("get_camera_3d", node_uuid=CAMERA), camera_settings)
            assert_fields(await run("get_light_3d", node_uuid=LIGHT), light_settings)
            await verify_primitive(created)
            await verify_pick(created["node_uuid"])
            captured = await screenshot(session)
        finally:
            identity = await run("get_scene_tree", depth=0, format="json")
            if identity["scene_uuid"] != SCENE_UUID:
                assert (await run("open_scene", asset_url=SCENE))["uuid"] == SCENE_UUID
            for node in (await run("find_nodes", pattern=name))["nodes"]:
                await run("delete_node", node_uuid=node["uuid"])
            await run("set_camera_3d", node_uuid=CAMERA, settings={key: initial_camera[key] for key in camera_settings})
            await run("set_light_3d", node_uuid=LIGHT, settings={key: initial_light[key] for key in light_settings})
            await run("save_scene")
            if material_url:
                security = (await run("get_mcp_security_level"))["value"]
                try:
                    if security != "AllowAll":
                        await run("set_mcp_security_level", level="AllowAll")
                    await run("delete_asset", path=material_url)
                finally:
                    if security != "AllowAll":
                        await run("set_mcp_security_level", level=security)

        assert seen == expected, {"missing": sorted(expected - seen), "unexpected": sorted(seen - expected)}
        print(json.dumps({"outcome": "PASS", "successful_tools": sorted(seen), "build_id": build, "screenshot": captured}))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--project", type=Path, required=True, help="Disposable copy of the test-project-3d fixture")
    parser.add_argument("--build-id", required=True, help="Expected build ID for both editor and scene")
    options = parser.parse_args()
    asyncio.run(exercise(options.project.resolve(), options.build_id))
