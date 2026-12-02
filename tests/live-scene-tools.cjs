const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

const main = 'db://assets/Main.scene';
const other = 'db://assets/Other.scene';
const prefab = 'db://assets/BiomeFixture.prefab';
const prefabUuid = '4e1586f3-6dfa-54f6-8aaf-7670524c5a68';
const xyz = (x, y, z) => ({ x, y, z });

module.exports = async function exerciseSceneTools(call) {
    const { uuid: sceneUuid } = await call('open_scene', { asset_url: main });
    const tree = await call('get_scene_tree');
    const parentUuid = tree.root.children.find(({ name }) => name === 'FixtureParent').uuid;
    const parent = { node_uuid: parentUuid };
    const baseline = (await call('capture_scene_snapshot')).snapshot;
    const fingerprint = (await call('get_scene_fingerprint')).fingerprint;
    const previousStats = await call('get_scene_statistics');
    const name = 'Biome Scene-' + randomUUID();
    const nodes = [];
    let instanced = false;
    try {
        const { uuid: nodeUuid } = await call('create_node', { name, parent_uuid: parentUuid });
        nodes.push(nodeUuid);
        const subject = { node_uuid: nodeUuid };
        const { path } = await call('get_node_path', subject);
        assert.match(path, /Biome%20Scene/);
        assert.equal((await call('resolve_node_path', { path })).uuid, nodeUuid);
        assert.deepEqual((await call('get_node_ancestors', subject)).nodes.map(({ uuid }) => uuid), [parentUuid, sceneUuid]);
        assert.ok((await call('get_node_children', parent)).nodes.some(({ uuid }) => uuid === nodeUuid));
        assert.ok((await call('get_node_descendants', { node_uuid: sceneUuid, depth: 2 })).nodes.some(({ uuid }) => uuid === nodeUuid));

        const transform = { position: [1, 2, 3], rotation: [0, 0, 30], scale: [2, 2, 2] };
        await call('set_transform', { ...subject, transform });
        let local = await call('get_local_transform', subject);
        assert.deepEqual(local.position, xyz(1, 2, 3));
        assert.deepEqual(local.scale, xyz(2, 2, 2));
        await call('undo');
        const undone = await call('get_local_transform', subject);
        assert.deepEqual(undone.position, xyz(0, 0, 0));
        assert.deepEqual(undone.rotation_euler, xyz(0, 0, 0));
        assert.deepEqual(undone.scale, xyz(1, 1, 1));
        await call('redo');
        local = await call('get_local_transform', subject);
        assert.deepEqual(local.position, xyz(1, 2, 3));
        assert.deepEqual(local.scale, xyz(2, 2, 2));
        const euler = await call('verify_node_transform', { ...subject, field: 'rotation_euler', expected: [0, 0, 30] });
        assert.equal(euler.passed, true);
        assert.deepEqual((await call('get_world_transform', subject)).position, xyz(3, 5, 7));
        const origin = await call('transform_point_to_world', { ...subject, point: [0, 0, 0] });
        assert.deepEqual(origin.point, xyz(3, 5, 7));
        const localOrigin = (await call('transform_point_to_local', { ...subject, point: [3, 5, 7] })).point;
        assert.ok(Math.hypot(localOrigin.x, localOrigin.y, localOrigin.z) < 1e-5);
        assert.equal((await call('get_spatial_context', { ...subject, radius: 100 })).parent_uuid, parentUuid);
        assert.equal((await call('call_method', { ...subject, method: 'isChildOf', target_uuid: parentUuid })).result, true);
        await assert.rejects(call('call_method', { ...subject, method: 'destroy' }), { code: 'invalid_argument' });

        await call('set_node_active', { ...subject, active: false });
        assert.equal((await call('get_node_property', { ...subject, property: 'active' })).value, false);
        await call('set_node_property', { ...subject, property: 'active', value: true });
        assert.equal((await call('describe_node', subject)).active, true);
        assert.equal((await call('verify_node_component', { ...subject, component_type: 'cc.Camera' })).exists, false);
        assert.equal((await call('find_nodes_with_component', { component_type: 'cc.Camera' })).truncated, false);

        const contract = { presence: { ...subject, exists: true }, wrongName: { ...subject, name: 'Unexpected' } };
        assert.equal((await call('verify_scene_contract', { contract })).failed, 1);
        const run = await call('run_tests', { contract, filter: 'presence' });
        assert.equal(run.passed, 1);
        assert.deepEqual(await call('get_test_run', { run_id: run.run_id }), run);
        assert.ok((await call('list_scene_test_runs')).runs.some(({ run_id }) => run_id === run.run_id));
        assert.equal((await call('verify_node_exists', subject)).exists, true);

        const instance = await call('instance_scene', { asset_url: prefab, parent_uuid: parentUuid });
        instanced = true;
        nodes.push(instance.uuid);
        assert.equal(instance.prefab_uuid, prefabUuid);
        assert.equal(instance.parent_uuid, parentUuid);
        assert.equal(instance.requested_parent_uuid, parentUuid);
        assert.equal(instance.auto_parented, false);
        assert.equal(instance.name, 'BiomeFixture');
        assert.equal((await call('verify_node_component', {
            node_uuid: instance.uuid, component_type: 'cc.Camera',
        })).exists, true);
        assert.ok((await call('find_nodes_with_component', {
            component_type: 'cc.Camera',
        })).nodes.some(({ uuid }) => uuid === instance.uuid));
        const clone = await call('duplicate_node', subject);
        nodes.push(clone.uuid);
        assert.notEqual(clone.uuid, nodeUuid);
        assert.equal(clone.parent_uuid, parentUuid);
        await assert.rejects(call('reparent_node', { ...parent, parent_uuid: nodeUuid }), { code: 'invalid_argument' });
        await call('reparent_node', { ...subject, keep_world_transform: true });
        assert.equal((await call('describe_node', subject)).parent_uuid, sceneUuid);
        assert.deepEqual((await call('get_world_transform', subject)).position, xyz(3, 5, 7));
        await call('reset_node_transform', subject);
        local = await call('get_local_transform', subject);
        assert.deepEqual(local.position, xyz(0, 0, 0));
        assert.deepEqual(local.scale, xyz(1, 1, 1));
        assert.notEqual((await call('get_scene_fingerprint')).fingerprint, fingerprint);
        assert.equal((await call('get_scene_statistics')).node_count, previousStats.node_count + 3);
        assert.deepEqual(new Set((await call('diff_scene_snapshot', { snapshot: baseline })).added), new Set(nodes));

        const dirtyReferences = await call('validate_references');
        assert.equal(dirtyReferences.dirty, true);
        assert.equal(dirtyReferences.complete, false);
        await call('save_scene');
        await call('open_scene', { asset_url: other });
        assert.equal((await call('verify_node_exists', subject)).exists, false);
        await call('open_scene', { asset_url: main });
        assert.equal((await call('describe_node', subject)).parent_uuid, sceneUuid);
        const dependencies = await call('get_asset_dependencies', { asset_url: main });
        assert.ok(dependencies.uuids.includes(prefabUuid));
        assert.ok((await call('get_asset_users', { asset_url: prefab })).uuids.includes(sceneUuid));
        assert.equal((await call('get_asset_meta_summary', { asset_url: main })).uuid, sceneUuid);
        assert.equal((await call('resolve_asset_url', { asset_uuid: sceneUuid })).url, main);
        assert.ok((await call('filter_assets_by_type', { asset_type: 'cc.SceneAsset' })).assets.some(({ url }) => url === main));
        const references = await call('validate_references');
        assert.equal(references.errors, 0);
        assert.equal(references.complete, true);
        assert.ok(references.checked >= 1);
        const scan = await call('scan_scene');
        assert.equal(scan.errors, 0);
        assert.ok(Number.isInteger(scan.warnings));
        const verification = await call('verify_after_change');
        assert.equal(verification.references.errors, 0);
        assert.equal(typeof verification.compile.observed, 'boolean');
    } finally {
        if (nodes.length) {
            await call('open_scene', { asset_url: main });
            for (const uuid of nodes.reverse()) {
                if ((await call('verify_node_exists', { node_uuid: uuid })).exists) await call('delete_node', { node_uuid: uuid });
            }
            if (instanced) {
                // Creator can rebuild linked prefab instances with new runtime UUIDs when reopening the scene.
                const { nodes: children } = await call('get_node_children', parent);
                for (const { uuid, name } of children) {
                    if (name === 'BiomeFixture') await call('delete_node', { node_uuid: uuid });
                }
            }
            await call('save_scene');
        }
    }
    assert.equal((await call('get_scene_fingerprint')).fingerprint, fingerprint);
    return ['scene navigation, transforms, native writes, snapshots, asset queries, scene assertions and verification'];
};
