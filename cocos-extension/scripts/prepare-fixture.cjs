const { cp, mkdir, readFile, realpath, symlink, writeFile } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { randomUUID } = require('node:crypto');

async function prepare(destination, world, wide) {
    const source = await realpath(join(__dirname, world ? '../../test-project-3d' : '../../test-project'));
    const extension = await realpath(join(__dirname, '..'));
    const project = resolve(destination);
    await mkdir(project);
    await cp(join(source, 'assets'), join(project, 'assets'), { recursive: true, errorOnExist: true });
    if (!world) {
        await cp(join(__dirname, '../../tests/fixtures/scene-verification'), join(project, 'biome-mcp-verification'),
            { recursive: true, errorOnExist: true });
        const profile = join(project, 'profiles', 'v2', 'packages');
        await mkdir(profile, { recursive: true });
        // Keep Creator's native scene clock running while the playback test waits over stdio.
        await writeFile(join(profile, 'scene.json'), JSON.stringify({ __version__: '1.0.3', scene: { tick: true } }) + '\n');
    }
    for (const file of ['package.json', 'tsconfig.json']) await cp(join(source, file), join(project, file));
    await mkdir(join(project, 'extensions'));
    await symlink(extension, join(project, 'extensions', 'biome-mcp'), 'junction');
    if (wide) {
        const path = join(project, 'assets', 'Observatory.scene');
        const scene = JSON.parse(await readFile(path, 'utf8'));
        const tower = scene.find(entry => entry._name === 'SignalTower');
        const template = scene[tower._children[0].__id__];
        for (let i = 0; i < 203; i++) {
            tower._children.push({ __id__: scene.length });
            scene.push({ ...template, _id: randomUUID(), _name: 'Same/Name', _components: [] });
        }
        await writeFile(path, JSON.stringify(scene));
    }
    console.log(await realpath(project));
}

const wide = process.argv[2] === '--wide-tree';
const world = process.argv[2] === '--3d' || wide;
if (process.argv.length !== (world ? 4 : 3)) {
    console.error('Usage: node scripts/prepare-fixture.cjs [--3d | --wide-tree] <new project directory>');
    process.exitCode = 2;
} else {
    prepare(process.argv[world ? 3 : 2], world, wide).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
