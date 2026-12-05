/// <reference types="@cocos/creator-types/engine" />
import type { Animation, AnimationClip, Asset, Component, EffectAsset, EventHandler, Material, Node, ParticleSystem, ParticleSystem2D, Renderer } from 'cc';
import { CommandError } from './command-error';
import type { Args } from './editor-commands';
import { invalid, scalar, token } from './media-support';

type Engine = typeof import('cc');

function nodeAt(root: Node, location: unknown, cc: Engine): Node {
    if (typeof location !== 'string' || !location || location.length > 1024 || location.includes('\0')) {
        invalid('Use a node UUID or scene-relative path');
    }
    const visible = (node: Node) => !(node.hideFlags & (cc.CCObject.Flags.HideInHierarchy | cc.CCObject.Flags.DontSave));
    const stack = [root];
    while (stack.length) {
        const node = stack.pop()!;
        if (node.uuid === location) return node;
        for (const child of node.children) if (visible(child)) stack.push(child);
    }
    let node = root;
    for (const name of location.replace(/^\//, '').split('/')) {
        if (!name || name === '.' || name === '..') invalid('Use a literal scene-relative path');
        const matches = node.children.filter((child) => visible(child) && child.name === name);
        if (matches.length > 1) invalid('The node path is ambiguous. Use the node UUID');
        if (!matches.length) throw new CommandError('not_found', `Node ${location} was not found`);
        node = matches[0];
    }
    return node;
}

function one<T>(matches: T[], kind: string): T {
    if (matches.length > 1) invalid(`The node has multiple ${kind} components`);
    if (!matches.length) throw new CommandError('not_found', `The node has no ${kind} component`);
    return matches[0];
}

function componentRef(component: Component, cc: Engine) {
    return { uuid: component.uuid, type: cc.js.getClassName(component), enabled: component.enabled };
}

function clipAt(animation: Animation, name: unknown) {
    if (typeof name !== 'string' || !name) invalid('Use an attached clip name');
    const matches = animation.clips.filter((clip): clip is AnimationClip => clip?.name === name);
    if (!matches.length) throw new CommandError('not_found', `Clip ${name} is absent from the Animation component`);
    if (matches.length > 1) invalid('The clip name is ambiguous');
    return matches[0];
}

function defaultClip(animation: Animation) {
    const clip = animation.defaultClip;
    if (!clip) throw new CommandError('not_found', 'The Animation component has no default clip');
    return clip;
}

function clipDTO(clip: AnimationClip, animation?: Animation) {
    const state = animation?.getState(clip.name);
    return { uuid: clip.uuid, name: clip.name, duration: clip.duration, speed: clip.speed,
        sample: clip.sample, wrap_mode: clip.wrapMode, track_count: clip.tracksCount, playing: state?.isPlaying ?? false,
        time: state?.time ?? 0, playback_speed: state?.speed ?? clip.speed };
}

export async function nativeAsset<T extends Asset>(
    cc: Engine, uuid: unknown, type: new (...args: never[]) => T, options: { reloadAsset?: boolean; maxRetryCount?: number } = {},
): Promise<T> {
    if (typeof uuid !== 'string' || !uuid) invalid('Use an Asset DB UUID');
    return new Promise((resolve, reject) => {
        cc.assetManager.loadAny({ uuid }, options, (error, asset) => {
            if (error || !(asset instanceof type)) {
                reject(new CommandError('editor_error', `Creator could not load ${uuid} as ${type.name}`));
            } else {
                resolve(asset);
            }
        });
    });
}

async function currentClip(clip: AnimationClip, cc: Engine) {
    if (!clip.uuid) return clip;
    const loaded = await nativeAsset(cc, clip.uuid, cc.AnimationClip, { reloadAsset: true, maxRetryCount: 1 });
    if (loaded.uuid !== clip.uuid) throw new CommandError('editor_error', 'Creator loaded a different animation clip');
    return loaded;
}

function materialFromNode(node: Node, slot: number, cc: Engine) {
    const choices = node.getComponents(cc.Renderer).filter((renderer) =>
        (slot === 0 && renderer instanceof cc.UIRenderer) || renderer.sharedMaterials.length > slot);
    const renderer = one<Renderer>(choices, 'renderer with the specified slot');
    const custom = renderer instanceof cc.UIRenderer && slot === 0;
    return { renderer, custom, material: custom ? renderer.customMaterial ?? renderer.getSharedMaterial(slot) : renderer.getSharedMaterial(slot) };
}

function materialValue(value: unknown, cc: Engine) {
    if (value instanceof cc.Asset) return { uuid: value.uuid };
    if (value instanceof cc.Color) return { r: value.r, g: value.g, b: value.b, a: value.a };
    if (value instanceof cc.Vec2) return { x: value.x, y: value.y };
    if (value instanceof cc.Vec3) return { x: value.x, y: value.y, z: value.z };
    if (value instanceof cc.Vec4) return { x: value.x, y: value.y, z: value.z, w: value.w };
    if (Array.isArray(value)) return value.map((item): unknown => materialValue(item, cc));
    return ['number', 'boolean', 'string'].includes(typeof value) ? value : null;
}

function propertyType(prop: EffectAsset.IPropertyInfo, cc: Engine) {
    const type = cc.gfx.Type;
    if (prop.type === type.FLOAT4 && prop.linear !== undefined) return 'color';
    if (prop.type === type.FLOAT) return 'float';
    if ([type.FLOAT2, type.FLOAT3, type.FLOAT4].includes(prop.type)) return 'vector';
    if (prop.type === type.BOOL) return 'bool';
    if (prop.type === type.INT || prop.type === type.UINT) return 'int';
    if (prop.type === type.SAMPLER2D || prop.type === type.SAMPLER_CUBE) return 'texture';
}

function materialDTO(material: Material, cc: Engine) {
    const effect = material.effectAsset;
    const technique = effect?.techniques[material.technique];
    const properties = (technique?.passes ?? []).flatMap((pass, index) => {
        return Object.entries(pass.properties ?? {}).flatMap(([name, prop]) => {
            const type = propertyType(prop, cc);
            return type ? [{ name, type, value: materialValue(material.getProperty(name, index) ?? prop.value, cc),
                pass: pass.propertyIndex ?? index, native_type: cc.gfx.Type[prop.type] }] : [];
        });
    });
    return { uuid: material.uuid, name: material.name, shader: material.effectName, technique: material.technique, properties };
}

const EVENTS: Record<string, readonly string[]> = {
    'cc.Button': ['clickEvents'], 'cc.Toggle': ['clickEvents', 'checkEvents'], 'cc.ToggleContainer': ['checkEvents'],
    'cc.Slider': ['slideEvents'], 'cc.ScrollView': ['scrollEvents'], 'cc.PageView': ['scrollEvents', 'pageEvents'],
    'cc.EditBox': ['editingDidBegan', 'textChanged', 'editingDidEnded', 'editingReturn'],
};

function signalSources(node: Node, cc: Engine) {
    return node.components.flatMap((component) => {
        const ref = componentRef(component, cc);
        const names = EVENTS[ref.type] ?? [];
        return names.map((prop) => {
            const entries = (component as unknown as Args)[prop] as EventHandler[];
            return { ref, prop, signal: ref.type + '.' + prop, count: entries.length };
        });
    });
}

function bindingTarget(root: Node, args: Args, cc: Engine) {
    const node = nodeAt(root, args.location, cc);
    if (typeof args.method !== 'string' || args.method.length > 256) invalid('Use ComponentName.methodName');
    const separator = args.method.lastIndexOf('.');
    if (separator <= 0) invalid('Use ComponentName.methodName');
    const type = args.method.slice(0, separator);
    const method = token(args.method.slice(separator + 1));
    const component = one(node.components.filter((candidate) => cc.js.getClassName(candidate) === type), type);
    const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(component), method);
    if (typeof descriptor?.value !== 'function' || method.startsWith('_')) invalid('Target method must be a declared component method');
    return { uuid: node.uuid, type, class_id: cc.js.getClassId(component), method };
}

