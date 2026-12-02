// Generated from dsl/access.logic
// source-sha256=9c20f87f51374d1118528cfad7937053fbf6285473118822972ba9bafdbf6eb1
// Edit the source, then run biome generate.

function validateQueryValue(contract, value) {
  const type = contract.resultType;
  const valid = type === 'bool' ? typeof value === 'boolean'
    : type === 'number' ? typeof value === 'number' && Number.isFinite(value)
    : type === 'string' ? typeof value === 'string'
    : typeof value === 'string' && (contract.enumValues?.indexOf(value) ?? -1) >= 0;
  const bad = expected => Object.assign(new Error(`Fact ${contract.id}: expected ${expected}, received ${String(value)}`), { code: 'LOGIC_INPUT_CONTRACT', factId: contract.id, expected, actual: value });
  if (!valid) throw bad(type === 'number' ? 'finite number' : type);
  if (type === 'number' && contract.domain) {
    const { min, max, integer } = contract.domain;
    if ((min !== undefined && value < min) || (max !== undefined && value > max) || (integer && !Number.isSafeInteger(value))) throw bad(JSON.stringify(contract.domain));
  }
  return value;
}

function decision_allowTool(host) {
  // rule: recovery (priority 10)
  if (host.accessRecovery() === true) return true;
  // rule: strictWrites (priority 20)
  if ((host.accessSecurity() === "read_only") && (host.accessEffect() !== "RO")) return false;
  // rule: protectedDeletion (priority 30)
  if ((host.accessSecurity() === "protect_delete") && (host.accessEffect() === "DEL") && (!(host.accessLegacyDelete() === true)) && (host.accessOverride() === "inherit")) return false;
  // rule: overrideAllow (priority 40)
  if (host.accessOverride() === "allow") return true;
  // rule: overrideDeny (priority 50)
  if (host.accessOverride() === "deny") return false;
  // rule: minimalWrites (priority 60)
  if ((host.accessPreset() === "read_only") && (host.accessEffect() !== "RO")) return false;
  // rule: presetVisuals (priority 70)
  if ((host.accessPreset() !== "all") && (host.accessVisual() === true)) return false;
  return true;
}

const __facts = Object.fromEntries([["access.recovery","bool","accessRecovery"],["access.security","enum","accessSecurity",["all","read_only","protect_delete"]],["access.effect","enum","accessEffect",["RO","RW","RW_IDEM","DEL"]],["access.legacyDelete","bool","accessLegacyDelete"],["access.override","enum","accessOverride",["inherit","allow","deny"]],["access.preset","enum","accessPreset",["all","read_only","no_visuals"]],["access.visual","bool","accessVisual"]].map(([id, resultType, member, enumValues, domain]) => [id, { id, resultType, enumValues: enumValues ?? undefined, domain: domain ?? undefined, member }]));
function __capture(input, ids) {
  const host = Object.create(null);
  for (const id of ids) {
    const fact = __facts[id];
    if (typeof input?.[fact.member] !== 'function') throw Object.assign(new Error('Missing getter: ' + id), { code: 'LOGIC_INPUT_CONTRACT', factId: id });
    const value = validateQueryValue(fact, input[fact.member]());
    host[fact.member] = () => value;
  }
  return host;
}
export function allowTool(input) {
  const host = __capture(input, ["access.effect","access.legacyDelete","access.override","access.preset","access.recovery","access.security","access.visual"]);
  return decision_allowTool(host);
}
const __values = values => Object.fromEntries(Object.entries(values ?? {}).map(([key, value]) => [key, () => value]));
export const policy = Object.freeze({ allowTool: input => allowTool(__values(input)) });
