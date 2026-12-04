/// <reference types="@cocos/creator-types/editor" />
/// <reference types="@cocos/creator-types/engine" />

import type { CCObject, Node } from 'cc';
import { CommandError } from './command-error';

const BUILD_ID = '__BIOME_EMBEDDED_BUILD_ID__';
const MAX_RESULTS = 1_000;
const MAX_DEPTH = 64;
const MAX_RESUME_ROOTS = 32;
type Vector = { x: number; y: number; z: number };
type TreeNode = { uuid: string; name: string; active: boolean; children: TreeNode[] };

export function load(): void {
    const { join }: typeof import('node:path') = require('node:path');
    module.paths.push(join(Editor.App.path, 'node_modules'));
}

export function unload(): void {}

function visible(node: Node): boolean {
    const flags = (node.constructor as typeof CCObject).Flags;
    return !flags || !(node.hideFlags & (flags.DontSave | flags.HideInHierarchy));
}

function tree(scene: Node, args: Record<string, unknown>) {
    const depth = args.depth as number;
    const limit = (args.max_nodes ?? MAX_RESULTS) as number;
    const format = args.format ?? 'json';
    if (!Number.isInteger(depth) || depth < 0 || depth > MAX_DEPTH ||
        !Number.isInteger(limit) || limit < 1 || limit > MAX_RESULTS) {
        throw new CommandError('invalid_argument', `depth must be 0–${MAX_DEPTH}, max_nodes 1–${MAX_RESULTS}`);
    }
    if (!['text', 'summary', 'json'].includes(String(format))) {
        throw new CommandError('invalid_argument', 'format must be json, text or summary');
    }
    let start = scene;
    if (args.root_id && args.root_id !== scene.uuid) {
        let match: Node | undefined;
        for (const { node } of walk(scene)) {
            if (node.uuid === args.root_id) { match = node; break; }
        }
        if (!match) throw new CommandError('not_found', 'Tree root is absent from the active scene');
        start = match;
    }
    let count = 0;
    const depthRoots: string[] = [];
    const nodeRoots: string[] = [];
    const lines: string[] = [];
    function visit(node: Node, level: number): TreeNode | undefined {
        count++;
        const children: TreeNode[] = [];
        if (format === 'text') {
            const name = JSON.stringify(node.name).slice(1, -1);
            const types = (node.components ?? []).map(component => component.constructor.name).join(',');
            lines.push('  '.repeat(level) + name + (node.active ? '' : '!') +
                (types ? ` [${types}]` : '') + (args.include_ids ? ` @${node.uuid}` : ''));
        }
        for (const child of node.children) {
            if (!visible(child)) continue;
            if (level === depth) { depthRoots.push(node.uuid); break; }
            if (count === limit) { nodeRoots.push(node.uuid); break; }
            const result = visit(child, level + 1);
            if (result) children.push(result);
        }
        if (format === 'json') return { uuid: node.uuid, name: node.name, active: node.active, children };
    }
    const root = visit(start, 0);
    const reasons = [...(depthRoots.length ? ['depth'] : []), ...(nodeRoots.length ? ['max_nodes'] : [])];
    const truncated = reasons.length > 0;
    const resumeRoots = [...nodeRoots, ...depthRoots];
    const completeness = truncated ? { tree_limits: {
        reasons, root_id: start.uuid, depth, max_nodes: limit,
        resume_roots: resumeRoots.slice(0, MAX_RESUME_ROOTS),
        ...(resumeRoots.length > MAX_RESUME_ROOTS ? { resume_roots_truncated: true } : {}),
    } } : {};
    if (format === 'json') return { scene_uuid: scene.uuid, name: scene.name, root, truncated, ...completeness };
    if (format === 'summary') lines.push(`${count} nodes in view`);
    if (truncated) lines.push(`… ${reasons.map(reason => reason === 'depth' ? 'depth limit' : 'node limit').join(', ')}`);
    return { format, text: lines.join('\n'), count, truncated, ...completeness };
}

