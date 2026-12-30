/**
 * 复习考试的样式：出题卡、知识地图、学习路线，以及对话里的几种小卡片。
 *
 * - 颜色、按钮、选项、封面和导师小球在 `ui/styles.ts`，外框在 `layout/styles.ts`，这里只管排版。
 * - 六种状态各有一支笔（`--s`），地图、标签和证据里同一种状态永远同一个颜色，再配不同形状的图标。
 * - 地图节点的字号和内边距取自 `NODE_METRICS`，和布局算法估算行数用的是同一组数字。
 */
import { NODE_METRICS } from './board/layout.js'
import { CHAT_STYLES } from './layout/chat-styles.js'
import { LAYOUT_STYLES } from './layout/styles.js'
import { UI_STYLES } from './ui/styles.js'

const MONO = 'var(--ds-font-family-code, ui-monospace, "SF Mono", Menlo, Consolas), monospace'
const NUMERAL = 'Montserrat, var(--dsw-font-family, system-ui)'

export const STYLES = UI_STYLES + LAYOUT_STYLES + CHAT_STYLES + `
.dt2-board { display: flex; flex-direction: column; min-height: 100%; box-sizing: border-box; container: dt2-review / inline-size; background-image: radial-gradient(var(--dt2-dot) 1.2px, transparent 1.4px); background-size: 24px 24px; }
.dt2-page { flex: 1; display: flex; flex-direction: column; gap: 36px; width: 100%; max-width: 824px; margin: 0 auto; padding: 24px 32px 72px; }
.dt2-page > .dt2-hero { padding: 0 0 48px; }
.dt2-title { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.4; letter-spacing: -0.005em; overflow-wrap: anywhere; }
.dt2-line { display: block; margin: 0; }
.dt2-key { margin-right: 6px; color: var(--dt2-muted); }
.dt2-mono, .dt2-ol-min, .dt2-ol-no { font-variant-numeric: tabular-nums; }
.dt2-quote, .dt2-rich-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.dt2-quote { margin: 0; }
.dt2-rich-text code, .dt2-code-block { font-family: ${MONO}; font-size: 0.9em; }
.dt2-rich-text code { padding: 2px 5px; border-radius: 6px; background: var(--dt2-tint-2); }
.dt2-code-block { margin: 10px 0; padding: 14px 16px; border-radius: 14px; background: var(--dt2-hover); line-height: 1.7; white-space: pre; overflow-x: auto; }
.dt2-code-block code { font: inherit; }
.dt2-pulse { animation: dt2-breathe 1.6s ease-in-out infinite alternate; }
@keyframes dt2-breathe { from { opacity: 0.55; } to { opacity: 1; } }

/* 六种状态 */
.dt2-status-shown { --s: var(--dt2-green-ink); --st: var(--dt2-green-tint); }
.dt2-status-partial { --s: var(--dt2-amber-ink); --st: var(--dt2-amber-tint); }
.dt2-status-gap { --s: var(--dt2-coral-ink); --st: var(--dt2-coral-tint); }
.dt2-status-misconception { --s: var(--dt2-plum); --st: var(--dt2-plum-tint); }
.dt2-status-claimed { --s: var(--dt2-accent); --st: var(--dt2-tint-2); }
.dt2-status-unprobed { --s: var(--dt2-muted); --st: var(--dt2-hover); }
.dt2-badge { flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 1px 9px; border-radius: 8px; background: var(--st, var(--dt2-hover)); color: var(--s, var(--dt2-muted)); font-size: 12px; font-weight: 600; line-height: 1.7; white-space: nowrap; }
.dt2-glyph { flex: none; width: ${NODE_METRICS.glyph}px; height: ${NODE_METRICS.glyph}px; color: var(--s); }
.dt2-glyph-cut { fill: none; stroke: var(--dt2-raised); }

/* 走到哪一步了：答题、定路线、开始学 */
.dt2-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 34px; }
.dt2-steps { display: flex; align-items: center; gap: 10px; margin: 0; padding: 0; color: var(--dt2-muted); font-size: 13px; list-style: none; }
.dt2-step { display: flex; align-items: center; gap: 7px; white-space: nowrap; }
.dt2-step:not(:first-child)::before { content: ''; width: 28px; height: 2px; margin-right: 3px; border-radius: 2px; background: var(--dt2-press); }
.dt2-step[data-state="done"]::before, .dt2-step[data-state="now"]::before { background: var(--dt2-accent); }
.dt2-step-no { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; corner-shape: round; background: var(--dt2-press); color: var(--dt2-muted); font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
.dt2-step[data-state="done"] .dt2-step-no { background: var(--dt2-tint-2); color: var(--dt2-accent-ink); }
.dt2-step[data-state="now"] { color: var(--dt2-text); font-weight: 600; }
.dt2-step[data-state="now"] .dt2-step-no { background: var(--dt2-fill); color: var(--dt2-on-fill); }

/* 出题卡：这一屏的主角 */
.dt2-quiz { display: flex; flex-direction: column; gap: 18px; padding: 26px 28px 24px; border-radius: 28px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-3); animation: dt2-deal 460ms var(--dt2-spring) both; }
@keyframes dt2-deal { from { opacity: 0; transform: translateY(18px) scale(0.985); } to { opacity: 1; transform: none; } }
.dt2-quiz-head { display: flex; align-items: center; gap: 12px; }
.dt2-quiz-no { font-size: 15px; font-weight: 600; }
.dt2-quiz-head .dt2-badge { margin-left: auto; }
.dt2-quiz-q { font-size: 22px; font-weight: 600; line-height: 1.55; letter-spacing: -0.005em; text-wrap: pretty; }
.dt2-quiz-q .dt2-code-block { font-size: 15px; font-weight: 400; }
.dt2-options { display: flex; flex-direction: column; gap: 10px; }
.dt2-quiz .dt2-answer-row { padding: 8px; border-radius: 20px; }
.dt2-quiz .dt2-answer-text { min-height: 84px; font-size: 16px; line-height: 1.6; }
.dt2-quiz-skip { align-self: flex-start; margin: -6px 0 -8px -10px; }
.dt2-quiz-wait { gap: 14px; background: linear-gradient(160deg, var(--dt2-tint), var(--dt2-tint-2)); box-shadow: none; }
.dt2-quiz-wait .dt2-quiz-q { font-size: 15px; font-weight: 400; color: var(--dt2-muted); }
.dt2-quiz-say { margin: 0; font-size: 18px; font-weight: 600; line-height: 1.5; }
.dt2-quiz-mine { align-self: flex-end; max-width: 86%; padding: 12px 18px; border-radius: 20px 20px 6px 20px; background: var(--dt2-raised); font-size: 15px; }
.dt2-quiz-wait > .dt2-btn { align-self: flex-start; }
.dt2-quiz-under { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; margin-top: 12px; padding: 0 6px 0 10px; color: var(--dt2-muted); font-size: 13px; }
.dt2-quiz-under .dt2-btn { margin-left: auto; }
.dt2-dots { display: flex; gap: 5px; }
.dt2-dots > i { width: 7px; height: 7px; border-radius: 50%; corner-shape: round; background: var(--dt2-press); }
.dt2-dots > i[data-on] { background: var(--dt2-accent); }
.dt2-dots > i[data-on="now"] { box-shadow: 0 0 0 3px var(--dt2-tint-line); }
.dt2-banner { display: flex; align-items: center; gap: 10px; margin: 0; padding: 12px 16px; border-radius: 16px; background: var(--dt2-tint); font-size: 14px; }
.dt2-banner-warn { background: var(--dt2-amber-tint); }

/* 答完了：先说结果，再给路线 */
.dt2-result { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 4px 20px; align-items: center; padding: 26px 28px; border-radius: 28px; background: linear-gradient(160deg, var(--dt2-tint), var(--dt2-tint-2)); }
.dt2-result > .dt2-face { grid-row: span 2; } .dt2-result:not(:has(> .dt2-face)) { padding-left: 8px; } .dt2-result:not(:has(> .dt2-face))::before { content: ''; grid-row: span 2; }
.dt2-result > .dt2-title { font-size: 24px; }
.dt2-result > .dt2-line { grid-column: 2; color: var(--dt2-muted); }
.dt2-result > .dt2-btn { grid-column: 3; grid-row: 1 / span 2; }
.dt2-result-counts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; margin: 16px 0 0; }
.dt2-result-counts > span { display: inline-flex; align-items: center; gap: 7px; padding: 6px 14px 6px 11px; border-radius: 99px; background: var(--dt2-raised); font-weight: 600; font-variant-numeric: tabular-nums; }
.dt2-groups { display: flex; flex-direction: column; gap: 18px; }
.dt2-group { display: flex; flex-direction: column; gap: 8px; }
.dt2-group-title { display: flex; align-items: center; gap: 7px; margin: 0; color: var(--s); font-size: 14px; font-weight: 600; }
.dt2-group-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); align-items: start; gap: 10px; }
.dt2-concept[open] { grid-column: 1 / -1; }
.dt2-card { border-radius: 18px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); transition: box-shadow 200ms; }
.dt2-card:hover, .dt2-card[open] { box-shadow: var(--dt2-lift-2); }
.dt2-card-head { display: flex; align-items: center; gap: 10px; }
.dt2-card-head > :first-child:not(svg, .dt2-face), .dt2-face + strong, .dt2-concept-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.dt2-concept-summary { display: flex; flex-direction: column; gap: 2px; padding: 14px 44px 14px 18px; position: relative; border-radius: inherit; cursor: pointer; list-style: none; }
.dt2-concept-summary::-webkit-details-marker { display: none; }
.dt2-concept-summary::after { content: ''; position: absolute; right: 20px; top: 21px; width: 7px; height: 7px; border: solid var(--dt2-faint); border-width: 0 1.8px 1.8px 0; rotate: 45deg; transition: rotate 220ms var(--dt2-out); }
.dt2-concept[open] > .dt2-concept-summary::after { rotate: 225deg; translate: 0 4px; }
.dt2-concept-name { font-size: 15px; font-weight: 600; }
.dt2-concept-body { display: flex; flex-direction: column; gap: 12px; padding: 2px 18px 18px; }
.dt2-evidence { display: flex; flex-direction: column; gap: 8px; padding-top: 14px; border-top: 0.5px solid var(--dt2-line); }
.dt2-answer { padding: 10px 16px; border-radius: 16px 16px 16px 6px; background: var(--dt2-hover); }

/* 知识地图 */
.dt2-map { display: flex; flex-direction: column; gap: 12px; scroll-margin-top: 12px; }
.dt2-map-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.dt2-map-hint { margin: -8px 0 0; color: var(--dt2-muted); font-size: 13px; }
/* 面板要贴在可视区底部，所以外框不能用 overflow: hidden */
.dt2-map-frame { isolation: isolate; border-radius: 24px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-map-legend { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 14px 20px 0; color: var(--dt2-muted); font-size: 12px; list-style: none; }
.dt2-map-legend > li { display: inline-flex; align-items: center; gap: 6px; }
.dt2-map-canvas { padding: 20px; }
.dt2-map-graph { position: relative; margin: 0 auto; }
.dt2-map-lines { position: absolute; inset: 0; overflow: visible; pointer-events: none; }
.dt2-map-line { fill: none; stroke: var(--dt2-text); stroke-width: 1.6; stroke-linecap: round; opacity: 0.32; transition: opacity 200ms, stroke 200ms; }
.dt2-map-line[data-dt2-edge-role="on"] { stroke: var(--dt2-accent); stroke-width: 2.4; opacity: 1; }
.dt2-map-line[data-dt2-edge-role="dim"] { opacity: 0.1; }
.dt2-map-arrow > path { fill: var(--dt2-text); }
.dt2-map-arrow-on > path { fill: var(--dt2-accent); }
.dt2-map-list { display: flex; flex-direction: column; gap: 12px; }
.dt2-map-layer { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 4px; }
/* 描边画在 NODE_METRICS 的内边距里，文字能用的宽度才和布局估算的一致 */
.dt2-node { display: flex; align-items: center; gap: ${NODE_METRICS.glyphGap}px; box-sizing: border-box; margin: 0; padding: ${NODE_METRICS.paddingY}px ${NODE_METRICS.paddingX}px; border: 0; border-radius: 12px; background: color-mix(in srgb, var(--s) 10%, var(--dt2-raised)); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--s) 62%, transparent); color: var(--dt2-text); font: inherit; font-size: ${NODE_METRICS.fontSize}px; font-weight: 500; line-height: ${NODE_METRICS.lineHeight}px; text-align: left; cursor: pointer; transition: opacity 200ms, box-shadow 200ms, transform 200ms var(--dt2-out); }
.dt2-map-graph > .dt2-node { position: absolute; }
.dt2-map-layer > .dt2-node { position: relative; max-width: 100%; }
.dt2-node-label { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: ${NODE_METRICS.maxLines}; min-width: 0; overflow: hidden; overflow-wrap: anywhere; }
.dt2-node[data-dt2-node-status="unprobed"] { background: var(--dt2-raised); box-shadow: inset 0 0 0 1px var(--dt2-line), inset 0 0 0 99px var(--dt2-hover); color: var(--dt2-muted); }
@media (hover: hover) and (pointer: fine) { .dt2-node:hover { transform: translateY(-2px); box-shadow: inset 0 0 0 1.5px var(--s), 0 8px 16px -8px rgba(31, 53, 110, 0.3); } }
.dt2-node:active { transform: scale(0.97); }
.dt2-node[data-dt2-node-role="prereq"] { box-shadow: inset 0 0 0 1.5px var(--dt2-accent); }
.dt2-node[data-dt2-node-role="target"] { box-shadow: 0 0 0 2px var(--dt2-accent), 0 8px 18px -8px rgba(65, 118, 230, 0.6); }
.dt2-node[data-dt2-node-role="dim"]:not(:hover, :focus-visible) { opacity: 0.38; }
.dt2-node[data-dt2-node-asking]::after { content: ''; position: absolute; inset: -5px; border: 2px solid var(--dt2-accent); border-radius: 16px; pointer-events: none; animation: dt2-breathe 1.2s ease-in-out infinite alternate; }
/* 面板开着时会盖住画布底部：用 Tab 走到的节点要停在面板上面 */
.dt2-map-canvas:not(:last-child) .dt2-node { scroll-margin-bottom: 312px; }
.dt2-map-panel { position: sticky; bottom: 0; z-index: 1; max-height: 300px; overflow-y: auto; overscroll-behavior: contain; border-top: 0.5px solid var(--dt2-line); border-radius: 0 0 24px 24px; background: var(--dt2-raised); }
/* 看课时高度固定：内容有长有短，不固定的话上一课、下一课会跟着上下跳 */
.dt2-map-panel-lesson { height: 260px; }
.dt2-panel-head { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 14px 14px 10px 20px; background: var(--dt2-raised); }
.dt2-panel-name { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; font-size: 16px; font-weight: 600; }
.dt2-panel-body { display: flex; flex-direction: column; gap: 12px; padding: 0 20px 20px; }
.dt2-panel-title { margin: 0; font-size: 16px; font-weight: 600; }
.dt2-map .dt2-map-panel:focus-visible { outline-offset: -2px; }
.dt2-chip, .dt2-ol-tag { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; margin: 0; padding: 3px 10px; border: 0; border-radius: 9px; background: var(--dt2-hover); color: var(--dt2-text); font: inherit; font-size: 13px; line-height: 1.5; text-align: left; overflow-wrap: anywhere; }
:is(button.dt2-chip, button.dt2-ol-tag) { cursor: pointer; transition: background-color 160ms, color 160ms, transform 160ms var(--dt2-out); }
:is(button.dt2-chip, button.dt2-ol-tag):hover, button.dt2-ol-tag[aria-pressed="true"] { background: var(--dt2-tint-2); color: var(--dt2-accent-ink); }
:is(button.dt2-chip, button.dt2-ol-tag):active { transform: scale(0.97); }
.dt2-why { display: flex; flex-direction: column; gap: 10px; }
.dt2-why-title { margin: 0; color: var(--dt2-accent-ink); font-size: 13px; font-weight: 600; }
.dt2-facts { display: flex; flex-direction: column; gap: 8px; margin: 0; }
.dt2-fact { display: grid; grid-template-columns: 104px minmax(0, 1fr); gap: 2px 12px; }
.dt2-fact > dt, .dt2-fact-note { color: var(--dt2-muted); }
.dt2-fact > dd { margin: 0; }
.dt2-fact-items { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0; list-style: none; }

/* 学习路线：一条从上往下走的路，每个模块换一支笔 */
.dt2-outline { display: flex; flex-direction: column; gap: 14px; }
.dt2-ol-head { display: flex; align-items: center; gap: 18px; }
.dt2-ol-head .dt2-art { flex: none; width: 104px; height: 68px; border-radius: 16px; }
.dt2-ol-head .dt2-title { font-size: 24px; }
.dt2-ol-meta { margin: 2px 0 0; color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.dt2-ol-notice, .dt2-ol-viewing, .dt2-ol-warnings { margin: 0; padding: 12px 18px; border-radius: 16px; background: var(--dt2-tint); font-size: 14px; }
.dt2-ol-viewing { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.dt2-ol-warnings { background: var(--dt2-amber-tint); }
.dt2-ol-warnings ul { margin: 4px 0 0; padding-left: 20px; }
.dt2-ol-frame { border-radius: 28px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); }
.dt2-ol-scroll { overflow-x: auto; padding: 14px 16px 18px; container: dt2-ol / inline-size; }
.dt2-ol-table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: 14px; }
.dt2-ol-table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.dt2-ol-col-code { width: 64px; } .dt2-ol-col-tags { width: 30%; } .dt2-ol-col-min { width: 112px; }
.dt2-ol-table th, .dt2-ol-table td { padding: 10px 8px; font-weight: 400; text-align: left; vertical-align: top; overflow-wrap: anywhere; }
.dt2-ol-table .dt2-ol-min { padding-right: 14px; color: var(--dt2-muted); font-size: 13px; line-height: 1.7; text-align: right; white-space: nowrap; }
.dt2-ol-table .dt2-ol-code { position: relative; padding-left: 0; padding-right: 0; text-align: center; }
.dt2-ol-mod-row > * { padding-top: 26px; }
tbody:first-of-type > .dt2-ol-mod-row > * { padding-top: 10px; }
.dt2-ol-mod-code { color: var(--n); font-family: ${NUMERAL}; font-size: 24px; font-weight: 600; line-height: 1.2; }
.dt2-ol-table .dt2-ol-mod-title { font-size: 18px; font-weight: 600; line-height: 1.6; }
.dt2-ol-mod-row > .dt2-ol-min { padding-bottom: 0; line-height: 2.2; }
/* 模块号和各课之间的虚线，像一条走过去的路 */
.dt2-ol-lesson > .dt2-ol-code::before { content: ''; position: absolute; left: 50%; top: 0; bottom: 0; border-left: 2px dashed color-mix(in srgb, var(--n) 45%, transparent); translate: -1px 0; }
.dt2-ol-lesson.dt2-ol-last > .dt2-ol-code::before { bottom: auto; height: 24px; }
.dt2-ol-no { position: relative; display: inline-grid; place-items: center; min-width: 34px; height: 26px; padding: 0 7px; border-radius: 9px; background: color-mix(in srgb, var(--n) 12%, var(--dt2-raised)); box-shadow: 0 0 0 3px var(--dt2-raised), inset 0 0 0 1.5px color-mix(in srgb, var(--n) 60%, transparent); color: color-mix(in srgb, var(--n) 82%, var(--dt2-text)); font-size: 12.5px; font-weight: 600; transition: background-color 200ms, color 200ms; }
.dt2-ol-picked .dt2-ol-no { background: var(--n); color: var(--dt2-raised); }
.dt2-ol-lesson > td:not(.dt2-ol-code), .dt2-ol-lesson-goal > td, .dt2-ol-why-row > td { transition: background-color 160ms; }
.dt2-ol-lesson > .dt2-ol-title { border-radius: 14px 0 0 14px; } .dt2-ol-lesson > .dt2-ol-min { border-radius: 0 14px 14px 0; }
.dt2-ol-joined > .dt2-ol-title { border-radius: 14px 0 0 0; } .dt2-ol-joined > .dt2-ol-min { border-radius: 0 14px 0 0; }
.dt2-ol-joined > td:not(.dt2-ol-code) { padding-bottom: 0; }
.dt2-ol-table .dt2-ol-lesson-goal > td { padding-top: 2px; padding-right: 14px; }
:is(.dt2-ol-lesson-goal, .dt2-ol-why-row):not(.dt2-ol-joined) > td { border-radius: 0 0 14px 14px; }
.dt2-ol-lesson:hover > td:not(.dt2-ol-code), .dt2-ol-lesson:hover + .dt2-ol-lesson-goal > td, .dt2-ol-lesson-goal:hover > td, .dt2-ol-lesson:has(+ .dt2-ol-lesson-goal:hover) > td:not(.dt2-ol-code) { background: var(--dt2-hover); }
.dt2-ol-linked > td:not(.dt2-ol-code), .dt2-ol-linked:hover > td:not(.dt2-ol-code) { background: var(--dt2-tint); }
.dt2-ol-table .dt2-ol-why-row > td { padding: 12px 14px 16px 8px; }
.dt2-ol-why-row .dt2-btn { margin-top: 12px; }
.dt2-ol-pick { display: block; width: 100%; margin: 0; padding: 0; border: 0; border-radius: 6px; background: none; color: inherit; font: inherit; text-align: left; overflow-wrap: anywhere; cursor: pointer; }
.dt2-ol-lesson-title { display: block; font-size: 15px; font-weight: 600; line-height: 1.6; }
.dt2-ol-goal { margin: 0; color: var(--dt2-muted); font-size: 13px; }
.dt2-ol-lesson .dt2-ol-tag { margin: 0 4px 4px 0; font-size: 12px; }
.dt2-ol-mod-edit, .dt2-ol-foot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; }
.dt2-ol-foot > :first-child:not(.dt2-ol-actions) { display: flex; flex-wrap: wrap; gap: 4px; }
.dt2-ol-goal + .dt2-ol-foot { margin-top: 6px; }
.dt2-ol-mod-edit > .dt2-ol-input { flex: 1 1 260px; min-width: 0; }
.dt2-ol-actions { flex: none; display: flex; gap: 2px; margin-left: auto; }
.dt2-ol-icon { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: 10px; background: none; color: var(--dt2-muted); cursor: pointer; transition: background-color 160ms, color 160ms, transform 160ms var(--dt2-out); }
.dt2-ol-icon:hover:not(:disabled) { background: var(--dt2-press); color: var(--dt2-text); }
.dt2-ol-icon[data-dt2-op="delete"]:hover:not(:disabled) { background: var(--dt2-coral-tint); color: var(--dt2-coral); }
.dt2-ol-icon:active:not(:disabled) { transform: scale(0.94); }
.dt2-ol-icon:disabled { opacity: 0.3; cursor: default; }
.dt2-ol-input { width: 100%; min-height: 34px; padding: 5px 10px; border: 0; border-radius: 10px; background: var(--dt2-hover); color: inherit; font: inherit; font-weight: 500; }
.dt2-ol-table .dt2-ol-input:focus { background: var(--dt2-raised); outline: none; box-shadow: 0 0 0 1.5px var(--dt2-accent); }
.dt2-ol-table .dt2-ol-input-num { width: 5em; text-align: right; font-variant-numeric: tabular-nums; }
.dt2-ol-message { margin: 0; padding: 0 28px 18px; }
/* 要你拿主意的按钮跟着屏幕走，和讲课时的控制台一个样子 */
.dt2-ol-bar, .dt2-ol-panel { position: sticky; z-index: 2; bottom: 16px; margin: 0 16px; padding: 12px; border-radius: 22px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-3); translate: 0 -16px; }
.dt2-ol-bar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.dt2-ol-bar .dt2-row { gap: 4px; }
.dt2-ol-wide { flex: 1 1 100%; margin: 0; padding-left: 8px; }
.dt2-ol-bar > .dt2-input { padding-left: 14px; }
.dt2-ol-panel { display: flex; flex-direction: column; gap: 12px; padding: 18px 20px 16px; animation: dt2-deal 300ms var(--dt2-out) both; }
.dt2-ol-panel > .dt2-row { justify-content: flex-end; }
.dt2-ol-panel > .dt2-line { font-size: 16px; font-weight: 600; }
.dt2-ol-textarea { min-height: 84px; resize: vertical; }
.dt2-field { display: flex; flex-direction: column; gap: 8px; }
.dt2-label { font-size: 15px; font-weight: 600; }
.dt2-ol-history > summary { display: flex; align-items: center; gap: 10px; width: max-content; padding: 6px 12px; border-radius: 10px; color: var(--dt2-muted); font-size: 13px; cursor: pointer; list-style: none; }
.dt2-ol-history > summary::-webkit-details-marker { display: none; }
.dt2-ol-history > summary::before { content: ''; width: 6px; height: 6px; border: solid currentColor; border-width: 0 1.6px 1.6px 0; rotate: -45deg; transition: rotate 220ms var(--dt2-out); }
.dt2-ol-history[open] > summary::before { rotate: 45deg; }
.dt2-ol-history > summary:hover { color: var(--dt2-text); }
.dt2-ol-versions { display: flex; flex-direction: column; gap: 2px; margin: 8px 0 0; padding: 0; list-style: none; }
.dt2-ol-version { display: flex; flex-direction: column; gap: 2px; width: 100%; padding: 8px 14px; border: 0; border-radius: 12px; background: none; color: inherit; font: inherit; font-size: 13px; text-align: left; cursor: pointer; transition: background-color 160ms; }
.dt2-ol-version:hover:not(:disabled) { background: var(--dt2-hover); }
.dt2-ol-version[aria-current="true"] { background: var(--dt2-tint-2); }
.dt2-ol-version:disabled { cursor: default; opacity: 0.6; }
.dt2-ol-version-line { font-variant-numeric: tabular-nums; }
.dt2-ol-version-note { color: var(--dt2-muted); }

/* 开始前：一句话的主题，其余收起来 */
.dt2-start { width: min(520px, 100%); display: flex; flex-direction: column; align-items: center; gap: 14px; }
.dt2-start .dt2-input[data-dt2-input="goal"] { min-height: 50px; padding: 0 20px; border-radius: 16px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); font-size: 16px; text-align: center; }
.dt2-start .dt2-input[data-dt2-input="goal"]:focus { box-shadow: 0 0 0 1.5px var(--dt2-accent), var(--dt2-lift-2); }
.dt2-start-more { width: 100%; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; text-align: left; }
.dt2-start-more .dt2-field { gap: 6px; } .dt2-start-more .dt2-label { color: var(--dt2-muted); font-size: 13px; font-weight: 400; }
.dt2-start-more .dt2-input { background: var(--dt2-raised); box-shadow: 0 0 0 0.5px var(--dt2-line); }

/* 对话里的小卡片 */
.dt2-toolcard { display: flex; flex-direction: column; gap: 12px; margin: 6px 0; padding: 16px 18px; border-radius: 20px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-toolcard[data-dt2-toolview-mode="summary"] { padding: 10px 16px; border-radius: 14px; font-size: 13px; }
.dt2-toolcard .dt2-card-head > .dt2-row { flex: none; max-width: 60%; justify-content: flex-end; }
.dt2-toolcard [data-dt2-question] { font-size: 16px; font-weight: 600; line-height: 1.6; }
.dt2-toolcard .dt2-code-block { font-size: 13px; font-weight: 400; }
.dt2-toolcard .dt2-choice { min-height: 46px; padding: 7px 14px 7px 8px; font-size: 14px; }
.dt2-stack { display: flex; flex-direction: column; gap: 6px; }
.dt2-bp-title { margin: 0; font-size: 15px; font-weight: 600; font-variant-numeric: tabular-nums; }
.dt2-bp-card[data-dt2-blueprint-card="saved"] { flex-flow: row wrap; align-items: center; gap: 12px 14px; }
/* 对话栏很窄时按钮自己换到下一行，字不会被挤成一列 */
.dt2-bp-card > .dt2-art { flex: none; width: 72px; height: 50px; border-radius: 12px; }
.dt2-bp-text { flex: 999 1 min(150px, 100% - 86px); min-width: 0; }
.dt2-bp-card > .dt2-btn { flex: 1 0 auto; justify-content: center; }

@container dt2-review (max-width: 560px) {
  .dt2-page { gap: 28px; padding: 16px 16px 56px; }
  .dt2-step:not([data-state="now"]) .dt2-step-name { display: none; }
  .dt2-step:not(:first-child)::before { width: 16px; }
  .dt2-quiz { padding: 20px 18px 18px; border-radius: 24px; } .dt2-quiz-q { font-size: 19px; }
  .dt2-result { padding: 20px; gap: 4px 14px; } .dt2-result > .dt2-title { font-size: 20px; }
  .dt2-result > .dt2-btn { grid-column: 1 / -1; grid-row: auto; margin-top: 14px; }
  .dt2-ol-head .dt2-art { width: 76px; height: 52px; }
  .dt2-map-canvas { padding: 14px 10px; }
}
/* 按路线自己的宽度收窄，不看窗口宽度：右侧栏可以在宽窗口里很窄 */
@container dt2-ol (max-width: 460px) {
  .dt2-ol-bar > .dt2-btn-accent { flex: 1 1 100%; }
  .dt2-ol-col-code { width: 46px; } .dt2-ol-col-tags { width: 25%; } .dt2-ol-col-min { width: 92px; }
  .dt2-ol-table .dt2-ol-min { padding-left: 0; padding-right: 8px; font-size: 12px; }
  .dt2-ol-table .dt2-ol-mod-title { font-size: 16px; }
  .dt2-ol-why-row .dt2-fact { grid-template-columns: minmax(0, 1fr); }
}
`
