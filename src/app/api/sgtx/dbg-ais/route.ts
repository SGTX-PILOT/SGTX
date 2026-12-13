// TEMPORARY AIS diagnostic — removed after production diagnosis.
export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const trace: string[] = []
  const key = process.env.AIS_STREAM_API_KEY || ''
  trace.push('key=' + (key ? 'set(len ' + key.length + ')' : 'MISSING'))
  trace.push('ws-global=' + (typeof WebSocket !== 'undefined' ? 'yes' : 'no'))
  const result = await new Promise<Record<string, unknown>>((resolve) => {
    let frames = 0
    let firstFrame = ''
    let ws: WebSocket | null = null
    const t0 = Date.now()
    const done = (why: string) => {
      try { ws?.close() } catch { /* noop */ }
      resolve({ why, frames, firstFrame: firstFrame.slice(0, 220), ms: Date.now() - t0 })
    }
    const timer = setTimeout(() => done('timeout-9s'), 9_000)
    try {
      ws = new WebSocket('wss://stream.aisstream.io/v0/stream')
      ws.onopen = () => {
        trace.push('open@' + (Date.now() - t0) + 'ms')
        try {
          ws?.send(JSON.stringify({
            APIKey: key,
            BoundingBoxes: [[[30, -6], [46, 36]]],
            FilterMessageTypes: ['PositionReport'],
          }))
          trace.push('sent-subscribe')
        } catch (e: any) {
          trace.push('send-fail:' + String(e?.message || e).slice(0, 120))
          clearTimeout(timer)
          done('send-fail')
        }
      }
      ws.onmessage = (e: MessageEvent) => {
        frames++
        if (!firstFrame) firstFrame = String(e.data)
        if (frames >= 3) { clearTimeout(timer); done('got-3-frames') }
      }
      ws.onerror = () => trace.push('error@' + (Date.now() - t0) + 'ms')
      ws.onclose = (e: CloseEvent) => {
        trace.push('close@' + (Date.now() - t0) + 'ms code=' + (e as any).code + ' reason=' + String((e as any).reason || '').slice(0, 120))
        clearTimeout(timer)
        done('closed')
      }
    } catch (e: any) {
      trace.push('ctor-fail:' + String(e?.message || e).slice(0, 150))
      clearTimeout(timer)
      done('ctor-fail')
    }
  })
  return Response.json({ trace, result })
}
