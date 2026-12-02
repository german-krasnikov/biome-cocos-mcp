/// <reference types="@cocos/creator-types/editor" />
import { constants, type Stats } from 'node:fs';
import { lstat, open, readdir } from 'node:fs/promises';
import { extname, join, posix } from 'node:path';
import { TextDecoder } from 'node:util';
import { CommandError } from './command-error';
import type { Args } from './editor-commands';
import type { WorkContext } from './editor-work';
import { EDITOR_POLICY } from './generated/editor-policy';

const ROOT = 'db://assets';
const MAX_BYTES = 1_000_000;
const MAX_ENTRIES = 500;
const TEXT_ASSETS = new Set<string>(EDITOR_POLICY.filter((row) => row.tag === 'WRITE_EXTENSION').map((row) => row.value.extension));
type Request = typeof Editor.Message.request;

function validName(name: string) {
    return name.length > 0 && !name.startsWith('.') && !name.toLowerCase().endsWith('.meta')
        && !/[\\%:*?"<>|\u0000-\u001f]/.test(name) && !/[ .]$/.test(name);
}

function missing(error: unknown) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT';
}

function matchFilename(name: string, tokens: string[]) {
    const letters = Array.from(name);
    let at = 0;
    let token = 0;
    let star = -1;
    let retry = 0;
    while (at < letters.length) {
        if (tokens[token] === '?' || tokens[token] === letters[at]) {
            at++;
            token++;
        } else if (tokens[token] === '*') {
            star = token++;
            retry = at;
        } else if (star >= 0) {
            token = star + 1;
            at = ++retry;
        } else {
            return false;
        }
    }
    while (tokens[token] === '*') token++;
    return token === tokens.length;
}

export function assetWorkspace(projectPath: string) {
    function url(value: unknown): string {
        if (typeof value !== 'string' || value.length > 1024) {
            throw new CommandError('invalid_argument', 'Use a path within project assets');
        }
        if (value === '' || value === ROOT || value === ROOT + '/' || value === 'assets' || value === 'assets/') return ROOT;
        const relative = value.startsWith(ROOT + '/') ? value.slice(ROOT.length + 1)
            : value.startsWith('assets/') ? value.slice(7) : value;
        if (!relative.split('/').every(validName)) {
            throw new CommandError('invalid_argument', 'Use ordinary asset path segments under db://assets');
        }
        return ROOT + '/' + relative;
    }

    async function check(assetUrl: string, optional = false): Promise<{ path: string; stats?: Stats }> {
        const parts = ['assets', ...assetUrl.slice(ROOT.length + 1).split('/').filter(Boolean)];
        let path = projectPath;
        for (const [index, part] of parts.entries()) {
            path = join(path, part);
            const leaf = index === parts.length - 1;
            let stats;
            try {
                stats = await lstat(path);
            } catch (error) {
                if (!missing(error)) throw error;
                if (leaf && optional) return { path };
                throw new CommandError('not_found', `Project asset path does not exist: ${assetUrl}`);
            }
            if (stats.isSymbolicLink() || (!stats.isDirectory() && (!stats.isFile() || stats.nlink !== 1))) {
                throw new CommandError('invalid_argument', 'Linked and special files are unavailable through the asset workspace');
            }
            if (leaf) return { path, stats };
            if (!stats.isDirectory()) throw new CommandError('invalid_argument', 'An asset path parent is not a directory');
        }
        throw new CommandError('invalid_argument', 'Use a path within project assets');
    }

    return { url, check };
}

