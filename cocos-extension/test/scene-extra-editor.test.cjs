const assert = require('node:assert/strict');
const { test } = require('node:test');
const { sceneExtraEditorCommands } = require('../dist/scene-extra-editor');
const { serializedAssetReferences } = require('../dist/scene-extra-verify');

function fixture({ setFailure } = {}) {
    const calls = [];
    const dump = {
        uuid: { value: 'node' }, locked: { value: false },
        position: { value: { x: 0, y: 0, z: 0 }, type: 'cc.Vec3' },
        scale: { value: { x: 1, y: 1, z: 1 }, type: 'cc.Vec3' },
    };
    let mutationCount = 0;
    const commands = sceneExtraEditorCommands(async (pkg, name, ...args) => {
        calls.push([pkg, name, ...args]);
        switch (name) {
            case 'query-node': return structuredClone(dump);
            case 'begin-recording': return 17;
            case 'end-recording':
            case 'cancel-recording': return true;
            case 'set-property': {
                const [operation] = args;
                dump[operation.path] = operation.dump;
                return ++mutationCount === setFailure ? false : true;
            }
            default: throw new Error('Unexpected request ' + name);
        }
    }, async (name, args) => {
        if (name === 'identity') return { scene_ready: true, scene_uuid: 'scene' };
        if (name === 'get_node_properties') {
            assert.equal(args.node_uuid, 'node');
            return { uuid: 'node' };
        }
        throw new Error('Unexpected scene request ' + name);
    });
    return { commands, calls, dump };
}

test('transform write shares one undo recording and skips a no-op', async () => {
    const { commands, calls } = fixture();
    const transform = { position: [1, 2, 3], scale: [2, 2, 2] };
    const response = await commands.set_transform({ node_uuid: 'node', transform });
    assert.deepEqual(response, { uuid: 'node', properties: {
        position: { x: 1, y: 2, z: 3 }, scale: { x: 2, y: 2, z: 2 },
    } });
    const undoCalls = () => calls.map(([, message]) => message).filter((message) => message.endsWith('recording'));
    assert.deepEqual(undoCalls(), ['begin-recording', 'end-recording']);
    await commands.set_transform({ node_uuid: 'node', transform });
    assert.deepEqual(undoCalls(), ['begin-recording', 'end-recording']);
});

test('transform confirmation failure restores original fields in reverse order', async () => {
    const { commands, calls, dump } = fixture({ setFailure: 2 });
    await assert.rejects(commands.set_transform({ node_uuid: 'node', transform: { position: [1, 2, 3], scale: [2, 2, 2] } }), {
        code: 'editor_error',
    });
    assert.deepEqual(dump.position.value, { x: 0, y: 0, z: 0 });
    assert.deepEqual(dump.scale.value, { x: 1, y: 1, z: 1 });
    assert.deepEqual(calls.filter(([, operation]) => operation === 'set-property').map(([, , { path }]) => path),
        ['position', 'scale', 'scale', 'position']);
    assert.deepEqual(calls.at(-1), ['scene', 'cancel-recording', 17]);
});

test('saved scene dependency traversal only accepts UUID references, including nested array values', () => {
    const references = serializedAssetReferences(JSON.stringify([
        { internal: { __id__: 2 }, label: 'ignore', prefab: { __uuid__: 'prefab' } },
        { clip: [{ __uuid__: 'clip' }, { __uuid__: 'prefab' }] },
    ])).sort();
    assert.deepEqual(references, ['clip', 'prefab']);
});

test('missing and invalid active-scene asset references contribute to the error count', async () => {
    const { verifySceneHandlers } = require('../dist/scene-extra-verify');
    const present = 'fbaa710b-5ed1-4b79-9c73-8862c61ca5a3';
    const missing = '87a0be12-6d51-47cc-a076-e3c7832b76ae';
    const invalid = '8a78d991-0391-4142-a721-da90e58cb172';
    const handlers = verifySceneHandlers(async (pkg, command, uuid) => {
        if (pkg === 'scene' && command === 'query-dirty') return true;
        if (pkg === 'asset-db' && command === 'query-ready') return true;
        if (pkg === 'scene' && command === 'query-node') return {
            components: [present, missing, invalid, missing].map((uuid) => ({ type: 'cc.Prefab', value: { uuid } })),
        };
        assert.equal(pkg, 'asset-db');
        assert.equal(command, 'query-asset-info');
        if (uuid === missing) return null;
        return { uuid, invalid: uuid === invalid };
    }, async (command) => {
        if (command === 'identity') return { scene_ready: true, scene_uuid: 'scene' };
        if (command === 'sceneextra:asset_descriptor_types') return ['cc.Prefab'];
        assert.equal(command, 'sceneextra:inspect_scene_reference_targets');
        return { node_uuids: ['fixture-node'], missing_script_node_uuids: [] };
    });
    const result = await handlers.validate_references();
    assert.equal(result.errors, 2);
    assert.equal(result.checked, 3);
    assert.equal(result.complete, false);
    assert.deepEqual(result.issues.map(({ issue }) => issue), ['missing_asset', 'invalid_asset']);
});
