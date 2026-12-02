/// <reference types="@cocos/creator-types/engine" />

import type { Camera, DirectionalLight, Light, Mesh, Node, PointLight, RangedDirectionalLight, SphereLight, SpotLight, geometry } from 'cc';
import { CommandError } from './command-error';
import type { Args } from './editor-commands';
import { nativeAsset } from './media-scene';
import { finite, invalid, lookup, objectArg, vectorArg, walk } from './scene-extra';
import { DEFAULT_MATERIAL, integerIn, numberIn, primitiveInput, rgba } from './world-input';

type Engine = typeof import('cc');
type Vector = { x: number; y: number; z: number };
type SceneLight = DirectionalLight | RangedDirectionalLight | PointLight | SphereLight | SpotLight;

function xyz({ x, y, z }: Vector) {
    return { x, y, z };
}

function one<T>(components: readonly T[], name: string): T {
    if (!components.length) throw new CommandError('not_found', `The node has no ${name} component`);
    if (components.length > 1) invalid(`The node has multiple ${name} components`);
    return components[0];
}

function projection(camera: Camera, cc: Engine) {
    return camera.projection === cc.Camera.ProjectionType.ORTHO ? 'orthographic' : 'perspective';
}

function cameraInfo(camera: Camera, cc: Engine) {
    const { x, y, width, height } = camera.rect;
    const target = camera.camera;
    return {
        node_uuid: camera.node.uuid, component_uuid: camera.uuid, enabled: camera.enabled,
        projection: projection(camera, cc), fov: camera.fov, ortho_height: camera.orthoHeight,
        near: camera.near, far: camera.far, priority: camera.priority, visibility: camera.visibility >>> 0,
        viewport: { x, y, width, height },
        target: target ? { width: target.width, height: target.height, texture_uuid: camera.targetTexture?.uuid ?? null } : null,
    };
}

function cameraChanges(camera: Camera, raw: unknown, cc: Engine) {
    const changes: Partial<Pick<Camera, 'projection' | 'fov' | 'orthoHeight' | 'near' | 'far' | 'priority' | 'visibility'>> = {};
    for (const [key, value] of Object.entries(objectArg(raw, 'settings'))) {
        switch (key) {
            case 'projection':
                if (value !== 'orthographic' && value !== 'perspective') invalid('projection must be orthographic or perspective');
                changes.projection = value === 'orthographic' ? cc.Camera.ProjectionType.ORTHO : cc.Camera.ProjectionType.PERSPECTIVE;
                break;
            case 'fov': changes.fov = numberIn(value, key, 1, 179); break;
            case 'ortho_height': changes.orthoHeight = numberIn(value, key, 0.000001, 1_000_000); break;
            case 'near': changes.near = numberIn(value, key, 0.000001, 1_000_000); break;
            case 'far': changes.far = numberIn(value, key, 0.000001, 1_000_000); break;
            case 'priority': changes.priority = integerIn(value, key, -0x80000000, 0x7fffffff); break;
            case 'visibility': changes.visibility = integerIn(value, key, 0, 0xffffffff); break;
            default: invalid(`Unknown camera setting ${key}`);
        }
    }
    if (!Object.keys(changes).length) invalid('settings must specify at least one camera field');
    if ((changes.near ?? camera.near) >= (changes.far ?? camera.far)) invalid('near must be less than far');
    return changes;
}

function isSupportedLight(component: Light, cc: Engine): component is SceneLight {
    return component instanceof cc.DirectionalLight || component instanceof cc.RangedDirectionalLight ||
        component instanceof cc.PointLight || component instanceof cc.SphereLight || component instanceof cc.SpotLight;
}

function lightInfo(light: SceneLight, cc: Engine) {
    const { r, g, b, a } = light.color;
    return {
        node_uuid: light.node.uuid, component_uuid: light.uuid, type: cc.js.getClassName(light), enabled: light.enabled,
        color: [r, g, b, a], intensity: 'illuminance' in light ? light.illuminance : light.luminance,
        intensity_property: 'illuminance' in light ? 'illuminance' : 'luminance',
        range: 'range' in light ? light.range : null, spot_angle: 'spotAngle' in light ? light.spotAngle : null,
    };
}

