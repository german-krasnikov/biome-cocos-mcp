// Generated from dsl/access.logic
// source-sha256=9c20f87f51374d1118528cfad7937053fbf6285473118822972ba9bafdbf6eb1
// Edit the source, then run biome generate.

export interface AllowToolInput { readonly accessEffect: "RO" | "RW" | "RW_IDEM" | "DEL"; readonly accessLegacyDelete: boolean; readonly accessOverride: "inherit" | "allow" | "deny"; readonly accessPreset: "all" | "read_only" | "no_visuals"; readonly accessRecovery: boolean; readonly accessSecurity: "all" | "read_only" | "protect_delete"; readonly accessVisual: boolean; }
export type AllowToolValue = boolean;
export function allowTool(input: { accessEffect(): "RO" | "RW" | "RW_IDEM" | "DEL"; accessLegacyDelete(): boolean; accessOverride(): "inherit" | "allow" | "deny"; accessPreset(): "all" | "read_only" | "no_visuals"; accessRecovery(): boolean; accessSecurity(): "all" | "read_only" | "protect_delete"; accessVisual(): boolean; }): AllowToolValue;
export interface Policy { allowTool(input: AllowToolInput): AllowToolValue; }
export declare const policy: Policy;
