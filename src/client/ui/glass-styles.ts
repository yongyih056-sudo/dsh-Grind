/**
 * 液态玻璃，和有壁纸时的实底。只有用得上时才放进页面，见 `glass.tsx`。
 *
 * 大块的面（顶栏、白板、对话、主页的每一段）是一片玻璃：把后面的画磨糊、压平反差，再盖一层半透明的底，边上一圈亮光。
 * 里面的卡片只是更亮的一层，不再磨第二遍，省显卡。浮在板书上的（播放条、菜单）自己再磨一次，磨的是下面的板书。
 * `--dt2-raised`、`--dt2-board` 一直是实的：图上要拿它们把字后面的线擦掉。
 */
/** 每一页自己定过这些变量，这里要比它写得更具体才盖得过。 */
const page = (back: string, dark = ''): string => `${dark}[data-dt2-root][data-dt2-back="${back}"], ${dark}[data-dt2-back="${back}"] .dt2-wb-root`
const DARK = 'body[data-ds-dark-theme] '
const inGlass = (selectors: string): string => `[data-dt2-back="glass"] :is(${selectors})`

/** 一片玻璃。 */
export const SHEETS = '.dt2-bar, .dt2-board-col, .dt2-chat-col, .dt2-today, .dt2-resume, .dt2-recall, .dt2-home-new, .dt2-shelf, .dt2-remove, .dt2-home-sample, .dt2-home-credit, .dt2-about-open, .dt2-home-failed'
/** 玻璃上的卡片。 */
const CARDS = inGlass('.dt2-today-log, .dt2-composer, .dt2-sample, .dt2-binder, .dt2-web-panel, .dt2-week, .dt2-grill-card, .dt2-quiz-card, .dt2-quiz, .dt2-card, .dt2-map-frame, .dt2-ol-frame, .dt2-unit, .dt2-route-ways, .dt2-again, .dt2-route-note, .dt2-route-foot > .dt2-answer-row, .dt2-more > .dt2-answer-row, .dt2-told > div, .dt2-biblio, .dt2-spread, .dt2-edit-row, .dt2-cq-result li, .dt2-notes-sheet, .dt2-wb-ask, .dt2-wb-retell, .dt2-wb-pauses, .dt2-wb-term, .dt2-wb-versus, .dt2-wb-sheetcard')
/** 浮在别的东西上面的。 */
const FLOATS = inGlass('.dt2-wb-pop, .dt2-wb-notice, .dt2-wb-follow, .dt2-wb-badge, .dt2-menu, .dt2-removed, .dt2-notes-tools, .dt2-route-foot-draft, .dt2-ol-bar, .dt2-ol-panel, .dt2-map-panel, .dt2-about') + ', [data-dt2-back="glass"] .dt2-wb-dock::before'

