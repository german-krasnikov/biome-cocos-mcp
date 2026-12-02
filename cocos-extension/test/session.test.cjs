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
