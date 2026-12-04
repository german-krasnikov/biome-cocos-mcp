/// <reference types="@cocos/creator-types/engine" />

import { createHash, randomUUID } from 'node:crypto';
import type { CCObject, Component, Node } from 'cc';
import { CommandError } from './command-error';
import type { Args } from './editor-commands';

const MAX_NODES = 10_000;
const SNAPSHOT_MAX = 1_000;
const RESULT_MAX = 200;
const CHILD_PAGE_SOURCE = randomUUID();

export function invalid(message: string): never {
    throw new CommandError('invalid_argument', message);
}

export function stringArg(value: unknown, name: string, max = 256): string {
    if (typeof value !== 'string' || value.length === 0 || value.length > max || value.includes('\0')) {
        invalid(`${name} must be a nonempty string up to ${max} characters`);
    }
    return value;
}

export function objectArg(value: unknown, name: string): Args {
    if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${name} must be an object`);
    return value as Args;
}

export function finite(value: unknown, name: string): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) invalid(`${name} must be a finite number`);
    return value;
}

export function boolArg(value: unknown, name: string): boolean {
    if (typeof value !== 'boolean') invalid(`${name} must be a boolean`);
    return value;
}

type Vector = { x: number; y: number; z: number };
export function vectorArg(value: unknown, name: string): Vector {
    if (!Array.isArray(value) || value.length !== 3) invalid(`${name} must be an array of three numbers`);
    return { x: finite(value[0], name), y: finite(value[1], name), z: finite(value[2], name) };
}

function visible(node: Node): boolean {
    const flags = (node.constructor as typeof CCObject).Flags;
    return !flags || !(node.hideFlags & (flags.DontSave | flags.HideInHierarchy));
}

function visibleChildren(node: Node): readonly Node[] {
    return node.children.filter(visible);
}

export function* walk(root: Node, maxDepth = Infinity): Generator<{ node: Node; depth: number }> {
    const stack = [{ node: root, depth: 0 }];
    let visited = 0;
    while (stack.length) {
        if (++visited > MAX_NODES) throw new CommandError('result_limit', `Scene exceeds the ${MAX_NODES} node scan limit`);
        const current = stack.pop()!;
        yield current;
        if (current.depth >= maxDepth) continue;
        const children = visibleChildren(current.node);
        for (let i = children.length - 1; i >= 0; i--) {
            stack.push({ node: children[i], depth: current.depth + 1 });
        }
    }
}

export function lookup(root: Node, uuid: unknown): Node {
    const id = stringArg(uuid, 'node_uuid');
    for (const { node } of walk(root)) if (node.uuid === id) return node;
    throw new CommandError('not_found', `Node ${id} is absent from the active scene`);
}

function identity(node: Node) {
    return { uuid: node.uuid, name: node.name, active: node.active };
}

function ancestors(root: Node, node: Node): Node[] {
    const out: Node[] = [];
    for (let current = node.parent; current; current = current.parent) {
        out.push(current);
        if (current === root) break;
    }
    return out;
}

// Percent-escape names and append a one-based occurrence only for duplicated siblings.
// Escape ~ explicitly so clients can distinguish it from the occurrence separator.
function escapeSegment(name: string): string {
    return encodeURIComponent(name.replace(/[\uD800-\uDFFF]/gu, '\uFFFD'))
        .replace(/~/g, '%7E');
}

function nodePath(root: Node, node: Node): string {
    const chain = [...ancestors(root, node).reverse(), node];
    return '/' + chain.slice(1).map((child) => {
        const name = escapeSegment(child.name);
        const siblings = visibleChildren(child.parent!).filter((sibling) => escapeSegment(sibling.name) === name);
        return siblings.length > 1 || name === '' ? `${name}~${siblings.indexOf(child) + 1}` : name;
    }).join('/');
}

function resolvePath(root: Node, input: unknown): Node {
    const path = stringArg(input, 'path', 16_384);
    if (!path.startsWith('/')) invalid('Path must start with /');
    if (path === '/') return root;
    let node = root;
    for (const raw of path.slice(1).split('/')) {
        if (!raw) invalid('Scene path segments cannot be empty');
        const match = /^(.*?)(?:~([1-9][0-9]*))?$/.exec(raw)!;
        let name: string;
        try {
            name = escapeSegment(decodeURIComponent(match[1]));
        } catch {
            invalid('Scene path has malformed percent encoding');
        }
        const matches = visibleChildren(node).filter((child) => escapeSegment(child.name) === name);
        if (!match[2] && matches.length > 1) throw new CommandError('ambiguous_path', `Path segment ${raw} has multiple matches`);
        const child = matches[match[2] ? Number(match[2]) - 1 : 0];
        if (!child) throw new CommandError('not_found', `Path ${path} is absent from the active scene`);
        node = child;
    }
    return node;
}

function vector({ x, y, z }: Vector): Vector {
    return { x, y, z };
}

function quaternion({ x, y, z, w }: Vector & { w: number }) {
    return { x, y, z, w };
}

function local(node: Node) {
    return { position: vector(node.position), rotation_euler: vector(node.eulerAngles), scale: vector(node.scale) };
}

function world(node: Node) {
    return { position: vector(node.worldPosition), rotation: quaternion(node.worldRotation), scale: vector(node.worldScale) };
}

function componentType(component: Component): string {
    const { js } = require('cc') as typeof import('cc');
    return js.getClassName(component);
}

function componentSummary(component: Component) {
    return { uuid: component.uuid, type: componentType(component), enabled: component.enabled };
}

function bounded<T>(items: T[], max = RESULT_MAX) {
    return { items: items.slice(0, max), truncated: items.length > max };
}

function nodeListing(root: Node, nodes: Node[]) {
    const { items, truncated } = bounded(nodes);
    return { nodes: items.map((node) => ({ ...identity(node), path: nodePath(root, node) })), truncated };
}

function childPage(root: Node, node: Node, args: Args) {
    const pageSize = args.page_size ?? RESULT_MAX;
    if (typeof pageSize !== 'number' || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > RESULT_MAX) {
        invalid(`page_size must be 1–${RESULT_MAX}`);
    }
    const children = visibleChildren(node);
    const cursor = args.cursor ?? '';
    let offset = 0;
    let revision: string | undefined;
    if (cursor || children.length > pageSize) {
        // This revision covers membership and hierarchy order. Names and other properties are live.
        revision = createHash('sha256')
            .update(JSON.stringify([CHILD_PAGE_SOURCE, root.uuid, node.uuid, ...children.map(child => child.uuid)]))
            .digest('hex');
    }
    if (cursor) {
        const match = typeof cursor === 'string' && /^(\d{1,10})\.([a-f0-9]{64})$/.exec(cursor);
        if (!match) invalid('Invalid children cursor');
        offset = Number(match[1]);
        if (match[2] !== revision || offset <= 0 || offset >= children.length) {
            throw new CommandError('stale_cursor', 'Child order or membership changed; restart without a cursor');
        }
    }
    const page = nodeListing(root, children.slice(offset, offset + pageSize));
    const end = offset + page.nodes.length;
    return {
        nodes: page.nodes,
        truncated: end < children.length,
        ...(end < children.length ? { next_cursor: `${end}.${revision}` } : {}),
    };
}

function describe(root: Node, node: Node) {
    return { ...identity(node), path: nodePath(root, node), parent_uuid: node === root ? null : node.parent?.uuid ?? null,
        child_count: visibleChildren(node).length, active_in_hierarchy: node.activeInHierarchy, layer: node.layer,
        local_transform: local(node), world_transform: world(node), components: node.components.map(componentSummary) };
}

function spatial(root: Node, node: Node, value: unknown) {
    const radius = finite(value, 'radius');
    if (radius < 0) invalid('radius must be nonnegative');
    const position = node.worldPosition;
    const neighbors = node === root || !node.parent ? [] : visibleChildren(node.parent).flatMap((peer) => {
        if (peer === node) return [];
        const p = peer.worldPosition;
        const distance = Math.hypot(p.x - position.x, p.y - position.y, p.z - position.z);
        return distance <= radius ? [{ ...identity(peer), distance }] : [];
    }).sort((a, b) => a.distance - b.distance || lexical(a.uuid, b.uuid));
    const { items, truncated } = bounded(neighbors);
    return { uuid: node.uuid, parent_uuid: node === root ? null : node.parent?.uuid ?? null,
        local: local(node), world: world(node), radius, nearby_siblings: items, truncated };
}

function lexical(a: string, b: string): number {
    return a < b ? -1 : Number(a > b);
}

const NODE_FIELDS = ['name', 'parent_uuid', 'sibling_index', 'active', 'layer', 'position', 'rotation_euler', 'scale', 'components'] as const;

function snapshotNodes(root: Node, cap: number) {
    const nodes = [];
    const siblingIndices = new Map<Node, number>();
    for (const { node } of walk(root)) {
        if (nodes.length === cap) throw new CommandError('result_limit', `Scene snapshot exceeds the ${cap} node limit`);
        visibleChildren(node).forEach((child, index) => siblingIndices.set(child, index));
        nodes.push({ uuid: node.uuid, name: node.name, parent_uuid: node === root ? null : node.parent?.uuid ?? null,
            sibling_index: siblingIndices.get(node) ?? 0, active: node.active, layer: node.layer,
            ...local(node), components: node.components.map(componentSummary) });
    }
    return nodes.sort((a, b) => lexical(a.uuid, b.uuid));
}

function snapshot(root: Node, cap = SNAPSHOT_MAX) {
    return { version: 1, scene_uuid: root.uuid, nodes: snapshotNodes(root, cap) };
}

function canonical(value: unknown): string {
    if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
    if (value && typeof value === 'object') {
        return '{' + Object.entries(value).sort(([a], [b]) => lexical(a, b))
            .map(([key, member]) => JSON.stringify(key) + ':' + canonical(member)).join(',') + '}';
    }
    return JSON.stringify(value);
}

function indexSnapshot(root: Node, raw: unknown): Map<string, Args> {
    const old = objectArg(raw, 'snapshot');
    if (old.version !== 1 || old.scene_uuid !== root.uuid || !Array.isArray(old.nodes) || old.nodes.length > SNAPSHOT_MAX) {
        invalid('Use a version 1 snapshot captured from the active scene');
    }
    const nodes = new Map<string, Args>();
    for (const entry of old.nodes) {
        const row = objectArg(entry, 'snapshot node');
        const id = stringArg(row.uuid, 'snapshot node UUID');
        if (nodes.has(id) || NODE_FIELDS.some((key) => !Object.prototype.hasOwnProperty.call(row, key))) {
            invalid('Snapshot node has a duplicated UUID or missing fields');
        }
        // Only accept the shallow schema emitted by capture_scene_snapshot.
        if (typeof row.name !== 'string' || !(row.parent_uuid === null || typeof row.parent_uuid === 'string') ||
            !Number.isSafeInteger(row.sibling_index) || !Number.isSafeInteger(row.layer) || typeof row.active !== 'boolean') {
            invalid('Snapshot node has an invalid identity or layer');
        }
        for (const key of ['position', 'rotation_euler', 'scale']) {
            const v = objectArg(row[key], key);
            if (Object.keys(v).length !== 3) invalid(`Snapshot ${key} must have XYZ coordinates`);
            finite(v.x, key); finite(v.y, key); finite(v.z, key);
        }
        if (!Array.isArray(row.components)) invalid('Snapshot components must be an array');
        for (const component of row.components) {
            const c = objectArg(component, 'snapshot component');
            if (Object.keys(c).length !== 3 || typeof c.uuid !== 'string' || typeof c.type !== 'string' ||
                typeof c.enabled !== 'boolean') invalid('Snapshot has an invalid component identity');
        }
        if (Object.keys(row).length !== NODE_FIELDS.length + 1) invalid('Snapshot node has unexpected fields');
        nodes.set(id, row);
    }
    if (!nodes.has(root.uuid)) invalid('Snapshot is missing the scene root');
    return nodes;
}

function diff(root: Node, baseline: unknown) {
    const before = indexSnapshot(root, baseline);
    const after = snapshotNodes(root, SNAPSHOT_MAX);
    const added = [];
    const changed = [];
    for (const node of after) {
        const old = before.get(node.uuid);
        if (!old) added.push(node.uuid);
        else {
            const fields = NODE_FIELDS.filter((key) => canonical(old[key]) !== canonical(node[key]));
            if (fields.length) changed.push({ uuid: node.uuid, fields });
            before.delete(node.uuid);
        }
    }
    return { scene_uuid: root.uuid, added, removed: [...before.keys()].sort(lexical), changed };
}

function statistics(root: Node) {
    let count = 0;
    let inactive = 0;
    let maxDepth = 0;
    let componentCount = 0;
    const components = new Map<string, number>();
    for (const { node, depth } of walk(root)) {
        if (node !== root) {
            count++;
            if (!node.activeInHierarchy) inactive++;
        }
        maxDepth = Math.max(depth, maxDepth);
        for (const component of node.components) {
            const type = componentType(component);
            components.set(type, (components.get(type) ?? 0) + 1);
            componentCount++;
        }
    }
    const { items, truncated } = bounded([...components].sort(([a], [b]) => lexical(a, b)));
    return { scene_uuid: root.uuid, node_count: count, inactive_node_count: inactive, max_depth: maxDepth,
        component_count: componentCount, components_by_type: Object.fromEntries(items), truncated };
}

function checkTransform(node: Node, field: unknown, expected: unknown, rawTolerance: unknown) {
    if (field !== 'position' && field !== 'rotation_euler' && field !== 'scale') invalid('Unknown local transform field');
    const target = vectorArg(expected, field);
    const tolerance = finite(rawTolerance, 'tolerance');
    if (tolerance < 0) invalid('tolerance must be nonnegative');
    const actual = local(node)[field];
    const distance = (a: number, b: number) => field === 'rotation_euler' ? Math.abs(((a - b) % 360 + 540) % 360 - 180) : Math.abs(a - b);
    const passed = (['x', 'y', 'z'] as const).every((key) => distance(actual[key], target[key]) <= tolerance);
    return { actual, expected: target, tolerance, passed };
}

function contract(root: Node, value: unknown, filter = '') {
    const checks = Object.entries(objectArg(value, 'contract'));
    if (!checks.length || checks.length > 100) invalid('Contract must have between 1 and 100 named assertions');
    const byId = new Map([...walk(root)].map(({ node }) => [node.uuid, node]));
    const results = [];
    for (const [name, raw] of checks) {
        stringArg(name, 'Assertion name');
        if (filter && !name.includes(filter)) continue;
        const spec = objectArg(raw, name);
        const id = stringArg(spec.node_uuid, 'node_uuid');
        const subject = byId.get(id);
        const assertions = Object.keys(spec).filter((key) => key !== 'node_uuid');
        if (assertions.length !== 1) invalid(`Assertion ${name} must have one expectation`);
        const field = assertions[0];
        const expected = spec[field];
        let actual: unknown;
        let passed = false;
        switch (field) {
            case 'exists':
                actual = subject !== undefined;
                passed = actual === boolArg(expected, field);
                break;
            case 'name':
                actual = subject?.name ?? null;
                if (typeof expected !== 'string') invalid('Expected name must be a string');
                passed = actual === expected;
                break;
            case 'parent_uuid':
                actual = subject?.parent?.uuid ?? null;
                if (expected !== null) stringArg(expected, field);
                passed = !!subject && actual === expected;
                break;
            case 'active':
                actual = subject?.active ?? null;
                passed = actual === boolArg(expected, field);
                break;
            case 'component':
                stringArg(expected, field);
                actual = !!subject?.components.some((component) => componentType(component) === expected);
                passed = actual === true;
                break;
            case 'position':
            case 'rotation_euler':
            case 'scale':
                vectorArg(expected, field);
                actual = subject ? local(subject)[field] : null;
                passed = !!subject && checkTransform(subject, field, expected, 0.00001).passed;
                break;
            default:
                invalid(`Unknown scene assertion ${field}`);
        }
        results.push({ name, node_uuid: id, field, actual, expected, passed });
    }
    if (!results.length) invalid('No scene assertions matched the test filter');
    const passed = results.filter((result) => result.passed).length;
    return { scene_uuid: root.uuid, passed, failed: results.length - passed, results };
}

function inspectSceneReferenceTargets(root: Node) {
    const node_uuids = [];
    const missing_script_node_uuids = [];
    for (const { node } of walk(root)) {
        node_uuids.push(node.uuid);
        if (node.components.some((component) => componentType(component) === 'cc.MissingScript')) {
            missing_script_node_uuids.push(node.uuid);
        }
    }
    return { node_uuids, missing_script_node_uuids };
}

function assetDescriptorTypes(value: unknown) {
    const { Asset, js } = require('cc') as typeof import('cc');
    if (!Array.isArray(value) || value.length > 500) invalid('Too many Inspector reference types');
    return value.filter((input) => {
        const name = stringArg(input, 'Inspector reference type');
        const cls = js.getClassByName(name);
        return !!cls && (cls === Asset || js.isChildClassOf(cls, Asset));
    });
}

export function sceneExtraCommand(root: Node, command: string, args: Args) {
    switch (command) {
        case 'resolve_node_path': {
            const node = resolvePath(root, args.path);
            return { ...identity(node), path: nodePath(root, node) };
        }
        case 'get_scene_statistics': return statistics(root);
        case 'get_scene_fingerprint': {
            const state = snapshot(root, MAX_NODES);
            return { scene_uuid: root.uuid, node_count: state.nodes.length - 1, algorithm: 'sha256',
                fingerprint: createHash('sha256').update(canonical(state)).digest('hex') };
        }
        case 'capture_scene_snapshot': return { snapshot: snapshot(root) };
        case 'diff_scene_snapshot': return diff(root, args.snapshot);
        case 'find_nodes_with_component': {
            const type = stringArg(args.component_type, 'component_type');
            const found = [];
            for (const { node } of walk(root)) {
                if (node.components.some((component) => componentType(component) === type)) found.push(node);
                if (found.length > RESULT_MAX) break;
            }
            return nodeListing(root, found);
        }
        case 'verify_scene_contract': return contract(root, args.contract, args.filter as string | undefined);
        case 'verify_node_exists': {
            const id = stringArg(args.node_uuid, 'node_uuid');
            const node = [...walk(root)].find(({ node }) => node.uuid === id)?.node;
            return { uuid: id, exists: !!node, path: node ? nodePath(root, node) : null };
        }
        case 'inspect_scene_reference_targets': return inspectSceneReferenceTargets(root);
        case 'asset_descriptor_types': return assetDescriptorTypes(args.types);
        case 'scan_scene_graph': {
            const issues = [];
            for (const { node } of walk(root)) {
                if (!node.name.trim()) issues.push({ uuid: node.uuid, issue: 'blank_name' });
                const names = new Set<string>();
                for (const child of visibleChildren(node)) {
                    if (names.has(child.name)) issues.push({ uuid: child.uuid, issue: 'duplicate_sibling_name' });
                    names.add(child.name);
                }
            }
            const { items, truncated } = bounded(issues);
            return { scene_uuid: root.uuid, warnings: issues.length, issues: items, truncated };
        }
    }
    const known = ['get_node_path', 'get_node_ancestors', 'get_node_children', 'get_node_descendants', 'describe_node',
        'get_local_transform', 'get_world_transform', 'get_spatial_context', 'transform_point_to_local',
        'transform_point_to_world', 'verify_node_transform', 'verify_node_component', 'call_method'];
    if (!known.includes(command)) throw new CommandError('unknown_command', `Unknown scene command: ${command}`);
    const node = lookup(root, args.node_uuid);
    switch (command) {
        case 'get_node_path': return { ...identity(node), path: nodePath(root, node) };
        case 'get_node_ancestors': return nodeListing(root, ancestors(root, node));
        case 'get_node_children': return childPage(root, node, args);
        case 'get_node_descendants': {
            const depth = finite(args.depth, 'depth');
            if (!Number.isInteger(depth) || depth < 1 || depth > 64) invalid('depth must be between 1 and 64');
            const found = [];
            for (const entry of walk(node, depth)) {
                if (entry.depth) found.push(entry.node);
                if (found.length > RESULT_MAX) break;
            }
            return nodeListing(root, found);
        }
        case 'describe_node': return describe(root, node);
        case 'get_local_transform': return { uuid: node.uuid, ...local(node) };
        case 'get_world_transform': return { uuid: node.uuid, ...world(node) };
        case 'get_spatial_context': return spatial(root, node, args.radius);
        case 'transform_point_to_local':
        case 'transform_point_to_world': {
            const point = vectorArg(args.point, 'point');
            const { Mat4, Vec3 } = require('cc') as typeof import('cc');
            if (command === 'transform_point_to_local' && !Mat4.determinant(node.worldMatrix)) {
                invalid('Node world transform is singular');
            }
            const transformed = command === 'transform_point_to_world'
                ? Vec3.transformMat4(new Vec3(), point, node.worldMatrix)
                : node.inverseTransformPoint(new Vec3(), new Vec3(point.x, point.y, point.z));
            return { uuid: node.uuid, point: vector(transformed) };
        }
        case 'verify_node_transform': return { uuid: node.uuid, ...checkTransform(node, args.field, args.expected, args.tolerance) };
        case 'verify_node_component': {
            const type = stringArg(args.component_type, 'component_type');
            const components = node.components.filter((component) => componentType(component) === type).map(componentSummary);
            return { uuid: node.uuid, component_type: type, exists: components.length > 0, components };
        }
        case 'call_method': {
            let result: unknown;
            switch (args.method) {
                case 'getSiblingIndex': result = node.getSiblingIndex(); break;
                case 'isChildOf': {
                    const target = lookup(root, args.target_uuid);
                    result = node.isChildOf(target);
                    break;
                }
                default: invalid('method must be getSiblingIndex or isChildOf');
            }
            return { uuid: node.uuid, method: args.method, result };
        }
    }
}
