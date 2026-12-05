const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');

const SCENE = 'db://assets/Main.scene';
const OTHER = 'db://assets/Other.scene';

async function mediaAcceptance(bridge) {
    const call = async (command, args) => {
        const response = await bridge(command, args);
        return Object.keys(response).length === 1 && Object.hasOwn(response, 'value') ? response.value : response;
    };
    const previousSecurity = await call('get_mcp_security_level');
    await call('open_scene', { asset_url: SCENE });
    const suffix = randomUUID().slice(0, 8);
    const nodes = [];
    const assets = [];
    const createNode = async (label) => {
        const node = await call('create_node', { name: 'Media-' + label + '-' + suffix });
        nodes.push(node.uuid);
        return node.uuid;
    };
    const add = (node_uuid, component_type) => call('add_component', { node_uuid, component_type });
    const checks = [];
    let didComplete = false;
    let securityChanged = false;
    const allowDeletes = async () => {
        if (previousSecurity === 'AllowAll' || securityChanged) return;
        await call('set_mcp_security_level', { level: 'AllowAll' });
        securityChanged = true;
    };
    try {
        const object_path = await createNode('Animation');
        assert.deepEqual(await bridge('list_components', { node_uuid: object_path }), { value: [] });
        const { uuid: component_uuid } = await add(object_path, 'cc.Animation');
        assert.equal((await call('get_component', { node_uuid: object_path, component_uuid })).type, 'cc.Animation');
        const property = { node_uuid: object_path, component_uuid, prop: 'playOnLoad', value: true };
        assert.equal((await call('set_component_property', property)).value, true);
        assert.equal((await call('set_component_property', { ...property, value: false })).value, false);
        assert.equal((await call('set_component_enabled', { node_uuid: object_path, component_uuid, enabled: false })).value, false);
        assert.equal((await call('set_component_enabled', { node_uuid: object_path, component_uuid, enabled: true })).value, true);
        assert.ok((await call('list_components', { node_uuid: object_path })).some(({ uuid }) => uuid === component_uuid));
        checks.push('Creator Inspector component CRUD');

        const clipPath = 'db://assets/Media-' + suffix + '.anim';
        const clip = await call('create_animation_clip', { path: clipPath });
        assets.push(clipPath);
        assert.equal((await call('attach_animation_clip', { object_path, path: clipPath, make_default: true })).clip_uuid, clip.uuid);
        const name = 'Media-' + suffix;
        const secondPath = 'db://assets/Secondary-' + suffix + '.anim';
        assets.push(secondPath);
        const second = await call('create_animation_clip', { path: secondPath });
        assert.equal((await call('attach_animation_clip', { object_path, path: secondPath })).default, false);
        assert.equal((await call('get_animation', { object_path, name: 'Secondary-' + suffix })).uuid, second.uuid);
        assert.deepEqual(await call('list_animations', { object_path }), [name, 'Secondary-' + suffix]);
        await call('set_animation_property', { object_path, name, prop: 'sample', value: 30 });
        assert.equal((await call('get_animation', { object_path, name })).sample, 30);
        const { id: track } = await call('add_track', { object_path, track_type: 'vector3', target: 'position' });
        const start = { x: 0, y: 1, z: 2 };
        const end = { x: 2, y: 3, z: 4 };
        assert.equal((await call('list_tracks', { object_path }))[0].id, track);
        await call('set_keyframe', { object_path, track, time: 0, value: start });
        await call('set_keyframe', { object_path, track, time: 2, value: end });
        assert.deepEqual(await call('get_keyframes', { object_path, track }), [{ time: 0, value: start }, { time: 2, value: end }]);

        const button = await createNode('Button');
        await add(button, 'cc.Button');
        const { signal } = (await call('list_signals', { node_path: button }))[0];
        const connection = { source: button, signal, target: object_path, method: 'cc.Animation.stop' };
        assert.equal((await call('connect_signal', connection)).connected, true);
        assert.equal((await call('connect_signal', connection)).connected, true);
        assert.equal((await call('get_connections', { node_path: button, signal })).length, 1);

        const particle = await createNode('Particles');
        await add(particle, 'cc.ParticleSystem');
        assert.equal((await call('set_particle_property', { object_path: particle, prop: 'duration', value: 4 })).value, 4);
        assert.equal((await call('get_particle_system', { object_path: particle })).properties.duration, 4);
        assert.equal((await call('play_particles', { object_path: particle })).playing, true);
        assert.equal((await call('stop_particles', { object_path: particle })).playing, false);
        const particle2D = await createNode('Particles2D');
        await add(particle2D, 'cc.ParticleSystem2D');
        assert.equal((await call('play_particles', { object_path: particle2D })).playing, true);
        assert.equal((await call('stop_particles', { object_path: particle2D })).playing, false);
        checks.push('native 2D and 3D particle controls');

        const materialPath = 'db://assets/Media-' + suffix + '.mtl';
        const material = await call('create_material', { path: materialPath });
        assets.push(materialPath);
        const props = await call('list_material_properties', { path: materialPath });
        const color = props.find(({ type }) => type === 'color');
        assert.ok(color, 'The built-in effect exposes a color property');
        const blue = { r: 0, g: 35, b: 210, a: 255 };
        await call('set_material_property', { path: materialPath, prop: color.name, value: blue });
        const freshMaterial = await call('get_material', { path: materialPath });
        assert.deepEqual(freshMaterial.properties.find(({ name }) => name === color.name).value, blue);
        const sprite = await createNode('Sprite');
        await add(sprite, 'cc.Sprite');
        assert.equal((await call('assign_material', { object_path: sprite, material_path: materialPath })).material_uuid, material.uuid);

        await call('save_scene');
        await call('open_scene', { asset_url: OTHER });
        await call('open_scene', { asset_url: SCENE });
        const loaded = await call('get_animation', { object_path, name });
        assert.equal(loaded.sample, 30);
        assert.equal(loaded.track_count, 1);
        assert.equal(loaded.duration, 2);
        const inProgress = await call('play_animation', { object_path, name, speed: 0.5 });
        assert.equal(inProgress.playing, true);
        assert.equal(inProgress.playback_speed, 0.5);
        assert.equal((await call('stop_animation', { object_path })).playing, false);
        // Keep the native pose near the midpoint between separate MCP round trips.
        await call('set_animation_property', { object_path, name, prop: 'speed', value: 0.1 });
        const timeline = await call('play_timeline', { object_path, from_time: 1 });
        assert.ok(timeline.playing);
        assert.ok(Math.abs(timeline.playback_speed - 0.1) < 1e-6);
        const sampled = (await call('get_node_properties', { node_uuid: object_path })).position;
        assert.ok(sampled.x > 0.5 && sampled.x < 1.5, 'Native clip interpolated the position');
        const deadline = Date.now() + 1000;
        let elapsed = timeline.time;
        while (elapsed <= timeline.time && Date.now() < deadline) {
            await delay(50);
            elapsed = (await call('get_animation', { object_path, name })).time;
        }
        assert.ok(elapsed > timeline.time, 'The native scene clock advanced after playback');
        await call('stop_timeline', { object_path });
        if (previousSecurity === 'Standard') {
            assert.equal(await call('is_mcp_tool_enabled', { tool_name: 'remove_track' }), false);
            await assert.rejects(call('remove_track', { object_path, track }), { code: 'tool_disabled' });
        }
        await allowDeletes();
        await call('remove_track', { object_path, track });
        assert.deepEqual(await call('list_tracks', { object_path }), []);
        checks.push('native Clip import, persisted keyframes and playback');

        assert.equal((await call('get_connections', { node_path: button, signal }))[0].target, object_path);
        assert.equal((await call('disconnect_signal', connection)).connected, false);
        assert.deepEqual(await call('get_connections', { node_path: button, signal }), []);
        checks.push('persistent UI events after scene reopen');

        const editedMaterial = await call('get_material', { object_path: sprite });
        assert.equal(editedMaterial.uuid, material.uuid);
        assert.deepEqual(editedMaterial.properties.find(({ name }) => name === color.name).value, blue);
        checks.push('native Material import, persisted property and renderer assignment');

        await call('remove_component', { node_uuid: object_path, component_uuid });
        assert.ok(!(await call('list_components', { node_uuid: object_path })).some(({ uuid }) => uuid === component_uuid));
        didComplete = true;
        return checks;
    } finally {
        const cleanup = [];
        const attempt = async (command, args) => {
            try { await call(command, args); } catch (error) { cleanup.push(error); }
        };
        for (const node_uuid of nodes.reverse()) await attempt('delete_node', { node_uuid });
        if (nodes.length) await attempt('save_scene');
        if (assets.length) {
            try { await allowDeletes(); } catch (error) { cleanup.push(error); }
            for (const path of assets.reverse()) await attempt('delete_asset', { path });
        }
        if (securityChanged) await attempt('set_mcp_security_level', { level: previousSecurity });
        if (didComplete && cleanup.length) throw new AggregateError(cleanup, 'Media fixture cleanup failed');
    }
}
module.exports = mediaAcceptance;
