const assert = require('node:assert/strict');
const { once } = require('node:events');
const { mkdtemp, readdir, readFile, rm } = require('node:fs/promises');
const { createConnection, createServer } = require('node:net');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { test } = require('node:test');
const { Bridge } = require('../dist/session');
const { decodeFrames, encodeFrame } = require('../dist/transport');

async function call(socket, request) {
    const response = new Promise((resolve) => socket.once('data', decodeFrames(resolve)));
    socket.write(encodeFrame(request));
    return response;
}

test('discovery and Up belong to a live, successfully handshaken session', async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'biome-session-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    const bridge = new Bridge(project, 0, async (cmd) => ({ cmd }));
    t.after(() => bridge.stop());
    await bridge.start();
    assert.equal(bridge.state, 'Listen');
    const directory = join(project, 'temp', 'biome-mcp');
    const [file] = await readdir(directory);
    const discovery = JSON.parse(await readFile(join(directory, file)));
    assert.deepEqual(discovery, { project_path: project, port: bridge.port, pid: process.pid, generation: bridge.generation });
    const socket = createConnection(bridge.port, '127.0.0.1');
    t.after(() => socket.destroy());
    await once(socket, 'connect');
    assert.equal((await call(socket, { id: 1, cmd: 'read', args: {} })).error.code, 'handshake_required');
    assert.deepEqual(await call(socket, { id: 2, cmd: 'hello', args: {} }), { id: 2, result: { cmd: 'hello' } });
    assert.equal(bridge.state, 'Up');
    await bridge.stop();
    assert.equal(bridge.state, 'Down');
    assert.deepEqual(await readdir(directory), []);
});

test('bind collision leaves a diagnosable Down state without discovery', async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'biome-bind-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    const occupied = createServer().listen(0, '127.0.0.1');
    t.after(() => occupied.close());
    await once(occupied, 'listening');
    const bridge = new Bridge(project, occupied.address().port, async () => ({}));
    await bridge.start();
    assert.equal(bridge.state, 'Down');
    assert.match(bridge.lastError, /EADDRINUSE/);
});

async function client(bridge) {
    const socket = createConnection(bridge.port, '127.0.0.1');
    const responses = new Map();
    let id = 0;
    socket.on('data', decodeFrames((response) => {
        responses.get(response.id)?.(response);
        responses.delete(response.id);
    }));
    await once(socket, 'connect');
    return {
        socket,
        request(cmd, args = {}) {
            return new Promise((resolve) => {
                responses.set(++id, resolve);
                socket.write(encodeFrame({ id, cmd, args }));
            });
        },
    };
}

test('editor request bytes are limited across clients, independently of status', { timeout: 2500 }, async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'biome-queue-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    let release;
    const pending = new Promise((resolve) => { release = resolve; });
    let enter;
    const entered = new Promise((resolve) => { enter = resolve; });
    const bridge = new Bridge(project, 0, async (cmd) => {
        if (cmd === 'hello' || cmd === 'get_editor_status') return {};
        enter();
        return pending;
    });
    t.after(async () => { release({}); await bridge.stop(); });
    await bridge.start();
    const [first, second] = await Promise.all([client(bridge), client(bridge)]);
    await Promise.all([first.request('hello'), second.request('hello')]);
    void first.request('read', { padding: 'x'.repeat(6_000_000) });
    await entered;
    assert.deepEqual((await second.request('get_editor_status')).result, {});
    const rejected = once(second.socket, 'close');
    void second.request('read', { padding: 'x'.repeat(6_000_000) });
    await rejected;
});

test('restart fences a timed-out write while fresh hello and status remain available', { timeout: 2500 }, async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'biome-restart-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    let wrote = 0;
    let unblock;
    let retired;
    const entered = new Promise((resolve) => { retired = resolve; });
    const pending = new Promise((resolve) => { unblock = resolve; });
    const bridge = new Bridge(project, 0, async (cmd, _args, work) => {
        if (cmd !== 'write') return { generation: bridge.generation };
        work.beforeWrite();
        wrote++;
        if (wrote === 1) {
            retired();
            await pending;
            assert.throws(work.beforeWrite, { code: 'editor_timeout' });
        }
        return { wrote };
    }, { timeoutMs: 200 });
    t.after(async () => { unblock(); await bridge.stop(); });
    await bridge.start();
    const first = await client(bridge);
    await first.request('hello');
    const stale = bridge.generation;
    const write = first.request('write');
    await entered;
    assert.equal((await first.request('get_editor_status')).result.generation, stale);
    assert.equal((await write).error.code, 'unknown_outcome');
    await bridge.stop();
    await bridge.start();
    const fresh = await client(bridge);
    assert.notEqual((await fresh.request('hello')).result.generation, stale);
    assert.equal((await fresh.request('write')).error.code, 'editor_busy');
    assert.equal(wrote, 1);
    unblock();
    assert.equal((await fresh.request('write')).result.wrote, 2);
});

test('restart fences work that has not sent its mutation IPC', { timeout: 2500 }, async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'biome-fence-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    let resume;
    let started;
    const entered = new Promise((resolve) => { started = resolve; });
    const pending = new Promise((resolve) => { resume = resolve; });
    let writes = 0;
    const bridge = new Bridge(project, 0, async (cmd, _args, work) => {
        if (cmd !== 'write') return {};
        started();
        await pending;
        work.beforeWrite();
        return { writes: ++writes };
    });
    t.after(async () => { resume(); await bridge.stop(); });
    await bridge.start();
    const first = await client(bridge);
    await first.request('hello');
    void first.request('write');
    await entered;
    await bridge.stop();
    await bridge.start();
    const fresh = await client(bridge);
    assert.deepEqual((await fresh.request('hello')).result, {});
    assert.equal((await fresh.request('write')).error.code, 'editor_busy');
    resume();
    assert.equal((await fresh.request('write')).result.writes, 1);
});

test('deadline before mutation IPC gives editor_timeout and prevents a late write', { timeout: 2500 }, async (t) => {
    const project = await mkdtemp(join(tmpdir(), 'biome-before-write-'));
    t.after(() => rm(project, { recursive: true, force: true }));
    let resume;
    let settled;
    const pending = new Promise((resolve) => { resume = resolve; });
    const after = new Promise((resolve) => { settled = resolve; });
    let writes = 0;
    const bridge = new Bridge(project, 0, async (cmd, _args, work) => {
        if (cmd === 'hello') return {};
        try {
            await pending;
            work.beforeWrite();
            return { writes: ++writes };
        } finally {
            settled();
        }
    }, { timeoutMs: 100 });
    t.after(async () => { resume(); await bridge.stop(); });
    await bridge.start();
    const first = await client(bridge);
    await first.request('hello');
    assert.equal((await first.request('write')).error.code, 'editor_timeout');
    resume();
    await after;
    assert.equal(writes, 0);
});
