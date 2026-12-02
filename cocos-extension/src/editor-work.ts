import { Socket } from 'node:net';
import { CommandError } from './command-error';

export type WorkContext = {
    assertActive(): void;
    beforeWrite(): void;
};

export class EditorWork {
    private active = false;

    async execute(socket: Socket, run: (work: WorkContext) => Promise<unknown>, timeoutMs: number): Promise<unknown> {
        if (this.active) throw new CommandError('editor_busy', 'The previous Creator operation has not completed');
        this.active = true;
        let interrupted = false;
        let wrote = false;
        const assertActive = () => {
            if (interrupted || socket.destroyed) {
                throw new CommandError('editor_timeout', 'This Creator request is no longer active');
            }
        };
        const beforeWrite = () => {
            assertActive();
            wrote = true;
        };
        const physical = Promise.resolve().then(() => {
            assertActive();
            return run({ assertActive, beforeWrite });
        }).finally(() => { this.active = false; });
        let timer: ReturnType<typeof setTimeout> | undefined;
        let onClose: () => void = () => {};
        try {
            return await Promise.race([
                physical,
                new Promise<never>((_, reject) => {
                    const interrupt = () => {
                        interrupted = true;
                        reject(wrote
                            ? new CommandError('unknown_outcome', 'Creator may have applied the write. Read the current state before retrying.')
                            : new CommandError('editor_timeout', 'Creator did not complete the command before the deadline'));
                    };
                    onClose = interrupt;
                    socket.once('close', onClose);
                    timer = setTimeout(interrupt, timeoutMs);
                }),
            ]);
        } finally {
            clearTimeout(timer);
            socket.off('close', onClose);
        }
    }
}
