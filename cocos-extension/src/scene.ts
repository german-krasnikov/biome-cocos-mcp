/// <reference types="@cocos/creator-types/editor" />
/// <reference types="@cocos/creator-types/engine" />

import type { CCObject, Director, Node } from 'cc';
import { CommandError } from './command-error';

const BUILD_ID = '__BIOME_EMBEDDED_BUILD_ID__';
const MAX_RESULTS = 1_000;
const MAX_DEPTH = 64;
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

function tree(scene: Node, depth: number) {
    if (!Number.isInteger(depth) || depth < 0 || depth > MAX_DEPTH) {
        throw new CommandError('invalid_argument', `depth must be between 0 and ${MAX_DEPTH}`);
    }
    let remaining = MAX_RESULTS;
    let truncated = false;
    function subtree(node: Node, levels: number): TreeNode {
        remaining--;
        const children: TreeNode[] = [];
        if (levels) {
            for (const child of node.children) {
                if (!visible(child)) continue;
                if (!remaining) {
                    truncated = true;
                    break;
                }
                children.push(subtree(child, levels - 1));
            }
        }
        return { uuid: node.uuid, name: node.name, active: node.active, children };
    }
    const root = subtree(scene, depth);
    return { scene_uuid: scene.uuid, name: scene.name, root, truncated };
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
        case 'get_scene_tree': return tree(scene, args.depth as number);
        case 'find_nodes': return find(scene, args.pattern as string);
        case 'get_node_properties': return properties(scene, args.node_uuid as string);
        default: throw new CommandError('unknown_command', `Unknown scene command: ${command}`);
    }
}

export const methods = {
    async dispatch(command: string, args: Record<string, unknown>) {
        try {
            const { director } = require('cc') as { director: Director };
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
