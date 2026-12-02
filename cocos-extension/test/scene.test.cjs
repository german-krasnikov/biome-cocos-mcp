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

test('editor helper subtrees are absent from tree, search and direct UUID reads', () => {
    class FixtureNode {
        static Flags = { DontSave: 8, HideInHierarchy: 1024 };
        constructor(uuid, name, children = [], hideFlags = 0) {
            Object.assign(this, node(uuid, name, children), { hideFlags });
        }
    }
    const hidden = new FixtureNode('helper', 'Helper', [
        new FixtureNode('injected', 'Injected'),
    ], FixtureNode.Flags.HideInHierarchy);
    const visible = new FixtureNode('public', 'Public');
    const active = new FixtureNode('scene', 'Test', [hidden, visible, new FixtureNode('unsaved', 'Unsaved', [], 8)]);
    assert.deepEqual(sceneCommand(active, 'get_scene_tree', { depth: 2 }).root.children.map(({ name }) => name), ['Public']);
    assert.deepEqual(sceneCommand(active, 'find_nodes', { pattern: '*' }).nodes.map(({ name }) => name), ['Public']);
    assert.throws(() => sceneCommand(active, 'get_node_properties', { node_uuid: 'injected' }), { code: 'not_found' });
});
