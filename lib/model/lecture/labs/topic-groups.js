/** 学科 → 分支 → 课题。统计和逻辑归数学，AI 归计算机；旧学科仍能回放和选用。 */
export const branches = {
    computing: {
        structures: 'linked bst heap probing lifo growing disjoint rotations',
        theory: 'subsets nesting tape diagonal reduction randspace challenge',
        appliedAI: 'nms windowed recommender wordpairs adapt',
        cpu: 'fetchcycle pipeline cache reorder mesi speedup',
        os: 'scheduling interleave deadlock realtime inode container',
        digital: 'complement floating ripple latchclock',
        graph: 'dijkstra spanning astar minimax',
        programming: 'growthrate binding closure higher dispatch capture variance',
        algorithms: 'bubble recursion traversal bisect partition stairs greedy queens kmp amortized',
        compiler: 'parsing optimize garbage',
        database: 'rowjoin bplus snapshot normalform joincost writelog',
        memory: 'addressmap eviction',
        distributed: 'causalclock capnet raft bft hashring redelivery shuffle',
        security: 'blockmode keymath digest guardcells trustboundary',
        networks: 'roundtrip dnscache parity iproute tcpwindow congestion handshake httpcache',
        learning: 'descent temperature attention convolution backprop fitting kmeans decision tokenizer axesfit unroll diffusion retrieval kvreuse qgrid bandit',
        graphics: 'perspective raster lightpath',
        quality: 'testcut gitgraph modules reachability canary',
        intersections: 'robotarm alignment grover',
        interaction: 'fitts encoding',
    },
    engineering: {
        structures: 'simplebeam',
        signals: 'aliaspair tonefilter',
        electrical: 'threephase neutralwire rotatingfield',
        cad: 'sketchlock holeoffset boredepth',
        power: 'gridbalance powerangle inertiaresponse',
        embedded: 'gpio pwm irq',
        transport: 'flightcap',
    },
    mathematics: {
        algebra: 'dihedral cosets residues quintic characters spinors',
        analysis: 'uniform measure conformal contour hilbert spectrumshift',
        flows: 'heatkernel membrane phaseplane logistic fractal',
        differential: 'slopes damping gradient multiplier orderarea circulation',
        calculus: 'secant riemann taylor epsilon series movinglimit',
        geometry: 'transform inscribed sine complex conic cubeplane geodesic transport voronoi',
        fourier: 'gibbs pulsewidth haar',
        linear: 'elimination eigen oriented coordinates residual singular',
        probability: 'coin coverage bayes sampling simpson leverage testtail causal expectation steady renewal martingale',
        discrete: 'inclusion eulerwalk modulo sequence party maxflow',
        numerics: 'newtonroot runge timestep linearopt stationary finiteelement branchbound',
        applications: 'huffman bestreply pidcontrol groupmeans priorupdate',
        numbers: 'remainders primecount zetawaves idealclasses elliptic',
        topology: 'metricplane surfaces knot persistence',
        algebraicGeometry: 'bezout infinitesimal',
        logic: 'connectives premises inference mapping domino quantifiers godel cantor ordinal',
        categories: 'naturality universal',
    },
    physics: {
        interdisciplinary: 'plasma channelvoltage seismic longrun uncertainty',
        qft: 'fieldmode vertex running reaction higgs chamber neutrino',
        crystals: 'bragg phonon bandflow junction domains meissner condensation edgestates softmatter',
        astrophysics: 'hrtrack rotationdata expanding compactstar lastscatter strain lagrange',
        nuclear: 'daughter bindingcurve',
        atomic: 'oscillator hydrogen variation bloch bellpair zeeman',
        statmech: 'partitionz occupation ising',
        relativity: 'twins freefall blackhole',
        photonics: 'maxwellgap dielectric aberration inversionlight hologram doubling',
        continuum: 'gyro beam poiseuille groupwave radiation',
        mechanics: 'force lever pulley incline motion projectile pendulum circular collision orbit spring',
        analytical: 'actionpath phasespace noether doublebob normalmodes',
        dynamics: 'rollrace spinwork energytrack forceddrive equalarea turntable',
        fluids: 'buoyancy pressure bernoulli capillary',
        thermal: 'phase gas heat kineticbox carnot entropy contactheat planck',
        waves: 'wave sound interference lens standing doppler',
        quantum: 'boxwell tunneling packet spinpath',
        optics: 'twoslit grating malus',
        spacetime: 'lightclock simultaneity',
        electric: 'rcflow rlcprobe currentprobe gaussball',
        fields: 'induction magnetic field photoelectric',
    },
    chemistry: { chemistry: 'balancing vsepr equilibrium titration firstorder' },
    biology: { biology: 'mendel population osmosis selection division' },
    economics: { economics: 'frontier market ceiling elasticity purchasing repay' },
    earth: { earth: 'seasons moonPhase contours longitude eclipse' },
    history: { history: 'voyage surrender dustBowl' },
    language: { language: 'attachment pastContinuous unlockable' },
    music: { music: 'temperament beats polyrhythm' },
};
// 只拼构建时写在代码里的正则。用同一套词做粗筛，短标题无须再含「计算机」或「物理」。
// 允许一句话跨科。真正的消歧、先后与排除仍按每个题目的原规则判断。
const any = (patterns) => new RegExp(patterns.map(p => `(?:${p.source})`).join('|'), 'i');
export function route(entries) {
    const lookup = new Map(entries);
    const groups = Object.values(branches).map(subject => {
        const sections = Object.values(subject).map((row) => {
            const items = row.split(' ').flatMap((key) => {
                const cue = lookup.get(key);
                return cue ? [[key, cue]] : [];
            });
            return { items, hit: any(items.map(([, cue]) => cue)) };
        });
        return { sections, hit: any(sections.map(s => s.hit)) };
    });
    return text => groups.flatMap(subject => subject.hit.test(text)
        ? subject.sections.flatMap(s => s.hit.test(text) ? s.items : []) : []);
}
//# sourceMappingURL=topic-groups.js.map