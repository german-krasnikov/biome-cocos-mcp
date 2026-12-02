/// <reference types="@cocos/creator-types/editor" />

import { randomUUID } from 'node:crypto';
import type { AssetInfo } from '@cocos/creator-types/editor/packages/asset-db/@types/public';
import type { INode, IProperty } from '@cocos/creator-types/editor/packages/scene/@types/public';
import { CommandError } from './command-error';
import { editorCommands, type Args, type Handler, type SceneIdentity, type SceneRequest } from './editor-commands';
import type { WorkContext } from './editor-work';
import { verifySceneHandlers } from './scene-extra-verify';
import { boolArg, finite, invalid, objectArg, stringArg, vectorArg } from './scene-extra';

type Request = typeof Editor.Message.request;
type NodeInfo = { uuid: string; name: string; parent_uuid: string | null };
type PropertyKey = 'name' | 'active' | 'layer' | 'position' | 'rotation' | 'scale' | 'mobility';
type PropertyValue = NonNullable<IProperty['value']>;
type TestResult = { scene_uuid: string; passed: number; failed: number; results: unknown[] };
type TestRun = TestResult & { run_id: string; completed_at: string; mode: 'editor'; filter: string };
const TEST_HISTORY = 20;
const testRuns = new Map<string, TestRun>();
const MAX_ASSETS = 500;
const ASSET_ROOT = 'db://assets';
const NODE_FIELDS: readonly PropertyKey[] = ['name', 'active', 'layer', 'position', 'rotation', 'scale', 'mobility'];

function propertyKey(value: unknown): PropertyKey {
    if (!NODE_FIELDS.includes(value as PropertyKey)) invalid(`property must be one of ${NODE_FIELDS.join(', ')}`);
    return value as PropertyKey;
}

function propertyValue(key: PropertyKey, value: unknown): PropertyValue {
    if (key === 'name') {
        const name = stringArg(value, 'name');
        if (!name.trim()) invalid('name must contain non-whitespace text');
        return name;
    }
    if (key === 'active') return boolArg(value, key);
    if (key === 'position' || key === 'rotation' || key === 'scale') return vectorArg(value, key);
    const number = finite(value, key);
    if (key === 'layer' && (!Number.isSafeInteger(number) || number <= 0 || number > 0x80000000 || (number & (number - 1)))) {
        invalid('layer must be a single positive 32-bit layer flag');
    }
    if (key === 'mobility' && ![0, 1, 2].includes(number)) invalid('mobility must be 0, 1 or 2');
    return number;
}

function sameValue(key: string, a: unknown, b: unknown): boolean {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const left = a as Args;
    const right = b as Args;
    return ['x', 'y', 'z'].every((axis) => {
        const l = left[axis];
        const r = right[axis];
        if (typeof l !== 'number' || typeof r !== 'number') return false;
        const delta = l - r;
        return Math.abs(key === 'rotation' ? ((delta % 360 + 540) % 360) - 180 : delta) < 0.00001;
    });
}

function folderUrl(value: unknown): string {
    const url = stringArg(value, 'path', 1024).replace(/\/$/, '');
    if (url === ASSET_ROOT) return url;
    if (!url.startsWith(ASSET_ROOT + '/') || url.slice(ASSET_ROOT.length + 1).split('/').some((segment) =>
        !segment || segment === '.' || segment === '..' || /[{}\[\]*?\\%]/.test(segment))) {
        invalid('Use a literal Asset Database folder URL below db://assets');
    }
    return url;
}

function assetDTO(asset: AssetInfo) {
    return { uuid: asset.uuid, url: asset.url, type: asset.type, name: asset.name };
}

function assetQueryKind(value: unknown): 'asset' | 'script' | 'all' {
    if (value !== 'asset' && value !== 'script' && value !== 'all') invalid('kind must be asset, script or all');
    return value;
}

function oneUuid(value: unknown, operation: string): string {
    const ids = typeof value === 'string' ? [value] : value;
    if (!Array.isArray(ids) || ids.length !== 1 || typeof ids[0] !== 'string' || !ids[0]) {
        throw new CommandError('unknown_outcome', `Creator did not return one node UUID after ${operation}`);
    }
    return ids[0];
}

