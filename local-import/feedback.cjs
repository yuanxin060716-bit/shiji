const endpoint = 'https://api.github.com/repos/yuanxin060716-bit/shiji/issues'
const recent = new Map()
let sending = false

async function submitFeedback(input, token) {
  const source = input?.source
  const text = typeof input?.text === 'string' ? input.text.trim().replace(/\r\n?/g, '\n') : ''
  if (typeof source !== 'string' || !/^[\u4e00-\u9fff]{2,10}$/.test(source) || !text || text.length > 500) {
    return { status: 400 }
  }
  if (!token) return { status: 503 }

  // 本机预览可能因超时重试，同一分钟内相同内容只发一次。
  const now = Date.now()
  for (const [key, item] of recent) if (now - item.time >= 60000) recent.delete(key)
  const key = source + '\n' + text
  if (recent.has(key)) return { status: 201, number: recent.get(key).number }
  if (sending) return { status: 409 }
  if (recent.size >= 5) return { status: 429 }
  sending = true
  try {
    const summary = Array.from(text.replace(/\s+/g, ' ').replace(/@/g, '＠')).slice(0, 40).join('')
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json', 'User-Agent': 'Shiji-Feedback'
      },
      body: JSON.stringify({
        title: '【使用反馈】' + source + ' · ' + summary,
        body: '反馈页面：' + source + '\n\n    ' + text.replace(/\n/g, '\n    ')
      })
    })
    if (response.status !== 201) return { status: response.status === 429 ? 429 : 502 }
    const { number } = await response.json()
    if (!Number.isSafeInteger(number) || number < 1) return { status: 502 }
    recent.set(key, { time: Date.now(), number })
    return { status: 201, number }
  } catch {
    return { status: 502 }
  } finally {
    sending = false
  }
}

module.exports = { submitFeedback }
