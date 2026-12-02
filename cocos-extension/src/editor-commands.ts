/// <reference types="@cocos/creator-types/editor" />
import type { AssetInfo } from '@cocos/creator-types/editor/packages/asset-db/@types/public';
import type { INode } from '@cocos/creator-types/editor/packages/scene/@types/public';
import { setTimeout as delay } from 'node:timers/promises';
import { CommandError } from './session';

export type Args = Record<string, unknown>;
export type Handler = (args: Args) => Promise<unknown>;
type Request = typeof Editor.Message.request;
export type SceneRequest = (command: string, args: Args) => Promise<unknown>;
export type SceneIdentity = { scene_ready: boolean; scene_uuid: string | null; scene_build_id: string };
type NodeIdentity = { uuid: string; name: string };

const ASSET_ROOT = 'db://assets';
const MAX_ASSETS = 500;

function resourcePath(value: unknown): string {
    if (typeof value !== 'string' || value.length > 1024 || !new RegExp('^db://assets(?:/|$)').test(value) ||
        value.includes('\\') || value.includes('\0') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(value)) {
        throw new CommandError('invalid_argument', 'Use a path under db://assets');
    }
    return value.replace(/\/$/, '');
}

function nodeName(value: unknown): string {
    if (typeof value !== 'string' || !value.trim() || value.length > 256 || value.includes('\0')) {
        throw new CommandError('invalid_argument', 'Use a nonempty node name up to 256 characters');
    }
    return value;
}

function assetDTO(asset: AssetInfo) {
    return { uuid: asset.uuid, url: asset.url, type: asset.type, name: asset.name };
}

