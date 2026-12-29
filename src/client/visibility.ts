/**
 * 页面可见时才跑的定时器：隐藏时暂停，恢复可见时立刻补一次，再按原间隔继续。
 * 可见时的节奏和 `setInterval` 一样（第一次在 `everyMs` 之后）；一开始就隐藏时不启动。
 * 返回清理函数，调用后不再触发，也会移除可见性监听。
 */
export function visibleInterval(task: () => void, everyMs: number): () => void {
  let timer: ReturnType<typeof setInterval> | null = null
  let stopped = false
  let hidden = document.hidden
  const stopTimer = (): void => {
    if (timer === null) return
    clearInterval(timer)
    timer = null
  }
  const startTimer = (): void => {
    if (stopped || timer !== null || document.hidden) return
    timer = setInterval(task, everyMs)
  }
  const onVisibility = (): void => {
    if (stopped) return
    const nowHidden = document.hidden
    if (nowHidden === hidden) return
    hidden = nowHidden
    if (nowHidden) { stopTimer(); return }
    stopTimer()
    try { task() } finally { startTimer() }
  }
  if (!hidden) startTimer()
  document.addEventListener('visibilitychange', onVisibility)
  return () => {
    stopped = true
    stopTimer()
    document.removeEventListener('visibilitychange', onVisibility)
  }
}