function particleOp(node: Node, command: string, cc: Engine) {
    const particle = one<ParticleSystem | ParticleSystem2D>([
        ...node.getComponents(cc.ParticleSystem), ...node.getComponents(cc.ParticleSystem2D),
    ], 'particle system');
    if (particle instanceof cc.ParticleSystem) {
        if (command === 'play_particles') particle.play();
        if (command === 'stop_particles') particle.stop();
        return { ...componentRef(particle, cc), playing: particle.isPlaying, emitting: particle.isEmitting,
            count: particle.getParticleCount() };
    }
    if (command === 'play_particles') particle.resetSystem();
    if (command === 'stop_particles') particle.stopSystem();
    return { ...componentRef(particle, cc), playing: particle.active, emitting: particle.active, count: particle.particleCount };
}

function timelineBinding(node: Node, args: Args, cc: Engine) {
    if (typeof args.target !== 'string' || !args.target || args.target.length > 512) invalid('Use an animatable track target');
    const parts = args.target.split('#');
    if (parts.length !== 1 && parts.length !== 3) invalid('Use property or child/path#component#property');
    const [path, type, raw] = parts.length === 1 ? ['', '', parts[0]] : parts;
    const prop = token(raw);
    let target = node;
    if (path) {
        if (path.startsWith('/') || path.split('/').some((part) => !part || part === '.' || part === '..')) {
            invalid('Use a literal child path relative to the animated node');
        }
        for (const segment of path.split('/')) target = one(target.children.filter((child) => child.name === segment), segment);
    }
    if (!type) {
        if (args.track_type !== 'vector3' || !['position', 'scale', 'eulerAngles'].includes(prop)) {
            invalid('Node tracks support position, scale and eulerAngles as vector3 targets');
        }
    } else {
        const component = one(target.components.filter((item) => cc.js.getClassName(item) === type), type);
        const value = (component as unknown as Args)[prop];
        if ((args.track_type === 'real' && typeof value !== 'number') ||
            (args.track_type === 'vector3' && !(value instanceof cc.Vec3))) invalid('The target does not match the track value type');
    }
    return { path, type, prop };
}

