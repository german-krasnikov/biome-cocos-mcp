/// <reference types="@cocos/creator-types/editor" />
import { randomUUID } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { CommandError } from './command-error';
import type { Args } from './editor-commands';
import type { WorkContext } from './editor-work';
import { gameViewportPrepared } from './editor-extra-viewport';

type Request = typeof Editor.Message.request;
type Log = { type: string; message: string; stack: string; time: number };
type LogMark = { time: number; countAtTime: number };
type PlayState = 'stopped' | 'paused' | 'playing';

const marks = new Map<string, LogMark>();
const COMPILE_QUIET_MS = 850;
const CONSOLE_NO_ENTRIES = '(no console entries)';
const CONSOLE_NO_ENTRIES_SINCE = '(no entries since mark)';
let compileStart: number | null = null;
let compileEnd: number | null = null;
let lastCompileActivity = 0;
let unsubscribe: (() => void) | undefined;

async function queryLogs(): Promise<Log[]> {
    const queried = await Editor.Logger?.query();
    if (!Array.isArray(queried)) throw new CommandError('editor_error', 'Creator console is unavailable');
    return queried;
}

function packLog(entry: Log) {
    return {
        level: entry.type,
        message: String(entry.message).slice(0, 4_000),
        stack: String(entry.stack || '').slice(0, 4_000),
        time: entry.time,
    };
}

export function startEditorExtra(): void {
    if (unsubscribe) return;
    const message = Editor.Message as typeof Editor.Message & {
        addBroadcastListener?(event: string, handler: () => void): void;
        removeBroadcastListener?(event: string, handler: () => void): void;
    };
    if (!message.addBroadcastListener || !message.removeBroadcastListener) return;
    const begin = () => { compileStart = Date.now(); lastCompileActivity = compileStart; };
    const end = () => { compileEnd = Date.now(); lastCompileActivity = compileEnd; };
    const activity = () => { lastCompileActivity = Date.now(); };
    message.addBroadcastListener('programming:compile-start', begin);
    message.addBroadcastListener('programming:compiled', end);
    message.addBroadcastListener('programming:pack-build-end', activity);
    unsubscribe = () => {
        message.removeBroadcastListener?.('programming:compile-start', begin);
        message.removeBroadcastListener?.('programming:compiled', end);
        message.removeBroadcastListener?.('programming:pack-build-end', activity);
    };
}

export function stopEditorExtra(): void {
    unsubscribe?.();
    unsubscribe = undefined;
    marks.clear();
    compileStart = null;
    compileEnd = null;
    lastCompileActivity = 0;
}

export function compileStatus() {
    return {
        compiling: compileStart !== null && (compileEnd === null || compileStart > compileEnd),
        observed: compileStart !== null || compileEnd !== null,
        tracking: unsubscribe !== undefined,
    };
}

export async function compileErrors() {
    return (await queryLogs()).filter((entry) => {
        if (entry.type !== 'error' || (compileStart !== null && entry.time < compileStart)) return false;
        return /SceneExecutorImportExceptionHandler|quick.compiler|packer|syntaxerror|(?:^|[\s\[])programming[:\]]/i.test(entry.message);
    }).slice(-50).map(packLog);
}

