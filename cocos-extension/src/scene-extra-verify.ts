/// <reference types="@cocos/creator-types/editor" />

import { CommandError } from './command-error';
import { editorCommands, type Args, type SceneIdentity, type SceneRequest } from './editor-commands';
import { fileHandlers } from './editor-extra-files';
import { compileErrors, compileStatus } from './editor-extra-runtime';
import type { WorkContext } from './editor-work';

type Request = typeof Editor.Message.request;
const CHECK_LIMIT = 500;
const ISSUE_LIMIT = 200;
const INSPECTOR_BATCH = 16;

export function serializedAssetReferences(text: string): string[] {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) throw new Error('Expected Creator scene object records');
    const pending: unknown[] = [...parsed];
    const found = new Set<string>();
    while (pending.length) {
        const value = pending.pop();
        if (!value || typeof value !== 'object') continue;
        if ('__uuid__' in value && typeof value.__uuid__ === 'string' && value.__uuid__) found.add(value.__uuid__);
        for (const entry of Object.values(value)) pending.push(entry);
    }
    return [...found];
}

type InspectorTargets = { node_uuids: string[]; missing_script_node_uuids: string[] };
type HierarchyAudit = { scene_uuid: string; warnings: number; issues: unknown[]; truncated: boolean };

function inspectorReferences(dumps: unknown[]) {
    const candidates = new Map<string, Set<string>>();
    const literals = new Set<string>();
    const pending = dumps.map((value) => ({ value, type: '' }));
    let visited = 0;
    while (pending.length) {
        if (++visited > 250_000) throw new CommandError('result_limit', 'Scene Inspector reference scan is too large');
        const { type, value } = pending.pop()!;
        if (!value || typeof value !== 'object') continue;
        if (Array.isArray(value)) {
            for (const item of value) pending.push({ type, value: item });
            continue;
        }
        const obj = value as Args;
        if (typeof obj.__uuid__ === 'string' && obj.__uuid__) literals.add(obj.__uuid__);
        if (type && typeof obj.uuid === 'string' && obj.uuid) {
            if (!candidates.has(type)) candidates.set(type, new Set());
            candidates.get(type)!.add(obj.uuid);
        }
        if (typeof obj.type === 'string' && Object.prototype.hasOwnProperty.call(obj, 'value')) {
            pending.push({ type: obj.type, value: obj.value });
            continue;
        }
        for (const [key, nested] of Object.entries(obj)) {
            if (key !== 'children') pending.push({ type: '', value: nested });
        }
    }
    return { literals, candidates };
}

