/// <reference types="@cocos/creator-types/editor" />
type Status = {
    project_path: string;
    port: number | null;
    state: 'Down' | 'Listen' | 'Up';
    main_build_id: string;
    scene_ready: boolean;
    last_error: string | null;
};

const template = `
    <main>
        <div class="summary"><span id="state" role="status">Connecting…</span><span id="scene"></span></div>
        <dl>
            <dt>Project</dt><dd id="project">—</dd>
            <dt>Port</dt><dd id="port">—</dd>
            <dt>Build</dt><dd id="build">—</dd>
        </dl>
        <p id="error" role="alert" hidden></p>
        <div class="actions">
            <ui-button id="refresh">Refresh</ui-button>
            <ui-button id="restart">Restart bridge</ui-button>
        </div>
    </main>`;

const style = `
    main { padding: 14px; }
    .summary, .actions { display: flex; align-items: center; gap: 8px; }
    .summary { justify-content: space-between; }
    #state { padding: 3px 8px; border: 1px solid currentColor; border-radius: 4px; font-weight: 600; }
    #state[data-state="Up"] { color: #92d7b6; }
    #state[data-state="Listen"] { color: #96bcf7; }
    #state[data-state="Down"], #error { color: #ffaba2; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 7px 12px; }
    dd { margin: 0; overflow-wrap: anywhere; user-select: text; }
    #build { font-family: monospace; }
`;

module.exports = Editor.Panel.define({
    template,
    style,
    $: { state: '#state', scene: '#scene', project: '#project', port: '#port', build: '#build',
        error: '#error', refresh: '#refresh', restart: '#restart' },
    ready() {
        let alive = true;
        let pending = false;
        const elements = this.$;
        function report(message: string | null) {
            elements.error!.textContent = message ?? '';
            elements.error!.hidden = !message;
        }
        async function render(message = 'get-status') {
            if (!alive || pending) return;
            pending = true;
            try {
                const status = await Editor.Message.request('biome-mcp', message) as Status;
                if (!alive) return;
                elements.state!.dataset.state = status.state;
                elements.state!.textContent = { Down: 'Offline', Listen: 'Listening', Up: 'Connected' }[status.state];
                elements.scene!.textContent = status.scene_ready ? 'Scene ready' : 'Scene unavailable';
                elements.project!.textContent = status.project_path || '—';
                elements.port!.textContent = status.port === null ? '—' : String(status.port);
                elements.build!.textContent = status.main_build_id.slice(0, 12);
                elements.build!.title = status.main_build_id;
                report(status.last_error);
            } catch (error) {
                if (alive) report(error instanceof Error ? error.message : String(error));
            } finally {
                pending = false;
            }
        }
        const refresh = () => { void render(); };
        const restart = () => { void render('restart-bridge'); };
        elements.refresh!.addEventListener('click', refresh);
        elements.restart!.addEventListener('click', restart);
        const timer = setInterval(refresh, 1500);
        cleanup = () => {
            alive = false;
            clearInterval(timer);
            elements.refresh!.removeEventListener('click', refresh);
            elements.restart!.removeEventListener('click', restart);
        };
        refresh();
    },
    close() {
        cleanup?.();
        cleanup = undefined;
    },
});
let cleanup: (() => void) | undefined;
