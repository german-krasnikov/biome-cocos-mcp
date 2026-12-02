const assert = require('node:assert/strict');
const test = require('node:test');
const { worldEditorCommands } = require('../dist/world-editor');
const { worldSceneCommand } = require('../dist/world-scene');
const { primitiveInput } = require('../dist/world-input');

test('3D primitive inputs use the pinned native assets and validate before editing', () => {
    assert.deepEqual(primitiveInput('box', [1, 2, 3], [0, 100, 255, 255]), {
        shape: 'box',
        mesh_uuid: '1263d74c-8167-4928-91a6-4e2672411f47@a804a',
        dims: { x: 1, y: 2, z: 3 },
        tint: [0, 100, 255, 255],
    });
    for (const parameters of [
        ['invalid', null, null],
        ['box', [1, 2, 0], null],
        ['box', [1, 2, Infinity], null],
        ['box', [1, 2, 3], [-1, 100, 255, 255]],
        ['sphere', null, [0.5, 0, 0, 255]],
    ]) {
        assert.throws(() => primitiveInput(...parameters), { code: 'invalid_argument' });
    }
});

test('3D settings validate before recording and commit against the same active scene', async () => {
    const calls = [];
    const request = async (pkg, command, argument) => {
        if (command === 'query-node') return { locked: { value: false } };
        calls.push([pkg, command, argument]);
        return command === 'begin-recording' ? 77 : undefined;
    };
    const scene = async (command, args) => {
        if (command === 'identity') return { scene_ready: true, scene_uuid: 'world' };
        if (command === 'media:node') return { uuid: args.location, components: [] };
        calls.push([command, args]);
        return { projection: 'orthographic' };
    };
    const handlers = worldEditorCommands(request, scene);
    const input = { node_uuid: 'camera', settings: { projection: 'orthographic', ortho_height: 5 } };
    const args = { ...input, scene_uuid: 'world' };
    assert.deepEqual(await handlers.set_camera_3d(input), { projection: 'orthographic' });
    assert.deepEqual(calls, [
        ['world:set_camera_3d', args],
        ['scene', 'begin-recording', 'camera'],
        ['world:set_camera_3d', { ...args, apply: true }],
        ['scene', 'end-recording', 77],
    ]);
});

test('3D settings leave native objects untouched on invalid or stale input', async () => {
    const camera = {
        near: 1, far: 100, rect: { x: 0, y: 0, width: 1, height: 1 }, priority: 2, projection: 1,
    };
    const node = { uuid: 'camera', children: [], getComponents: () => [camera] };
    camera.node = node;
    const root = { uuid: 'world', children: [node] };
    const cc = { Camera: { ProjectionType: { ORTHO: 0, PERSPECTIVE: 1 } } };
    const set = (settings, scene_uuid = 'world') => worldSceneCommand(root, 'set_camera_3d',
        { node_uuid: 'camera', scene_uuid, settings, apply: true }, cc);
    await assert.rejects(() => set({ priority: 12, near: 99, far: 50 }), { code: 'invalid_argument' });
    await assert.rejects(() => set({ priority: 12 }, 'different'), { code: 'editor_error' });
    assert.equal(camera.priority, 2);
    assert.equal(camera.near, 1);
    assert.equal(camera.far, 100);
});

test('interrupted 3D creation rolls back its confirmed node and material with the lane still held', async () => {
    const { CommandError } = require('../dist/command-error');
    let active = true;
    let node = false;
    let material;
    const mutations = [];
    const timeout = () => {
        if (!active) throw new CommandError('editor_timeout', 'Request interrupted');
    };
    const scene = async (command) => {
        if (command === 'identity') return { scene_ready: true, scene_uuid: 'world' };
        if (command === 'media:effect') return { uuid: 'shader' };
        if (command === 'world:finish_primitive') {
            active = false;
            return { node_uuid: 'created' };
        }
        if (command === 'get_node_properties' && !node) throw new CommandError('not_found', 'Node absent');
        return {};
    };
    const request = async (pkg, command, argument) => {
        switch (command) {
            case 'query-asset-info': return material;
            case 'create-asset':
                material = { uuid: 'created-material', type: 'cc.Material', url: argument };
                mutations.push([pkg, command, material.uuid]);
                return material;
            case 'query-node': return { locked: { value: false } };
            case 'create-node':
                node = true;
                mutations.push([pkg, command, 'created']);
                return 'created';
            case 'begin-recording': return 93;
            case 'end-recording':
                mutations.push([pkg, command, argument]);
                return undefined;
            case 'remove-node':
                node = false;
                mutations.push([pkg, command, argument.uuid]);
                return undefined;
            case 'delete-asset':
                mutations.push([pkg, command, material.uuid]);
                material = undefined;
                return undefined;
            default: throw new Error('Unexpected request: ' + command);
        }
    };
    const handlers = worldEditorCommands(request, scene, { assertActive: timeout, beforeWrite: timeout });
    await assert.rejects(() => handlers.create_primitive_3d({
        name: 'Temporary', primitive: 'box', parent_uuid: '', size: null, color: [10, 20, 30, 255],
    }), { code: 'editor_timeout' });
    assert.deepEqual(mutations, [
        ['asset-db', 'create-asset', 'created-material'],
        ['scene', 'create-node', 'created'],
        ['scene', 'end-recording', 93],
        ['scene', 'remove-node', 'created'],
        ['asset-db', 'delete-asset', 'created-material'],
    ]);
    assert.equal(node, false);
    assert.equal(material, undefined);
});
