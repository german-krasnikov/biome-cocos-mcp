const assert = require('node:assert/strict');
const { test } = require('node:test');
const { policy } = require('../dist/generated/access/access');

const base = {
    accessEffect: 'RO', accessLegacyDelete: false, accessOverride: 'inherit', accessPreset: 'all',
    accessRecovery: false, accessSecurity: 'protect_delete', accessVisual: false,
};

const cases = [
    ['standard reads are enabled', {}, true],
    ['standard writes are enabled', { accessEffect: 'RW' }, true],
    ['standard new deletes require approval', { accessEffect: 'DEL' }, false],
    ['standard retains legacy node deletion', { accessEffect: 'DEL', accessLegacyDelete: true }, true],
    ['standard accepts explicit delete approval', { accessEffect: 'DEL', accessOverride: 'allow' }, true],
    ['standard respects explicit denial of node deletion', { accessEffect: 'DEL', accessLegacyDelete: true, accessOverride: 'deny' }, false],
    ['allow-all enables deletes', { accessEffect: 'DEL', accessSecurity: 'all' }, true],
    ['strict retains reads', { accessSecurity: 'read_only' }, true],
    ['strict blocks explicit write approval', { accessEffect: 'RW_IDEM', accessSecurity: 'read_only', accessOverride: 'allow' }, false],
    ['recovery remains enabled during strict access and explicit denial', {
        accessEffect: 'RW_IDEM', accessRecovery: true, accessSecurity: 'read_only', accessOverride: 'deny', accessPreset: 'read_only',
    }, true],
    ['minimal enables nonvisual reads', { accessPreset: 'read_only' }, true],
    ['minimal blocks visual reads', { accessPreset: 'read_only', accessVisual: true }, false],
    ['minimal blocks writes', { accessPreset: 'read_only', accessEffect: 'RW' }, false],
    ['no-visuals blocks visual reads', { accessPreset: 'no_visuals', accessVisual: true }, false],
    ['no-visuals retains nonvisual writes', { accessPreset: 'no_visuals', accessEffect: 'RW' }, true],
    ['override takes precedence over preset', { accessPreset: 'no_visuals', accessVisual: true, accessOverride: 'allow' }, true],
    ['override can deny reads', { accessOverride: 'deny' }, false],
];

test('the compiled Creator access policy preserves security and preset precedence', () => {
    for (const [label, changes, expected] of cases) {
        assert.equal(policy.allowTool({ ...base, ...changes }), expected, label);
    }
});
