const assert = require('node:assert/strict');
const { test } = require('node:test');
const { emptyClip, timelineEditor } = require('../dist/media-timeline');
const { mediaSupport } = require('../dist/media-support');

test('authors and round-trips native track references and sorted keyframes', () => {
    const document = emptyClip('Motion');
    let timeline = timelineEditor(document);
    const vector = timeline.add('vector3', { path: 'Child', type: '', prop: 'position' });
    const real = timeline.add('real', { path: '', type: 'cc.Widget', prop: 'left' });
    timeline.set(vector.id, 4, { x: 4, y: 1, z: 0 });
    timeline.set(vector.id, 1, { x: 1, y: 0, z: 0 });
    timeline.set(vector.id, 1, { x: 2, y: 0, z: 0 });
    timeline.set(real.id, 3, 5);
    assert.equal(document[0]._duration, 4);
    assert.equal(document[Number(vector.id.slice(1))].__type__, 'cc.animation.VectorTrack');
    timeline = timelineEditor(JSON.parse(JSON.stringify(document)));
    assert.deepEqual(timeline.get(vector.id), [
        { time: 1, value: { x: 2, y: 0, z: 0 } },
        { time: 4, value: { x: 4, y: 1, z: 0 } },
    ]);
    assert.deepEqual(timeline.get(real.id), [{ time: 3, value: 5 }]);
    timeline.remove(vector.id);
    assert.deepEqual(timeline.listTracks().map(({ id }) => id), [real.id]);
    assert.deepEqual(timeline.get(real.id), [{ time: 3, value: 5 }]);
});

test('rejects duplicate bindings, malformed values and legacy curve edits', () => {
    const document = emptyClip('Motion');
    const timeline = timelineEditor(document);
    const binding = { path: '', type: '', prop: 'position' };
    const track = timeline.add('vector3', binding);
    assert.throws(() => timeline.add('vector3', binding), { code: 'invalid_argument' });
    assert.throws(() => timeline.set(track.id, -1, { x: 1, y: 2, z: 3 }), { code: 'invalid_argument' });
    assert.throws(() => timeline.set(track.id, 0, { x: 1, z: 3 }), { code: 'invalid_argument' });
    document[0].curveDatas = { source: 'legacy' };
    assert.throws(() => timeline.remove(track.id), { code: 'invalid_argument' });
});

test('waits for the exact Creator clip import and rejects invalid import records', async () => {
    const expected = { url: 'db://assets/Motion.anim', uuid: 'bdd85879-ceaf-4a05-92ff-8d0d5f48ceb0', type: 'cc.AnimationClip' };
    const found = [null, { ...expected, imported: false }, { ...expected, imported: true }];
    const bridge = mediaSupport(async (...args) => {
        assert.deepEqual(args, ['asset-db', 'query-asset-info', expected.uuid]);
        assert(found.length > 0);
        return found.shift();
    });
    await bridge.confirmImport(expected);
    assert.deepEqual(found, []);
    for (const mismatch of [{ type: 'cc.Material' }, { uuid: 'another' }, { invalid: true }]) {
        const invalid = mediaSupport(async () => ({ ...expected, imported: true, ...mismatch }));
        await assert.rejects(invalid.confirmImport(expected, true), { code: 'unknown_outcome' });
        await assert.rejects(invalid.confirmImport(expected), { code: 'editor_error' });
    }
});

test('requires save confirmation of the original asset and preserves uncertain write outcomes', async () => {
    const expected = { url: 'db://assets/Motion.anim', uuid: 'bdd85879-ceaf-4a05-92ff-8d0d5f48ceb0', type: 'cc.AnimationClip' };
    for (const mismatch of [{ url: 'db://assets/Other.anim' }, { type: 'cc.Material' }, { uuid: 'another' }]) {
        const sdk = mediaSupport(async () => ({ ...expected, ...mismatch }));
        await assert.rejects(sdk.save(expected, {}), { code: 'unknown_outcome' });
    }
    const ipcFailure = new Error('Asset DB disconnected');
    const failed = mediaSupport(async () => { throw ipcFailure; });
    await assert.rejects(failed.confirmImport(expected, true), { code: 'unknown_outcome' });
    await assert.rejects(failed.confirmImport(expected), error => error === ipcFailure);
    const cancelled = new Error('Cancelled', { cause: ipcFailure });
    cancelled.name = 'AbortError';
    const abandoned = mediaSupport(async () => { throw cancelled; });
    await assert.rejects(abandoned.confirmImport(expected, true), error => error === cancelled);
});

test('does not accept truthy strings as an asset import confirmation', async () => {
    const expected = { url: 'db://assets/Motion.anim', uuid: 'clip', type: 'cc.AnimationClip' };
    const invalid = mediaSupport(async () => ({ ...expected, imported: 'false' }));
    await assert.rejects(invalid.confirmImport(expected, true), { code: 'unknown_outcome' });
    await assert.rejects(invalid.confirmImport(expected), { code: 'editor_error' });
});

test('the import confirmation deadline covers a single stalled Asset DB request', { timeout: 5000 }, async () => {
    const expected = { url: 'db://assets/Motion.anim', uuid: 'clip', type: 'cc.AnimationClip' };
    let resolve;
    const pending = new Promise((done) => { resolve = done; });
    const bridge = mediaSupport(() => pending);
    // The Asset DB may hang forever. Settle this test separately to avoid stranding a RED run,
    // and require both callers to observe the operation deadline before the IPC returns.
    const late = setTimeout(() => resolve({ ...expected, imported: true }), 3500);
    try {
        await Promise.all([
            assert.rejects(bridge.confirmImport(expected, true), { code: 'unknown_outcome' }),
            assert.rejects(bridge.confirmImport(expected), { code: 'not_ready' }),
        ]);
    } finally {
        clearTimeout(late);
        resolve({ ...expected, imported: true });
    }
});
