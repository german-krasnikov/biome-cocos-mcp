/// <reference types="@cocos/creator-types/editor" />
import { realpathSync } from 'node:fs';
import { TOOL_SPECS, ToolName } from './generated/tool-specs';
import { editorCommands, Args, Handler, SceneIdentity } from './editor-commands';
import { Bridge, CommandError, isRecord } from './session';
import { EditorWork, WorkContext } from './editor-work';

const BUILD_ID = '__BIOME_EMBEDDED_BUILD_ID__';
const EXTENSION = 'biome-mcp';
const PROTOCOL_VERSION = 1;

type ArgumentSpec = { type: 'string' | 'int'; required: boolean; default?: string | number };
const editorWork = new EditorWork();
let bridge: Bridge | undefined;
let projectPath = '';
let startupError: string | null = null;

async function scene(command: string, args: Args): Promise<unknown> {
    const reply: unknown = await Editor.Message.request('scene', 'execute-scene-script', {
        name: EXTENSION, method: 'dispatch', args: [command, args],
    });
    if (!isRecord(reply)) throw new CommandError('not_ready', 'Creator scene script is not ready');
    if (isRecord(reply.error) && typeof reply.error.code === 'string' && typeof reply.error.message === 'string') {
        throw new CommandError(reply.error.code, reply.error.message);
    }
    if (!Object.prototype.hasOwnProperty.call(reply, 'result')) {
        throw new CommandError('editor_error', 'Creator returned an invalid scene response');
    }
    return reply.result;
}

type SceneProbe = { scene_build_id: string | null; scene_ready: boolean; error: string | null };
let activeProbe: Promise<SceneProbe> | undefined;

async function queryScene(): Promise<SceneProbe> {
    try {
        if (!await Editor.Message.request('scene', 'query-is-ready')) {
            throw new CommandError('not_ready', 'Creator scene is not ready');
        }
        const identity = await scene('identity', {}) as SceneIdentity;
        const matching = identity.scene_build_id === BUILD_ID;
        return {
            scene_build_id: identity.scene_build_id,
            scene_ready: identity.scene_ready && matching,
            error: !matching ? 'Creator has different builds loaded for main and scene'
                : identity.scene_ready ? null : 'Creator has no active scene',
        };
    } catch (reason) {
        return {
            scene_build_id: null, scene_ready: false,
            error: reason instanceof Error ? reason.message : String(reason),
        };
    }
}

async function probe() {
    activeProbe ??= queryScene().finally(() => { activeProbe = undefined; });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const { scene_build_id, scene_ready, error } = await Promise.race([
            activeProbe,
            new Promise<SceneProbe>((resolve) => {
                timer = setTimeout(() => resolve({
                    scene_build_id: null, scene_ready: false, error: 'Creator scene IPC is still starting',
                }), 1_500);
            }),
        ]);
        return {
            error,
            status: {
                protocol_version: PROTOCOL_VERSION,
                project_path: projectPath,
                editor_version: Editor.App.version,
                generation: bridge?.generation ?? '',
                main_build_id: BUILD_ID,
                scene_build_id,
                scene_ready,
            },
        };
    } finally {
        clearTimeout(timer);
    }
}

async function getStatus() {
    const { status, error } = await probe();
    return {
        ...status,
        port: bridge?.port ?? null,
        state: bridge?.state ?? 'Down',
        last_error: startupError ?? bridge?.lastError ?? error,
    };
}

function getHandlers(work?: WorkContext): Record<ToolName, Handler> {
    return {
        ...editorCommands(Editor.Message.request, scene, work),
        get_editor_status: getStatus,
        get_scene_tree: (args) => scene('get_scene_tree', args),
        find_nodes: (args) => scene('find_nodes', args),
        get_node_properties: (args) => scene('get_node_properties', args),
    };
}

function knownTool(command: string): command is ToolName {
    return Object.prototype.hasOwnProperty.call(TOOL_SPECS, command);
}

export function validateArgs(command: ToolName, given: Args): Args {
    const specs: Readonly<Record<string, ArgumentSpec>> = TOOL_SPECS[command].args;
    for (const key of Object.keys(given)) {
        if (!Object.prototype.hasOwnProperty.call(specs, key)) {
            throw new CommandError('invalid_argument', `Unknown argument: ${key}`);
        }
    }
    const result: Args = {};
    for (const [name, spec] of Object.entries(specs)) {
        const value = Object.prototype.hasOwnProperty.call(given, name) ? given[name] : spec.default;
        if (value === undefined && !spec.required) continue;
        if (spec.type === 'int' ? !Number.isSafeInteger(value) : typeof value !== 'string') {
            throw new CommandError('invalid_argument', `Expected ${spec.type} argument: ${name}`);
        }
        result[name] = value;
    }
    return result;
}

async function dispatch(command: string, given: Args, work?: WorkContext): Promise<unknown> {
    if (command === 'hello') return (await probe()).status;
    if (!knownTool(command)) throw new CommandError('unknown_command', `Unknown Creator command: ${command}`);
    const args = validateArgs(command, given);
    if (command !== 'get_editor_status' && command !== 'open_scene') {
        const { status, error } = await probe();
        if (!status.scene_ready && !['list_assets', 'get_asset_info'].includes(command)) {
            throw new CommandError('not_ready', error ?? 'Creator scene is not ready');
        }
    }
    try {
        work?.assertActive();
        return await getHandlers(work)[command](args);
    } catch (error) {
        if (error instanceof CommandError) throw error;
        throw new CommandError('editor_error', error instanceof Error ? error.message : String(error));
    }
}

export async function load(): Promise<void> {
    if (bridge) return;
    try {
        projectPath = realpathSync(Editor.Project.path);
        const port = Number(process.env.COCOS_MCP_EDITOR_PORT ?? '0');
        if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid COCOS_MCP_EDITOR_PORT');
        bridge = new Bridge(projectPath, port, dispatch, { work: editorWork });
        startupError = null;
        await bridge.start();
    } catch (error) {
        startupError = error instanceof Error ? error.message : String(error);
    }
}

export async function unload(): Promise<void> {
    const previous = bridge;
    bridge = undefined;
    await previous?.stop();
}

export const methods = {
    openStatus: () => Editor.Panel.open(EXTENSION),
    getStatus,
    async restartBridge() {
        if (!bridge) {
            await load();
        } else {
            const previous = bridge;
            await previous.stop();
            if (bridge === previous) await previous.start();
        }
        return getStatus();
    },
};
