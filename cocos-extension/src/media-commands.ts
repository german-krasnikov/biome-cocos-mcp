/// <reference types="@cocos/creator-types/editor" />
import type { IProperty } from '@cocos/creator-types/editor/packages/scene/@types/public';
import { basename } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { CommandError } from './command-error';
import type { Args, SceneRequest } from './editor-commands';
import type { WorkContext } from './editor-work';
import { assetUrl, dictionary, invalid, mediaSupport, record, scalar, token, vector } from './media-support';
import type { ComponentRef, Request } from './media-support';
import { clipDocument, emptyClip, timelineEditor } from './media-timeline';

export function isBuiltinEffect(shader: unknown): shader is string {
    return typeof shader === 'string' && /^builtin-[a-z0-9-]+$/.test(shader);
}

const MATERIAL = 'cc.Material';
const CLIP = 'cc.AnimationClip';
const AXES = ['x', 'y', 'z', 'w'];
const RGBA = ['r', 'g', 'b', 'a'];
const WRAP_MODES = new Set([0, 1, 2, 22, 36, 38, 54]);

type Clip = { uuid: string; name: string };
type AnimationBinding = { component: ComponentRef; default_uuid: string | null; clips: (Clip | null)[] };
type MaterialProperty = { name: string; type: string; pass: number; native_type: string; value: unknown };
type Material = { uuid: string; properties: MaterialProperty[] };
type MaterialBinding = { renderer: ComponentRef; custom: boolean; material: Material | null };
type Signal = { ref: ComponentRef; prop: string; signal: string; count: number };
type Target = { uuid: string; type: string; class_id: string; method: string };

function conventionalName(path: string, suffix: string, name: unknown = '') {
    if (typeof name !== 'string' || name.length > 256 || name.includes('\0')) invalid('Use a clip name up to 256 characters');
    return name || basename(path, suffix);
}

function child(value: unknown, key: string): unknown {
    if (!dictionary(value) || !dictionary(value[key])) return undefined;
    return value[key].value;
}

function assetReference(uuid: string | null) {
    return { uuid: uuid ?? '' };
}

function assetValue(value: unknown) {
    return dictionary(value) && typeof value.uuid === 'string' ? value.uuid : null;
}

function inspectorValue(dump: IProperty, value: unknown) {
    if (dump.isArray || dump.type === undefined) invalid('Use the dedicated tool to write resource lists or event arrays');
    if (dump.enumList) {
        if (typeof value !== 'number' || !dump.enumList.some((option) => option.value === value)) invalid('Use a listed enum value');
        return value;
    }
    const current = dump.value;
    if (typeof current === 'boolean' || typeof current === 'string') {
        if (typeof value !== typeof current || (typeof value === 'string' && (value.length > 8192 || value.includes('\0')))) {
            invalid(`Expected a ${typeof current} Inspector value`);
        }
        return value;
    }
    if (typeof current === 'number') {
        const numeric = scalar(value, 'value', dump.min, dump.max);
        if (dump.type === 'Integer' && !Number.isSafeInteger(numeric)) invalid('The property requires an integer');
        return numeric;
    }
    const dimensions: Record<string, readonly string[]> = {
        'cc.Vec2': AXES.slice(0, 2), 'cc.Vec3': AXES.slice(0, 3), 'cc.Vec4': AXES,
        'cc.Quat': AXES, 'cc.Color': RGBA,
        'cc.Size': ['width', 'height'], 'cc.Rect': ['x', 'y', 'width', 'height'],
    };
    const fields = dimensions[dump.type];
    if (fields) return vector(value, fields, dump.type === 'cc.Color' ? 255 : Infinity);
    invalid('This Inspector property requires a specialized authoring tool');
}

function signalEntry(entry: unknown) {
    const value = record(entry).value;
    return {
        target: assetValue(child(value, 'target')),
        component: child(value, 'component'),
        class_id: child(value, '_componentId'),
        method: child(value, 'handler'),
        data: child(value, 'customEventData'),
    };
}

function eventEntry(template: unknown, target: Target) {
    const entry = record(template, 'Creator did not expose a UI EventHandler template');
    const nested = record(entry.value);
    const values: Args = {
        target: assetReference(target.uuid), component: target.type, _componentId: target.class_id,
        handler: target.method, customEventData: '',
    };
    const result = Object.fromEntries(Object.entries(nested).map(([field, dump]) => {
        return [field, Object.prototype.hasOwnProperty.call(values, field) ? { ...record(dump), value: values[field] } : dump];
    }));
    return { ...entry, value: result };
}

