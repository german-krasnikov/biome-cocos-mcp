/// <reference types="@cocos/creator-types/editor" />
import { randomUUID } from 'node:crypto';
import { lstat, open, rename, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join } from 'node:path';
import type { Args } from './editor-commands';
import { CommandError } from './command-error';
import type { WorkContext } from './editor-work';
import { RETIRED_TOOL_NAMES, TOOL_SPECS, type ToolName } from './generated/tool-specs';
import { EDITOR_POLICY } from './generated/editor-policy';

const { policy } = require('./generated/access/access') as typeof import('./generated/access/access.mjs');

const projectSettings = EDITOR_POLICY.filter((row) => row.tag === 'SETTING').map((row) => row.value);
const presets = EDITOR_POLICY.filter((row) => row.tag === 'PRESET').map((row) => row.value);
const securityLevels = EDITOR_POLICY.filter((row) => row.tag === 'SECURITY').map((row) => row.value);
const visualTools: Set<string> = new Set(EDITOR_POLICY.filter((row) => row.tag === 'VISUAL').map((row) => row.value.tool));
const tools = Object.keys(TOOL_SPECS) as ToolName[];
const SETTINGS_LIMIT = 40_000;

type Settings = {
    port?: number;
    security: typeof securityLevels[number]['name'];
    preset: typeof presets[number]['name'];
    overrides: Map<ToolName, boolean>;
};
let activePort: () => number | null = () => null;

export function bindActivePort(get: () => number | null): void {
    activePort = get;
}

function readTool(name: unknown): ToolName {
    if (typeof name !== 'string' || !Object.hasOwnProperty.call(TOOL_SPECS, name)) {
        throw new CommandError('invalid_argument', 'Use a name returned by get_mcp_tool_names');
    }
    return name as ToolName;
}

function recovery(name: string) {
    return name.startsWith('get_mcp_') || name.startsWith('set_mcp_')
        || ['is_mcp_tool_enabled', 'apply_mcp_tool_preset', 'get_editor_status'].includes(name);
}

function portValue(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 65535;
}

async function settingsPath(): Promise<string> {
    return join(Editor.Project.path, '.biome-mcp-settings.json');
}

function defaultSettings(): Settings {
    return { security: 'Standard', preset: 'Full', overrides: new Map() };
}

async function readSettings(): Promise<Settings> {
    const path = await settingsPath();
    const settings = defaultSettings();
    let stats;
    try {
        stats = await lstat(path);
    } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return settings;
        throw error;
    }
    if (!stats.isFile() || stats.nlink !== 1 || stats.size > SETTINGS_LIMIT) {
        throw new CommandError('editor_error', 'The project MCP settings file is not a regular settings file');
    }
    const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    let parsed;
    try {
        const opened = await file.stat();
        if (opened.ino !== stats.ino || opened.dev !== stats.dev || !opened.isFile() || opened.nlink !== 1) {
            throw new CommandError('editor_error', 'The project MCP settings file changed while opening');
        }
        const buffer = Buffer.alloc(SETTINGS_LIMIT + 1);
        const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
        if (bytesRead > SETTINGS_LIMIT) throw new CommandError('editor_error', 'Project MCP settings are too large');
        parsed = JSON.parse(buffer.subarray(0, bytesRead).toString('utf8'));
    } finally {
        await file.close();
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new CommandError('editor_error', 'Project MCP settings must contain a JSON object');
    }
    if (parsed.port !== undefined) {
        if (!portValue(parsed.port)) throw new CommandError('editor_error', 'Invalid project MCP port');
        settings.port = parsed.port;
    }
    if (parsed.security !== undefined) {
        const security = securityLevels.find((level) => level.name === parsed.security);
        if (!security) throw new CommandError('editor_error', 'Invalid project MCP security setting');
        settings.security = security.name;
    }
    if (parsed.preset !== undefined) {
        const preset = presets.find((option) => option.name === parsed.preset);
        if (!preset) throw new CommandError('editor_error', 'Invalid project MCP tool preset');
        settings.preset = preset.name;
    }
    if (parsed.overrides && typeof parsed.overrides === 'object') {
        for (const [storedName, value] of Object.entries(parsed.overrides)) {
            const previous = Object.hasOwnProperty.call(RETIRED_TOOL_NAMES, storedName);
            const name = previous ? RETIRED_TOOL_NAMES[storedName] : storedName;
            if (previous && Object.hasOwnProperty.call(parsed.overrides, name)
                && typeof parsed.overrides[name] === 'boolean') continue;
            if (typeof value === 'boolean' && Object.hasOwnProperty.call(TOOL_SPECS, name) && !recovery(name)) {
                settings.overrides.set(name as ToolName, value);
            }
        }
    }
    return settings;
}

async function writeSettings(settings: Settings, work?: WorkContext): Promise<void> {
    const path = await settingsPath();
    const temporary = `${path}.${randomUUID()}.tmp`;
    const content = JSON.stringify({ ...settings, overrides: Object.fromEntries(settings.overrides) }, null, 2) + '\n';
    work?.beforeWrite();
    try {
        await writeFile(temporary, content, { mode: 0o600, flag: 'wx' });
        await rename(temporary, path);
    } finally {
        await rm(temporary, { force: true });
    }
}

