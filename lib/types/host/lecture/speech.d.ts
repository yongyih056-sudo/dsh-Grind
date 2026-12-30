import type { Context } from '@deepseek-ai/cordis';
import type { WebServerLike } from '../http.js';
import { guarded } from '../trust-fence.js';
export declare const VOICE_PREFIX = "/diagnostic-tutor/voice";
/** edge-tts 的免费在线音色（微软 Edge 朗读）。不走 DeepSeek 余额，本地起 python 子进程合成 MP3。 */
export declare const EDGE_VOICES: {
    readonly 'edge:xiaoxiao': "zh-CN-XiaoxiaoNeural";
    readonly 'edge:xiaoyi': "zh-CN-XiaoyiNeural";
    readonly 'edge:yunyang': "zh-CN-YunyangNeural";
    readonly 'edge:yunxi': "zh-CN-YunxiNeural";
};
/** NeuTTS Mini 1 的本地离线音色（本机 python + neutts 包），输出 WAV，不联网。 */
export declare const NEUTTS_VOICES: {
    readonly 'neutts:mei': "mei";
    readonly 'neutts:wei': "wei";
    readonly 'neutts:hao': "hao";
};
/** MOSS-TTS-Nano 的本地离线音色（常驻服务 127.0.0.1:18765，48kHz 立体声 WAV）。 */
export declare const MOSS_VOICES: {
    readonly 'moss:xiaoyu': "Xiaoyu";
    readonly 'moss:yuewen': "Yuewen";
    readonly 'moss:lingyu': "Lingyu";
};
/** Qwen3-TTS 0.6B CustomVoice 的本地离线音色（常驻服务 127.0.0.1:18766，24kHz WAV，纯 CPU）。 */
export declare const QWEN3_VOICES: {
    readonly 'qwen3:vivian': "Vivian";
    readonly 'qwen3:serena': "Serena";
    readonly 'qwen3:unclefu': "UncleFu";
    readonly 'qwen3:ryan': "Ryan";
    readonly 'qwen3:aiden': "Aiden";
    readonly 'qwen3:onoanna': "OnoAnna";
    readonly 'qwen3:sohee': "Sohee";
    readonly 'qwen3:eric': "Eric";
    readonly 'qwen3:dylan': "Dylan";
};
/** `offline`：根本没连上。`failed`：连上了，对方出了错，或者回来的不是声音。 */
export type SpeechProblem = 'no-account' | 'no-balance' | 'busy' | 'offline' | 'failed';
export declare class SpeechError extends Error {
    readonly code: SpeechProblem;
    constructor(code: SpeechProblem);
}
export interface Keys {
    ready(): Promise<boolean>;
    key(): Promise<string | undefined>;
}
/** 只认填好的 API Key。配音用这个：它不收账号登录的令牌，带过去只会回 401。 */
export declare function apiKey(ctx: Context): Keys;
/** 没填 API Key 的，用在 DSH 里登录的账号。语音识别用这个。 */
export declare function hostKeys(ctx: Context): Keys;
/** 一边合成一边返回的 WAV，文件头里的长度是占位的。按实际收到的写回去，播放器才知道有多长。 */
export declare function fixLength(wav: Buffer): Buffer;
export declare class Speech {
    #private;
    readonly keys: Keys;
    private readonly send;
    private readonly dir;
    private readonly againMs;
    constructor(keys: Keys, send?: typeof fetch, dir?: string, againMs?: number);
    speak(text: string, voice: string): Promise<Buffer>;
}
export declare function createVoiceHandler(speech: Speech): ReturnType<typeof guarded>;
export declare const registerVoiceHttp: (ctx: Context, server: WebServerLike) => (() => void);
//# sourceMappingURL=speech.d.ts.map