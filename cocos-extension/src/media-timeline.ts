import { CommandError } from './command-error';
import type { Args } from './editor-commands';
import { dictionary, invalid, record, scalar, vector } from './media-support';

type Binding = { path: string; type: string; prop: string };
type Track = { id: string; reference: unknown; paths: unknown[]; kind: string; curves: Args[] };
const XYZ = ['x', 'y', 'z'] as const;
const NATIVE_PREFIX = 'cc.animation.';
const MAX_TIME = 86400;

function native(type: string, values: Args = {}) {
    return { __type__: type, ...values };
}

function list(value: unknown): unknown[] {
    if (!Array.isArray(value)) throw new CommandError('editor_error', 'Creator clip has a malformed array');
    return value;
}

function resolve(document: unknown[], value: unknown): Args {
    const object = record(value, 'Creator clip has a malformed object reference');
    return typeof object.__id__ === 'number' ? record(document[object.__id__]) : object;
}

function inlineRef(document: unknown[], type: string, values: Args) {
    const __id__ = document.length;
    document.push(native(type, values));
    return { __id__ };
}

export function clipDocument(document: unknown) {
    const objects = Array.isArray(document) ? document : [document];
    const clip = record(objects[0]);
    if (clip.__type__ !== 'cc.AnimationClip') invalid('The asset is not an editable native AnimationClip');
    return { objects, clip };
}

export function emptyClip(name: string) {
    return [native('cc.AnimationClip', {
        _name: name, _objFlags: 0, _native: '', sample: 60, speed: 1, wrapMode: 1,
        _duration: 0, _hash: 0, _tracks: [], _events: [], _exoticAnimation: null,
    })];
}

