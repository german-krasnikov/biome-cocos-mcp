const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtemp, realpath, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { connection, discover } = require('./live-acceptance.cjs');
const main = require('../dist/main');
const { build_id: build } = require('../dist/build-id.json');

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

async function fixture(t) {
    const project = await realpath(await mkdtemp(join(tmpdir(), 'scene-readiness-')));
    const calls = { readiness: 0, identities: 0, writes: 0, materialWrites: 0, effectLookups: 0 };
    const creator = {
        ready: async () => true,
        identity: { scene_ready: true, scene_build_id: build, scene_uuid: 'scene' },
    };
    global.Editor = {
        App: { version: '3.8.8' },
        Project: { path: project },
        Message: { async request(channel, command, argument) {
            if (channel === 'asset-db') {
                if (command === 'query-assets') return [];
                if (command === 'query-asset-info') return argument === 'db://assets/Project.effect'
                    ? { uuid: 'local-effect', url: argument, type: 'cc.EffectAsset' } : null;
                if (command === 'create-asset') {
                    calls.materialWrites++;
                    return { uuid: 'material', url: argument, type: 'cc.Material' };
                }
            }
            assert.equal(channel, 'scene');
            switch (command) {
                case 'query-is-ready':
                    calls.readiness++;
                    return creator.ready();
                case 'execute-scene-script':
                    if (argument.args[0] === 'identity') {
                        calls.identities++;
                        return { result: creator.identity };
                    }
                    if (argument.args[0] === 'media:effect') {
                        calls.effectLookups++;
                        return { result: { uuid: 'builtin' } };
                    }
                    assert.equal(argument.args[0], 'get_node_properties');
                    return { result: { uuid: 'created', name: 'Child' } };
                case 'create-node':
                    calls.writes++;
                    return 'created';
                default:
                    throw new Error('Unexpected Creator request ' + command);
            }
        } },
    };
    let client;
    t.after(async () => {
        client?.close();
        await main.unload();
        delete global.Editor;
        await rm(project, { recursive: true, force: true });
    });
    await main.load();
    client = await connection((await discover(project)).port);
    await client.call('hello');
    return { client, calls, creator, project };
}

function deferred() {
    let resolve;
    const promise = new Promise((done) => { resolve = done; });
    return { promise, resolve };
}

test('a scene command waits for the real IPC after the quick status budget expires', async (t) => {
    const { client, calls, creator } = await fixture(t);
    const { promise: entered, resolve: onEnter } = deferred();
    const { promise: ready, resolve: unblock } = deferred();
    creator.ready = () => { onEnter(); return ready; };
    let command;
    try {
        command = client.call('create_node', { name: 'Child' });
        void command.catch(() => {});
        await Promise.race([entered, command]);
        const status = await main.methods.getStatus();
        assert.equal(status.scene_ready, false);
        assert.match(status.last_error, /IPC is still starting/);
        assert.equal(calls.writes, 0);
    } finally {
        unblock(true);
    }
    assert.deepEqual(await command, { uuid: 'created', name: 'Child' });
    assert.equal(calls.writes, 1);
});

test('scene dispatch waits on native false but rejects a wrong build or missing active scene', async (t) => {
    const { client, calls, creator } = await fixture(t);
    const { readiness } = calls;
    creator.ready = async () => calls.readiness > readiness + 1;
    assert.deepEqual(await client.call('create_node', { name: 'Child' }), { uuid: 'created', name: 'Child' });
    assert.equal(calls.readiness, readiness + 2);
    assert.equal(calls.writes, 1);

    creator.identity.scene_build_id = 'wrong build';
    await assert.rejects(client.call('create_node', { name: 'Child' }), { code: 'not_ready', message: /build/ });
    creator.identity = { scene_ready: false, scene_build_id: build, scene_uuid: null };
    await assert.rejects(client.call('create_node', { name: 'Child' }), { code: 'not_ready', message: /active scene/ });
    assert.equal(calls.readiness, readiness + 4);
    assert.equal(calls.writes, 1);

    const { identities } = calls;
    assert.deepEqual(await client.call('list_assets'), { assets: [], truncated: false });
    assert.equal(calls.readiness, readiness + 4);
    assert.equal(calls.identities, identities);
});

