// Generated from dsl/access.logic
// source-sha256=a6aed66d6e726bf1380b580ae380fecd11c9e0bdeac70ab2f482227d76d1e731
// Edit the source, then run biome generate.

export interface AllowToolInput { readonly accessEffect: "RO" | "RW" | "RW_IDEM" | "DEL"; readonly accessLegacyDelete: boolean; readonly accessOverride: "inherit" | "allow" | "deny"; readonly accessPreset: "all" | "read_only" | "no_visuals"; readonly accessRecovery: boolean; readonly accessSecurity: "all" | "read_only" | "protect_delete"; readonly accessVisual: boolean; }
export type AllowToolValue = boolean;
export function allowTool(input: { accessEffect(): "RO" | "RW" | "RW_IDEM" | "DEL"; accessLegacyDelete(): boolean; accessOverride(): "inherit" | "allow" | "deny"; accessPreset(): "all" | "read_only" | "no_visuals"; accessRecovery(): boolean; accessSecurity(): "all" | "read_only" | "protect_delete"; accessVisual(): boolean; }): AllowToolValue;
export interface Policy { allowTool(input: AllowToolInput): AllowToolValue; }
export declare const policy: Policy;
