const assert = require('node:assert/strict');

module.exports = async function exerciseBatch(call) {
    const capabilities = await call('get_capabilities');
    assert(capabilities.tools.includes('execute_batch'));
    assert.equal(capabilities.contracts['batch_system.execute_batch'], 'execute_batch');
    const info = await call('describe_tool', {tool_name: 'execute_batch'});
    assert.equal(info.args.commands.type, 'list');
    const parent = (await call('find_nodes', {pattern: 'FixtureParent'})).nodes[0];
    const node_uuid = parent.uuid;
    const reads = await call('execute_batch', {commands: [
        {cmd: 'get_node_properties', args: {node_uuid}},
        {cmd: 'get_scene_tree', args: {depth: 0}},
    ]});
    assert.equal(reads.results[0].name, 'FixtureParent');
    const commands = [
        {cmd: 'rename_node', args: {node_uuid, name: 'BatchTemporary'}},
        {cmd: 'set_node_active', args: {node_uuid, active: false}},
    ];
    await assert.rejects(call('execute_batch', {commands: [...commands, {cmd: 'delete_node', args: {node_uuid}}]}),
        {code: 'invalid_argument'});
    assert.equal((await call('get_node_properties', {node_uuid})).name, 'FixtureParent');
    try {
        assert.equal((await call('execute_batch', {commands})).mode, 'atomic');
        const properties = await call('get_node_properties', {node_uuid});
        assert.equal(properties.active, false);
        assert.equal(properties.name, 'BatchTemporary');
        await call('undo');
        const restored = await call('get_node_properties', {node_uuid});
        assert.equal(restored.active, true);
        assert.equal(restored.name, 'FixtureParent');
    } finally {
        const node = await call('get_node_properties', {node_uuid});
        if (node.name !== 'FixtureParent') await call('rename_node', {node_uuid, name:'FixtureParent'});
        if (!node.active) await call('set_node_active', {node_uuid, active: true});
        await call('save_scene');
    }
};