function lightChanges(light: SceneLight, raw: unknown, cc: Engine) {
    const changes: (() => void)[] = [];
    for (const [key, value] of Object.entries(objectArg(raw, 'settings'))) {
        switch (key) {
            case 'color': {
                const color = new cc.Color(...rgba(value));
                changes.push(() => { light.color = color; });
                break;
            }
            case 'intensity': {
                const intensity = numberIn(value, key, 0, 1_000_000_000);
                changes.push(() => {
                    if ('illuminance' in light) light.illuminance = intensity;
                    else light.luminance = intensity;
                });
                break;
            }
            case 'range': {
                if (!('range' in light)) invalid('range is unavailable for this light type');
                const range = numberIn(value, key, 0, 1_000_000);
                changes.push(() => { light.range = range; });
                break;
            }
            case 'spot_angle': {
                if (!('spotAngle' in light)) invalid('spot_angle is available for spot lights');
                const angle = numberIn(value, key, 2, 180);
                changes.push(() => { light.spotAngle = angle; });
                break;
            }
            default: invalid(`Unknown light setting ${key}`);
        }
    }
    if (!changes.length) invalid('settings must specify at least one light field');
    return changes;
}

function meshLimits(mesh: Mesh) {
    const min = mesh.minPosition;
    const max = mesh.maxPosition;
    if (!min || !max) throw new CommandError('not_found', 'The mesh has no position bounds');
    return { min, max };
}

function boundsDTO(bounds: geometry.AABB, cc: Engine) {
    const min = new cc.Vec3(), max = new cc.Vec3();
    bounds.getBoundary(min, max);
    return { center: xyz(bounds.center), half_extents: xyz(bounds.halfExtents), min: xyz(min), max: xyz(max) };
}

function renderCamera(camera: Camera, cc: Engine) {
    const native = camera.camera;
    if (!camera.enabledInHierarchy || !native || native.width <= 0 || native.height <= 0) {
        throw new CommandError('not_ready', 'The camera has no enabled render target');
    }
    if (camera.rect.width <= 0 || camera.rect.height <= 0 || !cc.Mat4.determinant(camera.node.worldMatrix)) {
        throw new CommandError('not_ready', 'The camera viewport or world transform is degenerate');
    }
    native.update(true);
    return native;
}

function inViewport(camera: Camera, x: number, y: number) {
    const rect = camera.rect;
    const { width, height } = camera.camera;
    return x >= rect.x * width && x <= (rect.x + rect.width) * width &&
        y >= rect.y * height && y <= (rect.y + rect.height) * height;
}

function inClip(camera: Camera, point: Vector, cc: Engine) {
    const depth = -cc.Vec3.transformMat4(new cc.Vec3(), point, camera.camera.matView).z;
    return depth >= camera.near && depth <= camera.far;
}

function pick(root: Node, camera: Camera, args: Args, cc: Engine) {
    const x = finite(args.x, 'x'), y = finite(args.y, 'y');
    renderCamera(camera, cc);
    if (!inViewport(camera, x, y)) invalid('x and y must lie within the camera viewport');
    const ray = camera.screenPointToRay(x, y);
    const point = new cc.Vec3();
    const depthAtStart = -cc.Vec3.transformMat4(new cc.Vec3(), ray.o, camera.camera.matView).z;
    const depthAfterOne = -cc.Vec3.transformMat4(new cc.Vec3(), cc.Vec3.add(new cc.Vec3(), ray.o, ray.d), camera.camera.matView).z;
    const depthPerUnit = depthAfterOne - depthAtStart;
    if (depthPerUnit <= 0 || !Number.isFinite(depthPerUnit)) {
        throw new CommandError('not_ready', 'The camera ray has no valid forward direction');
    }
    // Start at the near plane so triangles clipped by the camera cannot hide valid hits.
    const nearOffset = (camera.near - depthAtStart) / depthPerUnit;
    cc.Vec3.scaleAndAdd(ray.o, ray.o, ray.d, nearOffset);
    let closest = (camera.far - camera.near) / depthPerUnit;
    let hit = null;
    const subIndices: number[] = [];
    for (const { node } of walk(root)) {
        if (!node.activeInHierarchy || !(node.layer & camera.visibility)) continue;
        for (const renderer of node.getComponents(cc.MeshRenderer)) {
            const model = renderer.model;
            if (!renderer.enabledInHierarchy || !model?.enabled || !model.subModels.length ||
                !cc.Mat4.determinant(node.worldMatrix)) continue;
            model.updateWorldBound();
            const distance = cc.geometry.intersect.rayModel(ray, model, {
                mode: cc.geometry.ERaycastMode.CLOSEST, distance: closest, doubleSided: false, subIndices,
            });
            if (distance > 0 && distance < closest) {
                closest = distance;
                cc.Vec3.scaleAndAdd(point, ray.o, ray.d, distance);
                hit = {
                    node_uuid: node.uuid, name: node.name, component_uuid: renderer.uuid, submesh: subIndices[0],
                    point: xyz(point), distance: distance + nearOffset,
                };
            }
        }
    }
    return { camera_uuid: camera.node.uuid, hit };
}