export async function mediaSceneCommand(root: Node, command: string, args: Args): Promise<unknown> {
    const cc = require('cc') as Engine;
    switch (command) {
        case 'media:effect': {
            const effect = args.uuid ? await nativeAsset(cc, args.uuid, cc.EffectAsset) : cc.EffectAsset.get(String(args.name));
            if (!effect?.uuid) throw new CommandError('not_found', 'The effect is not registered in Creator');
            return { uuid: effect.uuid, name: effect.name };
        }
        case 'media:material':
            return materialDTO(await nativeAsset(cc, args.uuid, cc.Material, { reloadAsset: true }), cc);
        case 'media:target':
            return bindingTarget(root, args, cc);
    }
    const node = nodeAt(root, args.location, cc);
    const name = command.slice('media:'.length);
    if (name === 'node') return { uuid: node.uuid, components: node.components.map((component) => componentRef(component, cc)) };
    if (name === 'signals') return signalSources(node, cc);
    if (name === 'timeline_binding') return timelineBinding(node, args, cc);
    if (['get_particle_system', 'play_particles', 'stop_particles'].includes(name)) return particleOp(node, name, cc);
    if (name === 'renderer_material') {
        const { renderer, custom, material } = materialFromNode(node, scalar(args.slot, 'slot', 0, 511), cc);
        return { renderer: componentRef(renderer, cc), custom, material: material ? materialDTO(material, cc) : null };
    }
    const animation = one(node.getComponents(cc.Animation), 'Animation');
    switch (name) {
        case 'list_animations':
            return animation.clips.flatMap((clip) => clip ? [clip.name] : []);
        case 'animation_binding':
            return { component: componentRef(animation, cc), default_uuid: animation.defaultClip?.uuid ?? null,
                clips: animation.clips.map((clip) => clip ? clipDTO(clip) : null) };
        case 'get_animation':
            return clipDTO(await currentClip(clipAt(animation, args.name), cc), animation);
        case 'default_clip':
            return clipDTO(defaultClip(animation), animation);
        case 'play_animation':
        case 'play_timeline': {
            const timeline = name === 'play_timeline';
            const attached = timeline ? defaultClip(animation) : clipAt(animation, args.name);
            const clip = await currentClip(attached, cc);
            if (cc.director.getScene() !== root || !cc.isValid(node)) {
                throw new CommandError('editor_error', 'The scene changed during clip loading');
            }
            if (!animation.enabledInHierarchy || clip.duration <= 0) invalid('Playback requires an enabled Animation with a nonempty clip');
            const time = timeline ? scalar(args.from_time, 'from_time', 0, clip.duration) : 0;
            const speed = timeline ? clip.speed : scalar(args.speed, 'speed', 0.001, 1000);
            const state = animation.createState(clip);
            state.speed = speed;
            animation.play(clip.name);
            if (timeline) { state.setTime(time); state.sample(); }
            return clipDTO(clip, animation);
        }
        case 'stop_animation':
            animation.stop();
            return { playing: false };
        case 'stop_timeline': {
            const clip = defaultClip(animation);
            animation.getState(clip.name)?.stop();
            return clipDTO(clip, animation);
        }
        default:
            throw new CommandError('unknown_command', `Unknown media command ${command}`);
    }
}
