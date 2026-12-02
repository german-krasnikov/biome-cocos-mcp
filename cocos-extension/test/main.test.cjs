const assert = require('node:assert/strict');
const { test } = require('node:test');
const main = require('../dist/main');

test('uses defaults and rejects values outside the generated tool contract', () => {
    assert.deepEqual(main.validateArgs('get_scene_tree', {}), {
        depth: 3, format: 'json', root_id: '', max_nodes: 1000, include_ids: false,
    });
    assert.deepEqual(main.validateArgs('list_assets', {}), { path: 'db://assets', pattern: '' });
    assert.throws(() => main.validateArgs('get_scene_tree', { depth: true }), { code: 'invalid_argument' });
    assert.throws(() => main.validateArgs('create_node', { name: 'Child', parent: '' }), { code: 'invalid_argument' });
    assert.throws(() => main.validateArgs('rename_node', { node_uuid: 'uuid' }), { code: 'invalid_argument' });
});

test('panel status exposes unavailable scene without failing the IPC request', async () => {
    global.Editor = {
        App: { version: '3.8.8' },
        Message: { request: async () => false },
    };
    try {
        const status = await main.methods.getStatus();
        assert.equal(status.scene_ready, false);
        assert.equal(status.scene_build_id, null);
        assert.equal(status.state, 'Down');
        assert.equal(status.port, null);
        assert.match(status.last_error, /not ready/);
        assert.equal(status.main_build_id, require('../dist/build-id.json').build_id);
    } finally {
        delete global.Editor;
    }
});

test('status returns during an unresponsive startup IPC without piling up probes', async () => {
    let calls = 0;
    let resolve;
    global.Editor = {
        App: { version: '3.8.8' },
        Message: { request: () => { calls++; return new Promise((done) => { resolve = done; }); } },
    };
    try {
        const [first, second] = await Promise.race([
            Promise.all([main.methods.getStatus(), main.methods.getStatus()]),
            new Promise((_, reject) => {
                const timer = setTimeout(() => reject(new Error('Status did not return during startup')), 2750);
                timer.unref();
            }),
        ]);
        assert.equal(calls, 1);
        assert.equal(first.scene_ready, false);
        assert.equal(second.scene_ready, false);
    } finally {
        resolve?.(false);
        delete global.Editor;
    }
});
