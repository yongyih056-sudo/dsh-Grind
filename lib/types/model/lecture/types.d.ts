/** 白板指令的类型。zod 定义在 `schema.ts`（只给宿主端用），两边用类型测试保证一致。 */
import type { Clipping } from '../book/article.js';
import type { Cut } from '../book/exam.js';
import type { GrowAction, SceneAction } from './scene.js';
export type { GrowAction, SceneAction } from './scene.js';
/** 板书可以贴成一张便签：要记住的、举例、容易错的。不写就是普通板书。 */
export type NoteStyle = 'key' | 'example' | 'careful';
export interface WriteAction {
    type: 'write';
    id: string;
    text: string;
    style?: NoteStyle | undefined;
}
/** 一步步推下来的式子，每一步旁边写一句为什么。 */
export interface DeriveAction {
    type: 'derive';
    id: string;
    lines: {
        tex: string;
        why?: string | undefined;
    }[];
}
export type MarkStyle = 'circle' | 'highlight' | 'underline';
/** `note`：圈完在旁边手写的几个字，说明圈住的是什么。 */
/** `area`：书页上的一块插图，从左上角算起，占整页宽和高的百分之几。这时 `snippet` 是那块东西的名字。 */
export interface MarkAction {
    type: 'mark';
    target: string;
    snippet: string;
    style: MarkStyle;
    note?: string | undefined;
    area?: {
        x: number;
        y: number;
        w: number;
        h: number;
    } | undefined;
}
/** 划掉板上讲错的东西。`snippet` 是便签里的几个字；不写就是整样都错了。 */
export interface CrossAction {
    type: 'cross';
    target: string;
    snippet?: string | undefined;
}
export interface DiagramNode {
    id: string;
    label: string;
    row: number;
    col: number;
    value?: string | undefined;
}
export interface DiagramEdge {
    from: string;
    to: string;
    label?: string | undefined;
}
export interface DiagramAction {
    type: 'diagram';
    id: string;
    nodes: DiagramNode[];
    edges: DiagramEdge[];
}
export interface SendAction {
    type: 'send';
    target: string;
    from: string;
    to: string;
    label: string;
}
export interface SetAction {
    type: 'set';
    target: string;
    node: string;
    value: string;
}
/** `xLabel`、`yLabel`：横轴、纵轴各是什么，带单位。`guess`：画之前先让学习者猜，这是导师说的那句邀请。猜不猜由学习者自己选（`guess.ts`）。 */
export interface PlotAction {
    type: 'plot';
    id: string;
    fn: string;
    xMin: number;
    xMax: number;
    label?: string | undefined;
    xLabel?: string | undefined;
    yLabel?: string | undefined;
    guess?: string | undefined;
}
/** `y`：点有多高，不写就在曲线上。`name`：同时摆几个点时各起一个名字，名字一样的是同一个点在动。`tangent`：点上带一条切线，滑动时跟着转。 */
export interface PointAction {
    type: 'point';
    target: string;
    x: number;
    y?: number | undefined;
    name?: string | undefined;
    label?: string | undefined;
    tangent?: boolean | undefined;
}
/** 在同一张图上再画一条曲线。 */
export interface CurveAction {
    type: 'curve';
    target: string;
    fn: string;
    label?: string | undefined;
}
/** 把曲线和横轴之间的一段涂上色。 */
export interface AreaAction {
    type: 'area';
    target: string;
    from: number;
    to: number;
    label?: string | undefined;
}
/**
 * 坐标平面上的一支箭头（或一个点）。`x`、`y` 是它自己的分量；`from` 说它从哪支箭头的尖上出发，不写就从原点出发。
 * `combo` 说它是别的箭头的几倍加起来，坐标由程序算。
 */
