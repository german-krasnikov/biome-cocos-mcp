const { cp, mkdir, realpath, symlink } = require('node:fs/promises');
const { join, resolve } = require('node:path');

async function prepare(destination, world) {
    const source = await realpath(join(__dirname, world ? '../../test-project-3d' : '../../test-project'));
    const extension = await realpath(join(__dirname, '..'));
    const project = resolve(destination);
    await mkdir(project);
    await cp(join(source, 'assets'), join(project, 'assets'), { recursive: true, errorOnExist: true });
    if (!world) await cp(join(__dirname, '../../tests/fixtures/scene-verification'), join(project, 'biome-mcp-verification'),
        { recursive: true, errorOnExist: true });
    for (const file of ['package.json', 'tsconfig.json']) await cp(join(source, file), join(project, file));
    await mkdir(join(project, 'extensions'));
    await symlink(extension, join(project, 'extensions', 'biome-mcp'), 'junction');
    console.log(await realpath(project));
}

const world = process.argv[2] === '--3d';
if (process.argv.length !== (world ? 4 : 3)) {
    console.error('Usage: node scripts/prepare-fixture.cjs [--3d] <new project directory>');
    process.exitCode = 2;
} else {
    prepare(process.argv[world ? 3 : 2], world).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
