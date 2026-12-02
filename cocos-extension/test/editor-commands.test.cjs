const assert = require('node:assert/strict');
const { test } = require('node:test');
const { editorCommands } = require('../dist/editor-commands');

function fake({ dirty = false } = {}) {
    const calls = [];
    let name = 'Before';
    let active = 'initial';
    const sceneAsset = { uuid: 'other', url: 'db://assets/Other.scene', type: 'cc.SceneAsset' };
    const request = async (target, command, argument) => {
        calls.push([target, command, argument]);
        if (command === 'query-asset-info') return sceneAsset;
        if (command === 'query-dirty') return dirty;
        if (command === 'open-scene') { active = argument; return; }
        if (command === 'query-node') return { name: { type: 'String', value: name } };
        if (command === 'set-property') { name = argument.dump.value; return true; }
        assert.fail('Unexpected editor request ' + command);
    };
    const scene = async (command, args) => {
        if (command === 'identity') return { scene_ready: true, scene_uuid: active };
        if (args.node_uuid === 'node') return { uuid: 'node', name };
        throw new Error('Node is not available');
    };
    return { commands: editorCommands(request, scene), calls };
}

test('renaming records undo and reads updated state', async () => {
    const { commands, calls } = fake();
    assert.deepEqual(await commands.rename_node({ node_uuid: 'node', name: 'After' }), { uuid: 'node', name: 'After' });
    assert.deepEqual(calls, [
        ['scene', 'query-node', 'node'],
        ['scene', 'set-property', { uuid: 'node', path: 'name', dump: { type: 'String', value: 'After' }, record: true }],
    ]);
});

test('open refuses dirty scenes and confirms the asset UUID when clean', async () => {
    const { commands, calls } = fake({ dirty: true });
    const args = { asset_url: 'db://assets/Other.scene' };
    await assert.rejects(() => commands.open_scene(args), { code: 'dirty_scene' });
    assert.equal(calls.some((call) => call[1] === 'open-scene'), false);
    assert.deepEqual(await fake().commands.open_scene(args), { uuid: 'other', url: args.asset_url });
});

test('resolves exact asset UUIDs inside the project asset database', async () => {
    const uuid = '4fa0c820-429c-5f5a-b680-4466e1d93c7f';
    const find = (url) => editorCommands(async () => ({
        uuid, url, type: 'cc.SceneAsset', name: 'Other', importer: 'scene', isDirectory: false,
    }), async () => ({}));
    const result = await find('db://assets/Other.scene').get_asset_info({ asset_url: uuid });
    assert.equal(result.uuid, uuid);
    assert.equal(result.url, 'db://assets/Other.scene');
    await assert.rejects(() => find('db://internal/scene').get_asset_info({ asset_url: uuid }), { code: 'not_found' });
});
