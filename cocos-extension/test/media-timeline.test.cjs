const assert = require('node:assert/strict');
const { test } = require('node:test');
const { emptyClip, timelineEditor } = require('../dist/media-timeline');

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
