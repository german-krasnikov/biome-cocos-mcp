const { cp, mkdir, realpath, symlink } = require('node:fs/promises');
const { join, resolve } = require('node:path');

async function prepare(destination) {
    const source = await realpath(join(__dirname, '../../test-project'));
    const extension = await realpath(join(__dirname, '..'));
    const project = resolve(destination);
    await mkdir(project);
    await cp(join(source, 'assets'), join(project, 'assets'), { recursive: true, errorOnExist: true });
    await cp(join(__dirname, '../../tests/fixtures/scene-verification'), join(project, 'biome-mcp-verification'),
        { recursive: true, errorOnExist: true });
    for (const file of ['package.json', 'tsconfig.json']) await cp(join(source, file), join(project, file));
    await mkdir(join(project, 'extensions'));
    await symlink(extension, join(project, 'extensions', 'biome-mcp'), 'junction');
    console.log(await realpath(project));
}

if (process.argv.length !== 3) {
    console.error('Usage: node scripts/prepare-fixture.cjs <new project directory>');
    process.exitCode = 2;
} else {
    prepare(process.argv[2]).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