export function verifySceneHandlers(request: Request, scene: SceneRequest, work?: WorkContext) {
    async function readInspector(targets: InspectorTargets): Promise<string[]> {
        if (targets.node_uuids.length > CHECK_LIMIT) {
            throw new CommandError('result_limit', `Save scenes with more than ${CHECK_LIMIT} nodes before verifying references`);
        }
        const dumps: unknown[] = [];
        for (let i = 0; i < targets.node_uuids.length; i += INSPECTOR_BATCH) {
            work?.assertActive();
            const batch = await Promise.all(targets.node_uuids.slice(i, i + INSPECTOR_BATCH)
                .map((uuid) => request('scene', 'query-node', uuid)));
            if (batch.some((dump) => !dump)) throw new CommandError('editor_error', 'Creator could not inspect an active scene node');
            dumps.push(...batch);
        }
        const { literals, candidates } = inspectorReferences(dumps);
        if (candidates.size) {
            const assetTypes = await scene('sceneextra:asset_descriptor_types', { types: [...candidates.keys()] }) as string[];
            for (const type of assetTypes) {
                for (const uuid of candidates.get(type) ?? []) literals.add(uuid);
            }
        }
        return [...literals];
    }

    async function validateReferences() {
        const identity = await scene('identity', {}) as SceneIdentity;
        if (!identity.scene_ready || !identity.scene_uuid) throw new CommandError('not_ready', 'No active scene in Creator');
        const scene_uuid = identity.scene_uuid;
        const dirty = await request('scene', 'query-dirty');
        if (typeof dirty !== 'boolean') throw new CommandError('editor_error', 'Creator did not confirm the scene save state');
        if (!await request('asset-db', 'query-ready')) throw new CommandError('not_ready', 'Creator Asset Database is not ready');
        const targets = await scene('sceneextra:inspect_scene_reference_targets', {}) as InspectorTargets;
        const sources = new Map<string, Set<string>>();
        const limits: string[] = [];
        function add(ids: string[], source: string) {
            for (const id of ids) {
                const [base, ...suffix] = id.split('@');
                let uuid = base;
                if (/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(base)) uuid = base.toLowerCase();
                else if (/^(?:[a-f0-9]{2}[A-Za-z0-9+/]{20}|[a-f0-9]{5}[A-Za-z0-9+/]{18})$/.test(base)) uuid = Editor.Utils.UUID.decompressUUID(base);
                const normalized = [uuid, ...suffix].join('@');
                if (!sources.has(normalized)) sources.set(normalized, new Set());
                sources.get(normalized)!.add(source);
            }
        }
        if (!dirty) {
            try {
                const asset = await editorCommands(request, scene).get_asset_info({ asset_url: scene_uuid });
                if (asset.type !== 'cc.SceneAsset') throw new Error('Expected the active project scene');
                const content = await fileHandlers(request, Editor.Project.path).read_file({ path: asset.url });
                add(serializedAssetReferences(content), 'saved_scene');
            } catch {
                limits.push('saved_scene_serialization_unavailable');
            }
        } else {
            limits.push('dirty_scene_inspector_only');
        }
        if (limits.length) add(await readInspector(targets), 'inspector');
        const issues: Array<{ uuid: string; issue: string; sources: string[] }> = [];
        if (sources.size > CHECK_LIMIT) throw new CommandError('result_limit', `Scene has over ${CHECK_LIMIT} distinct asset references`);
        for (let i = 0, ids = [...sources.keys()]; i < ids.length; i += INSPECTOR_BATCH) {
            work?.assertActive();
            await Promise.all(ids.slice(i, i + INSPECTOR_BATCH).map(async (uuid) => {
                const match = await request('asset-db', 'query-asset-info', uuid);
                const details = { uuid, sources: [...sources.get(uuid)!].sort() };
                if (!match || match.uuid !== uuid) issues.push({ ...details, issue: 'missing_asset' });
                else if (match.invalid) issues.push({ ...details, issue: 'invalid_asset' });
            }));
        }
        const after = await scene('identity', {}) as SceneIdentity;
        if (after.scene_uuid !== scene_uuid) throw new CommandError('editor_error', 'The active scene changed during verification');
        if (await request('scene', 'query-dirty') !== dirty) throw new CommandError('editor_error', 'The scene save state changed during verification');
        issues.sort((a, b) => a.uuid < b.uuid ? -1 : Number(a.uuid > b.uuid));
        return { scene_uuid, dirty, checked: sources.size, errors: issues.length, issues: issues.slice(0, ISSUE_LIMIT),
            truncated: issues.length > ISSUE_LIMIT, complete: limits.length === 0, limits,
            missing_script_node_uuids: targets.missing_script_node_uuids };
    }

    return {
        async validate_references() {
            return await validateReferences();
        },
        async scan_scene() {
            const references = await validateReferences();
            const hierarchy = await scene('sceneextra:scan_scene_graph', {}) as HierarchyAudit;
            if (hierarchy.scene_uuid !== references.scene_uuid) throw new CommandError('editor_error', 'The active scene changed during verification');
            return { scene_uuid: references.scene_uuid, errors: references.errors + references.missing_script_node_uuids.length,
                warnings: hierarchy.warnings, hierarchy, references };
        },
        async verify_after_change() {
            const references = await validateReferences();
            const compile = { ...compileStatus(), errors: (await compileErrors()).length };
            const passed = references.errors === 0 && references.missing_script_node_uuids.length === 0 &&
                compile.errors === 0 && !compile.compiling && references.complete && compile.observed;
            return { scene_uuid: references.scene_uuid, passed, compile, references };
        },
    };
}