export const GLASS_STYLES = `
${page('solid')} { --dt2-bg: #ffffff; --dt2-raised: #ffffff; --dsw-alias-bg-base: #ffffff; }
${page('solid', DARK)} { --dt2-bg: #151517; --dt2-raised: #2c2c2e; --dsw-alias-bg-base: #151517; }

${page('glass')} {
  --dt2-bg: #ffffff; --dt2-raised: #ffffff;
  --dt2-sheet: rgba(255, 255, 255, 0.73); --dt2-page: rgba(255, 255, 255, 0.82); --dt2-pane: rgba(255, 255, 255, 0.56); --dt2-well: rgba(255, 255, 255, 0.6); --dt2-float: rgba(255, 255, 255, 0.74);
  --dt2-shine: rgba(255, 255, 255, 0.95); --dt2-rim: rgba(255, 255, 255, 0.55); --dt2-shade: rgba(28, 44, 96, 0.3);
  --dt2-melt: blur(9px) saturate(170%) contrast(0.7) brightness(1.14);
  --dt2-text: #0b0e16; --dt2-muted: #3d4452; --dt2-faint: #474e5c;
  --dt2-hover: rgba(24, 34, 66, 0.065); --dt2-press: rgba(24, 34, 66, 0.12);
  --dt2-line: rgba(32, 50, 100, 0.16); --dt2-line-soft: rgba(32, 50, 100, 0.08);
  --dt2-tint: rgba(65, 118, 230, 0.13); --dt2-tint-2: rgba(65, 118, 230, 0.19); --dt2-dot: rgba(40, 60, 110, 0.16);
  --dt2-accent-ink: #1f479f;
}
${page('glass', DARK)} {
  --dt2-bg: #16171b; --dt2-raised: #2c2c2e;
  --dt2-sheet: rgba(20, 22, 30, 0.66); --dt2-page: rgba(20, 22, 30, 0.8); --dt2-pane: rgba(255, 255, 255, 0.075); --dt2-well: rgba(255, 255, 255, 0.09); --dt2-float: rgba(38, 41, 52, 0.76);
  --dt2-shine: rgba(255, 255, 255, 0.36); --dt2-rim: rgba(255, 255, 255, 0.14); --dt2-shade: rgba(0, 0, 0, 0.6);
  --dt2-melt: blur(9px) saturate(160%) contrast(0.7) brightness(0.72);
  --dt2-text: #f5f6f8; --dt2-muted: #d3d7e0; --dt2-faint: #b9bfcc;
  --dt2-hover: rgba(255, 255, 255, 0.09); --dt2-press: rgba(255, 255, 255, 0.15);
  --dt2-line: rgba(255, 255, 255, 0.16); --dt2-line-soft: rgba(255, 255, 255, 0.09);
  --dt2-tint: rgba(122, 170, 255, 0.16); --dt2-tint-2: rgba(122, 170, 255, 0.24); --dt2-dot: rgba(190, 208, 255, 0.14);
  --dt2-accent-ink: #a3c4ff;
}

/* 没有壁纸时，玻璃后面放一片很淡的颜色，不然就只是白的 */
[data-dt2-back="glass"]:not([data-dt2-wall]) { background: radial-gradient(60% 50% at 12% 0%, #cfe0ff, transparent), radial-gradient(50% 46% at 96% 22%, #d3f1ee, transparent), radial-gradient(60% 56% at 70% 100%, #ffe3d6, transparent), #eaf0fc; }
${DARK}[data-dt2-back="glass"]:not([data-dt2-wall]) { background: radial-gradient(60% 50% at 12% 0%, #24386b, transparent), radial-gradient(50% 46% at 96% 22%, #17454a, transparent), radial-gradient(60% 56% at 70% 100%, #4a2a2a, transparent), #11131b; }
[data-dt2-back="glass"][data-dt2-wall] { background: none; }

${inGlass(SHEETS)} { background: linear-gradient(150deg, var(--dt2-rim), transparent 34%), var(--dt2-sheet); -webkit-backdrop-filter: var(--dt2-melt); backdrop-filter: var(--dt2-melt) var(--dt2-lens,); box-shadow: inset 0 1px 0 var(--dt2-shine), inset 0 0 0 0.5px var(--dt2-rim), inset 0 -1px 1px var(--dt2-rim), 0 18px 44px -20px var(--dt2-shade); }
${CARDS} { background: var(--dt2-pane); box-shadow: inset 0 0 0 0.5px var(--dt2-rim), 0 1px 2px var(--dt2-line-soft); }
${FLOATS} { background: linear-gradient(150deg, var(--dt2-rim), transparent 40%), var(--dt2-float); -webkit-backdrop-filter: blur(18px) saturate(170%); backdrop-filter: blur(18px) saturate(170%); box-shadow: inset 0 1px 0 var(--dt2-shine), inset 0 0 0 0.5px var(--dt2-rim), 0 0 0 0.5px var(--dt2-line), 0 20px 48px -18px var(--dt2-shade); }

/* 播放条里会弹出面板。玻璃套在玻璃里，里面那层看不到外面，磨不掉板书；所以播放条把玻璃铺在自己身后 */
[data-dt2-back="glass"] .dt2-wb-dock { background: none; box-shadow: none; } [data-dt2-back="glass"] .dt2-wb-dock::before { content: ''; position: absolute; z-index: -1; inset: 0; border-radius: inherit; }

/* 要点、要填的那几格：灰底叠在画上显脏，换成亮的，描一圈细边 */
[data-dt2-back="glass"] :where(.dt2-choice, .dt2-kind, .dt2-answer-row, .dt2-input) { --dt2-hover: var(--dt2-well); box-shadow: inset 0 0 0 1px var(--dt2-line); }

/* 他说的话：蓝底叠在暖色的画上会发灰，换成白的 */
[data-dt2-back="glass"] .dt2-bubble { background: var(--dt2-pane); } [data-dt2-back="glass"] .dt2-bubble::after { border-left-color: var(--dt2-pane); }

/* 主页：一段一片 */
[data-dt2-back="glass"] .dt2-home-body { gap: 20px; }
[data-dt2-back="glass"] .dt2-today { padding: 30px 26px 26px; border-radius: 34px; }
[data-dt2-back="glass"] :is(.dt2-resume, .dt2-recall) { margin-top: 0; border-radius: 24px; }
[data-dt2-back="glass"] :is(.dt2-home-new, .dt2-shelf, .dt2-remove) { padding: 24px 26px 26px; border-radius: 34px; }
[data-dt2-back="glass"] .dt2-home-sample { align-self: center; border-radius: 99px; }
[data-dt2-back="glass"] .dt2-home-credit { align-self: center; padding: 4px 14px; border-radius: 99px; }
[data-dt2-back="glass"] .dt2-about-open { margin-bottom: 0; padding: 5px; border-radius: 99px; } [data-dt2-back="glass"] .dt2-about-open > .dt2-btn { border-radius: 99px; }
[data-dt2-back="glass"] .dt2-shelf:has(.dt2-menu, .dt2-remove-ask) { position: relative; z-index: 2; }

/* 课程页：顶栏、白板、对话是三片，中间露一条缝 */
[data-dt2-back="glass"] .dt2-bar { position: relative; z-index: 3; border-bottom: 0; }
[data-dt2-back="glass"] .dt2-cols { gap: 10px; padding: 10px; }
[data-dt2-back="glass"] :is(.dt2-board-col, .dt2-chat-col) { border: 0; border-radius: 24px; }
/* 要盯着看很久的，底再实一点 */
[data-dt2-back="glass"] :is(.dt2-board-col, .dt2-chat-col) { background-color: var(--dt2-page); }
[data-dt2-back="glass"] .dt2-chat-col { --dsw-alias-label-secondary: var(--dt2-muted); --dsw-alias-label-tertiary: var(--dt2-faint); }
[data-dt2-back="glass"] .dt2-course { background-color: transparent; }

@media (prefers-reduced-transparency: reduce) { ${page('glass')} { --dt2-sheet: rgba(255, 255, 255, 0.95); --dt2-float: #ffffff; } ${page('glass', DARK)} { --dt2-sheet: rgba(20, 22, 30, 0.96); --dt2-float: #262934; } }
`