function matchesGlob(name: string, pattern: string[]): boolean {
    const letters = Array.from(name);
    let at = 0;
    let token = 0;
    let star = -1;
    let retry = 0;
    while (at < letters.length) {
        if (pattern[token] === '?') {
            token++;
            at++;
        } else if (pattern[token] === '*') {
            star = token++;
            retry = at;
        } else if (pattern[token] === letters[at]) {
            token++;
            at++;
        } else if (star >= 0) {
            token = star + 1;
            at = ++retry;
        } else {
            return false;
        }
    }
    while (pattern[token] === '*') token++;
    return token === pattern.length;
}

function* walk(node: Node, path = ''): Generator<{ node: Node; path: string }> {
    const stack = [{ node, path }];
    while (stack.length) {
        const current = stack.pop()!;
        yield current;
        for (let i = current.node.children.length - 1; i >= 0; i--) {
            const child = current.node.children[i];
            if (!visible(child)) continue;
            stack.push({ node: child, path: current.path ? current.path + '/' + child.name : child.name });
        }
    }
}

function find(scene: Node, pattern: string) {
    if (pattern.length > 256) throw new CommandError('invalid_argument', 'Pattern is too long');
    const tokens = Array.from(pattern);
    const nodes = [];
    for (const { node, path } of walk(scene)) {
        if (node === scene || !matchesGlob(node.name, tokens)) continue;
        if (nodes.length === MAX_RESULTS) return { nodes, truncated: true };
        nodes.push({ uuid: node.uuid, name: node.name, path });
    }
    return { nodes, truncated: false };
}

function vector({ x, y, z }: Vector): Vector {
    return { x, y, z };
}

function properties(scene: Node, uuid: string) {
    for (const { node } of walk(scene)) {
        if (node.uuid !== uuid) continue;
        return {
            uuid, name: node.name, active: node.active, position: vector(node.position),
            rotation_euler: vector(node.eulerAngles), scale: vector(node.scale),
            components: node.components.map((component) => component.constructor.name),
        };
    }
    throw new CommandError('not_found', `Node ${uuid} is absent from the current scene`);
}

export function sceneCommand(scene: Node | null, command: string, args: Record<string, unknown>) {
    if (command === 'identity') {
        return { scene_build_id: BUILD_ID, scene_ready: scene !== null, scene_uuid: scene?.uuid ?? null };
    }
    if (!scene) throw new CommandError('not_ready', 'No active scene in Creator');
    switch (command) {
        case 'get_scene_tree': return tree(scene, args);
        case 'find_nodes': return find(scene, args.pattern as string);
        case 'get_node_properties': return properties(scene, args.node_uuid as string);
        default: throw new CommandError('unknown_command', `Unknown scene command: ${command}`);
    }
}

export const methods = {
    async dispatch(command: string, args: Record<string, unknown>) {
        try {
            const cc = require('cc') as typeof import('cc');
            const { director } = cc;
            const root = director.getScene();
            if (command.startsWith('editor:')) {
                const { editorExtraSceneCommand } = require('./editor-extra-scene') as typeof import('./editor-extra-scene');
                return { result: await editorExtraSceneCommand(root, command, args) };
            }
            if (!root && command !== 'identity') throw new CommandError('not_ready', 'No active scene in Creator');
            if (root && command.startsWith('media:')) {
                const { mediaSceneCommand } = require('./media-scene') as typeof import('./media-scene');
                return { result: await mediaSceneCommand(root, command, args) };
            }
            if (root && command.startsWith('world:')) {
                const { worldSceneCommand } = require('./world-scene') as typeof import('./world-scene');
                return { result: await worldSceneCommand(root, command.slice('world:'.length), args, cc) };
            }
            if (root && command.startsWith('sceneextra:')) {
                const { sceneExtraCommand } = require('./scene-extra') as typeof import('./scene-extra');
                return { result: await sceneExtraCommand(root, command.slice('sceneextra:'.length), args) };
            }
            return { result: sceneCommand(root, command, args) };
        } catch (error) {
            if (error instanceof CommandError) return { error: { code: error.code, message: error.message } };
            throw error;
        }
    },
};