export function sceneExtraEditorCommands(request: Request, scene: SceneRequest, work?: WorkContext) {
    const base = editorCommands(request, scene, work);
    const query = (command: string, args: Args = {}) => scene('sceneextra:' + command, args);

    async function active(): Promise<string> {
        const state = await scene('identity', {}) as SceneIdentity;
        if (!state.scene_ready || !state.scene_uuid) throw new CommandError('not_ready', 'No active scene in Creator');
        return state.scene_uuid;
    }

    async function assertScene(sceneUuid: string, afterWrite = false) {
        const current = await scene('identity', {}) as SceneIdentity;
        if (!current.scene_ready || current.scene_uuid !== sceneUuid) {
            throw new CommandError(afterWrite ? 'unknown_outcome' : 'editor_error', 'The active scene changed during the operation');
        }
    }

    async function info(uuid: unknown): Promise<NodeInfo> {
        return await query('describe_node', { node_uuid: uuid }) as NodeInfo;
    }

    async function nodeDump(uuid: string): Promise<INode> {
        const dump = await request('scene', 'query-node', uuid);
        if (!dump || dump.uuid?.value !== uuid) throw new CommandError('not_found', `Node ${uuid} is unavailable in Creator`);
        return dump;
    }

    async function editable(uuid: unknown, sceneUuid: string, allowRoot = false): Promise<INode | null> {
        const id = stringArg(uuid, 'node_uuid');
        if (id === sceneUuid) {
            if (allowRoot) return null;
            invalid('The active scene root cannot be edited as a node');
        }
        await scene('get_node_properties', { node_uuid: id });
        const dump = await nodeDump(id);
        if (dump.locked?.value === true) throw new CommandError('editor_error', `Node ${id} is locked`);
        return dump;
    }

    async function updateProperties(uuid: unknown, changes: readonly [PropertyKey, PropertyValue][]) {
        const sceneUuid = await active();
        const id = stringArg(uuid, 'node_uuid');
        const dump = (await editable(id, sceneUuid))!;
        const patches = changes.flatMap(([key, value]) => {
            const previous = dump[key];
            if (!previous || previous.readonly) throw new CommandError('editor_error', `Property ${key} is read-only or unavailable`);
            return sameValue(key, previous.value, value) ? [] : [{ key, previous, next: { ...previous, value } }];
        });
        const values = () => Object.fromEntries(changes.map(([key]) => [key, dump[key].value]));
        if (!patches.length) return { uuid: id, properties: values() };
        await assertScene(sceneUuid);
        work?.assertActive();
        const recording: unknown = await request('scene', 'begin-recording', id);
        if (typeof recording !== 'number' && typeof recording !== 'string') {
            throw new CommandError('editor_error', 'Creator did not return an undo recording ID');
        }
        const attempted: typeof patches = [];
        let finish: 'end-recording' | 'cancel-recording' = 'cancel-recording';
        try {
            for (const patch of patches) {
                await assertScene(sceneUuid, attempted.length > 0);
                work?.beforeWrite();
                attempted.push(patch);
                const success = await request('scene', 'set-property', {
                    uuid: id, path: patch.key, dump: patch.next, record: false,
                });
                if (success === false) throw new CommandError('editor_error', `Creator rejected property ${patch.key}`);
            }
            await assertScene(sceneUuid, true);
            const actual = await nodeDump(id);
            if (patches.some(({ key, next }) => !sameValue(key, actual[key]?.value, next.value))) {
                throw new CommandError('editor_error', 'Creator did not confirm the requested node properties');
            }
            finish = 'end-recording';
            return { uuid: id, properties: Object.fromEntries(changes.map(([key]) => [key, actual[key].value])) };
        } catch (error) {
            if (attempted.length) {
                finish = 'end-recording';
                try {
                    await assertScene(sceneUuid, true);
                    for (const { key, previous } of attempted.reverse()) {
                        await assertScene(sceneUuid, true);
                        await request('scene', 'set-property', { uuid: id, path: key, dump: previous, record: false });
                    }
                    const restored = await nodeDump(id);
                    if (attempted.some(({ key, previous }) => !sameValue(key, restored[key]?.value, previous.value))) {
                        throw new Error('Creator did not confirm the original properties');
                    }
                    finish = 'cancel-recording';
                } catch {
                    throw new CommandError('unknown_outcome', 'Creator could not confirm restoration of the original node properties');
                }
            }
            throw error;
        } finally {
            try {
                await request('scene', finish, recording);
            } catch {
                throw new CommandError(attempted.length ? 'unknown_outcome' : 'editor_error', 'Creator could not finalize undo recording');
            }
        }
    }

    async function resolveAsset(value: unknown) {
        return await base.get_asset_info({ asset_url: value });
    }

    async function assetLinks(value: unknown, rawKind: unknown, message: 'query-asset-dependencies' | 'query-asset-users') {
        const asset = await resolveAsset(value);
        const kind = assetQueryKind(rawKind);
        const links = await request('asset-db', message, asset.uuid, kind);
        if (!Array.isArray(links) || links.some((item) => typeof item !== 'string')) {
            throw new CommandError('editor_error', 'Creator Asset Database returned malformed asset links');
        }
        const uuids = [...new Set(links)].sort();
        return { uuid: asset.uuid, url: asset.url, kind, uuids: uuids.slice(0, MAX_ASSETS), truncated: uuids.length > MAX_ASSETS };
    }

    const readCommands = ['get_node_path', 'get_node_ancestors', 'get_node_children', 'get_node_descendants',
        'resolve_node_path', 'find_nodes_with_component', 'describe_node', 'get_local_transform', 'get_world_transform',
        'get_spatial_context', 'transform_point_to_local', 'transform_point_to_world', 'get_scene_statistics',
        'get_scene_fingerprint', 'capture_scene_snapshot', 'diff_scene_snapshot', 'verify_node_exists',
        'verify_node_transform', 'verify_node_component', 'verify_scene_contract', 'call_method'] as const;
    const reads = Object.fromEntries(readCommands.map((command) => [command, (args: Args) => query(command, args)])) as
        Record<typeof readCommands[number], Handler>;

    return {
        ...reads,
        ...verifySceneHandlers(request, scene, work),
        async get_node_property({ node_uuid, property }: Args) {
            const key = propertyKey(property);
            const id = stringArg(node_uuid, 'node_uuid');
            const sceneUuid = await active();
            await scene('get_node_properties', { node_uuid: id });
            const dump = await nodeDump(id);
            await assertScene(sceneUuid);
            const field = dump[key];
            if (!field) throw new CommandError('not_found', `Property ${key} is unavailable on node ${id}`);
            return { uuid: id, property: key, type: field.type ?? null, value: field.value, read_only: !!field.readonly };
        },
        async set_node_property({ node_uuid, property, value }: Args) {
            const key = propertyKey(property);
            return await updateProperties(node_uuid, [[key, propertyValue(key, value)]]);
        },
        async set_node_active({ node_uuid, active: enabled }: Args) {
            return await updateProperties(node_uuid, [['active', boolArg(enabled, 'active')]]);
        },
        async set_transform({ node_uuid, transform }: Args) {
            const entries = Object.entries(objectArg(transform, 'transform'));
            if (!entries.length) invalid('transform must specify position, rotation or scale');
            const changes = entries.map(([key, value]): [PropertyKey, PropertyValue] => {
                if (key !== 'position' && key !== 'rotation' && key !== 'scale') invalid(`Unknown transform field ${key}`);
                return [key, vectorArg(value, key)];
            });
            return await updateProperties(node_uuid, changes);
        },
        async reset_node_transform({ node_uuid }: Args) {
            return await updateProperties(node_uuid, [
                ['position', { x: 0, y: 0, z: 0 }], ['rotation', { x: 0, y: 0, z: 0 }], ['scale', { x: 1, y: 1, z: 1 }],
            ]);
        },
        async reparent_node({ node_uuid, parent_uuid, keep_world_transform }: Args) {
            const sceneUuid = await active();
            const id = stringArg(node_uuid, 'node_uuid');
            const parent = parent_uuid === '' ? sceneUuid : stringArg(parent_uuid, 'parent_uuid');
            const keepWorldTransform = boolArg(keep_world_transform, 'keep_world_transform');
            await editable(id, sceneUuid);
            await editable(parent, sceneUuid, true);
            if (parent === id || (parent !== sceneUuid &&
                (await query('call_method', { node_uuid: parent, method: 'isChildOf', target_uuid: id }) as { result: boolean }).result)) {
                invalid('A node cannot be moved under itself or its descendants');
            }
            if ((await info(id)).parent_uuid === parent) return { uuid: id, parent_uuid: parent };
            await assertScene(sceneUuid);
            work?.beforeWrite();
            await request('scene', 'set-parent', { parent, uuids: id, keepWorldTransform });
            await assertScene(sceneUuid, true);
            if ((await info(id)).parent_uuid !== parent) {
                throw new CommandError('unknown_outcome', 'Creator did not confirm the new node parent');
            }
            return { uuid: id, parent_uuid: parent };
        },
        async duplicate_node({ node_uuid }: Args) {
            const sceneUuid = await active();
            const id = stringArg(node_uuid, 'node_uuid');
            await editable(id, sceneUuid);
            await assertScene(sceneUuid);
            work?.beforeWrite();
            const created = oneUuid(await request('scene', 'duplicate-node', id), 'duplicating the node');
            await assertScene(sceneUuid, true);
            return await info(created);
        },
        async instance_scene({ asset_url, parent_uuid }: Args) {
            const asset = await resolveAsset(asset_url);
            if (asset.type !== 'cc.Prefab') invalid('Use a project prefab asset');
            const sceneUuid = await active();
            const parent = parent_uuid === '' ? sceneUuid : stringArg(parent_uuid, 'parent_uuid');
            await editable(parent, sceneUuid, true);
            await assertScene(sceneUuid);
            work?.beforeWrite();
            const created = oneUuid(await request('scene', 'create-node', {
                parent, assetUuid: asset.uuid, type: asset.type, snapshot: true, canvasRequired: false,
            }), 'instantiating the prefab');
            await assertScene(sceneUuid, true);
            const instance = await info(created);
            return { ...instance, prefab_uuid: asset.uuid, requested_parent_uuid: parent,
                auto_parented: instance.parent_uuid !== parent };
        },
        async get_asset_dependencies({ asset_url, kind }: Args) {
            return await assetLinks(asset_url, kind, 'query-asset-dependencies');
        },
        async get_asset_users({ asset_url, kind }: Args) {
            return await assetLinks(asset_url, kind, 'query-asset-users');
        },
        async get_asset_meta_summary({ asset_url }: Args) {
            const asset = await resolveAsset(asset_url);
            const meta = await request('asset-db', 'query-asset-meta', asset.uuid);
            if (!meta || meta.uuid !== asset.uuid) throw new CommandError('not_found', 'Asset metadata is unavailable');
            const subAssets = Object.values(meta.subMetas ?? {});
            return { uuid: asset.uuid, url: asset.url, importer: meta.importer, version: meta.ver, imported: !!meta.imported,
                file_count: meta.files?.length ?? 0, user_data_keys: Object.keys(meta.userData ?? {}).sort().slice(0, MAX_ASSETS),
                sub_asset_count: subAssets.length, sub_assets: subAssets.slice(0, MAX_ASSETS).map(({ uuid, importer, name }) => ({ uuid, importer, name })) };
        },
        async resolve_asset_url({ asset_uuid }: Args) {
            const uuid = stringArg(asset_uuid, 'asset_uuid');
            if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:@[a-f0-9]+)?$/i.test(uuid)) invalid('Use a Creator asset UUID');
            const asset = await resolveAsset(uuid);
            return { uuid: asset.uuid, url: asset.url };
        },
        async filter_assets_by_type({ path, asset_type }: Args) {
            const folder = folderUrl(path);
            const type = stringArg(asset_type, 'asset_type');
            const items = await request('asset-db', 'query-assets', { pattern: folder + '/**/*', ccType: type });
            if (!Array.isArray(items)) throw new CommandError('editor_error', 'Creator Asset Database did not return assets');
            const assets = items.filter((asset) => asset.url.startsWith(folder + '/') && asset.type === type)
                .sort((a, b) => a.url < b.url ? -1 : Number(a.url > b.url));
            return { assets: assets.slice(0, MAX_ASSETS).map(assetDTO), truncated: assets.length > MAX_ASSETS };
        },
        async run_tests({ contract, filter, mode }: Args): Promise<TestRun> {
            if (mode !== 'editor') invalid('mode must be editor');
            if (typeof filter !== 'string' || filter.length > 256 || filter.includes('\0')) invalid('filter must be a string up to 256 characters');
            const result = await query('verify_scene_contract', { contract, filter }) as TestResult;
            work?.beforeWrite();
            const run: TestRun = { ...result, run_id: randomUUID(), completed_at: new Date().toISOString(), mode, filter };
            testRuns.set(run.run_id, run);
            if (testRuns.size > TEST_HISTORY) testRuns.delete(testRuns.keys().next().value!);
            return run;
        },
        async get_test_run({ run_id }: Args) {
            const id = stringArg(run_id, 'run_id');
            const run = testRuns.get(id);
            if (!run) throw new CommandError('not_found', 'No retained scene test run has that ID');
            return run;
        },
        async list_scene_test_runs() {
            return { runs: [...testRuns.values()].reverse().map(({ results: _results, ...summary }) => summary) };
        },
    };
}
