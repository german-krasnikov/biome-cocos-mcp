/// <reference types="@cocos/creator-types/editor" />
import { realpathSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { TOOL_SPECS, ToolName } from './generated/tool-specs';
import { editorCommands, Args, Handler, SceneIdentity } from './editor-commands';
import { Bridge, CommandError, isRecord } from './session';
import { EditorWork, WorkContext } from './editor-work';

import { isBuiltinEffect, mediaCommands } from './media-commands';
import { sceneExtraEditorCommands } from './scene-extra-editor';
import { editorExtraCommands } from './editor-extra';
import { bindActivePort, configuredPort, assertToolEnabled } from './editor-extra-settings';
import { startEditorExtra, stopEditorExtra } from './editor-extra-runtime';
import { BATCH_PROPERTIES } from './generated/batch-properties';
import { executeBatch } from './batch';
import { worldEditorCommands } from './world-editor';

const BUILD_ID = '__BIOME_EMBEDDED_BUILD_ID__';
const EXTENSION = 'biome-mcp';
const PROTOCOL_VERSION = 1;

type ArgumentSpec = { type: string; required: boolean; default?: unknown };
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

type SceneProbe = { scene_build_id: string | null; scene_ready: boolean; error: string | null; initializing?: true };
type SceneProbeJob = { result: Promise<SceneProbe>; abandon(): void };
let activeProbe: SceneProbeJob | undefined;

async function queryScene(signal: AbortSignal): Promise<SceneProbe> {
    try {
        const ready = await Editor.Message.request('scene', 'query-is-ready');
        if (signal.aborted) {
            return { scene_build_id: null, scene_ready: false, error: 'Creator readiness probe was abandoned' };
        }
        if (ready !== true) {
            return { scene_build_id: null, scene_ready: false, error: 'Creator scene is not ready',
                ...(ready === false && { initializing: true }) };
        }
        const identity = await scene('identity', {}) as SceneIdentity;
        if (typeof identity.scene_build_id !== 'string' || !identity.scene_build_id) {
            throw new CommandError('not_ready', 'Creator scene script did not report a build');
        }
        const matching = identity.scene_build_id === BUILD_ID;
        const hasScene = identity.scene_ready === true && typeof identity.scene_uuid === 'string' && identity.scene_uuid !== '';
        return {
            scene_build_id: identity.scene_build_id,
            scene_ready: hasScene && matching,
            error: !matching ? 'Creator has different builds loaded for main and scene'
                : hasScene ? null : 'Creator has no active scene',
        };
    } catch (reason) {
        return {
            scene_build_id: null, scene_ready: false,
            error: reason instanceof Error ? reason.message : String(reason),
        };
    }
}

function observeScene(): SceneProbeJob {
    if (activeProbe) return activeProbe;
    const controller = new AbortController();
    const retire = () => {
        if (activeProbe === job) activeProbe = undefined;
    };
    const job = {
        result: queryScene(controller.signal).finally(retire),
        abandon: () => { controller.abort(); retire(); },
    };
    return activeProbe = job;
}

async function requireScene(work?: WorkContext, allowEmpty = false): Promise<void> {
    while (true) {
        work?.assertActive();
        const probe = observeScene();
        const observed = await (work ? work.waitForProbe(probe.result, probe.abandon) : probe.result);
        work?.assertActive();
        if (observed.scene_ready || (allowEmpty && observed.scene_build_id === BUILD_ID)) return;
        if (!work || !observed.initializing) {
            throw new CommandError('not_ready', observed.error ?? 'Creator scene is not ready');
        }
        // Only wait on Creator's explicit initialization state. EditorWork bounds the command.
        await (work ? work.waitForProbe(delay(75)) : delay(75));
    }
}

async function probe() {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        const { scene_build_id, scene_ready, error } = await Promise.race([
            observeScene().result,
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

export function getHandlers(work?: WorkContext): Record<ToolName, Handler> {
    return {
        ...editorCommands(Editor.Message.request, scene, work),
        ...mediaCommands(Editor.Message.request, scene, work),
        ...sceneExtraEditorCommands(Editor.Message.request, scene, work),
        ...worldEditorCommands(Editor.Message.request, scene, work),
        ...editorExtraCommands(Editor.Message.request, scene, work),
        execute_batch: ({commands}) => executeBatch(commands, {
            validate: (name, args) => validateArgs(name, args),
            enabled: assertToolEnabled,
            run: (name, args) => dispatch(name, args, work),
            request: Editor.Message.request, scene, work,
            requireReady: () => requireScene(work),
            expectedBuild: BUILD_ID,
        }),
        get_capabilities: async () => ({
            tools: Object.keys(TOOL_SPECS), batch_writes: BATCH_PROPERTIES.map(({value}) => value.tool),
            contracts: Object.fromEntries(Object.entries(TOOL_SPECS).filter(([, spec]) => spec.contract)
                .map(([name, spec]) => [spec.contract, name])),
        }),
        describe_tool: async ({tool_name}) => {
            if (typeof tool_name !== 'string' || !knownTool(tool_name)) throw new CommandError('not_found', 'Unknown Cocos tool');
            return {name: tool_name, ...TOOL_SPECS[tool_name]};
        },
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
        const matches: Record<string, boolean> = {
            int: Number.isSafeInteger(value), string: typeof value === 'string',
            float: typeof value === 'number' && Number.isFinite(value), bool: typeof value === 'boolean',
            list: Array.isArray(value), dict: isRecord(value), any: value !== undefined,
        };
        if (!matches[spec.type]) {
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
    if (command !== 'get_editor_status') {
        await assertToolEnabled(command);
        if (TOOL_SPECS[command].needs_scene || command === 'open_scene' ||
            (command === 'create_material' && isBuiltinEffect(args.shader))) {
            await requireScene(work, command === 'open_scene');
        }
    }
    try {
        work?.assertActive();
        const value = await getHandlers(work)[command](args);
        return isRecord(value) ? value : {value: value ?? null};
    } catch (error) {
        if (error instanceof CommandError) throw error;
        throw new CommandError('editor_error', error instanceof Error ? error.message : String(error));
    }
}

export async function load(): Promise<void> {
    if (bridge) return;
    try {
        projectPath = realpathSync(Editor.Project.path);
        bindActivePort(() => bridge?.port ?? null);
        startEditorExtra();
        const port = Number(process.env.COCOS_MCP_EDITOR_PORT ?? await configuredPort());
        if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Invalid COCOS_MCP_EDITOR_PORT');
        bridge = new Bridge(projectPath, port, dispatch, { work: editorWork });
        startupError = null;
        await bridge.start();
    } catch (error) {
        startupError = error instanceof Error ? error.message : String(error);
    }
}

export async function unload(): Promise<void> {
    activeProbe?.abandon();
    const previous = bridge;
    bridge = undefined;
    stopEditorExtra();
    await previous?.stop();
}

export const methods = {
    openStatus: () => Editor.Panel.open(EXTENSION),
    getStatus,
    async restartBridge() {
        // Probes are shared within a bridge generation. A fresh listener must not
        // inherit an unresponsive diagnostic read from the previous generation.
        activeProbe?.abandon();
        if (!bridge) {
            await load();
        } else {
            const previous = bridge;
            await previous.stop();
            if (bridge === previous) {
                bridge = undefined;
                await load();
            }
        }
        return getStatus();
    },
};
