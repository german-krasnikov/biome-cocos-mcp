const assert = require('node:assert/strict');
const { TOOL_DOMAINS } = require('../cocos-extension/dist/generated/tool-specs');
const exerciseSceneTools = require('./live-scene-tools.cjs');
const exerciseBrokenSceneReferences = require('./live-scene-verify.cjs');
const suites = {
    batch: require('./live-batch.cjs'),
    scene: async (call) => {
        await exerciseSceneTools(call);
        await exerciseBrokenSceneReferences(call);
    },
    media: require('./live-media.cjs'),
    editor: require('./live-editor-tools.cjs'),
};

async function exerciseDomains(call, seen, domain) {
    const catalog = (await call('get_capabilities')).tools;
    const selected = domain ? [domain] : Object.keys(suites);
    for (const name of selected) {
        assert(Object.hasOwn(suites, name), 'Unknown suite: ' + name);
        await suites[name](call);
    }
    if (!domain) {
        const legacy = catalog.filter((name) => TOOL_DOMAINS[name] !== 'world');
        assert.deepEqual([...seen].sort(), legacy.sort(), 'Every advertised legacy tool must successfully execute on the fixture');
    }
}

module.exports = {exerciseDomains};

// The Python live test runs the same native scenarios over a real MCP SDK stdio session.
if (require.main === module) {
    const input = require('node:readline').createInterface({input: process.stdin})[Symbol.asyncIterator]();
    const seen = new Set();
    async function call(cmd, args = {}) {
        process.stdout.write(JSON.stringify({cmd, args}) + '\n');
        const {value, done} = await input.next();
        if (done) throw new Error('SDK test driver disconnected');
        const response = JSON.parse(value);
        if ('error' in response) throw Object.assign(new Error(response.error), {code: response.code});
        seen.add(cmd);
        return response.result;
    }
    (async () => {
        await call('get_editor_status');
        await require('../cocos-extension/test/live-acceptance.cjs').exercise(call, {
            main: '9c52a956-a3ee-5c66-9219-550e95968a22', other: '4fa0c820-429c-5f5a-b680-4466e1d93c7f',
        });
        await exerciseDomains(call, seen);
        process.stdout.write(JSON.stringify({successful_tools: [...seen].sort()}) + '\n');
    })().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => process.stdin.destroy());
}
