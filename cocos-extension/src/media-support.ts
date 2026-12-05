/// <reference types="@cocos/creator-types/editor" />
import type { AssetInfo } from '@cocos/creator-types/editor/packages/asset-db/@types/public';
import type { IProperty } from '@cocos/creator-types/editor/packages/scene/@types/public';
import { readFile, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
import { performance } from 'node:perf_hooks';
import { setTimeout as wait } from 'node:timers/promises';
import { CommandError } from './command-error';
import type { Args, SceneIdentity, SceneRequest } from './editor-commands';
import type { WorkContext } from './editor-work';

export type Request = typeof Editor.Message.request;
export type ComponentRef = { uuid: string; type: string; enabled: boolean };
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}(?:@[a-f0-9]+)?$/i;
const MAX_DOCUMENT = 8_000_000;
const UNSAFE = new Set(['__proto__', 'prototype', 'constructor']);

export function invalid(message: string): never {
    throw new CommandError('invalid_argument', message);
}

export function dictionary(value: unknown): value is Args {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function scalar(value: unknown, description: string, minimum = -Infinity, maximum = Infinity) {
    if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
        invalid(`${description} must be a finite number in the supported range`);
    }
    return value;
}

export function token(value: unknown): string {
    if (typeof value !== 'string' || !/^[a-zA-Z_$][a-zA-Z0-9_$]{0,127}$/.test(value) || UNSAFE.has(value)) {
        invalid('Use a valid property or method identifier');
    }
    return value;
}

export function record(value: unknown, message = 'Creator data has an unexpected shape'): Args {
    if (!dictionary(value)) throw new CommandError('editor_error', message);
    return value;
}

export function vector(value: unknown, names: readonly string[], maximum = Infinity): Args {
    if (!dictionary(value) || names.length !== Object.keys(value).length) invalid(`Expected ${names.join(', ')}`);
    return Object.fromEntries(names.map((name) => [name, scalar(value[name], name, maximum === 255 ? 0 : -Infinity, maximum)]));
}

export function assetUrl(value: unknown, suffix?: string): string {
    if (typeof value !== 'string' || !value.startsWith('db://assets/') || value.length > 1024 ||
        /[\\\0*?\[\]{}%]/.test(value) ||
        value.slice('db://assets/'.length).split('/').some((part) => !part || part === '.' || part === '..') ||
        (suffix && !value.endsWith(suffix))) {
        invalid(`Use a project Asset DB URL${suffix ? ' ending in ' + suffix : ''}`);
    }
    return value;
}

function assetDTO({ uuid, url, type }: AssetInfo) { return { uuid, url, type }; }

