const assert = require('node:assert/strict');
const { test } = require('node:test');
const { decodeFrames, encodeFrame } = require('../dist/transport');

test('decodes split and coalesced frames with multibyte payloads', () => {
    const received = [];
    const decode = decodeFrames((value) => received.push(value));
    const first = { id: 1, cmd: 'hello', args: {} };
    const second = { id: 2, cmd: 'find_nodes', args: { pattern: 'é🐱' } };
    const bytes = Buffer.concat([encodeFrame(first), encodeFrame(second)]);
    decode(bytes.subarray(0, 1));
    bytes[0] = 0xff;
    decode(bytes.subarray(1, bytes.length - 2));
    assert.deepEqual(received, [first]);
    decode(bytes.subarray(bytes.length - 2));
    assert.deepEqual(received, [first, second]);
});

test('rejects invalid lengths, malformed JSON and invalid UTF-8', () => {
    const decode = () => decodeFrames(() => assert.fail('invalid frame accepted'));
    assert.throws(() => decode()(Buffer.alloc(4)), /frame length/);
    const oversized = Buffer.alloc(4);
    oversized.writeUInt32BE(10_000_001);
    assert.throws(() => decode()(oversized), /frame length/);
    assert.throws(() => decode()(Buffer.from([0, 0, 0, 1, 123])), /JSON/);
    assert.throws(() => decode()(Buffer.from([0, 0, 0, 3, 34, 255, 34])), /utf-8/i);
});
