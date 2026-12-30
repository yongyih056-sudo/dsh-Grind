/** 课程记录和导师指令的 zod 定义。只给宿主端用，客户端只能 import type。 */
import { z } from 'zod';
import type { SharedCourse } from './shared.js';
import type { Course, Quiz } from './types.js';
export declare const LessonId: z.ZodString;
export declare const DaySchema: z.ZodString;
export declare const CourseKindSchema: z.ZodEnum<{
    short: "short";
    review: "review";
    long: "long";
}>;
export declare const ANSWER_MAX = 300;
/** 摸底题能选好几个，还能再写一句：全选（5 个，每个最多 120 字）加上自己写的也收得下。 */
export declare const PICKED_MAX = 1000;
export declare const MAX_ROUNDS = 2;
/** 只防离谱的，平时碰不到。一门课多长由内容定，学习者想多学随时能加。以前写给导师「6 到 20 节」，它门门都排满 20 节、四个单元。 */
export declare const MAX_LESSONS = 300;
export declare const BasicsSchema: z.ZodArray<z.ZodObject<{
    question: z.ZodString;
    answer: z.ZodNullable<z.ZodString>;
}, z.core.$strip>>;
export declare const WaySchema: z.ZodString;
/** 开课时带来的：哪几份，勾了哪几张，是不是论文。 */
export declare const PicksSchema: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    picks: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
    article: z.ZodOptional<z.ZodLiteral<true>>;
}, z.core.$strip>>;
/** 开课时带来的往年卷子：哪几份文件。 */
export declare const ExamsSchema: z.ZodArray<z.ZodString>;
export declare const QuestionId: z.ZodString;
export declare const TopicId: z.ZodString;
export declare const BlockId: z.ZodString;
export declare const HeapSchema: z.ZodEnum<{
    out: "out";
    kept: "kept";
    lost: "lost";
    rusty: "rusty";
}>;
export declare const PutSchema: z.ZodEnum<{
    in: "in";
    later: "later";
}>;
export declare const SharedCourseSchema: z.ZodType<SharedCourse>;
export declare const SOURCE_TEXT_MAX = 12000;
/** 照着学的材料。那段回答的原文只随第一句话发给导师，不存进课程记录。 */
export declare const SourceSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"file">;
    name: z.ZodString;
    path: z.ZodString;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"chat">;
    name: z.ZodString;
    text: z.ZodString;
}, z.core.$strip>], "kind">;
export type Source = z.infer<typeof SourceSchema>;
export declare const CourseSchema: z.ZodType<Course>;
export declare const QuizSchema: z.ZodType<Quiz>;
export declare const AskArgsSchema: z.ZodObject<{
    questions: z.ZodArray<z.ZodObject<{
        question: z.ZodString;
        options: z.ZodArray<z.ZodString>;
        multi: z.ZodOptional<z.ZodBoolean>;
        newcomer: z.ZodOptional<z.ZodBoolean>;
        before: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const PlanArgsSchema: z.ZodObject<{
    note: z.ZodString;
    lessons: z.ZodArray<z.ZodObject<{
        pages: z.ZodOptional<z.ZodObject<{
            book: z.ZodString;
            from: z.ZodNumber;
            to: z.ZodNumber;
        }, z.core.$strict>>;
        exam: z.ZodOptional<z.ZodArray<z.ZodString>>;
        depth: z.ZodOptional<z.ZodEnum<{
            kept: "kept";
            lost: "lost";
            rusty: "rusty";
        }>>;
        blocks: z.ZodOptional<z.ZodArray<z.ZodString>>;
        kind: z.ZodEnum<{
            test: "test";
            lesson: "lesson";
        }>;
        title: z.ZodString;
        en: z.ZodOptional<z.ZodString>;
        ask: z.ZodOptional<z.ZodString>;
        goal: z.ZodString;
        points: z.ZodArray<z.ZodString>;
        minutes: z.ZodNumber;
        day: z.ZodNumber;
        unit: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    after: z.ZodOptional<z.ZodString>;
    instead_of: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
export type PlanArgs = z.infer<typeof PlanArgsSchema>;
/** 复习之前看看忘了多少：一块一道题。`needs`：前面第几块想不起来，这块就做不了。 */
export declare const GaugeArgsSchema: z.ZodObject<{
    blocks: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        question: z.ZodString;
        options: z.ZodArray<z.ZodString>;
        answer: z.ZodString;
        why: z.ZodString;
        needs: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
        topic: z.ZodOptional<z.ZodString>;
        marks: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type GaugeArgs = z.infer<typeof GaugeArgsSchema>;
export declare const QuizArgsSchema: z.ZodObject<{
    lesson: z.ZodString;
    questions: z.ZodArray<z.ZodObject<{
        question: z.ZodString;
        options: z.ZodArray<z.ZodString>;
        circuit: z.ZodOptional<z.ZodObject<{
            parts: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                kind: z.ZodEnum<{
                    source: "source";
                    resistor: "resistor";
                    lamp: "lamp";
                    switch: "switch";
                    ammeter: "ammeter";
                    voltmeter: "voltmeter";
                }>;
                a: z.ZodString;
                b: z.ZodString;
                value: z.ZodOptional<z.ZodNumber>;
                closed: z.ZodOptional<z.ZodBoolean>;
            }, z.core.$strict>>;
            wires: z.ZodOptional<z.ZodArray<z.ZodString>>;
            nodes: z.ZodOptional<z.ZodArray<z.ZodObject<{
                at: z.ZodString;
                name: z.ZodString;
            }, z.core.$strict>>>;
            find: z.ZodOptional<z.ZodObject<{
                id: z.ZodString;
                quantity: z.ZodEnum<{
                    current: "current";
                    voltage: "voltage";
                    power: "power";
                }>;
            }, z.core.$strict>>;
            hide: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        lab: z.ZodOptional<z.ZodObject<{
            model: z.ZodEnum<{
                netfold: "netfold";
                nodewalk: "nodewalk";
                sourceport: "sourceport";
                rcswitch: "rcswitch";
                acphasor: "acphasor";
                diodeload: "diodeload";
                rectcap: "rectcap";
                bjtload: "bjtload";
                cescope: "cescope";
                opamp: "opamp";
                cmosgate: "cmosgate";
                logiccmos: "logiccmos";
                kmap: "kmap";
                gatehazard: "gatehazard";
                latchclock: "latchclock";
                shiftchain: "shiftchain";
                ripplecount: "ripplecount";
                clockslack: "clockslack";
            }>;
            params: z.ZodOptional<z.ZodArray<z.ZodObject<{
                key: z.ZodString;
                value: z.ZodNumber;
            }, z.core.$strict>>>;
        }, z.core.$strict>>;
        answer: z.ZodString;
        why: z.ZodString;
        point: z.ZodOptional<z.ZodNumber>;
        of: z.ZodOptional<z.ZodString>;
        place: z.ZodOptional<z.ZodNumber>;
        like: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type QuizArgs = z.infer<typeof QuizArgsSchema>;
/** 把往年卷子上的题按考点分开。`missed`：程序没认出来的题，指给程序看写在哪。 */
export declare const SortArgsSchema: z.ZodObject<{
    topics: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        questions: z.ZodArray<z.ZodString>;
        pages: z.ZodOptional<z.ZodObject<{
            book: z.ZodString;
            from: z.ZodNumber;
            to: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    aside: z.ZodOptional<z.ZodArray<z.ZodString>>;
    missed: z.ZodOptional<z.ZodArray<z.ZodObject<{
        book: z.ZodString;
        sheet: z.ZodNumber;
        starts: z.ZodString;
        topic: z.ZodString;
    }, z.core.$strict>>>;
}, z.core.$strict>;
export type SortArgs = z.infer<typeof SortArgsSchema>;
/** 整张单子交上来：有编号的是原来的课，没编号的是新加的。 */
export declare const EditSchema: z.ZodArray<z.ZodObject<{
    goal: z.ZodString;
    points: z.ZodArray<z.ZodString>;
    kind: z.ZodEnum<{
        test: "test";
        lesson: "lesson";
    }>;
    title: z.ZodString;
    en: z.ZodOptional<z.ZodString>;
    ask: z.ZodOptional<z.ZodString>;
    minutes: z.ZodNumber;
    day: z.ZodNumber;
    unit: z.ZodOptional<z.ZodString>;
    id: z.ZodOptional<z.ZodString>;
}, z.core.$strip>>;
export type LessonEdit = z.infer<typeof EditSchema>[number];
//# sourceMappingURL=schema.d.ts.map