const assert = require('node:assert/strict');
const test = require('node:test');
const {executeBatch} = require('../dist/batch');

function fixture(rollbackFails) {
    const node = {name: {value: 'Before'}, active: {value: true}};
    const closed = [];
    async function request(pkg, cmd, arg) {
        if (cmd === 'query-node') return structuredClone(node);
        if (cmd === 'begin-recording') return 42;
        if (cmd === 'set-property') {
            if (arg.dump.value === false || (rollbackFails && arg.dump.value === 'Before')) return false;
            node[arg.path].value = arg.dump.value;
            return true;
        }
        closed.push(cmd);
    }
    const ctx = {request, validate: (_, args) => args, enabled: async () => {},
        requireReady: async () => {}, expectedBuild: 'fixture',
        scene: async () => ({scene_uuid: 'scene', scene_ready: true, scene_build_id: 'fixture'}), work: {beforeWrite() {}, assertActive() {}}};
    return {node, closed, ctx};
}
const edits = [{cmd:'rename_node', args:{node_uuid:'node', name:'After'}},
    {cmd:'set_node_active', args:{node_uuid:'node', active:false}}];
test('restores previous changes when a middle batch edit fails', async () => {
    const {node, closed, ctx} = fixture(false);
    await assert.rejects(executeBatch(edits, ctx), {code:'editor_error'});
    assert.equal(node.name.value, 'Before');
    assert.deepEqual(closed, ['cancel-recording']);
});
test('retains the undo record if batch rollback itself fails', async () => {
    const {closed, ctx} = fixture(true);
    await assert.rejects(executeBatch(edits, ctx), {code:'unknown_outcome'});
    assert.deepEqual(closed, ['end-recording']);
});
test('rejects explicit null args before any access', async () => {
    await assert.rejects(executeBatch([{cmd:'get_scene_tree', args:null}], {}), {code:'invalid_argument'});
});

test('a stale scene build blocks a batch before the first edit', async () => {
    const {ctx, node, closed} = fixture(false);
    ctx.expectedBuild = 'new-build';
    await assert.rejects(executeBatch(edits, ctx), {code:'not_ready'});
    assert.equal(node.name.value, 'Before');
    assert.deepEqual(closed, []);
});
