const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { mkdirSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join, relative } = require('node:path');

const root = join(__dirname, '..');
function walk(dir) {
    return readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name))
        .flatMap((item) => item.isDirectory() ? walk(join(dir, item.name)) : join(dir, item.name));
}

const hash = createHash('sha256');
for (const file of [join(root, 'package.json'), join(root, 'tsconfig.json'), ...walk(join(root, 'src')), __filename]) {
    const content = readFileSync(file);
    hash.update(JSON.stringify([relative(root, file).split(require('node:path').sep).join('/'), content.length]));
    hash.update(content);
}
const buildId = hash.digest('hex');
execFileSync(process.execPath, [require.resolve('typescript/bin/tsc')], { cwd: root, stdio: 'inherit' });
// Creator loads CommonJS extensions. Compile Biome's standalone policy with the same TypeScript compiler.
const ts = require('typescript');
const access = readFileSync(join(root, 'src', 'generated', 'access', 'access.mjs'), 'utf8');
const policy = ts.transpileModule(access, {
    fileName: 'access.js',
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
const accessDist = join(root, 'dist', 'generated', 'access');
mkdirSync(accessDist, { recursive: true });
writeFileSync(join(accessDist, 'access.js'), policy.outputText);
for (const name of ['main', 'scene']) {
    const file = join(root, 'dist', name + '.js');
    const output = readFileSync(file, 'utf8').replaceAll('__BIOME_EMBEDDED_BUILD_ID__', buildId);
    writeFileSync(file, output);
}
writeFileSync(join(root, 'dist', 'build-id.json'), JSON.stringify({ build_id: buildId }) + '\n');
