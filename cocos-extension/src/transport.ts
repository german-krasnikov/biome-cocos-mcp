import { TextDecoder } from 'node:util';

export const MAX_FRAME_BYTES = 10_000_000;

export function encodeFrame(value: unknown): Buffer {
    const body = Buffer.from(JSON.stringify(value), 'utf8');
    if (!body.length || body.length > MAX_FRAME_BYTES) {
        throw new Error('Invalid frame length');
    }
    const header = Buffer.alloc(4);
    header.writeUInt32BE(body.length);
    return Buffer.concat([header, body]);
}

export function decodeFrames(receive: (value: unknown, length: number) => void): (chunk: Buffer) => void {
    const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
    const header = Buffer.alloc(4);
    let headerBytes = 0;
    let body: Buffer | undefined;
    let bodyBytes = 0;

    return (chunk) => {
        let offset = 0;
        while (offset < chunk.length) {
            if (!body) {
                const end = Math.min(chunk.length, offset + 4 - headerBytes);
                headerBytes += chunk.copy(header, headerBytes, offset, end);
                offset = end;
                if (headerBytes < 4) continue;
                const length = header.readUInt32BE();
                if (!length || length > MAX_FRAME_BYTES) throw new Error('Invalid frame length');
                body = Buffer.allocUnsafe(length);
            }
            const end = Math.min(chunk.length, offset + body.length - bodyBytes);
            bodyBytes += chunk.copy(body, bodyBytes, offset, end);
            offset = end;
            if (bodyBytes < body.length) continue;
            const value: unknown = JSON.parse(decoder.decode(body));
            const length = body.length;
            body = undefined;
            headerBytes = 0;
            bodyBytes = 0;
            receive(value, length);
        }
    };
}
