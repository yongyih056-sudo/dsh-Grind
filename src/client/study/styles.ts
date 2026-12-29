/** 主页和顶栏的样式。颜色、按钮、滑块和封面在 `../ui/styles.ts`，这里只管排版。 */
export const STUDY_STYLES = `
/* 收起 DSH 的侧栏后，窗口按钮和 DSH 自己的两个图标会浮在左上角；要让开多宽，DSH 写在 --dsh-frame-leading-clearance 里 */
.dt2-bar { flex: 0 0 auto; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 16px; min-height: 56px; padding: 0 16px 0 max(16px, var(--dsh-frame-leading-clearance, 0px)); border-bottom: 0.5px solid var(--dt2-line); background: var(--dt2-bg); }
.dt2-bar-left { display: flex; align-items: center; gap: 10px; min-width: 0; }
/* 小封面按画原来的 8 : 5 放。裁掉一点边，浏览器就缩得很粗，像马赛克 */
.dt2-bar-left .dt2-art { flex: none; width: 48px; height: 30px; border-radius: 8px; }
.dt2-crumb { flex: 0 50 auto; min-width: 0; max-width: 150px; margin: 0 -2px; padding: 4px 6px; border: 0; border-radius: 8px; background: none; color: var(--dt2-muted); font: inherit; font-size: 13px; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; cursor: pointer; } .dt2-crumb:hover { background: var(--dt2-hover); color: var(--dt2-text); } .dt2-crumb[data-dt2-crumb="home"] { flex: none; }
.dt2-crumb-gap { flex: none; width: 5px; height: 5px; margin: 0 2px 0 -5px; border: solid var(--dt2-faint); border-width: 1.5px 1.5px 0 0; transform: rotate(45deg); }
@container dt2-shell (max-width: 1240px) { .dt2-bar-left[data-depth="2"] > .dt2-art { display: none; } }
.dt2-bar-title { flex: 0 1 auto; min-width: 0; margin: 0; font-size: 15px; font-weight: 600; line-height: 1.4; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dt2-bar-right { display: flex; justify-content: flex-end; gap: 8px; }
/* 地方不宽：中间那排不用正好居中，先把路径写全 */
@container dt2-shell (max-width: 1000px) { .dt2-bar { grid-template-columns: minmax(0, 1fr) auto auto; } }
@container dt2-shell (max-width: 640px) {
  .dt2-bar { grid-template-columns: minmax(0, 1fr) auto; gap: 8px 12px; padding: 10px 12px 10px max(12px, var(--dsh-frame-leading-clearance, 0px)); }
  .dt2-bar > span:empty, .dt2-bar .dt2-crumb, .dt2-bar .dt2-crumb-gap { display: none; }
  .dt2-bar > .dt2-seg { grid-row: 2; grid-column: 1 / -1; margin-left: min(0px, calc(12px - var(--dsh-frame-leading-clearance, 0px))); }
}

.dt2-home { height: 100%; overflow: auto; box-sizing: border-box; background: var(--dt2-bg); container: dt2-home / inline-size; }
.dt2-home-body { max-width: 976px; margin: 0 auto; padding: calc(32px + min(24px, var(--dsh-frame-leading-clearance, 0px))) 32px 80px; display: flex; flex-direction: column; gap: 44px; }
.dt2-home-h { margin: 0 0 14px; font-size: 18px; font-weight: 600; line-height: 1.4; }
.dt2-home-failed { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px 10px 16px; border-radius: 14px; background: var(--dt2-coral-tint); }

/* 今天：日期和一句话在左，鲸鱼娘站在右边，脚下是学习记录 */
.dt2-today-top { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 28px; padding: 0 28px 0 8px; }
.dt2-today-say { padding-bottom: 32px; }
.dt2-today-date { display: flex; flex-wrap: wrap; align-items: baseline; gap: 12px; margin: 0 0 18px; font-size: 38px; font-weight: 600; line-height: 1.2; letter-spacing: -0.02em; }
.dt2-today-date small { color: var(--dt2-muted); font-size: 16px; font-weight: 500; letter-spacing: 0; }
.dt2-tutor { flex: none; width: auto; height: 252px; margin-bottom: -4px; animation: dt2-print 820ms var(--dt2-inout) both; }
.dt2-today { isolation: isolate; }
.dt2-tutor[data-behind] { position: relative; z-index: -1; margin-bottom: -10px; }
.dt2-bubble { position: relative; margin: 0; padding: 18px 12px 10px 22px; border-radius: 24px; background: var(--dt2-tint); }
/* 气泡的尾巴指着鲸鱼娘；简约模式里她不在，也就没有尾巴 */
.dt2-today-top:not(:has(> .dt2-tutor)) { grid-template-columns: minmax(0, 1fr); padding-right: 8px; } .dt2-today-top:not(:has(> .dt2-tutor)) .dt2-bubble::after { display: none; }
.dt2-recall-done:not(:has(> .dt2-tutor)) { grid-template-columns: minmax(0, 460px); }
.dt2-about-look { display: grid; gap: 8px; font-size: 14px; } .dt2-about-look > small { color: var(--dt2-muted); font-size: 12px; }
.dt2-bubble::after { content: ''; position: absolute; right: -13px; bottom: 30px; border: 9px solid transparent; border-left: 15px solid var(--dt2-tint); border-right: 0; border-bottom-width: 5px; }
.dt2-bubble blockquote { margin: 0; padding-right: 10px; font-size: 20px; font-weight: 500; line-height: 1.6; text-wrap: balance; animation: dt2-unfold 320ms var(--dt2-out); }
.dt2-bubble figcaption { display: flex; align-items: center; justify-content: space-between; color: var(--dt2-muted); font-size: 13px; }
.dt2-today-log { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 16px 32px; padding: 20px 24px; border-radius: 24px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); }
.dt2-heat { display: flex; flex-direction: column; justify-content: space-between; gap: 10px; min-width: 0; }
.dt2-heat-clip { display: flex; justify-content: flex-end; overflow: hidden; }
.dt2-heat-grid { display: flex; gap: 3px; }
.dt2-heat-week { flex: none; display: flex; flex-direction: column; gap: 3px; width: 12px; }
.dt2-heat-week > span { height: 16px; color: var(--dt2-muted); font-size: 11px; line-height: 14px; white-space: nowrap; }
.dt2-heat i { display: block; width: 12px; height: 12px; border-radius: 3.5px; background: var(--dt2-hover); }
.dt2-heat i[data-future] { background: none; }
.dt2-heat i[data-level="1"] { background: color-mix(in srgb, var(--dt2-accent) 28%, var(--dt2-raised)); }
.dt2-heat i[data-level="2"] { background: color-mix(in srgb, var(--dt2-accent) 52%, var(--dt2-raised)); }
.dt2-heat i[data-level="3"] { background: color-mix(in srgb, var(--dt2-accent) 78%, var(--dt2-raised)); }
.dt2-heat i[data-level="4"] { background: color-mix(in srgb, var(--dt2-accent-ink) 88%, var(--dt2-text)); }
.dt2-heat i[data-today] { box-shadow: 0 0 0 1.5px var(--dt2-raised), 0 0 0 3px var(--dt2-coral); }
.dt2-heat i[data-day]:hover { box-shadow: 0 0 0 1.5px var(--dt2-text); }
.dt2-heat-clip { padding: 3px; margin: -3px; }
.dt2-today-log[data-waiting] > .dt2-today-facts, .dt2-today-log[data-waiting] .dt2-heat-foot { visibility: hidden; }
.dt2-heat-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0; color: var(--dt2-muted); font-size: 13px; }
.dt2-heat-key { flex: none; display: flex; align-items: center; gap: 3px; font-size: 12px; }
.dt2-heat-key > i:first-of-type { margin-left: 4px; } .dt2-heat-key > i:last-of-type { margin-right: 4px; }
.dt2-today-facts { display: grid; align-content: center; gap: 14px; padding-left: 32px; border-left: 0.5px solid var(--dt2-line); }
.dt2-today-fact p { margin: 0; color: var(--dt2-muted); font-size: 12px; line-height: 1.5; }
.dt2-today-fact .dt2-today-big { color: var(--dt2-text); font-family: Montserrat, var(--dsw-font-family, system-ui); font-size: 26px; font-weight: 600; line-height: 1.3; }
.dt2-today-big small { margin-left: 4px; font-family: var(--dsw-font-family, system-ui); font-size: 14px; font-weight: 500; }

/* 模型发布：上面一张能翻的卡，下面按日子排开的点 */
.dt2-line-0 { --n: var(--dt2-accent); --n-ink: var(--dt2-accent-ink); } .dt2-line-1 { --n: var(--dt2-teal); --n-ink: var(--dt2-teal); } .dt2-line-2 { --n: var(--dt2-amber); --n-ink: var(--dt2-amber-ink); } .dt2-line-3 { --n: var(--dt2-coral); --n-ink: var(--dt2-coral-ink); }
.dt2-releases { grid-column: 1 / -1; display: grid; gap: 4px; margin: 4px -10px -6px; padding: 16px 10px 0; border-top: 0.5px solid var(--dt2-line); }
.dt2-release { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: end; gap: 8px 28px; padding: 0 10px; overflow: hidden; }
.dt2-release p { margin: 0; color: var(--dt2-muted); font-size: 12px; line-height: 1.5; }
.dt2-release-name h2 { margin: 0; color: var(--n-ink); font-family: Montserrat, var(--dsw-font-family, system-ui); font-size: 24px; font-weight: 600; line-height: 1.35; letter-spacing: -0.01em; overflow-wrap: anywhere; transition: color 200ms; }
.dt2-release-name > p:last-child { color: var(--dt2-text); font-size: 14px; }
.dt2-release-age { text-align: right; } .dt2-release .dt2-today-big { color: var(--dt2-text); font-family: Montserrat, var(--dsw-font-family, system-ui); font-size: 30px; font-weight: 600; line-height: 1.2; }
.dt2-release[data-way] > div { animation: dt2-flip 300ms var(--dt2-out); } .dt2-release[data-way="older"] > div { --way: -18px; } .dt2-release[data-way="newer"] > div { --way: 18px; }
@keyframes dt2-flip { from { opacity: 0; transform: translateX(var(--way)); } to { opacity: 1; transform: none; } }
.dt2-release-bar { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px; }
.dt2-release-line { position: relative; height: 44px; border-radius: 12px; } .dt2-release-line::before { content: ''; position: absolute; left: 0; right: 0; top: 17px; height: 2px; border-radius: 2px; background: var(--dt2-hover); }
.dt2-release-line > i { position: absolute; top: 18px; width: 18px; height: 30px; margin: -15px 0 0 -9px; cursor: pointer; } .dt2-release-line > i::after { content: ''; position: absolute; left: 5px; top: 11px; width: 8px; height: 8px; border-radius: 50%; corner-shape: round; background: var(--n); box-shadow: 0 0 0 2px var(--dt2-raised); transition: transform 220ms var(--dt2-spring); }
.dt2-release-line > i:hover::after { transform: scale(1.4); } .dt2-release-line > i[data-now] { z-index: 1; } .dt2-release-line > i[data-now]::after { transform: scale(1.9); }
.dt2-release-year { position: absolute; top: 12px; padding: 18px 0 0 5px; border-left: 1px solid var(--dt2-line); color: var(--dt2-muted); font-size: 11px; line-height: 14px; font-variant-numeric: tabular-nums; }

/* 接着上次：细细一行 */
.dt2-resume { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; gap: 8px; margin-top: -24px; padding: 4px 14px 4px 4px; border-radius: 20px; background: var(--dt2-hover); }
.dt2-resume-open { display: grid; grid-template-columns: 76px minmax(0, 1fr); align-items: center; gap: 0 16px; padding: 6px; border: 0; border-radius: 16px; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; } .dt2-resume-open:hover { background: var(--dt2-press); } .dt2-resume-open > .dt2-art { grid-row: 1 / 3; }
.dt2-resume .dt2-art { height: 47.5px; border-radius: 12px; }
.dt2-resume-name { align-self: end; font-size: 15px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dt2-resume-at { align-self: start; color: var(--dt2-muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

/* 今日回顾：一叠卡片，点开一张张答 */
.dt2-recall { display: grid; grid-template-columns: 76px minmax(0, 1fr) auto; align-items: center; gap: 16px; margin-top: -30px; padding: 10px 14px 10px 10px; border-radius: 20px; background: var(--dt2-hover); }
.dt2-recall h2 { margin: 0; font-size: 15px; font-weight: 600; } .dt2-recall p { margin: 0; color: var(--dt2-muted); font-size: 13px; }
.dt2-fan { position: relative; display: block; width: 76px; height: 48px; } .dt2-fan > :is(i, b) { position: absolute; left: 22px; top: 2px; width: 32px; height: 43px; border-radius: 8px; transition: transform 320ms var(--dt2-spring); }
.dt2-fan > i { background: var(--dt2-amber-mark); transform: rotate(-14deg) translate(-9px, 1px); } .dt2-fan > i + i { background: color-mix(in srgb, var(--dt2-coral) 55%, var(--dt2-raised)); transform: rotate(13deg) translate(9px, 1px); }
.dt2-fan > b { display: grid; place-items: center; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); color: var(--dt2-accent-ink); font-family: Montserrat, var(--dsw-font-family, system-ui); font-size: 17px; }
.dt2-fan[data-empty] > i { opacity: 0.4; } .dt2-fan[data-empty] > b { color: var(--dt2-green); }
@media (hover: hover) and (pointer: fine) { .dt2-recall:hover .dt2-fan:not([data-empty]) > i { transform: rotate(-22deg) translate(-13px, 0); } .dt2-recall:hover .dt2-fan:not([data-empty]) > i + i { transform: rotate(21deg) translate(13px, 0); } .dt2-recall:hover .dt2-fan:not([data-empty]) > b { transform: translateY(-3px); } }
.dt2-recall-page { display: flex; flex-direction: column; overflow: hidden; } .dt2-recall-page > .dt2-course { flex: 1 1 0; }
.dt2-deck { position: relative; isolation: isolate; }
.dt2-deck::before, .dt2-deck::after { content: ''; position: absolute; z-index: -1; left: 0; right: 0; bottom: -9px; height: 60px; margin: 0 14px; border-radius: 26px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); } .dt2-deck::before { bottom: -17px; margin: 0 28px; }
.dt2-deck[data-left="0"]::before, .dt2-deck[data-left="0"]::after, .dt2-deck[data-left="1"]::before { display: none; }
.dt2-recall-from { display: flex; align-items: center; gap: 8px; min-width: 0; margin-left: auto; } .dt2-recall-from > .dt2-art { flex: none; width: 34px; height: 22px; border-radius: 6px; } .dt2-recall-from > span:last-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dt2-recall-due { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 14px; margin-top: 6px; color: var(--dt2-muted); font-size: 13px; }
.dt2-recall-done { display: grid; grid-template-columns: auto minmax(0, 420px); align-items: center; justify-content: center; gap: 20px 44px; margin: auto; padding: 32px; } .dt2-recall-done > .dt2-tutor { height: 300px; margin: 0; }
.dt2-recall-done h2 { margin: 0 0 10px; font-size: 26px; font-weight: 600; line-height: 1.35; } .dt2-recall-done .dt2-cq-row { flex-wrap: wrap; margin: 0 0 10px; } .dt2-recall-done .dt2-row { margin-top: 24px; }
.dt2-week { margin: 22px 0 0; padding: 14px 18px 12px; border-radius: 20px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); } .dt2-week > figcaption { color: var(--dt2-muted); font-size: 13px; }
.dt2-week > ol { display: grid; grid-template-columns: repeat(7, 1fr); align-items: end; gap: 8px; min-height: 92px; margin: 0; padding: 0; list-style: none; } .dt2-week li { display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 12px; font-variant-numeric: tabular-nums; } .dt2-week li > small { color: var(--dt2-muted); font-size: 12px; } .dt2-week li > i { width: 22px; border-radius: 7px; background: var(--dt2-accent); } .dt2-week li[data-count="0"] > i { background: var(--dt2-press); }

/* 说一个新主题：和宿主的输入框一个样子 */
.dt2-composer { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 8px; border-radius: 26px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); transition: box-shadow 240ms; }
.dt2-composer:hover { box-shadow: var(--dt2-lift-3); }
.dt2-composer:has(.dt2-composer-text:focus) { box-shadow: 0 0 0 1.5px var(--dt2-accent), 0 16px 40px -16px rgba(65, 118, 230, 0.4); }
.dt2-material { display: flex; align-items: center; gap: 8px; margin: 0; padding: 4px 4px 4px 14px; border-radius: 16px; background: var(--dt2-tint); color: var(--dt2-accent-ink); font-size: 13px; } .dt2-material > :is(svg, span, button) { flex: none; } .dt2-material > b { flex: 1; min-width: 0; overflow: hidden; color: var(--dt2-text); font-weight: 600; text-overflow: ellipsis; white-space: nowrap; }
.dt2-composer-ask { display: flex; align-items: flex-end; gap: 8px; }
.dt2-composer-text { flex: 1; min-width: 0; field-sizing: content; min-height: 56px; max-height: 140px; padding: 14px 10px 10px 14px; border: 0; background: none; color: inherit; font: inherit; font-size: 17px; line-height: 1.6; resize: none; }
.dt2-composer .dt2-composer-text:focus-visible { outline: none; }
.dt2-composer-text::placeholder, .dt2-input::placeholder { color: var(--dt2-faint); opacity: 1; }
.dt2-composer-go { min-height: 42px; margin: 0 4px 7px 0; padding: 0 24px; border-radius: 14px; font-size: 14px; }
/* 放教材和资料：一份一张卡，左边一本薄薄的书，右边是它的目录 */
.dt2-papers { display: flex; flex-direction: column; gap: 8px; margin-bottom: 4px; } .dt2-papers > ul { display: flex; flex-direction: column; gap: 8px; margin: 0; padding: 0; list-style: none; }
.dt2-papers-put { display: flex; align-items: center; gap: 4px 10px; min-width: 0; } .dt2-papers-put > .dt2-btn { flex: none; border-radius: 14px; } .dt2-papers-put > .dt2-btn-quiet { color: var(--dt2-accent-ink); } .dt2-papers-put > small { min-width: 0; color: var(--dt2-muted); font-size: 12px; line-height: 1.5; }
.dt2-paper-head a, .dt2-lesson-book a { color: var(--dt2-accent-ink); } .dt2-web { display: grid; gap: 8px; min-width: 0; } .dt2-web > .dt2-btn { justify-self: start; border-radius: 14px; color: var(--dt2-accent-ink); }
.dt2-web-panel { display: grid; gap: 14px; min-width: 0; padding: 14px 16px 16px; border-radius: 18px; background: var(--dt2-raised); box-shadow: inset 0 0 0 1px var(--dt2-line); text-align: left; } .dt2-web-panel small { color: var(--dt2-muted); font-size: 12px; line-height: 1.6; } .dt2-web-panel a { color: var(--dt2-accent-ink); }
.dt2-web-ask { display: flex; gap: 8px; } .dt2-web-ask > .dt2-btn { flex: none; } .dt2-web-panel h4 { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; margin: 0 0 4px; font-size: 13px; font-weight: 600; } .dt2-web-panel h4 > a { font-size: 12px; font-weight: 400; }
.dt2-web-panel ul { display: grid; margin: 0; padding: 0; list-style: none; } .dt2-web-item { display: flex; align-items: center; justify-content: space-between; gap: 8px 16px; padding: 10px 0; border-top: 1px solid var(--dt2-line); } .dt2-web-item > div { display: grid; gap: 2px; min-width: 0; } .dt2-web-item b { font-size: 14px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; } .dt2-web-item p { margin: 0; color: var(--dt2-muted); font-size: 12px; line-height: 1.6; overflow-wrap: anywhere; } .dt2-web-item > span { display: flex; flex: none; align-items: center; gap: 12px; font-size: 12px; }
.dt2-web-paid { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 14px; background: var(--dt2-amber-tint); } .dt2-web-paid > .dt2-btn { flex: none; } .dt2-web-paid > p { min-width: 0; margin: 0; color: var(--dt2-amber-ink); font-size: 12px; line-height: 1.65; } .dt2-web-paid bdi { overflow-wrap: anywhere; }
.dt2-papers-note { margin: 0; padding: 10px 16px; border-radius: 16px; background: var(--dt2-amber-tint); color: var(--dt2-amber-ink); font-size: 13px; }
.dt2-papers-kept { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 0 8px 6px 14px; } .dt2-papers-kept > small { margin-right: 4px; color: var(--dt2-muted); font-size: 12px; }
.dt2-kept { display: inline-flex; align-items: center; border-radius: 99px; box-shadow: inset 0 0 0 1px var(--dt2-line); color: var(--dt2-muted); font-size: 12px; } .dt2-kept > button { display: grid; place-items: center; min-height: 28px; padding: 0 9px 0 4px; border: 0; border-radius: 99px; background: none; color: inherit; font: inherit; cursor: pointer; } .dt2-kept > button:first-child { padding: 0 2px 0 12px; } .dt2-kept > button:hover:not(:disabled) { color: var(--dt2-text); } .dt2-kept > button:disabled { opacity: 0.3; cursor: default; }
.dt2-paper { display: grid; grid-template-columns: 82px minmax(0, 1fr) auto; grid-template-rows: auto 1fr; align-items: start; gap: 4px 20px; padding: 16px 10px 14px 18px; border-radius: 20px; background: var(--dt2-hover); animation: dt2-unfold 260ms var(--dt2-out); } .dt2-paper[data-dt2-paper="failed"] { background: var(--dt2-coral-tint); }
.dt2-paper-front { grid-row: 1 / span 2; display: grid; place-items: center; align-content: center; gap: 7px; box-sizing: border-box; width: 78px; aspect-ratio: 1 / 1.414; overflow: hidden; border-radius: 2px 6px 6px 2px; background: #fff; color: #81858c; box-shadow: 0 0 0 0.5px rgba(31, 53, 110, 0.22), 2px 2px 0 -0.5px #fff, 2px 2px 0 rgba(31, 53, 110, 0.2), 4px 4px 0 -0.5px #fff, 4px 4px 0 rgba(31, 53, 110, 0.2), 0 14px 22px -12px rgba(31, 53, 110, 0.55); transform: rotate(-2.2deg); } .dt2-paper-front[data-wide] { border-radius: 4px; } .dt2-paper-front > img { display: block; width: 100%; height: 100%; }
.dt2-folder-front { aspect-ratio: 1 / 1.1; border-radius: 12px; background: var(--dt2-tint-2); color: var(--dt2-accent-ink); box-shadow: 0 0 0 0.5px var(--dt2-tint-line), 0 8px 18px -12px rgba(31, 53, 110, 0.45); transform: none; }
.dt2-folder-pick > .dt2-paper-head { grid-column: 2 / -1; }
.dt2-toc-row[data-disabled] { opacity: 0.45; cursor: default; } .dt2-toc-row[data-disabled]:hover { background: none; } .dt2-toc-row[data-disabled] > input { cursor: default; }
.dt2-folder-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 10px; }
.dt2-paper-front > i { width: 62%; height: 5px; border-radius: 9px; background: #dfe3ec; transform-origin: 0 50%; animation: dt2-paper-read 1500ms var(--dt2-inout) infinite; } .dt2-paper-front > i:nth-child(2) { animation-delay: 160ms; } .dt2-paper-front > i:nth-child(3) { width: 40%; justify-self: start; margin-left: 19%; animation-delay: 320ms; }
.dt2-paper-bar { display: block; width: min(260px, 100%); height: 4px; margin-top: 8px; overflow: hidden; border-radius: 9px; background: var(--dt2-press); } .dt2-paper-bar > i { display: block; height: 100%; border-radius: 9px; background: var(--dt2-accent); transition: width 400ms var(--dt2-out); }
/* 拍歪的照片在这里正过来 */
/* 扫描的要先认字：说清楚几页、请谁认。正在认的时候，一道光从封面上扫过去 */
.dt2-scan { grid-column: 2 / -1; display: grid; justify-items: start; gap: 8px; min-width: 0; margin: 8px 8px 4px 0; } .dt2-scan[data-whole] { margin-top: 10px; padding: 12px 16px 14px; border-radius: 4px 16px 16px 16px; background: var(--dt2-raised); box-shadow: 0 0 0 0.5px var(--dt2-line), 0 10px 22px -18px rgba(31, 53, 110, 0.5); }
.dt2-scan > p { margin: 0; font-size: 13px; line-height: 1.6; } .dt2-scan[data-whole] > p:first-child { font-size: 14px; } .dt2-scan > p[role="alert"] { color: var(--dt2-coral-ink); } .dt2-scan > small { color: var(--dt2-muted); font-size: 12px; line-height: 1.6; } .dt2-scan .dt2-paper-bar { margin-top: 0; }
.dt2-scan-ways { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; } .dt2-scan-ways > .dt2-btn { min-height: 34px; font-size: 13px; }
.dt2-paper-front[data-busy] { position: relative; } .dt2-paper-front[data-busy]::after { content: ''; position: absolute; inset: 0; background: linear-gradient(transparent, rgba(77, 107, 254, 0.3) 46%, rgba(77, 107, 254, 0.75) 50%, transparent 51%) 0 0 / 100% 220% no-repeat; animation: dt2-scan 2400ms var(--dt2-inout) infinite; } @keyframes dt2-scan { from { background-position: 0 100%; } to { background-position: 0 -10%; } }
.dt2-paper-front[data-photo] { animation: dt2-straighten 900ms var(--dt2-inout) 200ms backwards; } @keyframes dt2-straighten { 0% { transform: perspective(300px) rotateX(24deg) rotateZ(-11deg) scale(0.86); filter: brightness(0.7) sepia(0.4); } 100% { transform: none; } }
@keyframes dt2-paper-read { 0% { transform: scaleX(0); } 45%, 70% { transform: scaleX(1); } 100% { transform: scaleX(1); opacity: 0; } }
.dt2-paper-head { min-width: 0; padding-top: 2px; } .dt2-paper-head > b { display: block; overflow: hidden; font-size: 15px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; } .dt2-paper-head > p { margin: 0; color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; } .dt2-paper-head [data-none] { color: var(--dt2-amber-ink); font-weight: 600; }
.dt2-toc { grid-column: 2 / -1; min-width: 0; } .dt2-toc-ask { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 8px 12px 2px 0; font-size: 13px; }
.dt2-toc ul { margin: 0; padding: 0; list-style: none; } .dt2-toc > ul { max-height: 320px; margin-left: -8px; padding: 2px 8px 2px 0; overflow: auto; overscroll-behavior: contain; } .dt2-toc ul ul { padding-left: 28px; font-size: 13px; }
.dt2-toc-line { display: grid; grid-template-columns: minmax(0, 1fr) 28px; align-items: center; } .dt2-toc li li { padding-right: 28px; } .dt2-toc-more { min-width: 28px; width: 28px; min-height: 28px; height: 28px; padding: 0; color: var(--dt2-muted); } .dt2-toc-more > svg { transition: transform 220ms var(--dt2-out); } .dt2-toc-more[aria-expanded="true"] > svg { transform: rotate(90deg); }
.dt2-toc-row { position: relative; display: flex; align-items: center; gap: 10px; min-height: 32px; padding: 0 8px; border-radius: 10px; cursor: pointer; } .dt2-toc-row:hover { background: var(--dt2-hover); } .dt2-toc-row > input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; } .dt2-toc-row:has(input:focus-visible) { outline: 2px solid var(--dt2-accent); }
.dt2-toc-box { flex: none; display: grid; place-items: center; box-sizing: border-box; width: 18px; height: 18px; border: 1.5px solid var(--dt2-faint); border-radius: 6px; background: var(--dt2-raised); color: #fff; transition: background-color 160ms, border-color 160ms; } .dt2-toc-row:is([data-ticked="all"], [data-ticked="some"]) > .dt2-toc-box { border-color: #f59a23; background: #f59a23; } .dt2-toc-row[data-ticked="some"] > .dt2-toc-box::before { content: ''; width: 8px; height: 2.4px; border-radius: 2px; background: #fff; }
.dt2-toc-name { flex: 1; display: flex; align-items: baseline; min-width: 0; line-height: 1.5; } .dt2-toc-name::after { content: ''; flex: 1; min-width: 18px; margin: 0 10px; border-bottom: 1.5px dotted var(--dt2-faint); opacity: 0.55; transform: translateY(-4px); }
.dt2-toc-name > span { min-width: 0; overflow-wrap: anywhere; } .dt2-toc-name b { padding: 0 3px; font-weight: inherit; box-decoration-break: clone; -webkit-box-decoration-break: clone; background: linear-gradient(var(--dt2-amber-mark), var(--dt2-amber-mark)) 0 88% / 0% 46% no-repeat; transition: background-size 340ms var(--dt2-out); } .dt2-toc-row[data-ticked="all"] .dt2-toc-name b { background-size: 100% 46%; } .dt2-toc-row > small { flex: none; color: var(--dt2-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.dt2-paper-head > .dt2-seg { margin-top: 8px; } .dt2-paper-head > .dt2-seg > .dt2-seg-item { min-height: 26px; font-size: 13px; }
.dt2-snips { grid-column: 2 / -1; min-width: 0; } .dt2-snips > p { margin: 8px 0 0; font-size: 14px; font-weight: 600; } .dt2-snips > small { display: block; margin-top: 10px; color: var(--dt2-muted); font-size: 13px; line-height: 1.6; }
body[data-ds-dark-theme] .dt2-snips > div { filter: brightness(0.9); } .dt2-snips > div { display: flex; margin: 10px 12px 0 0; padding: 4px 0 8px; } .dt2-snips > div > span { flex: 0 1 230px; min-width: 0; height: 84px; margin-right: -26px; padding: 8px 10px; overflow: hidden; border-radius: 3px; background: #fff; box-shadow: 0 0 0 0.5px rgba(31, 53, 110, 0.24), 0 8px 18px -10px rgba(31, 53, 110, 0.55); transform: rotate(-1.4deg); animation: dt2-snipped 460ms var(--dt2-spring) backwards; } .dt2-snips > div > span:nth-child(2) { transform: translateY(4px) rotate(1.1deg); animation-delay: 90ms; } .dt2-snips > div > span:nth-child(3) { margin-right: 0; transform: translateY(1px) rotate(-0.6deg); animation-delay: 180ms; } .dt2-snips .dt2-clip { width: 360px; }
@keyframes dt2-snipped { from { opacity: 0; transform: translateY(-16px) rotate(4deg); } }
.dt2-toc-pages { grid-column: 2 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 8px 0 0; font-size: 13px; } .dt2-toc-pages > .dt2-input { width: 76px; min-height: 34px; padding: 4px 10px; }
.dt2-drop { position: absolute; z-index: 3; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; border: 2px dashed #f59a23; border-radius: inherit; background: color-mix(in srgb, var(--dt2-amber-tint) 40%, var(--dt2-raised)); color: var(--dt2-amber-ink); text-align: center; pointer-events: none; } .dt2-drop > b { color: var(--dt2-text); font-size: 17px; } .dt2-drop > span { color: var(--dt2-muted); font-size: 13px; }
/* 三种学法 */
.dt2-kinds { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; margin: 0; padding: 0; border: 0; }
.dt2-kind { position: relative; display: flex; align-items: center; gap: 12px; min-height: 62px; padding: 10px 14px; border-radius: 18px; background: var(--dt2-hover); color: var(--dt2-muted); cursor: pointer; transition: background-color 160ms, box-shadow 160ms, transform 160ms var(--dt2-out); }
.dt2-kind:hover { background: var(--dt2-press); }
.dt2-kind:active { transform: scale(0.985); }
.dt2-kind > svg { flex: none; }
.dt2-kind > span { display: flex; flex-direction: column; min-width: 0; }
.dt2-kind b { color: var(--dt2-text); font-size: 14px; font-weight: 600; } .dt2-kind small { font-size: 12px; line-height: 1.5; }
.dt2-kind input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
.dt2-kind:has(input:checked) { background: var(--dt2-tint-2); box-shadow: inset 0 0 0 1.5px var(--dt2-accent); }
.dt2-kind:has(input:checked) > svg { color: var(--dt2-accent-ink); }
.dt2-kind:has(input:focus-visible) { outline: 2px solid var(--dt2-accent); outline-offset: 2px; }
@keyframes dt2-unfold { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }

/* 试听课：左边的小白板真的在讲 */
.dt2-sample { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); margin-top: 36px; border-radius: 28px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-2); overflow: hidden; }
.dt2-peek { position: relative; height: 302px; display: flex; flex-direction: column; background: var(--dt2-board); cursor: pointer; }
.dt2-peek > * { pointer-events: none; }
.dt2-peek .dt2-wb-root { flex: 1 1 0; }
.dt2-peek .dt2-wb-board { overflow: hidden; }
.dt2-peek .dt2-wb-sheet { padding: 24px 22px 200px; }
.dt2-peek .dt2-wb-group { gap: 110px; }
.dt2-peek .dt2-wb-group-head { display: none; }
.dt2-peek .dt2-wb-figure:has(.dt2-wb-axis) { zoom: 0.82; }
.dt2-peek-say { flex: none; display: flex; align-items: center; gap: 8px; min-height: 44px; margin: 0 12px 12px; padding: 6px 12px; border-radius: 16px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); font-size: 13px; line-height: 1.45; }
.dt2-peek-say .dt2-face { flex: none; }
.dt2-sample-body { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; padding: 28px; }
.dt2-sample-title { margin: 0 0 6px; font-size: 20px; font-weight: 600; line-height: 1.4; text-wrap: balance; }
.dt2-sample-body .dt2-btn { margin-top: 20px; }
.dt2-home-sample { align-self: center; }
.dt2-about-open { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px; align-self: flex-end; margin-bottom: -36px; position: relative; z-index: 1; }
.dt2-about { box-sizing: border-box; width: min(420px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); margin: auto; padding: 0; overflow: auto; border: 0.5px solid var(--dt2-line); border-radius: 20px; background: var(--dt2-bg); color: var(--dt2-text); }
.dt2-about::backdrop { background: rgb(0 0 0 / 0.4); }
.dt2-about-body { display: grid; gap: 24px; padding: 20px 24px 24px; } .dt2-about-body > header { display: flex; align-items: center; justify-content: space-between; margin-right: -8px; }
.dt2-about h2 { margin: 0; font-size: 20px; font-weight: 600; } .dt2-about h2 small { margin-left: 8px; color: var(--dt2-muted); font-size: 13px; font-weight: 500; }
.dt2-about h3 { margin: 0 0 6px; font-size: 15px; font-weight: 600; } .dt2-about p { margin: 0; font-size: 14px; line-height: 1.6; }
.dt2-about-group { display: grid; justify-items: center; gap: 8px; text-align: center; } .dt2-about-group img { display: block; padding: 8px; border-radius: 12px; background: #fff; } .dt2-about-group small { color: var(--dt2-muted); font-size: 12px; line-height: 1.5; }
.dt2-about-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; } .dt2-about a.dt2-btn { text-decoration: none; }
.dt2-model { gap: 18px; } .dt2-model > p:empty { display: none; } .dt2-model-open { min-width: 0; max-width: 260px; } .dt2-model-open > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dt2-about .dt2-about-credit { color: var(--dt2-muted); font-size: 12px; }
.dt2-home-credit { margin: 0; color: var(--dt2-muted); font-size: 12px; line-height: 1.6; text-align: center; }

.dt2-ideas { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-top: 36px; }
.dt2-ideas-h { grid-column: 1 / -1; margin: 0; color: var(--dt2-muted); font-size: 13px; }
.dt2-idea { display: flex; flex-direction: column; width: 100%; padding: 0; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; transition: transform 200ms var(--dt2-out); }
.dt2-idea:active { transform: scale(0.98); }
.dt2-idea .dt2-art { width: 100%; aspect-ratio: 8 / 5; border-radius: 18px; transition: box-shadow 260ms, transform 260ms var(--dt2-out); }
.dt2-idea > span:last-child { margin: 10px 4px 0; font-weight: 500; line-height: 1.45; }
@media (hover: hover) and (pointer: fine) { .dt2-idea:hover .dt2-art { transform: translateY(-3px); box-shadow: 0 16px 30px -14px color-mix(in srgb, var(--dt2-art-ink) 50%, transparent); } }

.dt2-shelf-head { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 18px; margin-bottom: 16px; } .dt2-shelf-head > .dt2-home-h { margin: 0; }
.dt2-shelf-kinds { display: flex; flex-wrap: wrap; gap: 6px; }
.dt2-kind-chip { display: inline-flex; align-items: center; gap: 6px; min-height: 30px; padding: 0 12px; border: 0; border-radius: 99px; background: none; box-shadow: inset 0 0 0 1px var(--dt2-line); color: var(--dt2-muted); font: inherit; font-size: 13px; cursor: pointer; } .dt2-kind-chip:hover { background: var(--dt2-hover); color: var(--dt2-text); }
.dt2-kind-chip small { font-size: 12px; font-variant-numeric: tabular-nums; } .dt2-kind-chip[aria-pressed="true"] { background: var(--dt2-tint); box-shadow: none; color: var(--dt2-accent-ink); font-weight: 600; }
.dt2-search { position: relative; flex: 0 1 220px; margin-left: auto; } .dt2-search > svg { position: absolute; left: 11px; top: 50%; color: var(--dt2-muted); transform: translateY(-50%); pointer-events: none; } .dt2-search > .dt2-input { min-height: 34px; padding: 4px 10px 4px 34px; border-radius: 99px; font-size: 13px; }

/* 一门学科一条：左边封面，右边是学过的几门，名字、进度、时间上下对齐 */
.dt2-binders { display: flex; flex-direction: column; gap: 12px; }
.dt2-binder { display: grid; grid-template-columns: 132px minmax(0, 1fr); align-items: start; gap: 0 14px; padding: 10px; border-radius: 24px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); } .dt2-binder > .dt2-art { grid-row: 1 / span 3; width: 132px; aspect-ratio: 8 / 5; border-radius: 16px; } .dt2-binder > :not(.dt2-art) { grid-column: 2; }
.dt2-binder > header { display: flex; align-items: baseline; gap: 10px; padding: 4px 12px 2px; }
.dt2-binder h3 { margin: 0; color: var(--dt2-muted); font-size: 13px; font-weight: 600; } .dt2-binder > header small { color: var(--dt2-muted); font-size: 12px; font-variant-numeric: tabular-nums; }
.dt2-binder ul { margin: 0; padding: 0; list-style: none; }
.dt2-topic { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; border-radius: 16px; } .dt2-topic:hover, .dt2-topic:focus-within { background: var(--dt2-hover); } .dt2-topic > .dt2-input { grid-column: 1 / -1; margin: 6px; width: auto; }
.dt2-topic-open { display: grid; grid-template-columns: 16px minmax(0, 1fr) 96px 178px 74px; align-items: center; gap: 2px 14px; width: 100%; min-height: 42px; padding: 8px 0 8px 12px; border: 0; background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; } .dt2-topic-open > svg { color: var(--dt2-accent); } .dt2-topic[data-done] .dt2-topic-open > svg { color: var(--dt2-green); }
.dt2-topic-title { font-size: 14px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; }
.dt2-topic-at, .dt2-topic-open > time { min-width: 0; overflow: hidden; color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; text-overflow: ellipsis; white-space: nowrap; } .dt2-topic-open > time { text-align: right; }
.dt2-topic-steps { grid-column: 3; display: flex; gap: 2px; } .dt2-topic-at { grid-column: 4; } .dt2-topic-open > time { grid-column: 5; } .dt2-topic-steps > i { flex: 1; max-width: 26px; height: 4px; border-radius: 99px; background: var(--dt2-tint-line); } .dt2-topic-steps > i[data-on] { background: var(--dt2-accent); }
.dt2-row-menu { position: relative; } .dt2-row-menu > .dt2-btn { color: var(--dt2-muted); opacity: 0; } .dt2-topic:hover .dt2-row-menu > .dt2-btn, .dt2-row-menu > .dt2-btn:focus-visible, .dt2-row-menu[data-open="true"] > .dt2-btn { opacity: 1; }
@media (hover: none) { .dt2-row-menu > .dt2-btn { opacity: 1; } }
.dt2-menu { position: absolute; z-index: 5; right: 4px; top: calc(100% - 4px); display: flex; flex-direction: column; min-width: 148px; padding: 6px; border-radius: 16px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-3); animation: dt2-unfold 160ms var(--dt2-out); } .dt2-menu > .dt2-btn { justify-content: flex-start; font-weight: 400; }
.dt2-binder-all { width: 100%; }

/* 删掉以前问一句；删完底下留一条能撤销；最近删除里一行一个 */
.dt2-remove-ask { display: flex; flex-direction: column; gap: 6px; width: min(300px, 74vw); box-sizing: border-box; padding: 10px 10px 8px; text-align: left; white-space: normal; } .dt2-remove-ask > b { font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; } .dt2-remove-ask > p { margin: 0; font-size: 13px; line-height: 1.6; } .dt2-remove-ask > p:not(.dt2-error) { color: var(--dt2-muted); } .dt2-remove-ask > .dt2-row { margin-top: 6px; }
.dt2-remove { margin-top: 28px; } .dt2-remove > .dt2-btn { margin-left: -14px; } .dt2-remove > .dt2-remove-ask { width: min(420px, 100%); padding: 16px 18px; border-radius: 20px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-1); }
.dt2-topic-gone { grid-template-columns: minmax(0, 1fr) auto auto auto; gap: 2px 10px; min-height: 42px; padding: 4px 4px 4px 12px; } .dt2-topic-gone > .dt2-topic-title { grid-column: 1; color: var(--dt2-muted); } .dt2-topic-gone > small { color: var(--dt2-muted); font-size: 13px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.dt2-row-ask { position: relative; } .dt2-shelf-note { margin: -4px 0 14px; font-size: 13px; line-height: 1.6; }
.dt2-removed { position: sticky; z-index: 6; bottom: 20px; display: flex; align-items: center; gap: 10px; width: fit-content; max-width: calc(100% - 40px); box-sizing: border-box; margin: 0 auto 20px; padding: 10px 18px; border-radius: 99px; background: var(--dt2-raised); box-shadow: var(--dt2-lift-3); font-size: 13px; animation: dt2-unfold 200ms var(--dt2-out); } .dt2-removed > svg { flex: none; color: var(--dt2-muted); } .dt2-removed > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .dt2-removed > .dt2-btn-link { flex: none; }
.dt2-gone-board { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; height: 100%; padding: 32px; text-align: center; } .dt2-gone-board > p { margin: 0; line-height: 1.7; }

@container dt2-home (max-width: 760px) {
  .dt2-home-body { padding: calc(20px + min(36px, var(--dsh-frame-leading-clearance, 0px))) 20px 56px; gap: 36px; }
  .dt2-today-top { gap: 20px; padding: 0 4px; } .dt2-today-date { font-size: 30px; } .dt2-tutor { height: 210px; } .dt2-bubble blockquote { font-size: 17px; }
  .dt2-today-log { grid-template-columns: minmax(0, 1fr); padding: 18px; }
  .dt2-today-facts { grid-template-columns: 1fr 1fr; padding: 14px 0 0; border-left: 0; border-top: 0.5px solid var(--dt2-line); }
  .dt2-release { grid-template-columns: minmax(0, 1fr); } .dt2-release-age { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; text-align: left; } .dt2-release-name h2 { font-size: 20px; }
  .dt2-resume { margin-top: -16px; } .dt2-recall { margin-top: -24px; }
  .dt2-recall-done { grid-template-columns: minmax(0, 460px); padding: 20px; } .dt2-recall-done > .dt2-tutor { justify-self: center; height: 200px; }
  .dt2-binder { grid-template-columns: 72px minmax(0, 1fr); gap: 0 6px; } .dt2-binder > .dt2-art { width: 72px; border-radius: 12px; } .dt2-topic-open { grid-template-columns: 16px minmax(0, 1fr) auto; gap: 1px 10px; } .dt2-topic-title { grid-column: 2 / -1; } .dt2-topic-steps { display: none; } .dt2-topic-at { grid-column: 2; } .dt2-topic-open > time { grid-column: 3; }
  .dt2-search { flex: 1 1 100%; margin-left: 0; }
}
@container dt2-home (max-width: 600px) { .dt2-web-item, .dt2-web-paid { flex-direction: column; align-items: stretch; } .dt2-web-item > span { justify-content: space-between; } .dt2-paper { grid-template-columns: 54px minmax(0, 1fr) auto; gap: 4px 14px; padding: 14px 6px 12px 14px; } .dt2-paper-front { width: 52px; } .dt2-toc, .dt2-toc-pages, .dt2-scan { grid-column: 1 / -1; } .dt2-papers-put { flex-wrap: wrap; } .dt2-papers-put > small { padding: 0 14px 4px; } .dt2-sample { grid-template-columns: 1fr; } .dt2-sample-body { padding: 20px 22px 24px; } .dt2-kinds { grid-template-columns: 1fr; } .dt2-kind { min-height: 50px; } }
@container dt2-home (max-width: 480px) { .dt2-ideas { grid-template-columns: 1fr 1fr; } .dt2-idea:last-child { display: none; } .dt2-tutor { height: 150px; } .dt2-today-top { gap: 14px; } .dt2-bubble { padding: 14px 6px 6px 14px; } .dt2-bubble blockquote { font-size: 15px; } .dt2-composer-text { font-size: 16px; } .dt2-composer-ask { flex-direction: column; align-items: stretch; } .dt2-composer-go { margin: 0 0 6px; } .dt2-resume { grid-template-columns: minmax(0, 1fr); padding: 4px 4px 10px; } .dt2-resume-open { grid-template-columns: 60px minmax(0, 1fr); } .dt2-resume > .dt2-btn { margin: 0 6px; } .dt2-recall > .dt2-btn { grid-column: 1 / -1; } }
`