export async function worldSceneCommand(root: Node, command: string, args: Args, cc: Engine) {
    if (args.scene_uuid !== undefined && root.uuid !== args.scene_uuid) {
        throw new CommandError('editor_error', 'The active scene changed before the 3D operation');
    }
    if (command === 'check_primitive' || command === 'finish_primitive') {
        const { shape, dims, mesh_uuid } = primitiveInput(args.primitive, args.size, args.color);
        const mesh = await nativeAsset(cc, mesh_uuid, cc.Mesh);
        if (command === 'check_primitive') return { mesh_uuid };
        const material = await nativeAsset(cc, args.material_uuid ?? DEFAULT_MATERIAL, cc.Material);
        if (cc.director.getScene() !== root) throw new CommandError('editor_error', 'The active scene changed before creating the renderer');
        const node = lookup(root, args.node_uuid);
        if (node.getComponents(cc.MeshRenderer).length) invalid('The new node already has a mesh renderer');
        const { min, max } = meshLimits(mesh);
        const scale = dims ? axesScale(dims, min, max, shape === 'plane') : null;
        const renderer = node.addComponent(cc.MeshRenderer);
        renderer.mesh = mesh;
        renderer.setSharedMaterial(material, 0);
        if (scale) node.setScale(scale.x, scale.y, scale.z);
        return { uuid: node.uuid, node_uuid: node.uuid, component_uuid: renderer.uuid, mesh_uuid, material_uuid: material.uuid,
            parent_uuid: node.parent?.uuid ?? null, primitive: shape, name: node.name };
    }
    const node = lookup(root, args.camera_uuid ?? args.node_uuid);
    switch (command) {
        case 'get_camera_3d':
        case 'set_camera_3d': {
            const camera = one(node.getComponents(cc.Camera), 'Camera');
            if (command === 'set_camera_3d') {
                const changes = cameraChanges(camera, args.settings, cc);
                if (args.apply === true) Object.assign(camera, changes);
            }
            return cameraInfo(camera, cc);
        }
        case 'get_light_3d':
        case 'set_light_3d': {
            const light = one(node.getComponents(cc.Light).filter((component) => isSupportedLight(component, cc)), 'supported Light');
            if (command === 'set_light_3d') {
                const changes = lightChanges(light, args.settings, cc);
                if (args.apply === true) changes.forEach((apply) => apply());
            }
            return lightInfo(light, cc);
        }
        case 'get_mesh_bounds_3d': {
            const renderer = one(node.getComponents(cc.MeshRenderer), 'MeshRenderer');
            const mesh = renderer.mesh;
            if (!mesh) throw new CommandError('not_found', 'The MeshRenderer has no mesh');
            const { min, max } = meshLimits(mesh);
            const local = cc.geometry.AABB.fromPoints(new cc.geometry.AABB(), min, max);
            const world = new cc.geometry.AABB();
            local.transform(node.worldMatrix, null, null, null, world);
            return { node_uuid: node.uuid, component_uuid: renderer.uuid, mesh_uuid: mesh.uuid,
                local: boundsDTO(local, cc), world: boundsDTO(world, cc) };
        }
        case 'project_world_to_screen_3d': {
            const camera = one(node.getComponents(cc.Camera), 'Camera');
            const { x, y, z } = vectorArg(args.point, 'point');
            renderCamera(camera, cc);
            const point = new cc.Vec3(x, y, z);
            const screen = camera.worldToScreen(point);
            if (![screen.x, screen.y, screen.z].every(Number.isFinite)) invalid('The point has no finite screen projection');
            return { camera_uuid: node.uuid, screen: xyz(screen), width: camera.camera.width, height: camera.camera.height,
                visible: inViewport(camera, screen.x, screen.y) && inClip(camera, point, cc) };
        }
        case 'pick_scene_3d': return pick(root, one(node.getComponents(cc.Camera), 'Camera'), args, cc);
        default: throw new CommandError('unknown_command', `Unknown Cocos 3D command: ${command}`);
    }
}

function axesScale(size: Vector, min: Vector, max: Vector, planar: boolean) {
    const x = max.x - min.x, y = max.y - min.y, z = max.z - min.z;
    if (x <= 0 || z <= 0 || (!planar && y <= 0)) throw new CommandError('editor_error', 'The built-in mesh has degenerate bounds');
    return { x: size.x / x, y: planar ? 1 : size.y / y, z: size.z / z };
}
