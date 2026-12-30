export interface Vault {
    readonly id: string;
    readonly name: string;
    readonly path: string; /** 最近在 Obsidian 里打开着的。 */
    readonly open: boolean;
}
/** Obsidian 放库列表的文件，三个系统放的地方不一样。 */
export declare function obsidianConfigPath(env?: NodeJS.ProcessEnv, os?: NodeJS.Platform, home?: string): string;
/** 读得到的库，最近打开的排前面。文件没有、坏了、格式不认，都当没有。 */
export declare function listVaults(file?: string): Promise<Vault[]>;
//# sourceMappingURL=vaults.d.ts.map