const assert = require('node:assert/strict');
const { once } = require('node:events');
const { readFile, readdir, realpath, stat, writeFile } = require('node:fs/promises');
const { createConnection } = require('node:net');
const { join } = require('node:path');
const { parseArgs } = require('node:util');
const { randomUUID } = require('node:crypto');
const { decodeFrames, encodeFrame } = require('../dist/transport');
const expectedBuild = require('../dist/build-id.json').build_id;

const MAIN = 'db://assets/Main.scene';
const OTHER = 'db://assets/Other.scene';
const report = { outcome: 'FAIL', started: new Date().toISOString(), checks: [] };

async function discover(project) {
    const directory = join(project, 'temp', 'biome-mcp');
    const files = await readdir(directory);
    const candidates = await Promise.all(files.filter((file) => /^port-[a-f0-9-]+\.json$/.test(file)).map(async (file) => {
        const path = join(directory, file);
        try {
            return { info: JSON.parse(await readFile(path, 'utf8')), mtime: (await stat(path)).mtimeMs };
        } catch {
            return null;
        }
    }));
    for (const candidate of candidates.filter(Boolean).sort((a, b) => b.mtime - a.mtime)) {
        const info = candidate.info;
        if (info.project_path !== project || !Number.isInteger(info.port) || !Number.isInteger(info.pid) || info.pid <= 0) continue;
        try {
            process.kill(info.pid, 0);
            return info;
        } catch (error) {
            if (error.code === 'EPERM') return info;
        }
    }
    throw new Error('No active Creator discovery for ' + project);
}

async function connection(port) {
    const socket = createConnection(port, '127.0.0.1');
    socket.setTimeout(30_000, () => socket.destroy(new Error('Timed out waiting for Creator')));
    let current;
    let id = 0;
    socket.on('error', (error) => current?.reject(error));
    socket.on('close', () => current?.reject(new Error('Creator connection closed')));
    socket.on('data', decodeFrames(({ id, result, error }) => {
        if (id !== current?.id) {
            socket.destroy(new Error('Creator response ID mismatch'));
        } else if (error) {
            current.reject(Object.assign(new Error(error.message), { code: error.code }));
        } else {
            current.resolve(result);
        }
    }));
    await once(socket, 'connect');
    return {
        async call(cmd, args = {}) {
            try {
                return await new Promise((resolve, reject) => {
                    current = { id: ++id, resolve, reject };
                    socket.write(encodeFrame({ id, cmd, args }));
                });
            } finally {
                current = undefined;
            }
        },
        close: () => socket.destroy(),
    };
}

async function fixtureMetadata(project) {
    const assets = join(project, 'assets');
    const main = JSON.parse(await readFile(join(assets, 'Main.scene.meta'), 'utf8'));
    const other = JSON.parse(await readFile(join(assets, 'Other.scene.meta'), 'utf8'));
    assert.equal(main.uuid, '9c52a956-a3ee-5c66-9219-550e95968a22', 'Expected the disposable Main fixture');
    assert.equal(other.uuid, '4fa0c820-429c-5f5a-b680-4466e1d93c7f', 'Expected the disposable Other fixture');
    return { main: main.uuid, other: other.uuid };
}

