/** 课程的样式：摸底、路线、小测。颜色、按钮、选项和封面在 `../ui/styles.ts`，这里只管排版。 */


export const COURSE_STYLES = `
.dt2-course { height: 100%; min-height: 0; display: flex; flex-direction: column; overflow: auto; background-color: var(--dt2-board); container: dt2-course / inline-size; scrollbar-width: thin; }
.dt2-course:not(:has(> .dt2-wb-root)) { background-image: radial-gradient(var(--dt2-dot) 1.2px, transparent 1.4px); background-size: 24px 24px; background-attachment: local; }
.dt2-course *, .dt2-course *::before, .dt2-course *::after { box-sizing: border-box; }
:where(.dt2-course) p { margin: 0; }
.dt2-course .dt2-rich-text { white-space: pre-wrap; overflow-wrap: anywhere; }
.dt2-course .dt2-rich-text code { padding: 1px 5px; border-radius: 6px; background: var(--dt2-tint-2); font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 0.9em; }
.dt2-course .dt2-code-block { margin: 10px 0 0; padding: 12px 14px; border-radius: 12px; background: var(--dt2-hover); font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 13px; font-weight: 400; line-height: 1.7; white-space: pre; overflow-x: auto; }

.dt2-grill.dt2-find { max-width: 1100px; overflow-wrap: anywhere; }
.dt2-find .dt2-grill-main, .dt2-find .dt2-grill-say > div { min-width: 0; }
.dt2-grill.dt2-find > .dt2-tutor { position: sticky; top: max(20px, calc(50vh - 240px)); align-self: start; }
.dt2-find h2:focus { outline: none; }
.dt2-book-desk { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; font-size: 14px; line-height: 1.55; }
.dt2-book-desk > .dt2-biblio-actions { justify-content: space-between; }
.dt2-biblios { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: 12px; align-items: start; }
.dt2-biblios:has(> :nth-child(3)) > :first-child { grid-column: 1 / -1; }
.dt2-book-topics, .dt2-book-search { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.dt2-book-topics select { max-width: 100%; padding: 8px; color: inherit; background: var(--dt2-raised); border: 1px solid var(--dt2-muted); border-radius: 10px; font: inherit; }
.dt2-book-search bdi { display: block; color: var(--dt2-accent-ink); }
.dt2-biblio { display: grid; min-width: 0; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 18px; border-radius: 22px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); }
.dt2-biblio[data-first] { box-shadow: inset 0 0 0 2px var(--dt2-fill), var(--dt2-lift-2); }
.dt2-biblio h3 { font-size: 18px; line-height: 1.35; margin: 0; }
.dt2-biblio-needs, .dt2-biblio-meta, .dt2-biblio summary, .dt2-biblio dl { font-size: 13px; color: var(--dt2-muted); }
.dt2-biblio strong { margin-right: 8px; padding: 3px 8px; border-radius: 10px; background: var(--dt2-tint-2); color: var(--dt2-accent-ink); }
.dt2-biblio summary { cursor: pointer; padding-block: 4px; }
.dt2-biblio dl { margin: 6px 0 0; }
.dt2-biblio dl > div { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 12px; margin: 4px 0; }
.dt2-biblio dd { margin: 0; color: var(--dt2-text); }
.dt2-biblio-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 10px; }
.dt2-biblio a:not(.dt2-btn), .dt2-biblio-start { color: var(--dt2-accent-ink); font-size: 13px; }
.dt2-biblio .dt2-btn { text-decoration: none; }
.dt2-find :is(a,button,summary,select):focus-visible { outline: 2px solid var(--dt2-fill); outline-offset: 2px; }
.dt2-book-drop { container: dt2-home / inline-size; }

/* 摸底：导师站在旁边，一次问一题 */
.dt2-grill { margin: auto; width: 100%; max-width: 960px; padding: 32px; display: grid; grid-template-columns: clamp(200px, 29%, 264px) minmax(0, 1fr); align-items: center; gap: 12px 32px; }
.dt2-grill > .dt2-tutor { height: auto; width: 100%; margin: 0; } .dt2-grill:not(:has(> .dt2-tutor)) { grid-template-columns: minmax(0, 1fr); max-width: 720px; }
.dt2-grill-main { display: flex; flex-direction: column; gap: 16px; }
.dt2-grill-say { display: flex; align-items: center; gap: 12px; font-size: 15px; font-weight: 600; }
.dt2-grill-say .dt2-muted { font-weight: 400; }
.dt2-grill-card, .dt2-quiz-card { display: flex; flex-direction: column; gap: 12px; padding: 22px 24px 16px; border-radius: 26px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-3); animation: dt2-arrive 420ms var(--dt2-spring) both; }
.dt2-grill-top { display: flex; align-items: center; gap: 12px; color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.dt2-grill-dots { display: flex; gap: 4px; flex: 1 0 40px; max-width: 160px; } .dt2-grill-dots + span { flex: none; }
.dt2-grill-dots > i { flex: 1; height: 5px; border-radius: 99px; background: var(--dt2-press); }
.dt2-grill-dots > i[data-on] { background: var(--dt2-fill); }
.dt2-grill-q { margin: 2px 0 4px; font-size: 20px; font-weight: 600; line-height: 1.5; text-wrap: pretty; overflow-wrap: anywhere; }
.dt2-grill-options { display: flex; flex-direction: column; gap: 8px; }
.dt2-course .dt2-choice { min-height: 48px; padding: 8px 16px 8px 10px; font-size: 15px; }
.dt2-course .dt2-choice .dt2-code-block { margin: 0; }
.dt2-grill-foot { display: flex; justify-content: flex-end; align-items: center; gap: 6px; }
.dt2-grill-foot > :first-child:not(:last-child) { margin-right: auto; }
.dt2-told { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; max-width: 640px; margin: 4px 0 0; }
.dt2-told > div { padding: 8px 14px; border-radius: 14px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); text-align: left; animation: dt2-unfold 260ms var(--dt2-out); }
.dt2-told dt { color: var(--dt2-muted); font-size: 12px; }
.dt2-told dd { margin: 0; font-size: 14px; font-weight: 500; overflow-wrap: anywhere; }

/* 课程页：够宽就分两栏，左边是课，右边是导师的话和讲法、学法；窄了就上下排 */
.dt2-route { width: 100%; max-width: 1120px; margin: 0 auto; padding: 32px 32px 40px; }
.dt2-route-head { display: grid; grid-template-columns: 172px minmax(0, 1fr); align-items: center; gap: 24px; }
.dt2-route-head .dt2-art { aspect-ratio: 8 / 5; border-radius: 20px; }
.dt2-route-head h1 { margin: 2px 0 4px; font-size: 24px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; text-wrap: balance; overflow-wrap: anywhere; }
.dt2-route-head .dt2-row { margin-top: 10px; }
.dt2-route-kind { color: var(--dt2-accent-ink); font-size: 13px; font-weight: 600; }
.dt2-route-body { display: flex; flex-direction: column; gap: 22px; margin-top: 24px; } .dt2-route-side { display: flex; flex-direction: column; gap: 12px; min-width: 0; } .dt2-route-main { min-width: 0; }
@container dt2-course (min-width: 940px) { .dt2-route-body { display: grid; grid-template: "main side" auto "main foot" 1fr / minmax(0, 1fr) 300px; gap: 12px 28px; } .dt2-route-body[data-draft] { grid-template: "main side" auto "foot foot" auto / minmax(0, 1fr) 300px; } .dt2-route-side { grid-area: side; } .dt2-route-main { grid-area: main; } .dt2-route-body > .dt2-route-foot { grid-area: foot; margin-top: 0; } }
.dt2-route-note b { display: block; margin-bottom: 4px; color: var(--dt2-accent-ink); font-size: 13px; font-weight: 600; }
.dt2-course .dt2-route-note { display: flex; align-items: flex-start; gap: 12px; margin: 0; padding: 14px 16px; border-radius: 18px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-schedule { display: grid; gap: 10px; padding: 14px 16px; border: 1px solid var(--dt2-faint); border-radius: 18px; font-size: 14px; line-height: 1.6; }
.dt2-schedule p { margin: 0; }
.dt2-schedule summary { cursor: pointer; color: var(--dt2-accent-ink); }
.dt2-schedule ul { list-style: none; max-height: 12rem; overflow-y: auto; margin: 6px 0 0; padding: 0; font-variant-numeric: tabular-nums; }
.dt2-schedule li { display: flex; justify-content: space-between; column-gap: 12px; }
.dt2-schedule .dt2-muted { font-size: 13px; }
/* 路线是照旧办法排的，问一句要不要重排 */
.dt2-old-route { padding: 14px 16px; border: 1.5px dashed var(--dt2-faint); border-radius: 18px; } .dt2-old-route > p { margin: 0 0 10px; font-size: 14px; line-height: 1.6; }
/* 上到一半，问一句后面的要不要换成新讲法 */
.dt2-halfway { margin-top: 18px; animation: dt2-unfold 260ms var(--dt2-out); } .dt2-halfway > .dt2-muted { margin: 10px 0 0; font-size: 13px; }
/* 从头重讲 */
.dt2-again { display: flex; flex-direction: column; gap: 10px; padding: 14px 16px; border-radius: 16px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); animation: dt2-unfold 260ms var(--dt2-out); } .dt2-again > p { margin: 0; font-size: 14px; line-height: 1.6; }
.dt2-again > p:first-child { display: flex; align-items: center; justify-content: space-between; gap: 12px; } .dt2-again .dt2-more-ways > .dt2-chip { background: var(--dt2-hover); box-shadow: none; }
.dt2-lesson-past { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin: 0; font-size: 13px; }
.dt2-past-bar { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; box-sizing: border-box; min-height: 42px; margin: 0; padding: 8px 18px; border-bottom: 0.5px solid var(--dsw-alias-border-l2, rgba(0, 0, 0, 0.1)); color: var(--dt2-muted); font-size: 13px; }
/* 讲法和学法：平时只写着现在选的，点开才换 */
.dt2-route-ways { padding: 8px 16px; border-radius: 18px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-route-ways > summary { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 14px; min-height: 32px; color: var(--dt2-muted); font-size: 13px; list-style: none; cursor: pointer; } .dt2-route-ways > summary::-webkit-details-marker { display: none; }
.dt2-route-ways > summary > span > b { margin-left: 6px; color: var(--dt2-text); font-weight: 600; overflow-wrap: anywhere; } .dt2-route-ways > summary > em { margin-left: auto; color: var(--dt2-accent-ink); font-style: normal; } .dt2-route-ways > summary:hover > em { text-decoration: underline; text-underline-offset: 3px; } .dt2-route-ways[open] > summary > em { visibility: hidden; }
.dt2-route-ways > .dt2-ways { margin: 10px 0 6px; animation: dt2-arrive 320ms var(--dt2-spring) both; }
.dt2-ways { display: flex; flex-direction: column; gap: 14px; } .dt2-ways-axis > b { display: block; margin-bottom: 6px; color: var(--dt2-text); font-size: 13px; font-weight: 600; } .dt2-ways-axis .dt2-muted { margin: 8px 0 0; font-size: 13px; line-height: 1.55; overflow-wrap: anywhere; } .dt2-ways > small { font-size: 12px; line-height: 1.5; } .dt2-ways-row { display: flex; flex-wrap: wrap; gap: 6px; }
.dt2-way { display: inline-flex; align-items: center; gap: 5px; min-height: 32px; margin: 0; padding: 0 12px; border: 0; border-radius: 99px; background: var(--dt2-hover); color: var(--dt2-text); font: inherit; font-size: 13px; cursor: pointer; transition: background-color 160ms, color 160ms, transform 160ms var(--dt2-out); }
.dt2-way:hover:not(:disabled) { background: var(--dt2-tint-2); } .dt2-way:active:not(:disabled) { transform: scale(0.97); } .dt2-way:disabled { cursor: default; }
.dt2-way[aria-pressed="true"] { background: var(--dt2-tint-2); box-shadow: inset 0 0 0 1.5px var(--dt2-accent); color: var(--dt2-accent-ink); font-weight: 600; }
.dt2-choice-hint { display: block; margin-top: 1px; color: var(--dt2-muted); font-size: 13px; line-height: 1.45; } .dt2-choice-sample { display: block; margin-top: 5px; padding-left: 9px; border-left: 2.5px solid var(--dt2-amber-mark); color: var(--dt2-text); font-size: 13px; line-height: 1.5; }
.dt2-grill-q > em { display: inline-block; margin-right: 10px; padding: 1px 10px; border-radius: 99px; background: var(--dt2-tint-2); color: var(--dt2-accent-ink); font-size: 13px; font-style: normal; font-weight: 600; line-height: 1.7; vertical-align: 3px; }
.dt2-route-view { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px 20px; margin-bottom: 14px; }
.dt2-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; color: var(--dt2-muted); font-size: 12px; } .dt2-legend > span { display: inline-flex; align-items: center; gap: 5px; }

/* 一个单元一张卡，四种颜色轮着用 */
.dt2-units { display: flex; flex-direction: column; gap: 18px; margin: 0; padding: 0; list-style: none; }
.dt2-unit-0 { --u: var(--dt2-accent); --u-ink: var(--dt2-accent-ink); --u-tint: var(--dt2-tint-2); } .dt2-unit-1 { --u: var(--dt2-teal); --u-ink: var(--dt2-teal); --u-tint: var(--dt2-teal-tint); } .dt2-unit-2 { --u: var(--dt2-plum); --u-ink: var(--dt2-plum); --u-tint: var(--dt2-plum-tint); } .dt2-unit-3 { --u: var(--dt2-amber); --u-ink: var(--dt2-amber-ink); --u-tint: var(--dt2-amber-tint); }
.dt2-unit { border-radius: 24px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); overflow: hidden; }
.dt2-unit-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 14px; padding: 12px 22px; background: linear-gradient(100deg, var(--u-tint), transparent 92%); }
.dt2-unit-head > b { color: var(--u); font-family: Montserrat, var(--dsw-font-family, system-ui); font-size: 32px; font-weight: 700; line-height: 1; letter-spacing: -0.03em; }
.dt2-unit-head p { color: var(--u-ink); font-size: 12px; font-weight: 600; } .dt2-unit-head h2 { margin: 0; font-size: 17px; font-weight: 600; line-height: 1.4; overflow-wrap: anywhere; }
.dt2-unit-side { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; } .dt2-unit-side > small { color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; }
.dt2-unit-side > .dt2-more-open { display: inline-flex; align-items: center; gap: 4px; color: var(--u-ink); font-size: 13px; }
/* 想多学一点：在单元名字下面问一句；路线最后也有一块 */
.dt2-more { display: flex; flex-direction: column; gap: 10px; padding: 14px 22px 16px; background: color-mix(in srgb, var(--u-tint) 55%, transparent); animation: dt2-unfold 260ms var(--dt2-out); } .dt2-more > p { margin: 0; font-size: 14px; }
.dt2-more-ways { display: flex; flex-wrap: wrap; gap: 8px; } .dt2-more-ways > .dt2-chip { padding: 7px 14px; border-radius: 99px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); font-size: 14px; } .dt2-more > .dt2-answer-row { background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-more-end { margin-top: 18px; padding: 20px 22px; border: 1.5px dashed var(--dt2-faint); border-radius: 24px; background: none; animation: none; } .dt2-more-end > h2 { margin: 0; font-size: 17px; font-weight: 600; } .dt2-more-end > h2 + p { margin-top: -6px; color: var(--dt2-muted); }
.dt2-more > .dt2-more-busy { display: flex; align-items: center; gap: 8px; min-height: 40px; color: var(--dt2-accent-ink); } .dt2-more > .dt2-more-none { color: var(--dt2-amber-ink); }
.dt2-new { padding: 1px 8px; border-radius: 99px; background: var(--dt2-green-ink); color: var(--dt2-bg); font-size: 11px; font-style: normal; font-weight: 600; line-height: 1.6; white-space: nowrap; }

/* 路和站。站的位置全由 left/top 定，不用 transform，鼠标移上去才不会跑位 */
.dt2-track { margin: 14px 18px 0; } .dt2-track > div { position: relative; margin: 0 auto; }
.dt2-track > div > svg { position: absolute; inset: 0; overflow: visible; } .dt2-track > div > svg path { fill: none; stroke: color-mix(in srgb, var(--u) 34%, var(--dt2-raised)); stroke-width: 5; stroke-linecap: round; stroke-dasharray: 0.1 12; } .dt2-track > div > svg path[data-state="done"] { stroke: var(--u); stroke-dasharray: none; }
.dt2-stop { position: absolute; display: flex; flex-direction: column; align-items: center; gap: 7px; margin-top: -28px; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: center; cursor: pointer; }
.dt2-stop-dot { position: relative; display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; corner-shape: round; background: var(--dt2-raised); box-shadow: 0 0 0 5px var(--dt2-raised), inset 0 0 0 2.5px color-mix(in srgb, var(--u) 42%, var(--dt2-raised)); color: var(--u-ink); font-family: Montserrat, var(--dsw-font-family, system-ui); font-size: 19px; font-weight: 600; transition: transform 240ms var(--dt2-spring), box-shadow 200ms; }
.dt2-stop[data-kind="test"] .dt2-stop-dot { border-radius: 18px; corner-shape: superellipse(1.4); }
.dt2-stop[data-state="done"] .dt2-stop-dot { background: var(--u); box-shadow: 0 0 0 5px var(--dt2-raised); color: var(--dt2-raised); }
.dt2-stop[data-state="now"] .dt2-stop-dot { box-shadow: 0 0 0 5px var(--dt2-raised), 0 0 0 8px var(--u); }
.dt2-stop:hover .dt2-stop-dot { transform: translateY(-3px); } .dt2-stop:active .dt2-stop-dot { transform: scale(0.95); }
.dt2-stop[aria-pressed="true"] .dt2-stop-dot { box-shadow: 0 0 0 4px var(--dt2-raised), 0 0 0 7px var(--u), 0 10px 22px -6px color-mix(in srgb, var(--u) 70%, transparent); }
.dt2-stop:focus-visible { outline: none; } .dt2-stop:focus-visible .dt2-stop-dot { outline: 3px solid var(--dt2-accent); outline-offset: 9px; }
.dt2-stop-dot > em { position: absolute; left: 50%; top: -11px; padding: 1px 8px; border-radius: 99px; background: var(--dt2-coral-ink); color: var(--dt2-bg); font-family: var(--dsw-font-family, system-ui); font-size: 11px; font-style: normal; font-weight: 600; line-height: 1.5; white-space: nowrap; transform: translateX(-50%); } .dt2-stop-dot > em[data-new] { background: var(--dt2-green-ink); } .dt2-line-name > .dt2-new { margin-left: 8px; vertical-align: 1px; }
.dt2-stop-title { max-width: 100%; font-size: 13px; font-weight: 500; line-height: 1.4; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; overflow-wrap: anywhere; } .dt2-stop[aria-pressed="true"] .dt2-stop-title { color: var(--u-ink); font-weight: 600; }
.dt2-stop-score { color: var(--dt2-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.dt2-pips { display: inline-flex; gap: 4px; } .dt2-pips > i { width: 8px; height: 8px; border-radius: 50%; corner-shape: round; box-shadow: inset 0 0 0 1.5px var(--dt2-faint); }
.dt2-pips > i[data-point="heard"] { background: var(--dt2-accent); box-shadow: none; } .dt2-pips > i[data-point="right"] { background: var(--dt2-green); box-shadow: none; } .dt2-pips > i[data-point="missed"] { background: var(--dt2-coral); box-shadow: none; } .dt2-pips > i[data-point="unfound"] { box-shadow: inset 0 0 0 2px var(--dt2-coral); }

/* 点开的一站 */
.dt2-lesson { display: flex; flex-direction: column; gap: 12px; margin: 4px 14px 14px; padding: 18px 20px; border-radius: 20px; background: var(--dt2-hover); animation: dt2-unfold 260ms var(--dt2-out); }
/* 目录：一节一行，名字、哪天、多久都对齐；点开在原地展开 */
.dt2-unit-list { margin: 0; padding: 0; list-style: none; } .dt2-unit-head + .dt2-unit-list, .dt2-line + .dt2-line { border-top: 0.5px solid var(--dt2-line); }
.dt2-line-open { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto 62px 62px 16px; align-items: center; gap: 0 14px; width: 100%; min-height: 58px; padding: 10px 20px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: background-color 160ms; } .dt2-line-open:hover { background: var(--dt2-hover); } .dt2-line[data-open] > .dt2-line-open { background: color-mix(in srgb, var(--u-tint) 55%, transparent); }
.dt2-line-open > .dt2-pips { grid-column: 3; } .dt2-line-open > .dt2-line-when { grid-column: 4; } .dt2-line-open > .dt2-line-long { grid-column: 5; } .dt2-line-open > svg { grid-column: 6; }
.dt2-line-open:focus-visible { outline: 2px solid var(--dt2-accent); outline-offset: -2px; } .dt2-line-open > svg { color: var(--dt2-faint); transition: transform 220ms var(--dt2-out); } .dt2-line[data-open] > .dt2-line-open > svg { transform: rotate(180deg); }
.dt2-line-no { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; corner-shape: round; box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--u) 42%, var(--dt2-raised)); color: var(--u-ink); font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; } .dt2-line[data-state="done"] .dt2-line-no { background: var(--u); box-shadow: none; color: var(--dt2-raised); } .dt2-line[data-state="now"] .dt2-line-no { background: var(--u-tint); box-shadow: inset 0 0 0 2px var(--u); }
.dt2-name { overflow-wrap: anywhere; } .dt2-name > b { font-weight: 600; } .dt2-name > i { margin-left: 9px; color: var(--dt2-muted); font-size: 0.88em; font-weight: 400; }
.dt2-line-name { min-width: 0; font-size: 15px; line-height: 1.5; } .dt2-line-name > small { display: block; color: var(--dt2-muted); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.dt2-line-when, .dt2-line-long { color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; } .dt2-line-when > em { padding: 1px 8px; border-radius: 99px; background: var(--dt2-coral-tint); color: var(--dt2-coral-ink); font-size: 12px; font-style: normal; font-weight: 600; }
.dt2-line > .dt2-lesson { margin: 0; padding: 4px 20px 18px 62px; border-radius: 0; background: color-mix(in srgb, var(--u-tint) 55%, transparent); animation: dt2-unfold 260ms var(--dt2-out); }
.dt2-lesson-ask { color: var(--dt2-muted); } .dt2-points > li b { margin-right: 10px; font-weight: 600; }
.dt2-lesson h3 { margin: 0 0 2px; font-size: 17px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; } .dt2-lesson h3 > :is(em, span:first-child:not(:only-child)) { margin-right: 10px; color: var(--u-ink); font-size: 13px; font-style: normal; }
.dt2-lesson-book { display: flex; align-items: center; gap: 7px; margin: -4px 0 0; color: var(--dt2-amber-ink); font-size: 13px; font-weight: 500; }
.dt2-lesson header p { font-size: 13px; font-variant-numeric: tabular-nums; }
.dt2-points { display: grid; gap: 2px; margin: 0; padding: 0; list-style: none; }
.dt2-points > li { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto auto; align-items: baseline; gap: 10px; min-height: 30px; padding: 3px 0; line-height: 1.6; font-size: 14px; } .dt2-points small { color: var(--dt2-muted); font-size: 12px; font-variant-numeric: tabular-nums; } .dt2-points small:last-child { grid-column: 3 / -1; text-align: right; } .dt2-points .dt2-btn-link { font-size: 12px; }
.dt2-lettered { display: flex; flex-wrap: wrap; gap: 2px 16px; } .dt2-lettered b { margin-right: 2px; }
.dt2-points .dt2-btn-link[data-dt2-mend] { grid-column: 2; justify-self: start; }
.dt2-point-dot { align-self: start; margin-top: 1px; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; corner-shape: round; box-shadow: inset 0 0 0 1.5px var(--dt2-faint); color: var(--dt2-raised); } .dt2-points > [data-point="heard"] .dt2-point-dot { background: var(--dt2-accent); box-shadow: none; } .dt2-points > [data-point="right"] .dt2-point-dot { background: var(--dt2-green); box-shadow: none; } .dt2-points > [data-point="missed"] .dt2-point-dot { background: var(--dt2-coral); box-shadow: none; } .dt2-points > [data-point="unfound"] .dt2-point-dot { box-shadow: inset 0 0 0 2px var(--dt2-coral); color: var(--dt2-coral-ink); }

.dt2-route-foot { display: flex; flex-direction: column; gap: 12px; margin-top: 24px; }
.dt2-route-foot > .dt2-row { justify-content: flex-end; }
.dt2-route-foot > .dt2-answer-row { background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-route-foot > .dt2-answer-row:focus-within { box-shadow: 0 0 0 1.5px var(--dt2-accent); }
.dt2-route-foot-draft { position: sticky; z-index: 2; bottom: 16px; padding: 16px 18px; border-radius: 24px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-3); }
.dt2-route-foot-draft > .dt2-answer-row { background: var(--dt2-hover); box-shadow: none; }

.dt2-missed { margin-top: 20px; padding: 14px 18px; border-radius: 18px; background: var(--dt2-coral-tint); }
.dt2-missed > summary { display: flex; align-items: center; gap: 8px; color: var(--dt2-coral-ink); font-weight: 600; cursor: pointer; list-style: none; }
.dt2-missed > summary::-webkit-details-marker { display: none; }
.dt2-missed ul { display: flex; flex-direction: column; gap: 18px; margin: 14px 0 4px; padding: 0; list-style: none; }
.dt2-missed-q { font-weight: 600; }

/* 考点：一道题一张纸条，考同一个考点的叠成一摞，都站在同一张桌面上，高低一眼看得出 */
.dt2-piles { width: 100%; max-width: 1080px; margin: 0 auto; padding: 32px 32px 40px; }
.dt2-piles-head { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px 16px; } .dt2-piles-head h1 { margin: 0 0 2px; font-size: 22px; font-weight: 600; line-height: 1.4; } .dt2-piles-head .dt2-btn[aria-pressed="true"] { background: var(--dt2-amber-tint); color: var(--dt2-amber-ink); font-weight: 600; }
.dt2-desk { display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); grid-auto-flow: dense; align-items: end; row-gap: 30px; margin: 30px 0 0; padding: 0; list-style: none; }
.dt2-pile { display: grid; justify-items: center; align-content: end; gap: 2px; min-width: 0; padding: 0 10px; text-align: center; }
.dt2-pile > small { display: flex; flex-wrap: wrap; justify-content: center; align-content: start; column-gap: 12px; } .dt2-pile > small { min-height: 19px; color: var(--dt2-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.dt2-pile-open { justify-self: stretch; display: grid; justify-items: center; margin: 0 -10px 10px; padding: 14px 0 7px; border: 0; border-bottom: 2px solid var(--dt2-faint); background: none; color: inherit; font: inherit; cursor: pointer; } .dt2-pile-open:hover .dt2-heap-top { translate: 0 -8px; }
body[data-ds-dark-theme] .dt2-heap { filter: brightness(0.9); } .dt2-heap { position: relative; display: block; width: 156px; box-sizing: content-box; } .dt2-heap > i, .dt2-heap-top { display: block; box-sizing: border-box; width: 156px; height: 96px; border-radius: 3px; background: #fff; box-shadow: 0 0 0 0.5px rgba(31, 53, 110, 0.3), 0 3px 5px -3px rgba(31, 53, 110, 0.4); }
.dt2-heap > i { position: absolute; left: 0; background: linear-gradient(transparent calc(100% - 7px), #e6eaf2 calc(100% - 7px), #e6eaf2 calc(100% - 5px), transparent calc(100% - 5px)) 12px 0 / 62% 100% no-repeat #fff; } .dt2-heap > i:nth-of-type(3n) { background-size: 40% 100%; }
.dt2-heap-top { position: relative; padding: 8px 0 0 9px; overflow: hidden; transition: translate 260ms var(--dt2-spring); } .dt2-heap-top::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 72%, #fff), linear-gradient(transparent 78%, #fff); } .dt2-heap .dt2-clip { width: 330px; }
.dt2-heap > em { position: absolute; z-index: 1; right: -18px; top: -13px; padding: 3px 10px; border-radius: 4px; background: var(--dt2-fill); color: var(--dt2-on-fill); font-size: 13px; font-style: normal; font-weight: 600; font-variant-numeric: tabular-nums; line-height: 1.5; transform: rotate(3deg); }
.dt2-pile-name { font-size: 15px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; } .dt2-pile-name > span { padding: 0 4px; box-decoration-break: clone; -webkit-box-decoration-break: clone; background: linear-gradient(var(--dt2-amber-mark), var(--dt2-amber-mark)) 0 88% / 0% 46% no-repeat; transition: background-size 340ms var(--dt2-out); } .dt2-pile[data-on="true"] .dt2-pile-name > span { background-size: 100% 46%; }
.dt2-pile[data-on="false"] :is(.dt2-heap, .dt2-pile-name) { opacity: 0.42; filter: grayscale(1); } .dt2-pile[data-open] .dt2-pile-open { border-color: var(--dt2-accent); }
.dt2-pile-take { position: relative; display: inline-flex; align-items: center; gap: 7px; min-height: 32px; padding: 0 10px; border-radius: 10px; color: var(--dt2-muted); font-size: 13px; cursor: pointer; } .dt2-pile-take:hover { background: var(--dt2-hover); } .dt2-pile[data-on="true"] > .dt2-pile-take { color: var(--dt2-amber-ink); font-weight: 600; } .dt2-pile-take > input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; } .dt2-pile-take:has(input:focus-visible) { outline: 2px solid var(--dt2-accent); }
.dt2-pile-take > i { flex: none; display: grid; place-items: center; width: 18px; height: 18px; border: 1.5px solid var(--dt2-faint); border-radius: 6px; background: var(--dt2-raised); color: #fff; } .dt2-pile[data-on="true"] > .dt2-pile-take > i { border-color: #f59a23; background: #f59a23; }
.dt2-spread { grid-column: 1 / -1; min-width: 0; padding: 18px 20px 20px; border-radius: 24px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); animation: dt2-unfold 260ms var(--dt2-out); scroll-margin: 20px 0 200px; } .dt2-spread > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; } .dt2-spread h2 { margin: 0; font-size: 18px; font-weight: 600; } .dt2-spread .dt2-lesson-book { margin-top: 8px; }
/* 摊在切割垫上，纸条的边才看得见 */
.dt2-spread > ul { columns: 2 300px; column-gap: 24px; margin: 16px 0 0; padding: 20px 20px 4px; border-radius: 14px; background: linear-gradient(var(--dt2-line-soft) 1px, transparent 1px) 0 -1px / 24px 24px, linear-gradient(90deg, var(--dt2-line-soft) 1px, transparent 1px) -1px 0 / 24px 24px, var(--dt2-tint-2); list-style: none; } .dt2-spread > ul > li { break-inside: avoid; margin-bottom: 18px; } .dt2-spread > ul > li > p { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 10px; margin-top: 8px; font-size: 13px; } .dt2-spread > ul > li > p > span { color: var(--dt2-muted); }
.dt2-spread select { max-width: 190px; min-height: 28px; margin-left: auto; padding: 2px 4px; border: 0; border-radius: 8px; background: none; color: var(--dt2-muted); font: inherit; font-size: 12px; cursor: pointer; } .dt2-spread select:hover { background: var(--dt2-hover); color: var(--dt2-text); }
.dt2-in-papers { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; font-size: 12px; font-variant-numeric: tabular-nums; } .dt2-in-papers > span { padding: 2px 9px; border-radius: 4px; color: var(--dt2-faint); box-shadow: inset 0 0 0 1px var(--dt2-line); } .dt2-in-papers > [data-on="true"] { background: var(--dt2-tint-2); color: var(--dt2-accent-ink); box-shadow: none; font-weight: 600; }
.dt2-piles-rest { margin: 20px 18px 0 0; } .dt2-piles .dt2-route-foot { margin-top: 32px; } .dt2-piles .dt2-route-foot > .dt2-row > [role="status"] { margin-right: auto; font-variant-numeric: tabular-nums; }
.dt2-asked { display: grid; gap: 2px; margin: -4px 0 0; padding: 0; list-style: none; font-size: 13px; } .dt2-asked > li { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 7px; color: var(--dt2-accent-ink); } .dt2-asked span { color: var(--dt2-muted); font-variant-numeric: tabular-nums; }
.dt2-like { margin-top: 8px; font-size: 13px; } .dt2-like > p { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 7px; color: var(--dt2-muted); } .dt2-like > .dt2-snip { max-width: 520px; margin-top: 8px; animation: dt2-unfold 260ms var(--dt2-out); }

/* 自己改路线 */
.dt2-edit-unit { margin-top: 14px; } .dt2-edit-unit:first-child { margin-top: 0; } .dt2-edit-unit > .dt2-input { min-height: 40px; border-bottom: 1.5px dashed var(--dt2-faint); border-radius: 0; background: none; font-size: 17px; font-weight: 600; }
.dt2-edit-list { display: flex; flex-direction: column; gap: 8px; margin: 0 0 14px; padding: 0; list-style: none; }
.dt2-edit-row { display: grid; grid-template-columns: 28px minmax(0, 1fr) auto auto auto; align-items: center; gap: 8px; padding: 10px 10px 10px 14px; border-radius: 18px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-edit-no { display: grid; place-items: center; color: var(--dt2-muted); font-weight: 600; font-variant-numeric: tabular-nums; }
.dt2-edit-fields { display: flex; flex-direction: column; gap: 6px; }
.dt2-edit-row .dt2-input { min-height: 36px; padding: 6px 10px; border-radius: 10px; }
.dt2-edit-fields .dt2-input { font-weight: 600; }
.dt2-edit-fields .dt2-edit-goal { background: none; color: var(--dt2-muted); font-size: 13px; font-weight: 400; min-height: 30px; padding-block: 2px; }
.dt2-edit-row select { width: auto; font-size: 13px; }
.dt2-edit-tools { display: flex; }

/* 小抄：和白板同一套便签 */
.dt2-notes { width: 100%; max-width: 1080px; margin: 0 auto; padding: 32px 32px 56px; }
.dt2-notes-head { display: grid; grid-template-columns: 132px minmax(0, 1fr); align-items: center; gap: 22px; } .dt2-notes-head .dt2-art { aspect-ratio: 8 / 5; border-radius: 18px; } .dt2-notes-head h1 { margin: 2px 0 4px; font-size: 24px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; }
.dt2-notes-tools { position: sticky; z-index: 2; top: 12px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; width: fit-content; max-width: 100%; margin: 20px 0 4px -8px; padding: 8px; border-radius: 18px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); } .dt2-notes-tools > [role="status"] { padding: 0 8px; color: var(--dt2-muted); font-size: 13px; overflow-wrap: anywhere; } .dt2-notes-tools > [role="status"]:empty { display: none; }
.dt2-notes-unit { margin-top: 32px; color: var(--dt2-muted); font-size: 13px; font-weight: 600; } .dt2-notes h2 { margin: 22px 0 14px; font-size: 18px; font-weight: 600; overflow-wrap: anywhere; } .dt2-notes-unit + h2 { margin-top: 2px; } .dt2-notes h2 > span:first-child { margin-right: 10px; color: var(--dt2-muted); font-size: 14px; }
.dt2-notes-sheet { position: relative; margin-bottom: 16px; padding: 10px 26px 18px 38px; border-radius: 20px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); } .dt2-notes-sheet::before { content: ''; position: absolute; left: 21px; top: 14px; bottom: 14px; width: 1.5px; background: color-mix(in srgb, var(--dt2-coral) 46%, transparent); }
.dt2-slips { columns: 3 280px; column-gap: 16px; }
.dt2-slip { break-inside: avoid; margin-bottom: 16px; padding: 10px 18px 16px; border-radius: 6px 20px 20px 20px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); font-size: 15px; line-height: 1.75; overflow-wrap: anywhere; }
.dt2-slip > header { display: flex; align-items: center; justify-content: space-between; min-height: 32px; margin: 0 -10px 2px 0; font-family: var(--dsw-font-family, system-ui, sans-serif); } .dt2-slip > header > b { color: var(--dt2-muted); font-size: 12px; font-weight: 600; } .dt2-slip > header > .dt2-btn { width: 32px; min-height: 32px; }
.dt2-slip[data-kind="key"] { background: var(--dt2-tint); box-shadow: inset 0 0 0 1px var(--dt2-tint-line); } .dt2-slip[data-kind="key"] > header > b { color: var(--dt2-accent-ink); }
.dt2-slip[data-kind="pause"] { background: var(--dt2-raised); box-shadow: inset 0 0 0 1.5px color-mix(in srgb, var(--dt2-amber) 52%, transparent); } .dt2-slip[data-kind="pause"] > header > b { color: var(--dt2-amber-ink); }
.dt2-slip[data-kind="example"] { background: var(--dt2-amber-tint); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dt2-amber) 26%, transparent); } .dt2-slip[data-kind="example"] > header > b { color: var(--dt2-amber-ink); }
.dt2-slip:is([data-kind="careful"], [data-kind="missed"]) { background: var(--dt2-coral-tint); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dt2-coral) 26%, transparent); } .dt2-slip:is([data-kind="careful"], [data-kind="missed"]) > header > b { color: var(--dt2-coral-ink); }
.dt2-slip > p + p { margin-top: 6px; } .dt2-slip table { width: 100%; margin-top: 4px; border-collapse: collapse; font-size: 14px; line-height: 1.55; } .dt2-slip :is(th, td) { padding: 6px 8px 6px 0; border-bottom: 0.5px solid var(--dt2-line); text-align: left; vertical-align: top; } .dt2-slip tr:last-child > td { border-bottom: 0; }
.dt2-ink-line { display: flex; gap: 8px; } .dt2-ink-line > div { flex: 1; min-width: 0; } .dt2-ink-line[data-kind="heading"] { font-weight: 600; } .dt2-ink-line[data-kind="math"] { overflow-x: auto; } .dt2-ink-line[data-kind="code"] { padding: 8px 12px; border-radius: 10px; background: var(--dt2-hover); font-size: 13px; white-space: pre-wrap; } .dt2-ink-line code { font-family: var(--ds-font-family-code, ui-monospace, Menlo, monospace); font-size: 0.9em; }
.dt2-cloze { padding: 1px 4px; border-radius: 6px; box-shadow: inset 0 -1.5px 0 var(--dt2-accent); cursor: pointer; -webkit-box-decoration-break: clone; box-decoration-break: clone; } .dt2-cloze[data-block] { display: block; width: fit-content; margin: 2px auto; padding: 4px 10px; } .dt2-cloze[aria-expanded="false"] { background: repeating-linear-gradient(-45deg, var(--dt2-tint-line) 0 5px, var(--dt2-tint-2) 5px 10px); box-shadow: none; } .dt2-cloze[aria-expanded="false"]:hover { background: var(--dt2-tint-line); } .dt2-cloze[aria-expanded="false"] > span { visibility: hidden; } 

/* 小测 */
.dt2-cq { margin: auto; width: 100%; max-width: 720px; padding: 32px; }
.dt2-course .dt2-choice[data-mark="right"]:disabled { opacity: 1; background: var(--dt2-green-tint); box-shadow: 0 0 0 1.5px var(--dt2-green); }
.dt2-course .dt2-choice[data-mark="right"] .dt2-choice-key { background: var(--dt2-green); color: var(--dt2-bg); box-shadow: none; }
.dt2-course .dt2-choice[data-mark="wrong"]:disabled { opacity: 1; background: var(--dt2-red-tint); box-shadow: 0 0 0 1.5px var(--dt2-red); }
.dt2-course .dt2-choice[data-mark="wrong"] .dt2-choice-key { background: var(--dt2-red); color: var(--dt2-bg); box-shadow: none; }
.dt2-verdict { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 12px; margin: 2px 0 8px; padding: 12px 14px; border-radius: 18px; background: var(--dt2-hover); animation: dt2-arrive 420ms var(--dt2-spring) both; }
.dt2-verdict-title { font-weight: 600; color: var(--dt2-coral-ink); }
.dt2-verdict[data-right="true"] .dt2-verdict-title { color: var(--dt2-green-ink); }
.dt2-cq-result { width: 100%; max-width: 720px; margin: 0 auto; padding: 36px 32px 48px; }
.dt2-cq-result > header { display: flex; flex-direction: column; align-items: center; gap: 8px; margin-bottom: 28px; text-align: center; }
.dt2-cq-result h2 { margin: 6px 0 0; font-size: 24px; font-weight: 600; }
.dt2-cq-row { display: flex; gap: 5px; margin: 4px 0; }
.dt2-cq-row > i { width: 26px; height: 8px; border-radius: 99px; background: var(--dt2-coral); opacity: 0.45; }
.dt2-cq-row > i[data-right="true"] { background: var(--dt2-green); opacity: 1; }
.dt2-cq-result > header .dt2-row { justify-content: center; margin-top: 12px; }
.dt2-cq-result .dt2-btn-lg { max-width: 100%; height: auto; padding-block: 8px; white-space: normal; }
.dt2-cq-result ul { display: flex; flex-direction: column; gap: 10px; margin: 0; padding: 0; list-style: none; }
.dt2-cq-result li { display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 12px; padding: 14px 18px; border-radius: 18px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-cq-result li > svg { margin-top: 2px; color: var(--dt2-coral); }
.dt2-cq-result li[data-right="true"] > svg { color: var(--dt2-green); }
/* 对的一块绿、选错的一行红，前面各有两三个字；题目也是粗的，只加粗分不出来 */
.dt2-cq-answer { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: baseline; gap: 0 10px; margin-top: 6px; padding: 5px 12px; border-radius: 10px; overflow-wrap: anywhere; } .dt2-cq-answer > small { font-size: 12px; font-weight: 600; white-space: nowrap; }
.dt2-cq-answer[data-mark="right"] { margin-bottom: 8px; background: var(--dt2-green-tint); color: var(--dt2-green-ink); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dt2-green) 45%, transparent); } .dt2-cq-answer[data-mark="wrong"] { background: var(--dt2-coral-tint); color: var(--dt2-coral-ink); }
.dt2-cq-result li .dt2-btn-link { margin-top: 6px; margin-right: 14px; }
.dt2-often { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; margin: 10px 0 0; padding: 8px 12px; border-radius: 12px; background: var(--dt2-coral-tint); line-height: 1.6; font-size: 14px; } .dt2-cq-result li .dt2-often .dt2-btn-link { margin: 0; }
.dt2-place { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; box-sizing: border-box; padding: 3px 10px; border: 0; border-radius: 99px; background: var(--dt2-amber-tint); color: var(--dt2-amber-ink); font: inherit; font-size: 13px; font-weight: 600; line-height: 1.6; } .dt2-place > svg { flex: none; } .dt2-place > span { overflow: hidden; text-overflow: ellipsis; } .dt2-place > span, .dt2-place .dt2-rich-text { white-space: nowrap; }
.dt2-place-item { margin-top: 10px; } .dt2-place-item + .dt2-place-item { margin-top: 16px; } .dt2-grill-top > .dt2-place { margin-left: auto; }
.dt2-paused { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; } .dt2-paused > span:first-child { margin-right: 2px; color: var(--dt2-muted); font-size: 13px; } .dt2-paused > .dt2-place { max-width: min(280px, 100%); cursor: pointer; } .dt2-paused > .dt2-place:hover { background: color-mix(in srgb, var(--dt2-amber) 24%, transparent); }
.dt2-paused > .dt2-place[data-result="right"] { background: color-mix(in srgb, var(--dt2-green) 14%, transparent); color: var(--dt2-green-ink); }

@container dt2-course (max-width: 700px) {
  .dt2-grill { grid-template-columns: minmax(0, 1fr); padding: 20px 16px; } .dt2-grill > .dt2-tutor { display: none; }
  .dt2-route { padding: 20px 16px 28px; }
  .dt2-route-head { grid-template-columns: 96px minmax(0, 1fr); gap: 14px; } .dt2-route-head h1 { font-size: 20px; }
  .dt2-unit-head { grid-template-columns: auto minmax(0, 1fr); gap: 4px 14px; padding: 14px 18px; } .dt2-unit-head > b { font-size: 28px; } .dt2-unit-side { grid-column: 2; flex-direction: row; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 12px; } .dt2-more { padding-inline: 18px; } .dt2-track { margin-inline: 8px; } .dt2-lesson { margin-inline: 8px; }
  .dt2-line-open { grid-template-columns: 28px minmax(0, 1fr) auto 16px; padding: 10px 16px; } .dt2-line-open > .dt2-pips, .dt2-line-open > .dt2-line-when:not(:has(> em)), .dt2-line-when:has(> em) + .dt2-line-long { display: none; } .dt2-line-open > :is(.dt2-line-when, .dt2-line-long) { grid-column: 3; grid-row: 1; } .dt2-line-open > svg { grid-column: 4; } .dt2-line > .dt2-lesson { padding: 4px 16px 16px; }
  .dt2-points > li { grid-template-columns: 20px minmax(0, 1fr) auto; } .dt2-points .dt2-btn-link { grid-column: 2; justify-self: start; }
  .dt2-edit-row { grid-template-columns: 24px minmax(0, 1fr) auto; } .dt2-edit-fields { grid-column: 2 / -1; } .dt2-edit-row > select { grid-column: 2; } .dt2-edit-row > select + select { grid-column: 3; } .dt2-edit-tools { grid-column: 2 / -1; justify-self: end; }
  .dt2-cq, .dt2-cq-result { padding: 20px 16px; }
  .dt2-piles { padding: 20px 16px 28px; } .dt2-piles-head { grid-template-columns: auto minmax(0, 1fr); } .dt2-piles-head > .dt2-row { grid-column: 1 / -1; } .dt2-piles-head h1 { font-size: 19px; } .dt2-desk { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); } .dt2-heap, .dt2-heap > i, .dt2-heap-top { width: 128px; } .dt2-heap > em { right: -8px; } .dt2-spread { padding: 16px; }
  .dt2-notes { padding: 20px 16px 32px; } .dt2-notes-head { grid-template-columns: 88px minmax(0, 1fr); gap: 14px; } .dt2-notes-head h1 { font-size: 20px; } .dt2-notes-tools { margin-left: 0; }
  .dt2-verdict { grid-template-columns: auto minmax(0, 1fr); } .dt2-verdict > .dt2-btn { grid-column: 1 / -1; }
}
`
