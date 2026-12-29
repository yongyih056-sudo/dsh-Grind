/** 学科 → 分支 → 课题。统计和逻辑归数学，AI 归计算机；旧学科仍能回放和选用。 */
export declare const branches: {
    computing: {
        structures: string;
        theory: string;
        appliedAI: string;
        cpu: string;
        os: string;
        digital: string;
        graph: string;
        programming: string;
        algorithms: string;
        compiler: string;
        database: string;
        memory: string;
        distributed: string;
        security: string;
        networks: string;
        learning: string;
        graphics: string;
        quality: string;
        intersections: string;
        interaction: string;
    };
    engineering: {
        structures: string;
        signals: string;
        electrical: string;
        cad: string;
        power: string;
        embedded: string;
        transport: string;
    };
    mathematics: {
        algebra: string;
        analysis: string;
        flows: string;
        differential: string;
        calculus: string;
        geometry: string;
        fourier: string;
        linear: string;
        probability: string;
        discrete: string;
        numerics: string;
        applications: string;
        numbers: string;
        topology: string;
        algebraicGeometry: string;
        logic: string;
        categories: string;
    };
    physics: {
        interdisciplinary: string;
        qft: string;
        crystals: string;
        astrophysics: string;
        nuclear: string;
        atomic: string;
        statmech: string;
        relativity: string;
        photonics: string;
        continuum: string;
        mechanics: string;
        analytical: string;
        dynamics: string;
        fluids: string;
        thermal: string;
        waves: string;
        quantum: string;
        optics: string;
        spacetime: string;
        electric: string;
        fields: string;
    };
    chemistry: {
        chemistry: string;
    };
    biology: {
        biology: string;
    };
    economics: {
        economics: string;
    };
    earth: {
        earth: string;
    };
    history: {
        history: string;
    };
    language: {
        language: string;
    };
    music: {
        music: string;
    };
};
type Entry = readonly [string, RegExp];
export declare function route(entries: readonly Entry[]): (text: string) => Entry[];
export {};
//# sourceMappingURL=topic-groups.d.ts.map