export interface PlaneVector {
    name: string;
    x?: number | undefined;
    y?: number | undefined;
    combo?: {
        of: string;
        by: number;
    }[] | undefined;
    from?: string | undefined;
    as?: 'arrow' | 'point' | undefined;
    label?: string | undefined;
}
/** `square`：涂出单位正方形，变换时看它变成多大。 */
export interface PlaneAction {
    type: 'plane';
    id: string;
    vectors: PlaneVector[];
    square?: boolean | undefined;
    label?: string | undefined;
}
/** 加一支箭头；名字已经有了，就把它挪到新位置。 */
export interface VectorAction extends PlaneVector {
    type: 'vector';
    target: string;
}
/** 整个平面跟着矩阵变。`matrix` 按行写：[a, b, c, d] 是第一行 a b，第二行 c d。 */
export interface TransformAction {
    type: 'transform';
    target: string;
    matrix: number[];
    label?: string | undefined;
}
export type TableStyle = 'table' | 'matrix' | 'augmented';
/** 表格（第一行是表头）、矩阵，或者最后一列前面有竖线的增广矩阵。 */
export interface TableAction {
    type: 'table';
    id: string;
    rows: string[][];
    style?: TableStyle | undefined;
    label?: string | undefined;
}
/** 照亮一行、一列或一格，行列从 1 数起。表头那一行不算。 */
export interface LightAction {
    type: 'light';
    target: string;
    row?: number | undefined;
    col?: number | undefined;
}
/** 改写一行里的几格，从 `col` 开始，不写就从第一格开始。 */
export interface FillAction {
    type: 'fill';
    target: string;
    row: number;
    col?: number | undefined;
    values: string[];
}
export interface BarsAction {
    type: 'bars';
    id: string;
    items: {
        label: string;
        value: number;
    }[];
    unit?: string | undefined;
    label?: string | undefined;
    guess?: string | undefined;
}
export interface TimelineAction {
    type: 'timeline';
    id: string;
    events: {
        when: string;
        what: string;
    }[];
}
/** 关键词卡：术语、英文、严格的定义，有公式就写上公式。这一节的每个关键词都有一张，下课以后收进笔记。 */
export interface TermAction {
    type: 'term';
    id: string;
    word: string;
    en?: string | undefined;
    def: string;
    tex?: string | undefined;
}
/** 大括号：一样东西分成哪几种、由哪几块组成。 */
export interface BraceAction {
    type: 'brace';
    id: string;
    title: string;
    items: {
        label: string;
        note?: string | undefined;
    }[];
}
/** 左右对照：容易弄混的两样东西，一行说一件事。 */
export interface VersusSide {
    title: string;
    points: string[];
}
export interface VersusAction {
    type: 'versus';
    id: string;
    left: VersusSide;
    right: VersusSide;
}
/** 贴一张真实的图片。`pick` 是导师从搜到的图里挑的那一张，图存在本机（`host/lecture/pictures.ts`）。 */
export interface PictureAction {
    type: 'picture';
    id: string;
    pick: string;
    label?: string | undefined;
}
/** 学习者自己的书翻到一页，摆上白板。`focus`：先翻到有这几个字的地方。`label` 是书名和印的页码，由程序填。 */
export interface PageAction {
    type: 'page';
    id: string;
    book: string;
    page: number;
    focus?: string | undefined;
    label?: string | undefined;
}
/** 往年卷子上的一道题，剪下来摆上白板。`q` 是题的编号；`book`、`cuts`、`label` 由程序填：在哪份文件的哪几块、是哪张卷子第几题。 */
export interface ExamAction {
    type: 'exam';
    id: string;
    q: string;
    book?: string | undefined;
    cuts?: Cut[] | undefined;
    label?: string | undefined;
}
/** 论文上剪下来的一块：一张图、一张表、一条公式，或者几句原文。`cuts`、`label` 由程序填。 */
export interface ClipAction extends Clipping {
    type: 'clip';
    id: string;
    book?: string | undefined;
    part?: string | undefined;
    page?: number | undefined;
    from?: string | undefined;
    to?: string | undefined;
    cuts?: Cut[] | undefined;
    label?: string | undefined;
}
/** 编号最后是图的宽和高：图还没读出来，先按这个留好地方，画面不会跳。 */
export declare const PICK: RegExp;
/** 一张图和它的来历。来历要跟着图一起显示，这是图的授权要求的。 */
export interface Picture {
    readonly title: string;
    readonly by: string;
    readonly license: string;
    readonly page: string;
    readonly src: string;
}
/** 活模型：角度、亮暗、折射都由程序按真实规律算，导师只管挑哪一个、什么时候动它。学习者讲完也能自己动手。 */
export type Formula = 'H2O' | 'CO2' | 'H2S' | 'SO2' | 'NO2' | 'O3';
/** 夹角、没成键的电子、哪头偏正哪头偏负。 */
export type MoleculeShow = 'angle' | 'pairs' | 'charge';
export interface MoleculeAction {
    type: 'molecule';
    id: string;
    formula: Formula;
    show?: MoleculeShow[] | undefined;
    label?: string | undefined;
    guess?: string | undefined;
}
export type Wiring = 'series' | 'parallel';
/** `ohms`：每个灯泡的电阻。`out`：一开始就拧下来的灯，从 1 数起。 */
export interface CircuitAction {
    type: 'circuit';
    id: string;
    wiring: Wiring;
    volts: number;
    ohms: number[];
    out?: number[] | undefined;
    label?: string | undefined;
    guess?: string | undefined;
}
export type Medium = 'air' | 'water' | 'ice' | 'glass' | 'diamond';
/** 一束光从 `from` 射进 `to`，`angle` 是和法线的夹角。 */
export interface RayAction {
    type: 'ray';
    id: string;
    from: Medium;
    to: Medium;
    angle: number;
    label?: string | undefined;
    guess?: string | undefined;
}
/** 实验在说话时播到 at 指定的秒数或关键时刻，省略就演完整段。同一段里 tune 改条件或停在指定时刻。 */
export interface TrialFrame {
    at: string;
    setups: {
        values: number[];
        time: number;
    }[];
}
export interface PhysicsAction {
    type: 'physics';
    id: string;
    model: string;
    /** 先在图中标位置再播放。focus 只管当前一步的读数，不改条件。 */
    guess?: string | undefined;
    focus?: string | undefined;
    params?: {
        key: string;
        value: number;
    }[] | undefined;
    at?: number | string | undefined;
}
export interface TuneAction {
    type: 'tune';
    target: string;
    focus?: string | undefined;
    params?: PhysicsAction['params'];
    at?: number | string | undefined;
}
/** 动一动画好的活模型：分子用 `show`，电路用 `wiring`、`volts`、`out`，光线用 `angle`、`from`、`to`。没提到的照旧。 */
export interface AdjustAction {
    type: 'adjust';
    target: string;
    show?: MoleculeShow[] | undefined;
    wiring?: Wiring | undefined;
    volts?: number | undefined;
    out?: number[] | undefined;
    angle?: number | undefined;
    from?: Medium | undefined;
    to?: Medium | undefined;
}
/** `replies`：每个选项选了以后导师会说的话，和 `options` 一一对应；多出来的最后一句给跳过的人。选完马上就说，不用等导师现想。 */
export interface AskAction {
    type: 'ask';
    question: string;
    options?: string[] | undefined;
    replies?: string[] | undefined;
    /** 对的那一项，和选项原文一样；`none` 是没有对错。以前的课没有这一栏。 */
    answer?: string | undefined;
    /** 问的是第几个知识点；`of` 是以前哪一节的，不写就是这一节。 */
    point?: number | undefined;
    of?: string | undefined;
}
/** 把前面画过的一样东西原样摆到正在讲的这一段，不改它。 */
export interface ShowAction {
    type: 'show';
    target: string;
}
export type Action = WriteAction | DeriveAction | MarkAction | CrossAction | DiagramAction | SendAction | SetAction | PlotAction | PointAction | CurveAction | AreaAction | PlaneAction | VectorAction | TransformAction | TableAction | LightAction | FillAction | BarsAction | TimelineAction | TermAction | BraceAction | VersusAction | PictureAction | PageAction | ExamAction | ClipAction | MoleculeAction | CircuitAction | RayAction | PhysicsAction | TuneAction | AdjustAction | SceneAction | GrowAction | ShowAction | AskAction;
/** 一步：说一句话，同时在白板上做最多一个动作。 */
export interface Step {
    say: string;
    do?: Action | undefined;
}
export type Locale = 'zh' | 'en';
/** 学习者先猜的那一笔：曲线是等距的一串高度，柱子是每根多长，活模型见 `live.ts`。null 是选了直接听。 */
export type Guess = readonly number[] | null;
export type SegmentKind = 'lesson' | 'answer';
/**
 * 学习者在白板上圈住的一处。`at` 是那样板书是哪一步画的（`段 id:第几步`），`spots` 是圈住的几处的编号，用来再描出那个圈
 * （写法见 `client/lecture/circle/read.ts`）。`words` 是圈住了什么，学习者和导师看到的是同一句；`within` 是那几个字所在的一整行。
 */