export async function configuredPort(): Promise<number> {
    const env = process.env.COCOS_MCP_EDITOR_PORT;
    if (env !== undefined) {
        const port = Number(env);
        if (!portValue(port)) throw new CommandError('invalid_argument', 'Invalid COCOS_MCP_EDITOR_PORT');
        return port;
    }
    return (await readSettings()).port ?? 0;
}

function enabled(name: ToolName, settings: Settings): boolean {
    const override = settings.overrides.get(name);
    return policy.allowTool({
        accessEffect: TOOL_SPECS[name].effect,
        accessLegacyDelete: name === 'delete_node',
        accessOverride: override === undefined ? 'inherit' : override ? 'allow' : 'deny',
        accessPreset: presets.find((rule) => rule.name === settings.preset)!.selection,
        accessRecovery: recovery(name),
        accessSecurity: securityLevels.find((rule) => rule.name === settings.security)!.effect_filter,
        accessVisual: visualTools.has(name),
    });
}

export async function assertToolEnabled(name: ToolName): Promise<void> {
    // Recovery tools remain reachable even if the project's settings cannot be read.
    const settings = recovery(name) ? defaultSettings() : await readSettings();
    if (!enabled(name, settings)) {
        throw new CommandError('tool_disabled', `Creator MCP tool is disabled for this project: ${name}`);
    }
}

export function settingsHandlers(work?: WorkContext) {
    function setting(value: unknown) {
        const info = projectSettings.find((entry) => entry.key === value);
        if (!info) throw new CommandError('invalid_argument', 'Use a setting listed by list_project_settings');
        return info as { key: string; type: string; min?: number; max?: number };
    }

    return {
        async list_project_settings() { return projectSettings; },
        async get_project_setting({ key }: Args) {
            const info = setting(key);
            const value: unknown = await Editor.Profile.getProject('project', info.key);
            if (value === undefined) throw new CommandError('editor_error', 'Creator did not return this setting');
            return { key: info.key, value };
        },
        async set_project_setting({ key, value }: Args) {
            const info = setting(key);
            if (info.type === 'bool' ? typeof value !== 'boolean'
                : typeof value !== 'number' || !Number.isFinite(value) ||
                    (info.type === 'int' && !Number.isSafeInteger(value)) || value < info.min! || value > info.max!) {
                throw new CommandError('invalid_argument', `Value is outside the permitted type or range for ${info.key}`);
            }
            work?.beforeWrite();
            await Editor.Profile.setProject('project', info.key, value as boolean | number);
            if (await Editor.Profile.getProject('project', info.key) !== value) {
                throw new CommandError('editor_error', 'Creator did not confirm the project setting change');
            }
            return { key: info.key, value };
        },
        async get_mcp_port() { return { port: await configuredPort(), active_port: activePort() }; },
        async set_mcp_port({ port }: Args) {
            if (!portValue(port)) throw new CommandError('invalid_argument', 'Use an integer TCP port from 0 to 65535');
            const state = await readSettings();
            await writeSettings({ ...state, port }, work);
            return { configured_port: port, active_port: activePort(), environment_override: process.env.COCOS_MCP_EDITOR_PORT !== undefined };
        },
        async get_mcp_security_level() { return (await readSettings()).security; },
        async set_mcp_security_level({ level }: Args) {
            const option = securityLevels.find((rule) => rule.name === level);
            if (!option) throw new CommandError('invalid_argument', 'Choose Strict, Standard or AllowAll');
            const state = await readSettings();
            await writeSettings({ ...state, security: option.name }, work);
            return { security_level: option.name };
        },
        async is_mcp_tool_enabled({ tool_name }: Args) {
            return enabled(readTool(tool_name), await readSettings());
        },
        async set_mcp_tool_enabled({ tool_name, enabled: value }: Args) {
            const name = readTool(tool_name);
            if (recovery(name)) throw new CommandError('invalid_argument', 'Project MCP access settings must remain reachable');
            if (typeof value !== 'boolean') throw new CommandError('invalid_argument', 'Use true or false');
            const state = await readSettings();
            state.overrides.set(name, value);
            await writeSettings(state, work);
            return { tool_name: name, enabled: enabled(name, state) };
        },
        async get_mcp_tool_names() { return tools; },
        async get_mcp_catalog_categories() {
            const categories: Record<string, string[]> = {};
            for (const name of tools) {
                const category = (TOOL_SPECS[name] as { category?: string }).category ?? 'EDITOR';
                (categories[category] ??= []).push(name);
            }
            return categories;
        },
        async apply_mcp_tool_preset({ preset }: Args) {
            const option = presets.find((rule) => rule.name === preset);
            if (!option) throw new CommandError('invalid_argument', 'Choose Minimal, Full or NoVisuals');
            const state = await readSettings();
            await writeSettings({ ...state, preset: option.name, overrides: new Map() }, work);
            return { preset: option.name };
        },
    };
}