export function timelineEditor(document: unknown) {
    const { objects, clip } = clipDocument(document);
    const references = clip._tracks === undefined ? [] : list(clip._tracks);

    function tracks(): Track[] {
        return references.map((reference, index) => {
            const item = resolve(objects, reference);
            const binding = resolve(objects, item._binding);
            const path = resolve(objects, binding.path);
            const paths = list(path._paths).map((part) => dictionary(part) ? resolve(objects, part) : part);
            const kind = item.__type__ === 'cc.animation.RealTrack' ? 'real'
                : item.__type__ === 'cc.animation.VectorTrack' && item._nComponents === 3 ? 'vector3'
                : String(item.__type__);
            const channels = kind === 'real' ? [item._channel] : kind === 'vector3' ? list(item._channels).slice(0, 3) : [];
            const curves = channels.map((channel) => resolve(objects, resolve(objects, channel)._curve));
            const id = dictionary(reference) && typeof reference.__id__ === 'number' ? `#${reference.__id__}` : `index:${index}`;
            return { id, reference, paths, kind, curves };
        });
    }

    function selection(id: unknown) {
        const match = tracks().find((track) => track.id === id);
        if (!match) throw new CommandError('not_found', 'The track ID is absent from the current clip');
        return match;
    }

    function editAllowed() {
        if ((Array.isArray(clip._curves) && clip._curves.length) || (dictionary(clip.curveDatas) && Object.keys(clip.curveDatas).length)) {
            invalid('Open and resave the legacy animation in Creator to migrate its tracks before editing');
        }
    }

    function data(curve: Args) {
        const times = list(curve._times);
        const values = list(curve._values);
        if (times.length !== values.length) throw new CommandError('editor_error', 'Creator curve times and values differ in length');
        return { times, values };
    }

    function updateDuration() {
        const latestKey = tracks().flatMap(({ curves }) => curves.map((curve) => {
            const { times } = data(curve);
            return Number(times[times.length - 1] ?? 0);
        }));
        // Preserve the user-set clip length, events and opaque track durations.
        clip._duration = Math.max(Number(clip._duration ?? 0), ...latestKey);
        clip._hash = 0;
    }

    return {
        objects,
        listTracks() {
            return tracks().map(({ id, paths, kind }) => ({ id, track_type: kind, target: paths }));
        },
        add(kind: unknown, { path, type, prop }: Binding) {
            editAllowed();
            if (kind !== 'real' && kind !== 'vector3') invalid('Use real or vector3 for the track type');
            if (tracks().some((track) => {
                const hierarchy = track.paths.find((part) => dictionary(part) && part.__type__ === NATIVE_PREFIX + 'HierarchyPath');
                const component = track.paths.find((part) => dictionary(part) && part.__type__ === NATIVE_PREFIX + 'ComponentPath');
                return (dictionary(hierarchy) ? hierarchy.path : '') === path &&
                    (dictionary(component) ? component.component : '') === type && track.paths[track.paths.length - 1] === prop;
            })) invalid('An animation track already controls this target');
            const paths: unknown[] = [];
            if (path) paths.push(inlineRef(objects, NATIVE_PREFIX + 'HierarchyPath', { path }));
            if (type) paths.push(inlineRef(objects, NATIVE_PREFIX + 'ComponentPath', { component: type }));
            paths.push(prop);
            const binding = native(NATIVE_PREFIX + 'TrackBinding', {
                path: inlineRef(objects, NATIVE_PREFIX + 'TrackPath', { _paths: paths }),
            });
            const channel = () => inlineRef(objects, NATIVE_PREFIX + 'Channel', {
                _curve: inlineRef(objects, 'cc.RealCurve', { _times: [], _values: [], preExtrapolation: 1, postExtrapolation: 1 }),
            });
            const reference = kind === 'real'
                ? inlineRef(objects, NATIVE_PREFIX + 'RealTrack', { _binding: binding, _channel: channel() })
                : inlineRef(objects, NATIVE_PREFIX + 'VectorTrack', { _binding: binding,
                    _channels: [channel(), channel(), channel(), channel()], _nComponents: 3 });
            references.push(reference);
            clip._tracks = references;
            updateDuration();
            return { id: `#${reference.__id__}`, track_type: kind, target: { path, type, prop } };
        },
        set(id: unknown, timeValue: unknown, value: unknown) {
            editAllowed();
            const track = selection(id);
            if (!track.curves.length) invalid('Only real and vector3 tracks support keyframe editing');
            const time = scalar(timeValue, 'time', 0, MAX_TIME);
            const values = track.kind === 'real' ? [scalar(value, 'value')] : XYZ.map((key) => vector(value, XYZ)[key]);
            track.curves.forEach((curve, axis) => {
                const { times, values: frames } = data(curve);
                const index = times.findIndex((previous) => Number(previous) >= time);
                const at = index < 0 ? times.length : index;
                if (times[at] === time) {
                    const frame = resolve(objects, frames[at]);
                    frame.value = values[axis];
                } else {
                    times.splice(at, 0, time);
                    frames.splice(at, 0, native('cc.RealKeyframeValue', {
                        interpolationMode: 0, tangentWeightMode: 0, value: values[axis],
                        rightTangent: 0, rightTangentWeight: 0, leftTangent: 0, leftTangentWeight: 0, easingMethod: 0,
                    }));
                }
            });
            updateDuration();
            return { track: track.id, time, value };
        },
        get(id: unknown) {
            const track = selection(id);
            if (!track.curves.length) invalid('Only real and vector3 tracks expose keyframes here');
            const channels = track.curves.map((curve) => {
                const { times, values } = data(curve);
                return new Map(times.map((time, index) => [Number(time), resolve(objects, values[index]).value]));
            });
            const times = [...new Set(channels.flatMap((channel) => [...channel.keys()]))].sort((a, b) => a - b);
            return times.map((time) => ({ time, value: track.kind === 'real' ? channels[0].get(time)
                : Object.fromEntries(XYZ.map((axis, index) => [axis, channels[index].get(time) ?? null])) }));
        },
        remove(id: unknown) {
            editAllowed();
            const track = selection(id);
            references.splice(references.indexOf(track.reference), 1);
            updateDuration();
            return { track: track.id };
        },
    };
}