/** `more`：圈得大，一次圈住了好几样，这是另外那几样各自在哪；它们叫什么都写在 `words` 里。 */
export interface Circled {
    at: string;
    spots: string[];
    words: string;
    within?: string | undefined;
    more?: {
        at: string;
        spots: string[];
    }[] | undefined;
}
/** 一小段讲课。`lesson` 按顺序往下讲，`answer` 是回答插话，插在被打断的那一步后面。 */
/** 讲法，导师用什么话讲：直接上手（专业词）、简单上手（先用好懂的话）、按书上的来。不管快慢和铺垫多少。 */
export type TeachWay = 'direct' | 'story' | 'book';
export declare const TEACH_WAYS: readonly TeachWay[];
export declare const isTeachWay: (text: string | undefined) => text is TeachWay;
/** 学法，新东西由谁先开口：听老师讲、先自己试、自己讲一遍。三种都有讲、有问、有练。 */
export type LearnWay = 'listen' | 'try' | 'tell';
export declare const LEARN_WAYS: readonly LearnWay[];
export declare const isLearnWay: (text: string | undefined) => text is LearnWay;
/** 备课卡：导师开讲一节之前先想清楚的几件事。只给导师自己看，不上板。 */
/** 课型，按学完以后能做什么分：弄懂一个道理、会解这类题、会动手做、看懂来龙去脉、用的时候想得起来。 */
export declare const LESSON_KINDS: readonly ["idea", "solve", "make", "past", "keep"];
export interface LessonCard {
    /** 哪一种课。以前的卡没有这一项。 */
    kind?: (typeof LESSON_KINDS)[number] | undefined;
    /** 学习者想办到的那件事，从头用到尾。 */
    want: string;
    /** 用老办法会卡在哪，添哪一样正好解开。 */
    stuck: string;
    /** 凭什么行，一两句大白话。 */
    because: string;
    /** 什么时候不灵。 */
    breaks?: string | undefined;
    /** 这一节的新词，和一句大白话。 */
    words: {
        word: string;
        en?: string | undefined;
        plain: string;
        def?: string | undefined;
    }[];
    /** 学习者得亲眼看见才明白的，和用什么让他看见（板书动作的名字，或者现成实验的名字）。一句话就明白的课没有。 */
    see?: {
        what: string;
        with: string;
        id?: string | undefined;
        at?: number | string | undefined;
    }[] | undefined;
    /** 最后换一个没见过的情形，让学习者做什么。 */
    try: string;
    /** 留给下一节的尾巴。 */
    next?: string | undefined;
}
/** 课后笔记：这一节学到的硬知识，跟着最后一段交上来。`words` 是关键词和严格的定义，`learned` 是结论，`careful` 是容易错的地方。 */
export interface LessonSheet {
    words: {
        word: string;
        en?: string | undefined;
        def: string;
        tex?: string | undefined;
    }[];
    learned: string[];
    careful?: string[] | undefined;
}
export interface RaisedHand {
    id: string;
    question?: string | undefined;
    asked?: Circled | undefined;
    point?: number | undefined;
    mends?: string | undefined;
}
export interface Segment {
    v: 1;
    id: string;
    sessionId: string;
    seq: number;
    kind: SegmentKind;
    title: string;
    steps: Step[];
    /** 这一段讲到了这节课的第几个知识点，从 1 数起。 */
    covers?: number[] | undefined;
    /** 第几步（从 0 数起）的画面没画出来。界面上照实说，学习者可以请导师重画。 */
    lost?: number[] | undefined;
    /** 这份 `answer` 是补讲某个知识点的，已经听完了。 */
    heard?: boolean | undefined;
    /** 整堂课到这一段结束。 */
    last?: boolean | undefined;
    /** 学习者的提问改变了安排，这一段还没讲就作废了。 */
    dropped?: boolean | undefined;
    /** 这份 `answer` 是在更正之前讲错的地方。 */
    correction?: boolean | undefined;
    /** 这份 `answer` 先给了准话，例子或者推导在下一份里。 */
    more?: boolean | undefined;
    /** 回答对应的举手 qN、自写或续答 sN。空数组是另作说明，缺失表示旧课。 */
    replyTo?: string[] | undefined;
    /** 合答时保留每个问题自己的原话、圈和知识点。 */
    answeredHands?: RaisedHand[] | undefined;
    /** 这一题在等专门补讲，和另一处举手无关。 */
    repairFor?: string | undefined;
    /** `answer` 接在哪一步后面，值是 `段 id:第几步`。由正在播放的界面定。 */
    anchor?: string | undefined;
    /** 这份 `answer` 回答的是白板上圈住的哪一处。 */
    circled?: Circled | undefined;
    /** 这份 `answer` 回答的是学习者问的哪句话。 */
    question?: string | undefined;
    /** 听到这里，没学过的人多半会想问的几句，点一下就问。说不出哪里不懂的人，从这里开口。 */
    wonder?: string[] | undefined;
    /** 这一节的备课卡，跟着第一段交上来。 */
    card?: LessonCard | undefined;
    /** 课后笔记，跟着最后一段交上来。 */
    sheet?: LessonSheet | undefined;
    /** 学习者另写了一句回答，等导师回应。 */
    owed?: boolean | undefined;
    /** 这份 `answer` 是导师出题时就备好的，学习者一选完就接上。 */
    instant?: boolean | undefined;
    /** 学习者对这一段提问的回答，null 表示跳过。 */
    reply?: string | null | undefined;
    /** 什么时候答的。以前的没有。 */
    repliedAt?: string | undefined;
    /** 学习者自己写的这份回答里，导师看出讲错了的几个知识点。 */
    missed?: number[] | undefined;
    /** 这份 `answer` 是专门补哪个反复错的知识点的（`l3:2`，第 3 节第 2 个）。 */
    mends?: string | undefined;
    /** 先猜的结果，按图的编号记。没有就是还没讲到，或者一直选直接听。 */
    guesses?: Record<string, number[] | null> | undefined;
    /** 作答那一刻最新一段的序号。之后再有新的段落，就算导师回应过了。 */
    repliedAfter?: number | undefined;
    createdAt: string;
}
export interface Cursor {
    segmentId: string;
    step: number;
}
/** 换学习者来讲：他说的一段话，和说的时候指着板上的哪一处。`spoken`：是开口说的，字由语音识别写下，可能听错。 */
export interface ToldLine {
    text: string;
    circled?: Circled | undefined;
    spoken?: boolean | undefined;
}
/** `unclear`：没说错，但没学过的人听不明白。 */
export type Heard = 'right' | 'wrong' | 'unclear';
/** 导师对第几句话的标注，从 1 数起。`quote`：只说其中这几个字。`shown`：该看板上的哪一处。 */
export interface LineMark {
    line: number;
    quote?: string | undefined;
    heard: Heard;
    note?: string | undefined;
    shown?: Circled | undefined;
}
/** 讲明白这件事少不了、但没讲到的一点。 */
export interface LeftOut {
    what: string;
    note: string;
    shown?: Circled | undefined;
}
/** 导师听完交回来的。`hard`：没学过的人听不懂的词，照学习者的原话抄。`why`：一个没学过的人会接着问的。 */
export interface HeardBack {
    marks: LineMark[];
    missed: LeftOut[];
    hard: string[];
    why?: string | undefined;
    say: string;
}
/** 学习者自己讲的一遍。没有 `back` 就是导师还没听完。 */
export interface Retell {
    no: number;
    lines: ToldLine[];
    toldAt: string;
    back?: HeardBack | undefined;
}
export interface Lecture {
    v: 1;
    sessionId: string;
    topic: string;
    background?: string | undefined;
    locale: Locale;
    cursor?: Cursor | undefined;
    /** 学习者用几倍速在听。没有就是 1 倍。 */
    rate?: number | undefined;
    /** 已经为第几段之后叫过导师备课，避免重复叫。 */
    wokenAfter?: number | undefined;
    /** 重备从这一次请求计时，不挪动原来开课的日期。 */
    requestedAt?: string | undefined;
    /** 第一次听完最后一步的时间。回头再看也不会清掉。 */
    finishedAt?: string | undefined;
    /** 完整听到过第几段（`seq`）。翻回去重听时不会变小。 */
    heardTo?: number | undefined;
    /** 举着手：问了，导师还没在白板上回答。 */
    raised?: boolean | undefined;
    hands?: RaisedHand[] | undefined;
    handCount?: number | undefined;
    /** 刚圈住、导师还没在白板上回答的那一处。 */
    asked?: Circled | undefined;
    /** 刚问的那句话，导师还没在白板上回答。 */
    question?: string | undefined;
    /** 刚请导师补讲第几个知识点，导师还没在白板上回答。 */
    point?: number | undefined;
    /** 正请导师专门补一个反复错的知识点（`l3:2`），导师还没补。 */
    mends?: string | undefined;
    /** 学习者还没打开这一节，先请导师把第一段备好。打开以后就去掉。 */
    early?: boolean | undefined;
    /** 学习者自己讲过的几遍，最新的在最后。 */
    retells?: Retell[] | undefined;
    /** 写这一遍时，讲课规则是第几版（`model/rules.ts`）。 */
    rules?: number | undefined;
    /** 上到一半时讲课规则改了，学习者要后面的换成新讲法：到第几段（`seq`）为止还是以前写的。 */
    renewed?: number | undefined;
    /** 上到一半时讲课规则改到了第几版，学习者说照旧接着上。 */
    kept?: number | undefined;
    /** 现在这一遍从第几段（`seq`）算起。重讲过，或者提前备的开头重写过才有。 */
    from?: number | undefined;
    /** 请导师重讲时，学习者说想怎么听。 */
    want?: string | undefined;
    /** 以前讲过的几遍，旧的在前。 */
    past?: Telling[] | undefined;
    createdAt: string;
}
/** 想怎么重讲，最多写这么长。 */
export declare const WANT_MAX = 300;
/** 以前讲过的一遍：管哪几段，当时听到哪、讲回来过什么。 */
export interface Telling extends Pick<Lecture, 'cursor' | 'finishedAt' | 'heardTo' | 'retells' | 'rules' | 'want' | 'createdAt'> {
    from: number;
    to: number;
}
export interface LectureView {
    lecture: Lecture;
    segments: Segment[];
}
export declare const stepKey: (segmentId: string, step: number) => string;
/** 存成文件、发给别人的一堂课。只有导师讲的，没有学习者的回答和对话编号。`fixes` 是讲到第几步时插进来的更正。 */
export interface SharedPart extends Pick<Segment, 'title' | 'steps' | 'sheet'> {
    readonly fixes?: readonly (Pick<Segment, 'title' | 'steps'> & {
        readonly step: number;
    })[] | undefined;
}
export interface SharedLesson {
    readonly v: 1;
    readonly topic: string;
    readonly locale: Locale;
    readonly parts: readonly SharedPart[];
    /** 封面，`data:` 地址。 */
    readonly cover?: string | undefined;
    readonly art?: Readonly<Record<string, string>>;
    readonly pictures: Readonly<Record<string, Picture>>;
}
//# sourceMappingURL=types.d.ts.map