test('a disconnected command cannot dispatch a write when its readiness IPC later completes', async (t) => {
    const { client, calls, creator } = await fixture(t);
    const { promise: entered, resolve: onEnter } = deferred();
    const { promise: ready, resolve: unblock } = deferred();
    creator.ready = () => { onEnter(); return ready; };
    const command = client.call('create_node', { name: 'Child' });
    void command.catch(() => {});
    await Promise.race([entered, command]);
    client.close();
    await assert.rejects(command, /connection closed/);
    try {
        assert.equal((await main.methods.getStatus()).state, 'Listen');
    } finally {
        unblock(true);
    }
    await delay(50);
    assert.equal(calls.writes, 0);
});

test('only built-in effect material creation requires the matching scene build', async (t) => {
    const { client, calls, creator } = await fixture(t);
    const args = { path: 'db://assets/Probe.mtl', shader: 'builtin-standard' };
    creator.identity.scene_build_id = 'stale-build';
    await assert.rejects(client.call('create_material', args), { code: 'not_ready', message: /build/ });
    assert.equal(calls.effectLookups, 0);
    assert.equal(calls.materialWrites, 0);

    const probes = calls.readiness;
    assert.equal((await client.call('create_material', {
        ...args, shader: 'db://assets/Project.effect',
    })).type, 'cc.Material');
    assert.equal(calls.readiness, probes);
    assert.equal(calls.materialWrites, 1);

    creator.identity.scene_build_id = build;
    assert.equal((await client.call('create_material', args)).type, 'cc.Material');
    assert.equal(calls.effectLookups, 1);
    assert.equal(calls.materialWrites, 2);
});

test('a timed-out scene readiness probe releases editor work and cannot dispatch later', async (t) => {
    const { client, calls, creator, project } = await fixture(t);
    const realSetTimeout = global.setTimeout;
    t.mock.method(global, 'setTimeout', (callback, ms, ...args) =>
        realSetTimeout(callback, ms === 20_000 ? 100 : ms, ...args));
    const { promise: pending, resolve } = deferred();
    creator.ready = () => pending;
    await assert.rejects(client.call('create_node', { name: 'Never' }), { code: 'editor_timeout' });
    assert.equal(calls.writes, 0);
    assert.deepEqual(await client.call('list_assets'), { assets: [], truncated: false });

    creator.ready = async () => true;
    await main.methods.restartBridge();
    const fresh = await connection((await discover(project)).port);
    t.after(() => fresh.close());
    assert.equal((await fresh.call('hello')).scene_ready, true);
    assert.equal((await fresh.call('create_node', { name: 'Child' })).uuid, 'created');
    resolve(true);
    await delay(50);
    assert.equal(calls.writes, 1);
});

test('restart retires a stalled diagnostic probe before the new bridge handshakes', async (t) => {
    const { client, calls, creator, project } = await fixture(t);
    const realSetTimeout = global.setTimeout;
    t.mock.method(global, 'setTimeout', (callback, ms, ...args) =>
        realSetTimeout(callback, ms === 1500 ? 100 : ms, ...args));
    const { promise: pending, resolve } = deferred();
    t.after(() => resolve(true));
    creator.ready = () => pending;
    const diagnostic = await main.methods.getStatus();
    assert.equal(diagnostic.scene_ready, false);
    assert.match(diagnostic.last_error, /IPC is still starting/);
    const before = calls.readiness;
    creator.ready = async () => true;
    const restarted = await main.methods.restartBridge();
    assert.equal(restarted.scene_ready, true);
    assert.equal(calls.readiness, before + 1);

    client.close();
    const fresh = await connection((await discover(project)).port);
    t.after(() => fresh.close());
    assert.equal((await fresh.call('hello')).scene_ready, true);
});
