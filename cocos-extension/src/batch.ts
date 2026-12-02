import { CommandError } from './command-error';
import { BATCH_PROPERTIES } from './generated/batch-properties';
import { TOOL_SPECS, ToolName } from './generated/tool-specs';
import { isRecord } from './session';
import type { Args, SceneIdentity, SceneRequest } from './editor-commands';
import type { WorkContext } from './editor-work';

type Context = {
    validate(name: ToolName, args: Args): Args;
    enabled(name: ToolName): Promise<void>;
    run(name: ToolName, args: Args): Promise<unknown>;
    scene: SceneRequest;
    request: typeof Editor.Message.request;
    work?: WorkContext;
    requireReady(): Promise<void>;
    expectedBuild: string;
};
type Edit = { uuid: string; path: string; dump: Args; next: string | boolean };

export async function executeBatch(commands: unknown, ctx: Context) {
    if (!Array.isArray(commands) || !commands.length || commands.length > 64) {
        throw new CommandError('invalid_argument', 'A batch accepts 1–64 commands');
    }
    const items = commands.map((item) => {
        if (!isRecord(item) || Object.keys(item).some(k => k !== 'cmd' && k !== 'args')
            || typeof item.cmd !== 'string' || !Object.prototype.hasOwnProperty.call(TOOL_SPECS, item.cmd)
            || item.cmd === 'execute_batch' || (item.args !== undefined && !isRecord(item.args))) {
            throw new CommandError('invalid_argument', 'Expected a public, non-batch cmd and args object');
        }
        const name = item.cmd as ToolName;
        return {name, args: ctx.validate(name, (item.args ?? {}) as Args)};
    });
    for (const {name} of items) await ctx.enabled(name);
    if (items.every(({name}) => TOOL_SPECS[name].effect === 'RO')) {
        const results = [];
        for (const {name, args} of items) results.push(await ctx.run(name, args));
        return {mode: 'read', results};
    }
    const writes = items.map(({name, args}) => {
        const rule = BATCH_PROPERTIES.find(({value}) => value.tool === name)?.value;
        if (!rule) throw new CommandError('invalid_argument', 'This operation cannot join a property-edit transaction');
        if (rule.field === 'name' && (typeof args.name !== 'string' || !args.name.trim()
            || args.name.length > 256 || args.name.includes('\0'))) {
            throw new CommandError('invalid_argument', 'Invalid node name');
        }
        return {uuid: args.node_uuid as string, path: rule.field, next: args[rule.argument] as string | boolean};
    });
    await ctx.requireReady();
    const identity = async () => {
        const observed = await ctx.scene('identity', {}) as SceneIdentity;
        if (!observed.scene_ready || observed.scene_build_id !== ctx.expectedBuild) {
            throw new CommandError('not_ready', 'Scene build changed during batch');
        }
        return observed.scene_uuid;
    };
    const sceneId = await identity();
    if (!sceneId) throw new CommandError('not_ready', 'No active scene');
    async function checkScene() {
        if (await identity() !== sceneId) throw new CommandError('unknown_outcome', 'Active scene changed during batch');
    }
    const edits: Edit[] = [];
    for (const write of writes) {
        if (write.uuid === sceneId) throw new CommandError('invalid_argument', 'Cannot edit the scene root');
        await ctx.scene('get_node_properties', {node_uuid: write.uuid});
        const node = await ctx.request('scene', 'query-node', write.uuid);
        const dump = node && (node as unknown as Args)[write.path];
        if (!isRecord(dump) || dump.readonly || node?.locked?.value === true) {
            throw new CommandError('invalid_argument', 'Property is unavailable for editing');
        }
        edits.push({...write, dump});
    }
    await checkScene();
    ctx.work?.assertActive();
    const recording = await ctx.request('scene', 'begin-recording', [...new Set(edits.map(e => e.uuid))]);
    if (typeof recording !== 'number' && typeof recording !== 'string') throw new CommandError('editor_error', 'Recording failed');
    const sent: Edit[] = [];
    async function apply(edit: Edit, value: string | boolean) {
        const ok = await ctx.request('scene', 'set-property', {
            uuid: edit.uuid, path: edit.path, dump: {...edit.dump, value}, record: false,
        });
        if (ok === false) throw new CommandError('editor_error', 'Creator declined property edit');
        const node = await ctx.request('scene', 'query-node', edit.uuid);
        const actual = node && (node as unknown as Args)[edit.path];
        if (!isRecord(actual) || actual.value !== value) throw new CommandError('editor_error', 'Property change unconfirmed');
    }
    try {
        for (const edit of edits) {
            await checkScene();
            ctx.work?.beforeWrite();
            sent.push(edit);
            await apply(edit, edit.next);
        }
        await checkScene();
    } catch (reason) {
        let restored = false;
        try {
            for (const edit of sent.reverse()) {
                await checkScene();
                await apply(edit, edit.dump.value as string | boolean);
            }
            restored = true;
        } catch {
            throw new CommandError('unknown_outcome', 'Creator could not confirm batch rollback');
        } finally {
            try {
                await ctx.request('scene', restored ? 'cancel-recording' : 'end-recording', recording);
            } catch {
                throw new CommandError('unknown_outcome', 'Creator could not close the batch recording');
            }
        }
        throw reason;
    }
    try {
        await ctx.request('scene', 'end-recording', recording);
    } catch {
        throw new CommandError('unknown_outcome', 'Creator could not confirm the end of the batch recording');
    }
    return {mode: 'atomic', count: edits.length, scene_uuid: sceneId};
}
