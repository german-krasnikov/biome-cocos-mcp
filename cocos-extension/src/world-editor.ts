/// <reference types="@cocos/creator-types/editor" />

import { randomUUID } from 'node:crypto';
import { CommandError } from './command-error';
import { editorCommands, type Args, type Handler, type SceneIdentity, type SceneRequest } from './editor-commands';
import type { WorkContext } from './editor-work';
import { mediaSupport } from './media-support';
import { invalid, stringArg } from './scene-extra';
import { primitiveInput } from './world-input';

const READS = ['get_camera_3d', 'get_light_3d', 'get_mesh_bounds_3d', 'project_world_to_screen_3d', 'pick_scene_3d'] as const;

export function worldEditorCommands(request: typeof Editor.Message.request, scene: SceneRequest, work?: WorkContext) {
    // The bridge keeps its exclusive work lane during compensation, even after a client disconnects.
    const rollback = editorCommands(request, scene);
    const sdk = mediaSupport(request, scene, work);
    const call = (command: string, args: Args) => scene('world:' + command, args);

    async function active(): Promise<string> {
        const { scene_uuid, scene_ready } = await scene('identity', {}) as SceneIdentity;
        if (!scene_uuid || !scene_ready) throw new CommandError('not_ready', 'No active scene in Creator');
        return scene_uuid;
    }

    async function startRecording(uuid: string, sceneUuid: string, edit: () => Promise<unknown>) {
        await sdk.assertScene(sceneUuid);
        work?.assertActive();
        const recording = await request('scene', 'begin-recording', uuid);
        if (typeof recording !== 'number' && typeof recording !== 'string') {
            throw new CommandError('editor_error', 'Creator did not return an undo recording ID');
        }
        let wrote = false;
        try {
            work?.beforeWrite();
            wrote = true;
            const result = await edit();
            await sdk.assertScene(sceneUuid, true);
            work?.assertActive();
            return result;
        } finally {
            try {
                await request('scene', wrote ? 'end-recording' : 'cancel-recording', recording);
            } catch {
                throw new CommandError(wrote ? 'unknown_outcome' : 'editor_error', 'Creator could not finalize undo recording');
            }
        }
    }

    async function editComponent(command: 'set_camera_3d' | 'set_light_3d', { node_uuid, settings }: Args) {
        const node = await sdk.locate(node_uuid, true);
        const args = { node_uuid: node.uuid, settings, scene_uuid: node.sceneUuid };
        await call(command, args);
        return startRecording(node.uuid, node.sceneUuid, () => call(command, { ...args, apply: true }));
    }

    const readHandlers = Object.fromEntries(READS.map((command) => [command, (args: Args) => call(command, args)])) as
        Record<typeof READS[number], Handler>;

    return {
        ...readHandlers,
        set_camera_3d: (args: Args) => editComponent('set_camera_3d', args),
        set_light_3d: (args: Args) => editComponent('set_light_3d', args),
        async create_primitive_3d({ name, primitive, parent_uuid, size, color }: Args) {
            const safeName = stringArg(name, 'name');
            if (!safeName.trim()) invalid('name must contain non-whitespace text');
            const { tint } = primitiveInput(primitive, size, color);
            const sceneUuid = await active();
            const parent = parent_uuid === '' ? sceneUuid : stringArg(parent_uuid, 'parent_uuid');
            if (parent !== sceneUuid) await sdk.locate(parent, true);
            const args = { primitive, size, color, scene_uuid: sceneUuid };
            await call('check_primitive', args);
            let material: Awaited<ReturnType<typeof sdk.create>> | undefined;
            let nodeUuid: string | undefined;
            try {
                if (tint) {
                    const { uuid: effectUuid } = await sdk.engine('effect', { name: 'builtin-standard' }) as { uuid: string };
                    const [r, g, b, a] = tint;
                    const stem = `biome-primitive-${randomUUID()}`;
                    await sdk.assertScene(sceneUuid);
                    material = await sdk.create(`db://assets/${stem}.mtl`, 'cc.Material', {
                        __type__: 'cc.Material', _name: stem, _objFlags: 0, _native: '',
                        _effectAsset: { __uuid__: effectUuid }, _techIdx: a === 255 ? 0 : 1,
                        _defines: [], _props: [{ mainColor: { __type__: 'cc.Color', r, g, b, a } }],
                    });
                }
                await sdk.assertScene(sceneUuid);
                work?.beforeWrite();
                const created = await request('scene', 'create-node', { parent, name: safeName, snapshot: true, nameIncrease: false });
                if (typeof created !== 'string' || !created) {
                    throw new CommandError('unknown_outcome', 'Creator did not return the new primitive node UUID');
                }
                nodeUuid = created;
                const result = await startRecording(nodeUuid, sceneUuid, () => call('finish_primitive', {
                    ...args, node_uuid: nodeUuid, material_uuid: material?.uuid,
                }));
                return { ...result as Args, material_url: material?.url ?? null };
            } catch (error) {
                if (nodeUuid || material) {
                    try {
                        await sdk.assertScene(sceneUuid, true);
                        if (nodeUuid) await rollback.delete_node({ node_uuid: nodeUuid });
                        await sdk.assertScene(sceneUuid, true);
                        if (material) {
                            const current = await request('asset-db', 'query-asset-info', material.url);
                            if (current && current.uuid !== material.uuid) {
                                throw new Error('The generated material URL now points to a different asset');
                            }
                            if (current) await request('asset-db', 'delete-asset', material.url);
                            if (await request('asset-db', 'query-asset-info', material.url)) {
                                throw new Error('Creator did not remove the generated material');
                            }
                        }
                    } catch {
                        throw new CommandError('unknown_outcome', 'Creator could not confirm cleanup of the 3D primitive');
                    }
                }
                throw error;
            }
        },
    };
}
