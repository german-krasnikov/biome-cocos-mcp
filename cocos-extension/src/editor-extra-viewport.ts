/// <reference types="@cocos/creator-types/editor" />
import { CommandError } from './command-error';

type View = 'scene' | 'game';
type Rectangle = { x: number; y: number; width: number; height: number };
type NativeImage = {
    isEmpty(): boolean;
    getSize(): { width: number; height: number };
    resize(options: { width?: number; height?: number }): NativeImage;
    toPNG(): Buffer;
};
type WebContents = {
    isDestroyed(): boolean;
    getType(): string;
    getURL(): string;
    executeJavaScript(script: string): Promise<unknown>;
    capturePage(rect: Rectangle): Promise<NativeImage>;
};

const ENGINE_VIEWS = {
    scene: '/builtin/scene/dist/script/3d/preload/web/preload.js',
    game: '/builtin/scene/dist/script/3d/preload/web/preview.js',
};

function viewport(view: View): WebContents | undefined {
    const { webContents } = require('electron') as { webContents: { getAllWebContents(): WebContents[] } };
    const template = 'packages://scene/static/template/3d-webview.html';
    const expected = Editor.App.path.replace(/\\/g, '/') + ENGINE_VIEWS[view];
    const views = webContents.getAllWebContents().filter((contents) => {
        if (contents.isDestroyed() || contents.getType() !== 'webview') return false;
        const source = contents.getURL();
        if (!source.startsWith(template + '?')) return false;
        return new URL(source).searchParams.get('url')?.replace(/\\/g, '/') === expected;
    });
    return views.length === 1 ? views[0] : undefined;
}

export async function gameViewportPrepared(): Promise<boolean> {
    const view = viewport('game');
    if (!view) return false;
    return await view.executeJavaScript('typeof globalThis.cce?.EditorPreview?.start === "function"') === true;
}

export async function captureViewport(view: View) {
    const contents = viewport(view);
    if (!contents) {
        throw new CommandError('not_ready', `Creator ${view === 'scene' ? 'Scene' : 'Game'} View is unavailable`);
    }
    const rect = await contents.executeJavaScript(`(() => {
        const canvas = document.querySelector('#GameCanvas');
        if (!canvas || !globalThis.cc?.director?.getScene()) return null;
        const bounds = canvas.getBoundingClientRect();
        const x = Math.max(0, Math.ceil(bounds.x));
        const y = Math.max(0, Math.ceil(bounds.y));
        const right = Math.min(innerWidth, Math.floor(bounds.right));
        const bottom = Math.min(innerHeight, Math.floor(bounds.bottom));
        return { x, y, width: right - x, height: bottom - y };
    })()`) as Rectangle | null;
    if (!rect || rect.width < 2 || rect.height < 2) throw new CommandError('not_ready', 'The viewport is hidden or has no active scene');
    const captured: NativeImage = await contents.capturePage(rect);
    if (captured.isEmpty()) throw new CommandError('not_ready', 'Creator returned an empty viewport capture');
    const dimensions = captured.getSize();
    const image = dimensions.width > 1400 || dimensions.height > 1000
        ? captured.resize(dimensions.width / dimensions.height >= 1.4 ? { width: 1400 } : { height: 1000 })
        : captured;
    const { width, height } = image.getSize();
    return { mime_type: 'image/png', data: image.toPNG().toString('base64'), width, height };
}
