/// <reference types="@cocos/creator-types/engine" />
import type { Node } from 'cc';
import { CommandError } from './command-error';
import type { Args } from './editor-commands';

export function editorExtraSceneCommand(root: Node | null, command: string, args: Args) {
    switch (command) {
        case 'editor:describe_class': return describeClass(args.class_name);
        case 'editor:resolve_selection': return resolveSelection(root, args.path);
        default: throw new CommandError('unknown_command', `Unknown editor scene command: ${command}`);
    }
}

function describeClass(value: unknown) {
    if (typeof value !== 'string' || value.length > 200 || !value.trim()) {
        throw new CommandError('invalid_argument', 'Use a registered Cocos class name');
    }
    const { js } = require('cc') as Pick<typeof import('cc'), 'js'>;
    const cls = js.getClassByName(value);
    if (!cls) throw new CommandError('not_found', `Cocos class is not registered: ${value}`);
    const ancestry: string[] = [];
    let base = Object.getPrototypeOf(cls);
    while (base && base !== Function.prototype) {
        const name = js.getClassName(base);
        if (name) ancestry.push(name);
        base = Object.getPrototypeOf(base);
    }
    const serializable = (cls as { __values__?: string[] }).__values__;
    return { name: js.getClassName(cls), bases: ancestry, serialized_properties: serializable?.slice(0, 250) ?? [] };
}

function resolveSelection(root: Node | null, path: unknown) {
    if (!root) throw new CommandError('not_ready', 'No active Creator scene');
    if (typeof path !== 'string' || !path || path.length > 1024 || path.includes('\0')) {
        throw new CommandError('invalid_argument', 'Use a nonempty node UUID or hierarchy path');
    }
    const target = path.replace(/^\//, '');
    const pending = [{ node: root, path: '' }];
    const names: string[] = [];
    while (pending.length) {
        const entry = pending.pop()!;
        const { node } = entry;
        const flags = (node.constructor as typeof import('cc').CCObject).Flags;
        if (node !== root && flags && node.hideFlags & (flags.DontSave | flags.HideInHierarchy)) continue;
        if (node !== root && node.uuid === target) return { uuid: node.uuid, path: entry.path };
        if (node !== root && entry.path === target) names.push(node.uuid);
        for (const child of node.children) {
            pending.push({ node: child, path: entry.path ? entry.path + '/' + child.name : child.name });
        }
    }
    if (!names.length) throw new CommandError('not_found', `No active scene node matches ${target}`);
    if (names.length > 1) throw new CommandError('invalid_argument', 'The hierarchy path is ambiguous. Select the node by UUID.');
    return { uuid: names[0], path: target };
}