export function editorCommands(request: Request, scene: SceneRequest) {
    async function identity(): Promise<SceneIdentity> {
        return await scene('identity', {}) as SceneIdentity;
    }

    async function assetInfo(value: unknown): Promise<AssetInfo> {
        const byId = typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:@[a-f0-9]+)?$/i.test(value);
        const identifier = byId ? value.toLowerCase() : resourcePath(value);
        const asset = await request('asset-db', 'query-asset-info', identifier);
        const exact = asset && (byId ? asset.uuid === identifier : asset.url === identifier);
        if (!exact || !(asset.url === ASSET_ROOT || asset.url.startsWith(ASSET_ROOT + '/'))) {
            throw new CommandError('not_found', `Asset ${identifier} was not found`);
        }
        return asset;
    }

    async function activeNode(node_uuid: unknown): Promise<NodeIdentity> {
        return await scene('get_node_properties', { node_uuid }) as NodeIdentity;
    }

    async function editableNode(node_uuid: unknown): Promise<INode> {
        const active = await identity();
        if (active.scene_uuid === node_uuid) throw new CommandError('invalid_argument', 'The scene root cannot be edited as a node');
        await activeNode(node_uuid);
        const dump = await request('scene', 'query-node', node_uuid as string);
        if (!dump || dump.locked?.value === true) throw new CommandError('editor_error', 'The node is locked or unavailable');
        return dump;
    }

    async function exactSceneAsset(active: SceneIdentity) {
        if (!active.scene_ready || !active.scene_uuid) throw new CommandError('not_ready', 'No active scene in Creator');
        const asset = await request('asset-db', 'query-asset-info', active.scene_uuid);
        if (!asset || asset.type !== 'cc.SceneAsset' || !asset.url.startsWith(ASSET_ROOT + '/')) {
            throw new CommandError('editor_error', 'The current scene has no project asset URL. Save it in Creator first.');
        }
        return { uuid: asset.uuid, url: asset.url };
    }

    return {
        async list_assets({ path, pattern }: Args) {
            const base = resourcePath(path);
            if (typeof pattern !== 'string' || pattern.length > 256 || /[{}\[\]\\\0]/.test(pattern)) {
                throw new CommandError('invalid_argument', 'Use a glob with * and ? in the asset path');
            }
            if (/[{}\[\]*?]/.test(base) || pattern.startsWith('/') || /(?:^|\/)\.{1,2}(?:\/|$)/.test(pattern)) {
                throw new CommandError('invalid_argument', 'Use a literal base path and a relative glob');
            }
            const suffix = pattern.includes('/') ? pattern : `**/${pattern || '*'}`;
            const assets = await request('asset-db', 'query-assets', { pattern: `${base}/${suffix}` });
            const matching = assets.filter(({ url }) => url.startsWith(base + '/'));
            matching.sort((a, b) => a.url < b.url ? -1 : Number(a.url > b.url));
            return { assets: matching.slice(0, MAX_ASSETS).map(assetDTO), truncated: matching.length > MAX_ASSETS };
        },
        async get_asset_info({ asset_url }: Args) {
            const asset = await assetInfo(asset_url);
            return { ...assetDTO(asset), importer: asset.importer, is_directory: asset.isDirectory };
        },
        async open_scene({ asset_url }: Args) {
            const asset = await assetInfo(asset_url);
            if (asset.type !== 'cc.SceneAsset') throw new CommandError('invalid_argument', 'The asset is not a scene');
            if (await request('scene', 'query-dirty')) {
                throw new CommandError('dirty_scene', 'Save the current scene before opening another scene');
            }
            if ((await identity()).scene_uuid !== asset.uuid) await request('scene', 'open-scene', asset.uuid);
            const deadline = Date.now() + 10_000;
            do {
                const state = await identity();
                if (state.scene_ready && state.scene_uuid === asset.uuid) return { uuid: asset.uuid, url: asset.url };
                await delay(50);
            } while (Date.now() < deadline);
            throw new CommandError('editor_error', `Creator did not open scene ${asset.url}`);
        },
        async save_scene() {
            const sceneAsset = await exactSceneAsset(await identity());
            await request('scene', 'save-scene');
            const next = await identity();
            if (next.scene_uuid !== sceneAsset.uuid || await request('scene', 'query-dirty')) {
                throw new CommandError('editor_error', 'Creator did not confirm the scene was saved');
            }
            return sceneAsset;
        },
        async create_node({ name, parent_uuid }: Args) {
            const safeName = nodeName(name);
            const parent = parent_uuid ? (await activeNode(parent_uuid)).uuid : (await identity()).scene_uuid;
            if (!parent) throw new CommandError('not_ready', 'No active scene in Creator');
            const uuid = await request('scene', 'create-node', { parent, name: safeName, snapshot: true, nameIncrease: false });
            if (typeof uuid !== 'string' || !uuid) throw new CommandError('editor_error', 'Creator did not return a node UUID');
            const created = await activeNode(uuid);
            return { uuid, name: created.name };
        },
        async rename_node({ node_uuid, name }: Args) {
            const safeName = nodeName(name);
            const dump = await editableNode(node_uuid);
            const uuid = node_uuid as string;
            if (dump.name?.value === safeName) return { uuid, name: safeName };
            if (!dump.name || dump.name.readonly) throw new CommandError('editor_error', 'The node name is read-only');
            const success = await request('scene', 'set-property', {
                uuid, path: 'name', dump: { ...dump.name, value: safeName }, record: true,
            });
            if (success === false || (await activeNode(uuid)).name !== safeName) {
                throw new CommandError('editor_error', 'Creator did not confirm the node rename');
            }
            return { uuid, name: safeName };
        },
        async delete_node({ node_uuid }: Args) {
            await editableNode(node_uuid);
            const uuid = node_uuid as string;
            await request('scene', 'remove-node', { uuid });
            try {
                await activeNode(uuid);
            } catch (error) {
                if (error instanceof CommandError && error.code === 'not_found') return { uuid };
                throw error;
            }
            throw new CommandError('editor_error', 'Creator did not confirm the node removal');
        },
    };
}