export function runtimeHandlers(request: Request, work?: WorkContext) {
    async function playState(): Promise<PlayState> {
        const mode = await request('scene', 'query-scene-mode');
        if (typeof mode !== 'string') throw new CommandError('not_ready', 'Creator Scene View is starting');
        if (mode !== 'preview') return 'stopped';
        const paused = await request('scene', 'editor-preview-call-method', 'isPause');
        if (typeof paused !== 'boolean') throw new CommandError('not_ready', 'Creator Game View is starting');
        return paused ? 'paused' : 'playing';
    }

    async function setPlay(playing: boolean) {
        let state = await playState();
        if (playing === (state !== 'stopped')) return { state };
        if (playing && await request('scene', 'query-is-ready') !== true) {
            throw new CommandError('not_ready', 'Creator Scene View is starting');
        }
        if (playing && !await gameViewportPrepared()) {
            work?.beforeWrite();
            await request('preview', 'change-platform', 'gameView');
            const preparationDeadline = Date.now() + 10_000;
            do {
                work?.assertActive();
                if (await gameViewportPrepared()) break;
                await wait(100);
            } while (Date.now() < preparationDeadline);
            if (!await gameViewportPrepared()) throw new CommandError('not_ready', 'Creator Game View is still initializing');
        }
        work?.beforeWrite();
        const accepted = await request('scene', 'editor-preview-set-play', playing);
        if (accepted === false) throw new CommandError('editor_error', 'Creator declined the Game View change');
        const deadline = Date.now() + 10_000;
        do {
            work?.assertActive();
            try {
                state = await playState();
                if (playing === (state !== 'stopped')) return { state };
            } catch (error) {
                if (!(error instanceof CommandError) || error.code !== 'not_ready') throw error;
            }
            await wait(50);
        } while (Date.now() < deadline);
        throw new CommandError('unknown_outcome', 'Creator did not confirm the Game View change');
    }

    return {
        async get_console_logs({ count, level }: Args) {
            if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 1 || count > 100 ||
                !['all', 'log', 'info', 'warn', 'error'].includes(String(level))) {
                throw new CommandError('invalid_argument', 'Use 1–100 entries and level all, log, info, warn, or error');
            }
            const entries = (await queryLogs()).filter((entry) => level === 'all' || level === entry.type).slice(-count);
            return entries.length ? entries.map(packLog) : CONSOLE_NO_ENTRIES;
        },
        async mark_console() {
            const logs = await queryLogs();
            const time = Math.max(0, ...logs.slice(-1000).map((entry) => entry.time));
            const id = randomUUID();
            if (marks.size >= 100) marks.delete(marks.keys().next().value!);
            marks.set(id, { time, countAtTime: logs.filter((entry) => entry.time === time).length });
            return id;
        },
        async get_console_logs_since({ mark_id }: Args) {
            const mark = marks.get(mark_id as string);
            if (!mark) throw new CommandError('not_found', 'Console mark has expired or is unrecognized');
            let atTime = 0;
            const logs = (await queryLogs()).filter((entry) => {
                if (entry.time === mark.time) return ++atTime > mark.countAtTime;
                return entry.time > mark.time;
            });
            return logs.length ? logs.slice(-100).map(packLog) : CONSOLE_NO_ENTRIES_SINCE;
        },
        async enter_play_mode() { return setPlay(true); },
        async exit_play_mode() { return setPlay(false); },
        async get_play_state() { return playState(); },
        async is_playing() { return await playState() !== 'stopped'; },
        async pause_play_mode({ paused }: Args) {
            const before = await playState();
            if (before === 'stopped') throw new CommandError('not_ready', 'Start Creator Game View before pausing');
            const expected = paused ? 'paused' : 'playing';
            if (before === expected) return { state: before };
            work?.beforeWrite();
            const accepted = await request('scene', 'editor-preview-call-method', 'pause', paused);
            const state = await playState();
            if (accepted === false || state !== expected) {
                throw new CommandError('unknown_outcome', 'Creator did not confirm the Game View pause state');
            }
            return { state };
        },
        async get_compile_errors() { return compileErrors(); },
        async is_compiling() { return compileStatus().compiling; },
        async sync_compilation({ timeout }: Args) {
            if (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout < 1 || timeout > 15) {
                throw new CommandError('invalid_argument', 'Choose a compilation wait from 1 to 15 seconds');
            }
            if (!compileStatus().tracking) throw new CommandError('not_ready', 'Creator compilation broadcasts are unavailable');
            if (await request('asset-db', 'query-ready') !== true) throw new CommandError('not_ready', 'Creator Asset Database is starting');
            const deadline = Date.now() + timeout * 1000;
            work?.beforeWrite();
            await request('asset-db', 'refresh-asset', 'db://assets');
            const refreshed = Date.now();
            do {
                work?.assertActive();
                const state = compileStatus();
                if (!state.compiling && Date.now() - Math.max(refreshed, lastCompileActivity) >= COMPILE_QUIET_MS &&
                    await request('asset-db', 'query-ready') === true) {
                    const errors = await compileErrors();
                    return { state: errors.length ? 'errors' : 'ready', errors, compilation_observed: lastCompileActivity >= refreshed - COMPILE_QUIET_MS };
                }
                await wait(75);
            } while (Date.now() < deadline);
            throw new CommandError('editor_timeout', 'Creator script compilation did not settle before the deadline');
        },
    };
}
