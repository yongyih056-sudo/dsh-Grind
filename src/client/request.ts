/**
 * 浏览器端唯一的 HTTP 请求函数，四组接口都走这里：诊断（`goal-store.ts`、`data.ts`、`data-blueprint.ts`）、
 * 白板讲课（`lecture/api.ts`）、课程（`course/state.ts`）、主页和模式（`study/state.ts`）。
 *
 * - 8 秒没有回应就放弃，`patience` 能放宽（读一整本书要久一点）。`keepalive` 明确传给 `fetch`。
 * - 出错时抛 `ApiError`，带服务端的 `code` 和 `issues`。
 */
import type { Issue } from '../model/blueprint.js'

const BASE = '/diagnostic-tutor'
type Group = 'api' | 'lecture' | 'course' | 'study' | 'picture' | 'book' | 'web'
const TIMEOUT_MS = 8000

interface Envelope {
  readonly ok?: unknown
  readonly error?: { readonly code?: string; readonly message?: string; readonly issues?: readonly Issue[] }
}

/** 服务端返回的错误：界面按 `code`（如 `revision-conflict`）和 `issues` 写本地化提示。 */
export class ApiError extends Error {
  constructor(message: string, readonly code: string | undefined, readonly issues: readonly Issue[]) {
    super(message)
  }
}

export async function request<T>(
  path: string,
  init?: RequestInit & { readonly keepalive?: boolean; readonly patience?: number },
  group: Group = 'api',
): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), init?.patience ?? TIMEOUT_MS)
  try {
    const response = await fetch(`${BASE}/${group}${path}`, {
      ...init,
      ...(init?.keepalive === undefined ? {} : { keepalive: init.keepalive }),
      signal: controller.signal,
      headers: { accept: 'application/json', ...(init?.headers ?? {}) },
    })

    let body: unknown
    try {
      body = await response.json()
    } catch {
      throw new Error(`unreadable response (HTTP ${response.status})`)
    }

    const envelope = body as Envelope
    if (!response.ok || envelope.ok === false) {
      const error = envelope.error
      throw new ApiError(error?.message ?? error?.code ?? `HTTP ${response.status}`, error?.code, error?.issues ?? [])
    }
    return body as T
  } finally {
    clearTimeout(timer)
  }
}

/** 带 JSON 内容的 POST。 */
export const post = <T>(path: string, body: unknown, group?: Group): Promise<T> =>
  request<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, group)
