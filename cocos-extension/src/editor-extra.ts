/// <reference types="@cocos/creator-types/editor" />
import { CommandError } from './command-error';
import type { Args, SceneRequest } from './editor-commands';
import { fileHandlers } from './editor-extra-files';
import { runtimeHandlers } from './editor-extra-runtime';
import { settingsHandlers } from './editor-extra-settings';
import { captureViewport } from './editor-extra-viewport';
import type { WorkContext } from './editor-work';

export { startEditorExtra, stopEditorExtra } from './editor-extra-runtime';
export { assertToolEnabled, bindActivePort, configuredPort } from './editor-extra-settings';

export function editorExtraCommands(request: typeof Editor.Message.request, scene: SceneRequest, work?: WorkContext) {
    const runtime = runtimeHandlers(request, work);

    async function history(action: 'undo' | 'redo') {
        work?.beforeWrite();
        await request('scene', action);
        const dirty: unknown = await request('scene', 'query-dirty');
        if (typeof dirty !== 'boolean') throw new CommandError('unknown_outcome', 'Creator did not confirm the scene status');
        return { action, dirty };
    }

    return {
        ...settingsHandlers(work),
        ...runtime,
        ...fileHandlers(request, Editor.Project.path, work),
        async undo() { return history('undo'); },
        async redo() { return history('redo'); },
        async get_selection() { return Editor.Selection.getSelected('node'); },
        async select_node({ path }: Args) {
            const node = await scene('editor:resolve_selection', { path }) as { uuid: string; path: string };
            work?.beforeWrite();
            Editor.Selection.update('node', [node.uuid]);
            if (await Editor.Selection.getLastSelected('node') !== node.uuid) {
                throw new CommandError('editor_error', 'Creator did not select the scene node');
            }
            return node;
        },
        async clear_selection() {
            work?.beforeWrite();
            Editor.Selection.clear('node');
            return { selected: await Editor.Selection.getSelected('node') };
        },
        async focus_node({ node_uuid }: Args) {
            const node = await scene('get_node_properties', { node_uuid }) as { uuid: string };
            work?.beforeWrite();
            await request('scene', 'focus-camera', [node.uuid]);
            return { uuid: node.uuid };
        },
        async describe_class(args: Args) { return scene('editor:describe_class', args); },
        async list_editor_classes({ base_class, pattern }: Args) {
            if (typeof base_class !== 'string' || typeof pattern !== 'string' || !base_class || base_class.length > 200 || pattern.length > 200) {
                throw new CommandError('invalid_argument', 'Use a registered Cocos base class and an optional name substring');
            }
            await scene('editor:describe_class', { class_name: base_class });
            const classes = await request('scene', 'query-classes', { extends: base_class, excludeSelf: false });
            const matched = classes.filter(({ name }) => name.includes(pattern)).map(({ name }) => name).sort();
            return { classes: matched.slice(0, 500), truncated: matched.length > 500 };
        },
        async screenshot() {
            if (await runtime.get_play_state() !== 'stopped') {
                throw new CommandError('not_ready', 'Stop Game View to capture the Creator Scene View');
            }
            return captureViewport('scene');
        },
        async screenshot_game() {
            if (!await runtime.is_playing()) throw new CommandError('not_ready', 'Start Creator Game View before capturing it');
            return captureViewport('game');
        },
    };
}