export function fileHandlers(request: Request, projectPath: string, work?: WorkContext) {
    const { url, check } = assetWorkspace(projectPath);

    function nonRoot(value: unknown) {
        const assetUrl = url(value);
        if (assetUrl === ROOT) throw new CommandError('invalid_argument', 'An asset file or subdirectory is required');
        return assetUrl;
    }

    function assetResult(result: Awaited<ReturnType<Request>>, expectedUrl: string) {
        if (!result || result.url !== expectedUrl || typeof result.uuid !== 'string') {
            throw new CommandError('editor_error', `Creator Asset Database did not confirm ${expectedUrl}`);
        }
        return { url: expectedUrl, uuid: result.uuid, is_directory: Boolean(result.isDirectory) };
    }

    async function checkSidecar(assetUrl: string) {
        const { stats } = await check(assetUrl + '.meta', true);
        if (stats && !stats.isFile()) throw new CommandError('invalid_argument', 'The asset sidecar is not a regular file');
    }

    async function individualAsset(value: unknown) {
        const assetUrl = nonRoot(value);
        const location = await check(assetUrl);
        await checkSidecar(assetUrl);
        if (!location.stats?.isFile()) throw new CommandError('invalid_argument', 'An individual file asset is required');
        const info = await request('asset-db', 'query-asset-info', assetUrl);
        if (!info || info.url !== assetUrl || info.isDirectory) throw new CommandError('not_found', 'Asset is not registered');
        return { assetUrl, info };
    }

    async function preventActiveScene(uuid: string) {
        if (await request('scene', 'query-current-scene') === uuid) {
            throw new CommandError('invalid_argument', 'Open another scene before changing the current scene asset');
        }
    }

    async function entries(dir: string) {
        const directory = await check(dir);
        if (!directory.stats?.isDirectory()) throw new CommandError('invalid_argument', 'Use an asset directory');
        const files = await readdir(directory.path, { withFileTypes: true });
        return files.filter((entry) => validName(entry.name) && (entry.isFile() || entry.isDirectory()))
            .sort((a, b) => a.name < b.name ? -1 : Number(a.name > b.name));
    }

    return {
        async read_file({ path }: Args) {
            const assetUrl = nonRoot(path);
            const location = await check(assetUrl);
            if (!location.stats?.isFile() || location.stats.size > MAX_BYTES) {
                throw new CommandError('invalid_argument', 'Read an individual text file up to 1 MB');
            }
            const file = await open(location.path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
            try {
                const state = await file.stat();
                if (!state.isFile() || state.dev !== location.stats.dev || state.ino !== location.stats.ino || state.nlink !== 1) {
                    throw new CommandError('editor_error', 'Asset changed while opening it');
                }
                const data = Buffer.alloc(MAX_BYTES + 1);
                const { bytesRead } = await file.read(data, 0, data.length, 0);
                if (bytesRead > MAX_BYTES || data.subarray(0, bytesRead).includes(0)) {
                    throw new CommandError('invalid_argument', 'Read an individual UTF-8 text file up to 1 MB');
                }
                try {
                    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(data.subarray(0, bytesRead));
                } catch {
                    throw new CommandError('invalid_argument', 'The asset is not UTF-8 text');
                }
            } finally {
                await file.close();
            }
        },
        async write_file({ path, content }: Args) {
            const assetUrl = nonRoot(path);
            const extension = posix.extname(assetUrl).toLowerCase();
            if (!TEXT_ASSETS.has(extension) || typeof content !== 'string' ||
                    content.includes('\0') || Buffer.byteLength(content) > MAX_BYTES) {
                throw new CommandError('invalid_argument', 'Write UTF-8 JSON, CSV, TSV or TXT data up to 1 MB');
            }
            if (extension === '.json') {
                try { JSON.parse(content); } catch {
                    throw new CommandError('invalid_argument', 'JSON asset content must be valid JSON');
                }
            }
            const location = await check(assetUrl, true);
            await checkSidecar(assetUrl);
            if (location.stats && !location.stats.isFile()) throw new CommandError('invalid_argument', 'The destination is a directory');
            const asset = await request('asset-db', 'query-asset-info', assetUrl);
            if (Boolean(asset) !== Boolean(location.stats) || (asset && asset.url !== assetUrl)) {
                throw new CommandError('editor_error', 'Refresh Asset Database before modifying this path');
            }
            work?.beforeWrite();
            const result = asset
                ? await request('asset-db', 'save-asset', assetUrl, content)
                : await request('asset-db', 'create-asset', assetUrl, content);
            return assetResult(result, assetUrl);
        },
        async list_dir({ path }: Args) {
            const dir = url(path);
            const listed = await entries(dir);
            return {
                entries: listed.slice(0, MAX_ENTRIES).map((entry) => ({
                    name: entry.name, url: `${dir}/${entry.name}`, is_directory: entry.isDirectory(),
                })),
                truncated: listed.length > MAX_ENTRIES,
            };
        },
        async search_files({ in_path, pattern }: Args) {
            if (typeof pattern !== 'string' || !pattern || pattern.length > 128 || /[/\\\0]/.test(pattern)) {
                throw new CommandError('invalid_argument', 'Use a filename glob with * and ?');
            }
            const tokens = Array.from(pattern);
            const paths = [url(in_path)];
            const matches: string[] = [];
            let visited = 0;
            while (paths.length) {
                work?.assertActive();
                const dir = paths.pop()!;
                for (const entry of await entries(dir)) {
                    if (++visited > 50_000 || matches.length >= MAX_ENTRIES) {
                        throw new CommandError('result_limit', 'Narrow the filename glob or search directory');
                    }
                    const child = dir + '/' + entry.name;
                    if (entry.isDirectory()) paths.push(child);
                    else if (matchFilename(entry.name, tokens)) matches.push(child);
                }
            }
            return matches.sort();
        },
        async create_asset_folder({ path }: Args) {
            const assetUrl = nonRoot(path);
            const location = await check(assetUrl, true);
            await checkSidecar(assetUrl);
            if (location.stats) {
                if (!location.stats.isDirectory()) throw new CommandError('invalid_argument', 'A file already occupies the destination');
                return assetResult(await request('asset-db', 'query-asset-info', assetUrl), assetUrl);
            }
            work?.beforeWrite();
            return assetResult(await request('asset-db', 'create-asset', assetUrl, null), assetUrl);
        },
        async copy_asset(args: Args) { return transfer(false, args); },
        async move_asset(args: Args) { return transfer(true, args); },
        async delete_asset({ path }: Args) {
            const { assetUrl, info } = await individualAsset(path);
            if (info.type === 'cc.SceneAsset') await preventActiveScene(info.uuid);
            work?.beforeWrite();
            return assetResult(await request('asset-db', 'delete-asset', assetUrl), assetUrl);
        },
        async refresh_assets({ path }: Args) {
            const assetUrl = url(path);
            await check(assetUrl);
            work?.beforeWrite();
            await request('asset-db', 'refresh-asset', assetUrl);
            return { url: assetUrl };
        },
    };

    async function transfer(move: boolean, { source, destination }: Args) {
        const { assetUrl, info } = await individualAsset(source);
        const target = nonRoot(destination);
        if (extname(target) !== extname(assetUrl) || (await check(target, true)).stats) {
            throw new CommandError('invalid_argument', 'Use an unoccupied destination with the original extension');
        }
        await checkSidecar(target);
        if (move && info.type === 'cc.SceneAsset') await preventActiveScene(info.uuid);
        work?.beforeWrite();
        if (move) {
            await request('asset-db', 'move-asset', assetUrl, target);
            const moved = await request('asset-db', 'query-asset-info', target);
            if (moved?.uuid !== info.uuid) {
                throw new CommandError('unknown_outcome', 'Creator did not confirm the moved asset UUID');
            }
            return assetResult(moved, target);
        }
        return assetResult(await request('asset-db', 'copy-asset', assetUrl, target), target);
    }
}
