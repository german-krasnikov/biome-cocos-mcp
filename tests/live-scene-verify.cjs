const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { constants } = require('node:fs');
const { copyFile, mkdir, realpath, rm, rmdir } = require('node:fs/promises');
const { join } = require('node:path');

const main = 'db://assets/Main.scene';
const sourceFiles = ['MissingReference.scene', 'MissingReference.scene.meta'];
const missing = '655c16f7-8f00-5b58-b8bf-f6668a205e51';

module.exports = async function exerciseBrokenSceneReferences(call) {
    const { project_path: project } = await call('get_editor_status');
    assert.equal(await realpath(project), project);
    const staging = join(project, 'biome-mcp-verification');
    const folder = `BiomeVerification-${randomUUID()}`;
    const assetFolder = join(project, 'assets', folder);
    const folderUrl = `db://assets/${folder}`;
    const broken = `${folderUrl}/MissingReference.scene`;
    await mkdir(assetFolder);
    try {
        for (const file of sourceFiles) {
            await copyFile(join(staging, file), join(assetFolder, file), constants.COPYFILE_EXCL);
        }
        await call('refresh_assets', { path: folderUrl });
        await call('open_scene', { asset_url: broken });
        try {
            const references = await call('validate_references');
            assert.equal(references.dirty, false);
            assert.equal(references.complete, true);
            assert.equal(references.errors, 1);
            assert.deepEqual(references.issues, [{
                uuid: missing, issue: 'missing_asset', sources: ['saved_scene'],
            }]);
            const scan = await call('scan_scene');
            assert.equal(scan.errors, 1);
            const verification = await call('verify_after_change');
            assert.equal(verification.passed, false);
            assert.equal(verification.references.errors, 1);
        } finally {
            await call('open_scene', { asset_url: main });
        }
    } finally {
        for (const file of sourceFiles) await rm(join(assetFolder, file), { force: true });
        await rmdir(assetFolder);
        await rm(assetFolder + '.meta', { force: true });
        await call('refresh_assets', { path: 'db://assets' });
    }
    await assert.rejects(call('get_asset_info', { asset_url: broken }), { code: 'not_found' });
    return ['missing saved Cocos asset references are included in verification error totals'];
};
