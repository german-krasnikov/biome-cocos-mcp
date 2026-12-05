const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const { join } = require('node:path');
const { assetWorkspace, fileHandlers } = require('../dist/editor-extra-files.js');

test('filesystem reads only bounded project asset files', async (context) => {
    const project = await fs.mkdtemp(join(os.tmpdir(), 'biome-editor-extra-'));
    context.after(() => fs.rm(project, { recursive: true, force: true }));
    const assets = join(project, 'assets');
    await fs.mkdir(assets);
    await fs.writeFile(join(assets, 'level.json'), '{"level":1}');
    await fs.writeFile(join(assets, 'level.json.meta'), '{}');
    await fs.writeFile(join(project, 'secret.txt'), 'private');
    await fs.symlink(join(project, 'secret.txt'), join(assets, 'local.txt'));
    const handlers = fileHandlers(async () => { throw new Error('unexpected IPC'); }, project);
    assert.equal(await handlers.read_file({ path: 'level.json' }), '{"level":1}');
    for (const path of ['../secret.txt', 'db://assets/level.json.meta', 'local.txt', 'db://assets/%2e%2e/secret.txt']) {
        await assert.rejects(handlers.read_file({ path }), { code: 'invalid_argument' });
    }
    const names = await handlers.search_files({ pattern: '*.json', in_path: 'db://assets' });
    assert.deepEqual(names, ['db://assets/level.json']);
    assert.throws(() => assetWorkspace(project).url('db://assets//level.json'), { code: 'invalid_argument' });
    await assert.rejects(handlers.write_file({ path: 'evil.ts', content: 'export {}' }), { code: 'invalid_argument' });
});

test('console marks and compilation diagnostics use native entries and events', async (context) => {
    const { compileErrors, compileStatus, runtimeHandlers, startEditorExtra, stopEditorExtra } =
        require('../dist/editor-extra-runtime.js');
    const listeners = new Map();
    const logs = [];
    global.Editor = {
        Logger: { query: async () => logs },
        Message: {
            addBroadcastListener: (topic, fn) => listeners.set(topic, fn),
            removeBroadcastListener: (topic) => listeners.delete(topic),
        },
    };
    context.after(() => { stopEditorExtra(); delete global.Editor; });
    startEditorExtra();
    const handlers = runtimeHandlers(async () => { throw new Error('unexpected IPC'); });
    assert.equal(await handlers.get_console_logs({ count: 10, level: 'all' }), '(no console entries)');
    const mark = await handlers.mark_console();
    assert.equal(await handlers.get_console_logs_since({ mark_id: mark }), '(no entries since mark)');
    listeners.get('programming:compile-start')();
    assert.equal(compileStatus().compiling, true);
    logs.push({ type: 'error', time: Date.now(), message: 'SyntaxError: Unexpected token (1:6)', stack: '' });
    listeners.get('programming:compiled')();
    assert.equal(compileStatus().compiling, false);
    assert.deepEqual((await compileErrors()).map((log) => log.message), ['SyntaxError: Unexpected token (1:6)']);
    assert.equal((await handlers.get_console_logs_since({ mark_id: mark }))[0].level, 'error');
});

test('stored overrides follow the canonical command and the public lookup rejects the old name', async (context) => {
    const { settingsHandlers } = require('../dist/editor-extra-settings.js');
    const project = await fs.mkdtemp(join(os.tmpdir(), 'biome-stored-names-'));
    global.Editor = { Project: { path: project } };
    context.after(async () => { delete global.Editor; await fs.rm(project, { recursive: true, force: true }); });
    const path = join(project, '.biome-mcp-settings.json');
    await fs.writeFile(path, JSON.stringify({ overrides: { sync_cocos: false } }));
    const settings = settingsHandlers();
    const tool = { tool_name: 'sync_compilation' };
    assert.equal(await settings.is_mcp_tool_enabled(tool), false);
    await assert.rejects(settings.is_mcp_tool_enabled({ tool_name: 'sync_cocos' }), { code: 'invalid_argument' });
    await fs.writeFile(path, JSON.stringify({ overrides: { sync_cocos: false, sync_compilation: 'bad' } }));
    assert.equal(await settings.is_mcp_tool_enabled(tool), false);
    await fs.writeFile(path, JSON.stringify({ overrides: { sync_compilation: true, sync_cocos: false } }));
    assert.equal(await settings.is_mcp_tool_enabled(tool), true);
    await settings.set_mcp_tool_enabled({ ...tool, enabled: false });
    assert.deepEqual(JSON.parse(await fs.readFile(path)).overrides, { sync_compilation: false });
});