async function exercise(call, fixture) {
    const check = (name) => report.checks.push(name);
    assert.deepEqual(await call('open_scene', { asset_url: MAIN }), { uuid: fixture.main, url: MAIN });
    const tree = await call('get_scene_tree');
    assert.equal(tree.scene_uuid, fixture.main);
    assert.deepEqual(tree.root.children.map(({ name }) => name), ['FixtureParent', 'Twin']);
    const twins = await call('find_nodes', { pattern: 'Tw?n' });
    assert.equal(twins.nodes.length, 2);
    assert.notEqual(twins.nodes[0].uuid, twins.nodes[1].uuid);
    const parent = tree.root.children[0].uuid;
    assert.deepEqual((await call('get_node_properties', { node_uuid: parent })).position, { x: 2, y: 3, z: 4 });
    check('scene tree, UUIDs, names and transforms');

    const listed = await call('list_assets', { pattern: '*.scene' });
    assert.deepEqual(listed.assets.map(({ url }) => url), [MAIN, OTHER]);
    assert.equal((await call('get_asset_info', { asset_url: MAIN })).uuid, fixture.main);
    assert.equal((await call('get_asset_info', { asset_url: fixture.main })).url, MAIN);
    check('asset database list and exact lookup');

    let node;
    const name = 'BiomeAcceptance-' + randomUUID();
    try {
        node = await call('create_node', { name, parent_uuid: parent });
        assert.equal(node.name, name);
        const renamed = name + '-renamed';
        assert.deepEqual(await call('rename_node', { node_uuid: node.uuid, name: renamed }), { uuid: node.uuid, name: renamed });
        await assert.rejects(call('open_scene', { asset_url: OTHER }), { code: 'dirty_scene' });
        assert.deepEqual(await call('save_scene'), { uuid: fixture.main, url: MAIN });
        check('create/rename mark dirty and save clears it');
        assert.deepEqual(await call('open_scene', { asset_url: fixture.other }), { uuid: fixture.other, url: OTHER });
        await assert.rejects(call('get_node_properties', { node_uuid: node.uuid }), { code: 'not_found' });
        await call('open_scene', { asset_url: MAIN });
        assert.equal((await call('get_node_properties', { node_uuid: node.uuid })).name, renamed);
        check('saved rename survives reopen; stale UUID was rejected');
    } finally {
        if (node) {
            const active = await call('get_scene_tree', { depth: 0 });
            if (active.scene_uuid !== fixture.main) await call('open_scene', { asset_url: MAIN });
            assert.deepEqual(await call('delete_node', { node_uuid: node.uuid }), { uuid: node.uuid });
            await call('save_scene');
            await assert.rejects(call('get_node_properties', { node_uuid: node.uuid }), { code: 'not_found' });
            check('deleted acceptance node and restored scene content');
        }
    }
}

async function run(options) {
    if (!options.project) throw new Error('Usage: npm run acceptance -- --project <fixture copy> [--report <json>] [--probe]');
    const project = await realpath(options.project);
    const found = await discover(project);
    report.discovery = found;
    const client = await connection(found.port);
    try {
        const hello = await client.call('hello');
        report.hello = hello;
        assert.equal(hello.protocol_version, 1);
        assert.equal(hello.project_path, project);
        assert.equal(hello.generation, found.generation);
        assert.equal(hello.editor_version, '3.8.8');
        assert.equal(hello.main_build_id, expectedBuild, 'Creator loaded a stale main build');
        const status = await client.call('get_editor_status');
        report.status = status;
        assert.equal(status.state, 'Up');
        assert.equal(status.port, found.port);
        report.checks.push('project, generation, real Creator version, main build and Up');
        if (options.probe) return;
        const fixture = await fixtureMetadata(project);
        assert.equal(hello.scene_build_id, expectedBuild, 'Open the Main fixture in Creator before acceptance');
        assert.equal(hello.scene_ready, true, 'Open the Main fixture in Creator before acceptance');
        report.checks.push('loaded scene script matches current build');
        const canonical = await realpath(join(__dirname, '../../test-project'));
        assert.notEqual(project, canonical, 'Run destructive acceptance on a disposable copy prepared by prepare-fixture.cjs');
        const seen = new Set(['get_editor_status']);
        const call = async (name, args) => {
            const result = await client.call(name, args);
            seen.add(name);
            return result;
        };
        if (!options.suite) await exercise(call, fixture);
        else await call('open_scene', {asset_url: MAIN});
        const {exerciseDomains} = require('../../tests/live-domains.cjs');
        await exerciseDomains(call, seen, options.suite);
        report.successful_tools = [...seen].sort();
    } finally {
        client.close();
    }
}

module.exports = {discover, connection, exercise};
if (require.main === module) {
const options = parseArgs({options: {
    project: {type: 'string'}, report: {type: 'string'}, probe: {type: 'boolean'}, suite: {type: 'string'},
}}).values;
run(options)
    .then(() => { report.outcome = options.probe ? 'PROBE' : 'PASS'; })
    .catch((error) => {
        report.error = error.stack ?? String(error);
        process.exitCode = 1;
    })
    .finally(async () => {
        const output = JSON.stringify(report, null, 2) + '\n';
        if (options.report) await writeFile(options.report, output);
        console.log(output.trimEnd());
    });
}
