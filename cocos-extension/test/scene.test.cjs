const assert = require('node:assert/strict');
const { test } = require('node:test');
const { sceneCommand } = require('../dist/scene');

const vector = { x: 1, y: 2, z: 3 };
function node(uuid, name, children = []) {
    return { uuid, name, children, active: true, position: vector, eulerAngles: vector, scale: vector, components: [] };
}
const scene = node('scene', 'Main', [node('a', 'Root', [node('b', 'Twin')]), node('c', 'Twin')]);

test('depth zero returns root and duplicate names remain distinct', () => {
    const tree = sceneCommand(scene, 'get_scene_tree', { depth: 0 });
    assert.deepEqual(tree.root, { uuid: 'scene', name: 'Main', active: true, children: [] });
    assert.deepEqual(sceneCommand(scene, 'find_nodes', { pattern: 'Tw?n' }).nodes, [
        { uuid: 'b', name: 'Twin', path: 'Root/Twin' }, { uuid: 'c', name: 'Twin', path: 'Twin' },
    ]);
});

test('serializes local transforms and reports an unknown UUID', () => {
    const result = sceneCommand(scene, 'get_node_properties', { node_uuid: 'b' });
    assert.deepEqual(result, { uuid: 'b', name: 'Twin', active: true, position: vector, rotation_euler: vector, scale: vector, components: [] });
    assert.throws(() => sceneCommand(scene, 'get_node_properties', { node_uuid: 'absent' }), /absent/);
});

test('bounded tree is explicit and inactive child active flag stays local', () => {
    const many = Array.from({ length: 1_100 }, (_, i) => node(String(i), 'Node'));
    many[0].active = false;
    const tree = sceneCommand(node('scene', 'Main', many), 'get_scene_tree', { depth: 1 });
    assert.equal(tree.truncated, true);
    assert.equal(tree.root.children.length, 999);
    assert.equal(tree.root.children[0].active, false);
});
