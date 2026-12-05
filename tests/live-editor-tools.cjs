const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

module.exports = async function verifyEditorTools(call) {
    const parent = (await call('find_nodes', { pattern: 'FixtureParent' })).nodes[0];
    assert(parent?.uuid, 'FixtureParent is in the open acceptance scene');
    const originalName = parent.name;
    const updatedName = 'BiomeEditorHistory';
    await call('select_node', { path: parent.path });
    assert((await call('get_selection')).value.includes(parent.uuid));
    await call('focus_node', { node_uuid: parent.uuid });
    assert.deepEqual((await call('clear_selection')).selected, []);
    const cls = await call('describe_class', { class_name: 'cc.Node' });
    assert.equal(cls.name, 'cc.Node');
    assert(cls.serialized_properties.includes('_name'));
    assert((await call('list_editor_classes', { pattern: 'Camera' })).classes.includes('cc.Camera'));

    await call('rename_node', { node_uuid: parent.uuid, name: updatedName });
    await call('undo');
    assert.equal((await call('get_node_properties', { node_uuid: parent.uuid })).name, originalName);
    await call('redo');
    assert.equal((await call('get_node_properties', { node_uuid: parent.uuid })).name, updatedName);
    await call('undo');
    assert.equal((await call('get_node_properties', { node_uuid: parent.uuid })).name, originalName);

    assert((await call('list_project_settings')).value.some(({ key }) => key === 'physics.gravity.y'));
    const gravity = await call('get_project_setting', { key: 'physics.gravity.y' });
    await call('set_project_setting', { key: gravity.key, value: gravity.value - 1 });
    assert.equal((await call('get_project_setting', { key: gravity.key })).value, gravity.value - 1);
    await call('set_project_setting', gravity);

    assert((await call('get_mcp_tool_names')).value.includes('get_project_setting'));
    assert((await call('get_mcp_catalog_categories')).ASSETS.includes('read_file'));
    const originalSecurity = (await call('get_mcp_security_level')).value;
    const port = await call('get_mcp_port');
    assert(port.active_port > 0);
    await call('set_mcp_port', { port: port.port });
    const assetTool = 'delete_asset';
    try {
        await call('set_mcp_security_level', { level: 'Strict' });
        await assert.rejects(call('create_asset_folder', { path: 'BiomeEditorToolsTest' }), { code: 'tool_disabled' });
        await call('set_mcp_security_level', { level: 'Standard' });
        assert.equal((await call('is_mcp_tool_enabled', { tool_name: assetTool })).value, false);
        await call('set_mcp_tool_enabled', { tool_name: assetTool, enabled: true });
        assert.equal((await call('is_mcp_tool_enabled', { tool_name: assetTool })).value, true);
        await call('apply_mcp_tool_preset', { preset: 'NoVisuals' });
        assert.equal((await call('is_mcp_tool_enabled', { tool_name: 'screenshot_game' })).value, false);
        await call('apply_mcp_tool_preset', { preset: 'Full' });
        await call('set_mcp_security_level', { level: 'AllowAll' });

        const marker = (await call('mark_console')).value;
        const logs = (await call('get_console_logs', { count: 10 })).value;
        assert(Array.isArray(logs) || logs === '(no console entries)');
        const after = (await call('get_console_logs_since', { mark_id: marker })).value;
        assert(Array.isArray(after) || after === '(no entries since mark)');

        const dir = 'db://assets/BiomeEditorTools-' + randomUUID();
        const first = dir + '/level.json';
        const copy = dir + '/copy.json';
        const moved = dir + '/moved.json';
        assert.equal((await call('create_asset_folder', { path: dir })).is_directory, true);
        const firstAsset = await call('write_file', { path: first, content: '{"round":1}' });
        assert.equal((await call('read_file', { path: first })).value, '{"round":1}');
        assert.equal((await call('write_file', { path: first, content: '{"round":2}' })).uuid, firstAsset.uuid);
        assert.equal((await call('read_file', { path: first })).value, '{"round":2}');
        const copied = await call('copy_asset', { source: first, destination: copy });
        assert.notEqual(copied.uuid, firstAsset.uuid);
        assert.equal((await call('move_asset', { source: copy, destination: moved })).uuid, copied.uuid);
        assert.deepEqual((await call('search_files', { in_path: dir, pattern: '*.json' })).value, [first, moved]);
        assert.equal((await call('list_dir', { path: dir })).entries.length, 2);
        await call('refresh_assets', { path: dir });
        await call('delete_asset', { path: moved });
        await call('delete_asset', { path: first });
        const sync = await call('sync_compilation');
        assert.equal(sync.state, 'ready');
        assert.equal((await call('is_compiling')).value, false);
        assert.deepEqual((await call('get_compile_errors')).value, []);

        checkPng(await call('screenshot'));
        assert.equal((await call('get_play_state')).value, 'stopped');
        try {
            assert.equal((await call('enter_play_mode')).state, 'playing');
            assert.equal((await call('is_playing')).value, true);
            checkPng(await call('screenshot_game'));
            assert.equal((await call('pause_play_mode')).state, 'paused');
            assert.equal((await call('get_play_state')).value, 'paused');
            assert.equal((await call('pause_play_mode', { paused: false })).state, 'playing');
        } finally {
            assert.equal((await call('exit_play_mode')).state, 'stopped');
        }
    } finally {
        await call('apply_mcp_tool_preset', { preset: 'Full' });
        await call('set_mcp_security_level', { level: originalSecurity });
    }
};

function checkPng(result) {
    assert.equal(result.mime_type, 'image/png');
    const bytes = Buffer.from(result.data, 'base64');
    assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(bytes.readUInt32BE(16), result.width);
    assert.equal(bytes.readUInt32BE(20), result.height);
    assert(result.width >= 32 && result.height >= 32);
}