export function mediaSupport(request: Request, scene: SceneRequest, work?: WorkContext) {
    async function identity() {
        const active = await scene('identity', {}) as SceneIdentity;
        if (!active.scene_ready || !active.scene_uuid) throw new CommandError('not_ready', 'No active scene in Creator');
        return active.scene_uuid;
    }

    async function assertScene(expected: string, written = false) {
        if (await identity() !== expected) {
            throw new CommandError(written ? 'unknown_outcome' : 'editor_error', 'The active scene changed during the operation');
        }
    }

    async function locate(location: unknown, writable = false) {
        const sceneUuid = await identity();
        const { uuid, components } = await scene('media:node', { location }) as { uuid: string; components: ComponentRef[] };
        await assertScene(sceneUuid);
        const dump = await request('scene', 'query-node', uuid);
        if (!dump) throw new CommandError('not_found', 'Creator could not inspect the node');
        if (writable && (uuid === sceneUuid || dump.locked?.value === true)) {
            throw new CommandError('editor_error', 'The node is locked or is the scene root');
        }
        return { uuid, components, dump, sceneUuid };
    }

    function component(node: Awaited<ReturnType<typeof locate>>, componentUuid: unknown) {
        const ref = node.components.find(({ uuid }) => uuid === componentUuid);
        if (!ref) throw new CommandError('not_found', 'The component is absent from the specified node');
        const index = node.dump.__comps__.findIndex((item) => {
            const props = item.value;
            return dictionary(props) && dictionary(props.uuid) && props.uuid.value === componentUuid;
        });
        if (index < 0) throw new CommandError('editor_error', 'The component is unavailable in the Inspector');
        const dump = node.dump.__comps__[index];
        return { ref, props: record(dump.value), path: `__comps__.${index}` };
    }

    function property(comp: ReturnType<typeof component>, key: string, writable = true): IProperty {
        const value = Object.prototype.hasOwnProperty.call(comp.props, key) ? comp.props[key] : undefined;
        if (!dictionary(value) || !Object.prototype.hasOwnProperty.call(value, 'value') || (writable && value.readonly)) {
            invalid(`${key} is not an editable Inspector property`);
        }
        return value as unknown as IProperty;
    }

    async function set(node: Awaited<ReturnType<typeof locate>>, path: string, dump: IProperty, value: unknown) {
        await assertScene(node.sceneUuid);
        work?.beforeWrite();
        const ok = await request('scene', 'set-property', {
            uuid: node.uuid, path, dump: { type: dump.type, isArray: dump.isArray, value: value as IProperty['value'] },
        });
        await assertScene(node.sceneUuid, true);
        if (ok === false) throw new CommandError('editor_error', 'Creator rejected the property update');
    }

    async function asset(value: unknown, type: string): Promise<AssetInfo> {
        const byId = typeof value === 'string' && UUID.test(value);
        const key = byId ? value.toLowerCase() : assetUrl(value);
        const info = await request('asset-db', 'query-asset-info', key);
        if (!info || (byId ? info.uuid !== key : info.url !== key) || !info.url.startsWith('db://assets/')) {
            throw new CommandError('not_found', `Project asset ${key} was not found`);
        }
        if (info.type !== type) invalid(`Expected an asset of type ${type}`);
        return info;
    }

    async function confirmImport(expected: Pick<AssetInfo, 'url' | 'uuid' | 'type'>, written = false) {
        const budget = 2000;
        const deadline = performance.now() + budget;
        const failure = written ? 'unknown_outcome' : 'editor_error';
        const expired = () => new CommandError(
            written ? 'unknown_outcome' : 'not_ready', 'Creator has not finished importing the animation clip',
        );
        let timer: ReturnType<typeof setTimeout> | undefined;
        let finished = false;
        const verify = async () => {
            while (!finished && performance.now() < deadline) {
                work?.assertActive();
                const info = await request('asset-db', 'query-asset-info', expected.uuid).catch((error: unknown) => {
                    work?.assertActive();
                    if (!written || (error instanceof Error && error.name === 'AbortError') ||
                        (error instanceof CommandError && error.code === 'editor_timeout')) throw error;
                    throw new CommandError('unknown_outcome', 'Creator did not confirm the animation import');
                });
                work?.assertActive();
                if (finished || performance.now() >= deadline) break;
                if (info) {
                    if (info.uuid !== expected.uuid || info.url !== expected.url || info.type !== expected.type || info.invalid ||
                        (info.imported != null && typeof info.imported !== 'boolean')) {
                        throw new CommandError(failure, 'Creator returned an invalid animation import');
                    }
                    if (info.imported === true) return;
                }
                await wait(50);
            }
            throw expired();
        };
        try {
            await Promise.race([
                verify(),
                new Promise<never>((_, reject) => { timer = setTimeout(() => reject(expired()), budget); }),
            ]);
        } finally {
            finished = true;
            clearTimeout(timer);
        }
    }

    async function read(info: AssetInfo): Promise<unknown> {
        const [root, file] = await Promise.all([realpath(join(Editor.Project.path, 'assets')), realpath(info.file)]);
        const rel = relative(root, file);
        if (!rel || isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) invalid('The asset is outside the project assets directory');
        const metadata = await stat(file);
        if (!metadata.isFile() || metadata.size > MAX_DOCUMENT) invalid('The native asset file exceeds the supported size');
        try {
            return JSON.parse(await readFile(file, 'utf8'));
        } catch {
            throw new CommandError('editor_error', 'Creator asset is not readable native JSON');
        }
    }

    async function create(url: string, type: string, document: unknown) {
        const present = await request('asset-db', 'query-asset-info', url);
        if (present?.url === url) throw new CommandError('invalid_argument', 'An asset already exists at that URL');
        work?.beforeWrite();
        const info = await request('asset-db', 'create-asset', url, JSON.stringify(document, null, 2) + '\n');
        if (!info || info.url !== url || info.type !== type) throw new CommandError('unknown_outcome', 'Creator did not confirm the requested asset was created');
        return assetDTO(info);
    }

    async function save(info: AssetInfo, document: unknown) {
        if (info.readonly) invalid('The asset is read-only');
        const data = JSON.stringify(document, null, 2) + '\n';
        if (Buffer.byteLength(data) > MAX_DOCUMENT) invalid('The resulting asset exceeds the supported size');
        work?.beforeWrite();
        const updated = await request('asset-db', 'save-asset', info.url, data);
        if (!updated || updated.uuid !== info.uuid || updated.url !== info.url || updated.type !== info.type) {
            throw new CommandError('unknown_outcome', 'Creator did not confirm the asset update');
        }
        return assetDTO(info);
    }

    async function engine(command: string, args: Args, writable = false) {
        if (writable) work?.beforeWrite();
        return scene('media:' + command, args);
    }

    return { request, locate, component, property, set, asset, confirmImport, read, create, save, engine, assertScene, work };
}

export type MediaSupport = ReturnType<typeof mediaSupport>;
