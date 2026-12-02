const assert = require('node:assert/strict');
const { test } = require('node:test');
const { editorCommands } = require('../dist/editor-commands');
const { CommandError } = require('../dist/command-error');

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
        if (command === 'begin-recording') return 42;
        if (command === 'end-recording') return;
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
        ['scene', 'begin-recording', 'node'],
        ['scene', 'set-property', { uuid: 'node', path: 'name', dump: { type: 'String', value: 'After' }, record: false }],
        ['scene', 'end-recording', 42],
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

test('open checks for affirmative clean state after reading active identity', async () => {
    const calls = [];
    const selected = { uuid: 'other', url: 'db://assets/Other.scene', type: 'cc.SceneAsset' };
    const request = async (_target, command) => {
        calls.push(command);
        if (command === 'query-asset-info') return selected;
        if (command === 'query-dirty') return undefined;
        assert.fail('Unexpected editor request ' + command);
    };
    const scene = async () => { calls.push('identity'); return { scene_ready: true, scene_uuid: 'current' }; };
    await assert.rejects(() => editorCommands(request, scene).open_scene({ asset_url: selected.url }), { code: 'editor_error' });
    assert.deepEqual(calls, ['query-asset-info', 'identity', 'query-dirty']);
});

test('save refuses if the active scene changed during asset resolution', async () => {
    let current = 'initial';
    const request = async (_target, command) => {
        if (command === 'query-asset-info') {
            current = 'other';
            return { uuid: 'initial', url: 'db://assets/Main.scene', type: 'cc.SceneAsset' };
        }
        assert.fail('Unexpected editor request ' + command);
    };
    const scene = async () => ({ scene_ready: true, scene_uuid: current });
    await assert.rejects(() => editorCommands(request, scene).save_scene(), { code: 'editor_error' });
});

test('delete refuses to claim missing UUID means success after a scene switch', async () => {
    let current = 'initial';
    const request = async (_target, command) => {
        if (command === 'query-node') return { name: { value: 'Node' } };
        if (command === 'remove-node') { current = 'other'; return; }
        assert.fail('Unexpected editor request ' + command);
    };
    const scene = async (command) => {
        if (command === 'identity') return { scene_ready: true, scene_uuid: current };
        if (current === 'other') throw new CommandError('not_found', 'The node belongs to a different scene');
        return { uuid: 'node', name: 'Node' };
    };
    await assert.rejects(() => editorCommands(request, scene).delete_node({ node_uuid: 'node' }), {
        code: 'unknown_outcome', message: /active scene changed/i,
    });
});
