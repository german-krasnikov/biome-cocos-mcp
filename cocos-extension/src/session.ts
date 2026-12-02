import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { createServer, Server, Socket } from 'node:net';
import { join } from 'node:path';
import { decodeFrames, encodeFrame, MAX_FRAME_BYTES } from './transport';

import { CommandError } from './command-error';
import { EditorWork, WorkContext } from './editor-work';

export { CommandError } from './command-error';

export function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type Dispatch = (cmd: string, args: Record<string, unknown>, work?: WorkContext) => Promise<unknown>;
type BridgeOptions = { work?: EditorWork; timeoutMs?: number };

function isControl(command: unknown): boolean {
    return command === 'hello' || command === 'get_editor_status';
}

export class Bridge {
    private listener?: Server;
    private readonly sockets = new Map<Socket, boolean>();
    private readonly directory: string;
    private discovery?: string;
    private readonly work: EditorWork;
    private readonly timeoutMs: number;
    private controls = 0;
    private queued = 0;
    private queuedBytes = 0;
    private lifecycle = Promise.resolve();
    generation = '';
    lastError: string | null = null;
    port: number | null = null;

    constructor(private projectPath: string, private requestedPort: number, private dispatch: Dispatch,
        config: BridgeOptions = {}) {
        this.work = config.work ?? new EditorWork();
        this.timeoutMs = config.timeoutMs ?? 20_000;
        this.directory = join(projectPath, 'temp', 'biome-mcp');
    }

    get state(): 'Down' | 'Listen' | 'Up' {
        if (this.port === null) return 'Down';
        return [...this.sockets.values()].some(Boolean) ? 'Up' : 'Listen';
    }

    start(): Promise<void> {
        this.lifecycle = this.lifecycle.then(() => this.bind());
        return this.lifecycle;
    }

    stop(): Promise<void> {
        this.lifecycle = this.lifecycle.then(() => this.release());
        return this.lifecycle;
    }

    private async bind(): Promise<void> {
        if (this.listener) return;
        this.lastError = null;
        this.generation = randomUUID();
        const listener = createServer((socket) => this.accept(socket));
        this.listener = listener;
        try {
            await new Promise<void>((resolve, reject) => {
                listener.once('error', reject);
                listener.listen(this.requestedPort, '127.0.0.1', () => {
                    listener.removeListener('error', reject);
                    listener.on('error', (error) => { this.lastError = error.message; void this.stop(); });
                    resolve();
                });
            });
            const address = listener.address();
            if (!address || typeof address === 'string') throw new Error('Missing TCP address');
            await this.publish(address.port);
            this.port = address.port;
        } catch (error) {
            this.lastError = error instanceof Error ? error.message : String(error);
            await this.release();
        }
    }

    private async publish(port: number): Promise<void> {
        await mkdir(this.directory, { recursive: true, mode: 0o700 });
        const file = join(this.directory, `port-${this.generation}.json`);
        const temporary = file + '.tmp';
        try {
            await writeFile(temporary, JSON.stringify({
                project_path: this.projectPath, port, pid: process.pid, generation: this.generation,
            }), { mode: 0o600, flag: 'wx' });
            await rename(temporary, file);
            this.discovery = file;
        } finally {
            await rm(temporary, { force: true });
        }
    }

    private async release(): Promise<void> {
        const listener = this.listener;
        this.listener = undefined;
        this.port = null;
        for (const socket of this.sockets.keys()) socket.destroy();
        this.sockets.clear();
        if (listener?.listening) await new Promise<void>((resolve) => listener.close(() => resolve()));
        if (this.discovery) {
            const file = this.discovery;
            this.discovery = undefined;
            try {
                await rm(file, { force: true });
            } catch (error) {
                this.lastError = error instanceof Error ? error.message : String(error);
            }
        }
    }

    private accept(socket: Socket): void {
        if (this.sockets.size >= 16) {
            socket.destroy();
            return;
        }
        this.sockets.set(socket, false);
        socket.setNoDelay(true);
        socket.setTimeout(60_000, () => {
            if (!this.sockets.get(socket)) socket.destroy();
        });
        let queued = 0;
        const decode = decodeFrames((request, bytes) => {
            const control = isRecord(request) && isControl(request.cmd);
            if (control ? (this.controls >= 32 || bytes > 8192)
                : (queued >= 4 || this.queued >= 32 || this.queuedBytes + bytes > MAX_FRAME_BYTES)) {
                throw new Error('Editor request queue is full');
            }
            if (control) {
                this.controls++;
            } else {
                queued++;
                this.queued++;
                this.queuedBytes += bytes;
            }
            void this.respond(socket, request).catch(() => { socket.destroy(); }).finally(() => {
                if (control) {
                    this.controls--;
                } else {
                    queued--;
                    this.queued--;
                    this.queuedBytes -= bytes;
                }
            });
        });
        socket.on('data', (data) => {
            try {
                decode(data);
            } catch {
                socket.destroy();
            }
        });
        socket.on('error', () => socket.destroy());
        socket.once('close', () => this.sockets.delete(socket));
    }

    private async respond(socket: Socket, request: unknown): Promise<void> {
        if (!isRecord(request) || !(typeof request.id === 'string' || Number.isSafeInteger(request.id))) {
            socket.destroy();
            return;
        }
        const { id, cmd, args } = request;
        try {
            if (typeof cmd !== 'string' || !isRecord(args)) {
                throw new CommandError('invalid_argument', 'Expected a command name and an args object');
            }
            if (cmd === 'hello' && Object.keys(args).length) {
                throw new CommandError('invalid_argument', 'hello takes no arguments');
            }
            if (cmd !== 'hello' && !this.sockets.get(socket)) {
                throw new CommandError('handshake_required', 'Send hello before editor commands');
            }
            const result = isControl(cmd) ? await this.dispatch(cmd, args)
                : await this.work.execute(socket, (work) => this.dispatch(cmd, args, work), this.timeoutMs);
            if (socket.destroyed) return;
            if (cmd === 'hello' && !socket.destroyed) this.sockets.set(socket, true);
            socket.write(encodeFrame({ id, result }));
        } catch (error) {
            const detail = error instanceof CommandError
                ? { code: error.code, message: error.message }
                : { code: 'internal_error', message: error instanceof Error ? error.message : String(error) };
            if (!socket.destroyed) socket.write(encodeFrame({ id, error: detail }));
        }
    }
}