export function mediaCommands(request: Request, scene: SceneRequest, work?: WorkContext) {
    const sdk = mediaSupport(request, scene, work);

    async function editComponent(nodeUuid: unknown, componentUuid: unknown, prop: unknown, value: unknown) {
        const node = await sdk.locate(nodeUuid, true);
        const comp = sdk.component(node, componentUuid);
        const key = token(prop);
        if (['uuid', 'node', 'name', 'hideFlags'].includes(key) || key.startsWith('_')) invalid('This property is reserved by Creator');
        const dump = sdk.property(comp, key);
        const desired = inspectorValue(dump, value);
        if (!isDeepStrictEqual(dump.value, desired)) {
            await sdk.set(node, comp.path + '.' + key, dump, desired);
        }
        const updated = sdk.component(await sdk.locate(node.uuid), componentUuid);
        const actual = sdk.property(updated, key, false).value;
        const confirmed = dictionary(desired) && dictionary(actual)
            ? Object.entries(desired).every(([field, expected]) => actual[field] === expected) : actual === desired;
        if (!confirmed) throw new CommandError('editor_error', 'Creator did not confirm the component value');
        return { uuid: updated.ref.uuid, property: key, value: actual };
    }

    async function materialSource(path: unknown) {
        const asset = await sdk.asset(path, MATERIAL);
        const dto = await sdk.engine('material', { uuid: asset.uuid }) as Material;
        return { asset, dto };
    }

    async function animationBinding(location: unknown) {
        return await sdk.engine('animation_binding', { location }) as AnimationBinding;
    }

    async function defaultTimeline(location: unknown) {
        const dto = await sdk.engine('default_clip', { location }) as Clip;
        const asset = await sdk.asset(dto.uuid, CLIP);
        return { asset, timeline: timelineEditor(await sdk.read(asset)) };
    }

    async function signalBinding(location: unknown, signal: unknown, writable = false) {
        const node = await sdk.locate(location, writable);
        const definitions = await sdk.engine('signals', { location: node.uuid }) as Signal[];
        const matches = definitions.filter(({ signal: name, prop }) => signal === name || signal === prop);
        if (matches.length !== 1) invalid('Use an unambiguous event name returned by list_signals');
        const { prop, ref } = matches[0];
        const component = sdk.component(node, ref.uuid);
        const dump = sdk.property(component, prop, writable);
        if (!Array.isArray(dump.value)) throw new CommandError('editor_error', 'Creator did not expose the event array');
        return { node, path: component.path + '.' + prop, dump, entries: dump.value };
    }

    async function changeSignal(args: Args, add: boolean) {
        const target = await sdk.engine('target', { location: args.target, method: args.method }) as Target;
        const source = await signalBinding(args.source, args.signal, true);
        const matches = (entry: unknown) => {
            const info = signalEntry(entry);
            return info.target === target.uuid && info.method === target.method &&
                (info.class_id === target.class_id || info.component === target.type);
        };
        const before = source.entries.some(matches);
        if (before !== add) {
            const entries = add ? [...source.entries, eventEntry(source.dump.elementTypeData ?? source.entries[0], target)]
                : source.entries.filter((entry) => !matches(entry));
            await sdk.set(source.node, source.path, source.dump, entries);
        }
        const after = await signalBinding(source.node.uuid, args.signal);
        if (after.entries.some(matches) !== add) throw new CommandError('editor_error', 'Creator did not confirm the event binding');
        return { source: source.node.uuid, signal: args.signal, target: target.uuid, method: args.method, connected: add };
    }

    return {
        async list_components({ node_uuid }: Args) {
            return (await sdk.locate(node_uuid)).components;
        },
        async get_component({ node_uuid, component_uuid }: Args) {
            const comp = sdk.component(await sdk.locate(node_uuid), component_uuid);
            const properties = Object.fromEntries(Object.entries(comp.props).flatMap(([name, dump]) => {
                if (!dictionary(dump) || dump.visible === false || name.startsWith('_')) return [];
                return [[name, { value: dump.value, type: dump.type, writable: !dump.readonly }]];
            }));
            return { ...comp.ref, properties };
        },
        async add_component({ node_uuid, component_type }: Args) {
            if (typeof component_type !== 'string' || !component_type || component_type.length > 256) invalid('Use a registered component type');
            const available = await request('scene', 'query-components');
            const match = available.find(({ name, cid }) => name === component_type || cid === component_type);
            if (!match) throw new CommandError('not_found', 'The component type is absent from the Creator component registry');
            const node = await sdk.locate(node_uuid, true);
            await sdk.assertScene(node.sceneUuid);
            work?.beforeWrite();
            await request('scene', 'create-component', { uuid: node.uuid, component: match.cid });
            await sdk.assertScene(node.sceneUuid, true);
            const before = new Set(node.components.map(({ uuid }) => uuid));
            const components = (await sdk.locate(node.uuid)).components.filter(({ uuid }) => !before.has(uuid));
            const added = components.find(({ type }) => type === match.name || type === component_type || type === match.cid);
            if (!added) throw new CommandError('editor_error', 'Creator did not add the requested component');
            return added;
        },
        async remove_component({ node_uuid, component_uuid }: Args) {
            const node = await sdk.locate(node_uuid, true);
            const comp = sdk.component(node, component_uuid);
            await sdk.assertScene(node.sceneUuid);
            work?.beforeWrite();
            await request('scene', 'remove-component', { uuid: comp.ref.uuid });
            await sdk.assertScene(node.sceneUuid, true);
            if ((await sdk.locate(node.uuid)).components.some(({ uuid }) => uuid === component_uuid)) {
                throw new CommandError('editor_error', 'Creator did not remove the component');
            }
            return { uuid: comp.ref.uuid };
        },
        async set_component_property({ node_uuid, component_uuid, prop, value }: Args) {
            return editComponent(node_uuid, component_uuid, prop, value);
        },
        async set_component_enabled({ node_uuid, component_uuid, enabled }: Args) {
            return editComponent(node_uuid, component_uuid, 'enabled', enabled);
        },
        async create_material({ path, shader }: Args) {
            const url = assetUrl(path, '.mtl');
            const effect = isBuiltinEffect(shader)
                ? await sdk.engine('effect', { name: shader }) as { uuid: string }
                : await sdk.asset(shader, 'cc.EffectAsset');
            return sdk.create(url, MATERIAL, {
                __type__: MATERIAL, _name: conventionalName(url, '.mtl'), _objFlags: 0, _native: '',
                _effectAsset: { __uuid__: effect.uuid }, _techIdx: 0, _defines: [], _props: [],
            });
        },
        async get_material({ path, object_path, slot }: Args) {
            if (path && object_path) invalid('Select the asset or renderer slot using one locator');
            if (path) return (await materialSource(path)).dto;
            const found = await sdk.engine('renderer_material', { location: object_path, slot }) as MaterialBinding;
            if (!found.material) throw new CommandError('not_found', 'The selected renderer slot has no material');
            return found.material;
        },
        async list_material_properties({ path }: Args) {
            const { dto } = await materialSource(path);
            return dto.properties;
        },
        async set_material_property({ path, prop, value }: Args) {
            const key = token(prop);
            const { asset, dto } = await materialSource(path);
            const candidates = dto.properties.filter(({ name }) => name === key);
            const canonical = candidates.find(({ type }) => type === 'color') ?? candidates[0];
            if (!canonical) invalid('The effect does not expose a supported property with this name');
            const targets = new Set(candidates.filter(({ native_type }) => native_type === canonical.native_type).map(({ pass }) => pass));
            const document = await sdk.read(asset);
            const material = record(Array.isArray(document) ? document[0] : document);
            if (material.__type__ !== MATERIAL) invalid('This material has no editable native source');
            const stored = material._props ?? [];
            if (!Array.isArray(stored)) invalid('Creator material has unsupported property storage');
            for (const pass of targets) {
                let serialized: unknown;
                switch (canonical.type) {
                    case 'bool':
                        if (typeof value !== 'boolean') invalid('The property requires a boolean');
                        serialized = value;
                        break;
                    case 'int':
                        serialized = scalar(value, key, canonical.native_type === 'UINT' ? 0 : -2147483648, canonical.native_type === 'UINT' ? 4294967295 : 2147483647);
                        if (!Number.isInteger(serialized)) invalid('The property requires an integer');
                        break;
                    case 'float':
                        serialized = scalar(value, key);
                        break;
                    case 'color':
                        serialized = { __type__: 'cc.Color', ...vector(value, RGBA, 255) };
                        break;
                    case 'vector': {
                        const axes = AXES.slice(0, Number(canonical.native_type.slice(-1)));
                        serialized = { __type__: 'cc.Vec' + axes.length, ...vector(value, axes) };
                        break;
                    }
                    case 'texture': {
                        const texture = await sdk.asset(value, canonical.native_type === 'SAMPLER_CUBE' ? 'cc.TextureCube' : 'cc.Texture2D');
                        serialized = { __uuid__: texture.uuid, __expectedType__: texture.type };
                        break;
                    }
                }
                while (stored.length <= pass) stored.push({});
                const entries = record(stored[pass] ?? {});
                entries[key] = serialized;
                stored[pass] = entries;
            }
            material._props = stored;
            await sdk.save(asset, document);
            return { uuid: asset.uuid, property: key, value };
        },
        async assign_material({ object_path, material_path, slot }: Args) {
            const asset = await sdk.asset(material_path, MATERIAL);
            const node = await sdk.locate(object_path, true);
            const index = scalar(slot, 'slot', 0, 511);
            if (!Number.isInteger(index)) invalid('slot must be an integer');
            const found = await sdk.engine('renderer_material', { location: node.uuid, slot: index }) as MaterialBinding;
            const comp = sdk.component(node, found.renderer.uuid);
            if (found.material?.uuid !== asset.uuid) {
                if (found.custom) {
                    await sdk.set(node, comp.path + '.customMaterial', sdk.property(comp, 'customMaterial'), assetReference(asset.uuid));
                } else {
                    const dump = sdk.property(comp, 'sharedMaterials');
                    if (!Array.isArray(dump.value) || !dictionary(dump.value[index])) invalid('The renderer slot is unavailable in the Inspector');
                    const entry = dump.value[index] as unknown as IProperty;
                    await sdk.set(node, comp.path + '.sharedMaterials.' + index, entry, assetReference(asset.uuid));
                }
            }
            const result = await sdk.engine('renderer_material', { location: node.uuid, slot: index }) as MaterialBinding;
            if (result.material?.uuid !== asset.uuid) throw new CommandError('editor_error', 'Creator did not confirm the material assignment');
            return { node_uuid: node.uuid, slot: index, material_uuid: asset.uuid };
        },
        async list_animations({ object_path }: Args) {
            return sdk.engine('list_animations', { location: object_path });
        },
        async get_animation({ object_path, name }: Args) {
            return sdk.engine('get_animation', { location: object_path, name });
        },
        async play_animation({ object_path, name, speed }: Args) {
            return sdk.engine('play_animation', { location: object_path, name, speed }, true);
        },
        async stop_animation({ object_path }: Args) {
            return sdk.engine('stop_animation', { location: object_path }, true);
        },
        async create_animation_clip({ path, name }: Args) {
            const url = assetUrl(path, '.anim');
            const clip = await sdk.create(url, CLIP, emptyClip(conventionalName(url, '.anim', name)));
            await sdk.confirmImport(clip, true);
            return clip;
        },
        async attach_animation_clip({ object_path, path, make_default }: Args) {
            const asset = await sdk.asset(path, CLIP);
            await sdk.confirmImport(asset);
            const node = await sdk.locate(object_path, true);
            const before = await animationBinding(node.uuid);
            const comp = sdk.component(node, before.component.uuid);
            if (make_default && before.default_uuid !== asset.uuid) {
                const dump = sdk.property(comp, 'defaultClip');
                await sdk.set(node, comp.path + '.defaultClip', dump, assetReference(asset.uuid));
            } else if (!before.clips.some((clip) => clip?.uuid === asset.uuid)) {
                const dump = sdk.property(comp, 'clips');
                if (!Array.isArray(dump.value)) throw new CommandError('editor_error', 'Creator did not expose the clip array');
                const template = record(dump.elementTypeData ?? dump.value[0], 'Creator did not expose a clip array entry');
                await sdk.set(node, comp.path + '.clips', dump, [...dump.value, { ...template, value: assetReference(asset.uuid) }]);
            }
            const after = await animationBinding(node.uuid);
            if (!after.clips.some((clip) => clip?.uuid === asset.uuid) || (make_default && after.default_uuid !== asset.uuid)) {
                throw new CommandError('editor_error', 'Creator did not confirm the clip assignment');
            }
            return { node_uuid: node.uuid, clip_uuid: asset.uuid, default: after.default_uuid === asset.uuid };
        },
        async set_animation_property({ object_path, name, prop, value }: Args) {
            const attached = await sdk.engine('get_animation', { location: object_path, name }) as Clip;
            const asset = await sdk.asset(attached.uuid, CLIP);
            const document = await sdk.read(asset);
            const { clip } = clipDocument(document);
            switch (prop) {
                case 'speed':
                    clip.speed = scalar(value, 'speed', 0.001, 1000);
                    break;
                case 'sample':
                    clip.sample = scalar(value, 'sample', 1, 240);
                    if (!Number.isInteger(clip.sample)) invalid('sample must be an integer');
                    break;
                case 'wrap_mode':
                case 'wrapMode':
                    if (typeof value !== 'number' || !WRAP_MODES.has(value)) invalid('Use a Creator AnimationClip.WrapMode enum value');
                    clip.wrapMode = value;
                    break;
                default:
                    invalid('Supported clip properties are speed, sample and wrap_mode');
            }
            await sdk.confirmImport(await sdk.save(asset, document), true);
            return { uuid: asset.uuid, property: prop, value };
        },
        async get_particle_system({ object_path }: Args) {
            const state = await sdk.engine('get_particle_system', { location: object_path }) as ComponentRef;
            const node = await sdk.locate(object_path);
            const comp = sdk.component(node, state.uuid);
            const properties = Object.fromEntries(Object.entries(comp.props).flatMap(([key, dump]) => {
                if (key.startsWith('_') || !dictionary(dump) || dump.visible === false ||
                    !['string', 'number', 'boolean'].includes(typeof dump.value)) return [];
                return [[key, dump.value]];
            }));
            return { ...state, properties };
        },
        async set_particle_property({ object_path, prop, value }: Args) {
            const state = await sdk.engine('get_particle_system', { location: object_path }) as ComponentRef;
            return editComponent(object_path, state.uuid, prop, value);
        },
        async play_particles({ object_path }: Args) {
            return sdk.engine('play_particles', { location: object_path }, true);
        },
        async stop_particles({ object_path }: Args) {
            return sdk.engine('stop_particles', { location: object_path }, true);
        },
        async list_tracks({ object_path }: Args) {
            return (await defaultTimeline(object_path)).timeline.listTracks();
        },
        async add_track({ object_path, track_type, target }: Args) {
            const { asset, timeline } = await defaultTimeline(object_path);
            const binding = await sdk.engine('timeline_binding', { location: object_path, track_type, target }) as Parameters<typeof timeline.add>[1];
            const result = timeline.add(track_type, binding);
            await sdk.confirmImport(await sdk.save(asset, timeline.objects), true);
            return result;
        },
        async set_keyframe({ object_path, track, time, value }: Args) {
            const { asset, timeline } = await defaultTimeline(object_path);
            const result = timeline.set(track, time, value);
            await sdk.confirmImport(await sdk.save(asset, timeline.objects), true);
            return result;
        },
        async get_keyframes({ object_path, track }: Args) {
            return (await defaultTimeline(object_path)).timeline.get(track);
        },
        async remove_track({ object_path, track }: Args) {
            const { asset, timeline } = await defaultTimeline(object_path);
            const result = timeline.remove(track);
            await sdk.confirmImport(await sdk.save(asset, timeline.objects), true);
            return result;
        },
        async play_timeline({ object_path, from_time }: Args) {
            return sdk.engine('play_timeline', { location: object_path, from_time }, true);
        },
        async stop_timeline({ object_path }: Args) {
            return sdk.engine('stop_timeline', { location: object_path }, true);
        },
        async list_signals({ node_path }: Args) {
            const signals = await sdk.engine('signals', { location: node_path }) as Signal[];
            return signals.map(({ ref, signal, count }) => ({ signal, component_uuid: ref.uuid, connections: count }));
        },
        async get_connections({ node_path, signal }: Args) {
            return (await signalBinding(node_path, signal)).entries.map(signalEntry);
        },
        async connect_signal(args: Args) { return changeSignal(args, true); },
        async disconnect_signal(args: Args) { return changeSignal(args, false); },
    };
}
