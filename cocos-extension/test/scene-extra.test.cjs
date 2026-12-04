const assert = require('node:assert/strict');
const { test } = require('node:test');
const { sceneExtraCommand } = require('../dist/scene-extra');

function node(uuid, name, children = []) {
    const xyz = { x: 0, y: 0, z: 0 };
    const value = {
        uuid, name, children, active: true, activeInHierarchy: true, layer: 1, components: [],
        position: { ...xyz }, eulerAngles: { ...xyz }, scale: { x: 1, y: 1, z: 1 },
        rotation: { ...xyz, w: 1 }, constructor: {},
    };
    for (const child of children) child.parent = value;
    return value;
}

test('scene paths round-trip duplicate and separator-bearing node names', () => {
    const scene = node('scene', 'Main', [node('one', 'A/B'), node('two', 'A/B')]);
    for (const uuid of ['one', 'two']) {
        const { path } = sceneExtraCommand(scene, 'get_node_path', { node_uuid: uuid });
        assert.equal(sceneExtraCommand(scene, 'resolve_node_path', { path }).uuid, uuid);
    }
    assert.throws(() => sceneExtraCommand(scene, 'resolve_node_path', { path: '/A%2FB' }), { code: 'ambiguous_path' });
});

test('scene snapshots distinguish renames from additions and ignore caller object member order', () => {
    const scene = node('scene', 'Main', [node('one', 'Old')]);
    const baseline = sceneExtraCommand(scene, 'capture_scene_snapshot', {}).snapshot;
    scene.children[0].name = 'New';
    scene.children.push(node('two', 'Added'));
    scene.children[1].parent = scene;
    const diff = sceneExtraCommand(scene, 'diff_scene_snapshot', { snapshot: baseline });
    assert.deepEqual(diff.added, ['two']);
    assert.deepEqual(diff.removed, []);
    assert.deepEqual(diff.changed.map(({ uuid, fields }) => ({ uuid, fields })), [{ uuid: 'one', fields: ['name'] }]);
});

test('scene contracts distinguish failures from invalid assertions', () => {
    const scene = node('scene', 'Main', [node('one', 'Subject')]);
    const result = sceneExtraCommand(scene, 'verify_scene_contract', {
        contract: {
            presence: { node_uuid: 'one', exists: true },
            inactive: { node_uuid: 'one', active: false },
            absence: { node_uuid: 'missing', exists: false },
        },
    });
    assert.equal(result.passed, 2);
    assert.equal(result.failed, 1);
    assert.throws(() => sceneExtraCommand(scene, 'verify_scene_contract', {
        contract: { typo: { node_uuid: 'one', enabled: false } },
    }), { code: 'invalid_argument' });
    assert.throws(() => sceneExtraCommand(scene, 'call_method', { node_uuid: 'one', method: 'destroy' }), {
        code: 'invalid_argument',
    });
});

test('wide child pages recover duplicate IDs and reject membership or order changes', () => {
    const children = Array.from({ length: 205 }, (_, i) => node(`child-${i}`, 'A/B'));
    const scene = node('scene', 'Main', children);
    const page = (cursor = '') => sceneExtraCommand(scene, 'get_node_children', { node_uuid: scene.uuid, cursor });
    const first = page();
    assert.equal(first.nodes.length, 200);
    const last = page(first.next_cursor);
    assert.deepEqual([...first.nodes, ...last.nodes].map(child => child.uuid), children.map(child => child.uuid));
    assert.equal(last.truncated, false);
    assert.equal(last.next_cursor, undefined);
    const changes = [
        () => children.reverse(),
        () => children.pop(),
        () => children.push(node('child-new', 'A/B')),
    ];
    for (const change of changes) {
        const { next_cursor } = page();
        change();
        assert.throws(() => page(next_cursor), { code: 'stale_cursor' });
    }
});
