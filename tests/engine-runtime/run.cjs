// Launch with the Cocos Creator executable and ELECTRON_RUN_AS_NODE=1 so the
// vendor build tool uses the Node architecture bundled with the editor.
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { dirname, join, resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

const root = resolve(__dirname, '../..');
const expectedVersion = '3.8.8';
const defaultResources = resolve(dirname(process.execPath), '../Resources');
const engine = process.env.COCOS_ENGINE_ROOT || join(defaultResources, 'resources/3d/engine');
const chrome = process.env.CHROME_BINARY || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

async function main() {
    const dist = process.env.COCOS_EXTENSION_DIST || join(root, 'cocos-extension/dist');
    const sceneArtifact = readFileSync(join(dist, 'scene.js'), 'utf8');
    const build = JSON.parse(readFileSync(join(dist, 'build-id.json'), 'utf8'));
    const commandError = readFileSync(join(dist, 'command-error.js'), 'utf8');
    const installed = JSON.parse(readFileSync(join(engine, 'package.json'), 'utf8')).version;
    if (installed !== expectedVersion) throw new Error(`Expected Cocos engine ${expectedVersion}, found ${installed}`);

    const work = mkdtempSync(join(tmpdir(), 'biome-cocos-runtime-'));
    try {
        const { buildEngine } = require(join(engine, 'node_modules/@cocos/ccbuild'));
        const built = await buildEngine({
            engine,
            out: work,
            mode: 'BUILD',
            platform: 'HTML5',
            features: ['base'],
            moduleFormat: 'cjs',
            mangleProperties: false,
            inlineEnum: false,
        });
        if (built.exports.cc !== 'cc.js') throw new Error('Expected the vendor build to export cc.js');

        const data = {
            expectedVersion,
            buildId: build.build_id,
            sceneArtifactHash: createHash('sha256').update(sceneArtifact).digest('hex'),
            sceneArtifact,
            commandError,
            scenes: ['Main', 'Other'].map((name) =>
                JSON.parse(readFileSync(join(root, 'test-project/assets', name + '.scene'), 'utf8'))),
        };
        writeFileSync(join(work, 'test.js'), `(${acceptance.toString()})(exports, ${JSON.stringify(data)});`);
        const page = join(work, 'index.html');
        writeFileSync(page, [
            '<!doctype html><meta charset="utf-8">',
            '<div id="GameDiv"><div id="Cocos3dGameContainer"><canvas id="GameCanvas"></canvas></div></div>',
            '<pre id="result">PENDING</pre>',
            '<script>var exports = {};</script>',
            '<script src="cc.js"></script>',
            '<script src="test.js"></script>',
        ].join('\n'));

        const browserOutput = execFileSync(chrome, [
            '--headless', '--disable-gpu', '--disable-background-networking', '--use-mock-keychain',
            '--no-first-run', '--no-default-browser-check', `--user-data-dir=${join(work, 'profile')}`,
            '--dump-dom', pathToFileURL(page).href,
        ], { encoding: 'utf8', timeout: 45_000 });

        const report = browserOutput.match(/<pre id="result">([^<]+)<\/pre>/)?.[1];
        if (!report || report === 'PENDING') throw new Error('Browser did not return an acceptance report');
        const decoded = report.replace(/&(amp|lt|gt);/g, (entity) => ({ '&amp;': '&', '&lt;': '<', '&gt;': '>' })[entity]);
        console.log(decoded);
        if (JSON.parse(decoded).status !== 'PASS') process.exitCode = 1;
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
}

function acceptance(cc, data) {
    const compare = (value) => {
        if (Array.isArray(value)) return value.map(compare);
        if (!value || typeof value !== 'object') return value;
        return Object.fromEntries(Object.keys(value).sort().map((key) => [key, compare(value[key])]));
    };
    const assertEqual = (actual, expected, description) => {
        if (JSON.stringify(compare(actual)) !== JSON.stringify(compare(expected))) {
            throw new Error(`${description}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
        }
    };
    const load = (source, require) => {
        const module = { exports: {} };
        new Function('module', 'exports', 'require', source)(module, module.exports, require);
        return module.exports;
    };
    const unavailable = (name) => { throw new Error(`Unexpected dependency: ${name}`); };
    const result = document.getElementById('result');
    try {
        assertEqual(cc.VERSION, data.expectedVersion, 'executing engine version');
        const { CommandError } = load(data.commandError, unavailable);
        const { sceneCommand } = load(data.sceneArtifact, (name) =>
            name === './command-error' ? { CommandError } : unavailable(name));
        const [main, other] = data.scenes.map((raw) => {
            const asset = cc.deserialize(raw);
            assertEqual(asset instanceof cc.SceneAsset && asset.scene instanceof cc.Scene, true, 'real scene asset');
            return asset.scene;
        });
        const mainId = '9c52a956-a3ee-5c66-9219-550e95968a22';
        const parentId = '5db177e5-2cb1-5690-8010-fd1f6cfc962d';
        const nestedId = 'b26e2535-56bb-536e-bc7c-7030c368f404';
        const siblingId = '5d5c6e5f-b41e-50bd-b66b-b4d6db51918e';
        assertEqual(main.children[0] instanceof cc.Node, true, 'real node');
        assertEqual(sceneCommand(main, 'identity', {}), {
            scene_build_id: data.buildId, scene_ready: true, scene_uuid: mainId,
        }, 'handler build identity');

        const tree = (depth) => sceneCommand(main, 'get_scene_tree', { depth });
        assertEqual(tree(0), {
            scene_uuid: mainId, name: 'Main', root: { uuid: mainId, name: 'Main', active: true, children: [] }, truncated: true,
            tree_limits: { reasons: ['depth'], root_id: mainId, depth: 0, max_nodes: 1000, resume_roots: [mainId] },
        }, 'depth zero');
        assertEqual(tree(1).root.children.map((node) => [node.uuid, node.children.length]), [
            [parentId, 0], [siblingId, 0],
        ], 'depth one and order');
        assertEqual(tree(1).tree_limits.resume_roots, [parentId], 'depth continuation by UUID');
        const branch = sceneCommand(main, 'get_scene_tree', { depth: 1, root_id: parentId });
        assertEqual(branch.root.children[0].uuid, nestedId, 'nested child identity');
        assertEqual(sceneCommand(main, 'find_nodes', { pattern: 'Tw?n' }), {
            nodes: [
                { uuid: nestedId, name: 'Twin', path: 'FixtureParent/Twin' },
                { uuid: siblingId, name: 'Twin', path: 'Twin' },
            ],
            truncated: false,
        }, 'glob with duplicate names');
        assertEqual(sceneCommand(main, 'get_node_properties', { node_uuid: nestedId }), {
            uuid: nestedId, name: 'Twin', active: true, position: { x: 1, y: 2, z: 3 },
            rotation_euler: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, components: [],
        }, 'local node properties');
        assertEqual(sceneCommand(other, 'find_nodes', { pattern: 'Other*' }).nodes[0].name, 'OtherOnly', 'second fixture');
        const assertError = (call, code) => {
            try { call(); } catch (error) {
                assertEqual(error instanceof CommandError && error.code, code, 'handler error');
                return;
            }
            throw new Error(`Expected ${code}`);
        };
        assertError(() => sceneCommand(other, 'get_node_properties', { node_uuid: nestedId }), 'not_found');
        assertError(() => sceneCommand(null, 'get_scene_tree', { depth: 0 }), 'not_ready');

        const depth = 3;
        const maxReturnedNodes = 1_000;
        const measureTree = (response) => {
            const count = (node) => 1 + node.children.reduce((sum, child) => sum + count(child), 0);
            return {
                count: count(response.root),
                truncated: response.truncated,
                utf8_bytes: new TextEncoder().encode(JSON.stringify(response)).length,
            };
        };
        const large = new cc.Scene('RuntimeCapacity');
        for (let index = 0; index < maxReturnedNodes; index++) {
            large.addChild(new cc.Node(`Узел-${index}`));
        }
        const fixtureSize = measureTree(tree(depth));
        const largeSize = measureTree(sceneCommand(large, 'get_scene_tree', { depth }));
        assertEqual([fixtureSize.count, fixtureSize.truncated], [4, false], 'fixture tree measurement');
        assertEqual([largeSize.count, largeSize.truncated], [maxReturnedNodes, true], 'tree result cap');
        result.textContent = JSON.stringify({
            status: 'PASS', coverage: 'engine-runtime-scene-reads', engine_version: cc.VERSION,
            scene_build_id: data.buildId, scene_artifact_sha256: data.sceneArtifactHash,
            fixtures: [main.name, other.name],
            tree_size: {
                depth, cap: maxReturnedNodes, fixture: fixtureSize,
                synthetic: { generated_nodes: maxReturnedNodes, ...largeSize },
            },
        });
    } catch (error) {
        result.textContent = JSON.stringify({ status: 'FAIL', message: error.message, stack: error.stack });
    }
}

main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
});
