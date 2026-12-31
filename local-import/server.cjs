// Development-only bridge for the WeChat simulator and local browser preview.
const http = require('node:http')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { promisify } = require('node:util')
const { shareLink, recipeDraft } = require('../pages/importer/recipe')
const { submitFeedback } = require('./feedback.cjs')
const feedbackToken = process.env.SHIJI_GITHUB_TOKEN
delete process.env.SHIJI_GITHUB_TOKEN
const run = promisify(require('node:child_process').execFile)
const host = '127.0.0.1:18746'
const agent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'

function validate(url, video, platform) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || u.username || u.password || u.port) throw Error('invalid address')
  if (video) {
    const xhs = u.hostname.endsWith('.xhscdn.com')
    const dy = u.hostname.endsWith('.douyinvod.com') ||
      (u.hostname === 'aweme.snssdk.com' && u.pathname === '/aweme/v1/playwm/')
    const bili = u.hostname.endsWith('.bilivideo.com') || u.hostname.endsWith('.bilivideo.cn')
    if (!{ xhs, douyin: dy, bilibili: bili }[platform || 'xhs']) throw Error('invalid video')
  } else {
    const link = shareLink(u.href)
    if (!link || link.url !== u.href || (platform && link.platform !== platform)) throw Error('invalid share')
  }
  return u
}

async function download(url, cancel, platform, kind = 'page') {
  const video = kind === 'video'
  const api = kind === 'api'
  const limit = video ? 64 * 1024 * 1024 : 3 * 1024 * 1024
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(video ? 25000 : 12000)])
  const headers = { 'User-Agent': api ? 'ShijiLocalRecipe/1.0' : agent, 'Accept-Language': 'zh-CN' }
  if (video && platform === 'bilibili') headers.Referer = 'https://www.bilibili.com/'
  for (let hop = 0; hop < 5; hop++) {
    let u = api ? new URL('https://api.bilibili.com/x/' + url) : validate(url, video, platform)
    // B 站短链只需解析到作品地址，后续从固定的公开接口读取。
    if (kind === 'page' && platform === 'bilibili' && u.hostname !== 'b23.tv') return { url: u.href }
    // 网页版 /video/ 由浏览器动态加载，公开分享页提供对应作品的数据。
    if (!video && platform === 'douyin' && u.pathname.startsWith('/video/')) {
      u = new URL('https://www.douyin.com/share' + u.pathname.replace(/\/?$/, '/'))
    }
    const res = await fetch(u, { redirect: api ? 'error' : 'manual', signal, headers })
    if (res.status >= 300 && res.status < 400 && res.headers.has('location')) {
      await res.body?.cancel()
      url = new URL(res.headers.get('location'), u)
      continue
    }
    if (!res.ok || Number(res.headers.get('content-length')) > limit) {
      await res.body?.cancel()
      throw Error('source unavailable')
    }
    let size = 0
    const chunks = []
    for await (const chunk of res.body) {
      size += chunk.length
      if (size > limit) throw Error('too large')
      chunks.push(chunk)
    }
    return { bytes: Buffer.concat(chunks), url: u.href }
  }
  throw Error('redirect limit')
}

async function readVideo(urls, signal, platform) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(25000)])
  let bytes
  for (const url of urls) {
    if (deadline.aborted) break
    const clip = await download(url.replace(/^http:/, 'https:'), deadline, platform, 'video').catch(() => null)
    if (clip?.bytes.toString('ascii', 4, 8) === 'ftyp') {
      bytes = clip.bytes
      break
    }
  }
  if (!bytes) throw Error('video unavailable')
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'shiji-'))
  const file = path.join(dir, 'clip.mp4')
  try {
    await fs.writeFile(file, bytes)
    const { stdout } = await run(process.env.SHIJI_PYTHON || 'python', [path.join(__dirname, 'reader.py'), file], {
      signal, timeout: 100000, windowsHide: true, maxBuffer: 256 * 1024
    })
    return JSON.parse(stdout)
  } finally {
    await fs.rm(file, { force: true })
    await fs.rmdir(dir)
  }
}

function xhsNote(html, id) {
  const data = html.match(/window\.__INITIAL_STATE__\s*=\s*([\s\S]*?)\s*;?\s*<\/script>/)
  if (!data) throw Error('note unavailable')
  const state = JSON.parse(data[1].replace(/:undefined(?=[,}])/g, ':null'))
  const note = state.noteData?.data?.noteData || state.note?.noteDetailMap?.[id]?.note
  if (!note || !/^[a-f0-9]{24}$/i.test(note.noteId)) throw Error('not a public note')
  const streams = note.video?.media?.stream?.h264 || []
  const stream = streams.filter(s => s.masterUrl && s.format === 'mp4' && s.size <= 64 * 1024 * 1024 &&
    s.width <= 2160 && s.height <= 3840 && s.duration <= 300000).sort((a, b) => a.size - b.size)[0]
  return {
    id: note.noteId, title: String(note.title || '').slice(0, 120),
    author: String(note.user?.nickname || note.user?.nickName || '').slice(0, 40),
    description: String(note.desc || '').slice(0, 5000), videoUrl: stream?.masterUrl
  }
}

function douyinNote(html) {
  const data = html.match(/window\._ROUTER_DATA\s*=\s*([\s\S]*?)\s*;?\s*<\/script>/)
  if (!data) throw Error('video unavailable')
  const pages = Object.values(JSON.parse(data[1]).loaderData)
  const item = pages.find(p => p?.videoInfoRes)?.videoInfoRes.item_list?.[0]
  if (typeof item?.aweme_id !== 'string' || !/^\d{15,22}$/.test(item.aweme_id)) throw Error('not a public video')
  const description = String(item.desc || '').slice(0, 5000)
  const video = item.video
  const playable = video && video.duration <= 300000 && video.width <= 3840 && video.height <= 3840
  return {
    id: item.aweme_id, title: description.split(/[#\n。]|(?:食材|用料|做法|步骤)[：:]/)[0].trim().slice(0, 120),
    author: String(item.author?.nickname || '').slice(0, 40), description,
    videoUrl: playable && video.play_addr?.url_list?.[0]
  }
}

async function biliData(route, signal) {
  const { bytes } = await download(route, signal, 'bilibili', 'api')
  const { code, data } = JSON.parse(bytes.toString('utf8'))
  if (code !== 0 || !data) throw Error('video unavailable')
  return data
}

async function biliNote(link, signal) {
  const { videoId, part } = link
  const byAv = videoId.startsWith('av')
  const query = byAv ? 'aid=' + videoId.slice(2) : 'bvid=' + videoId
  const info = await biliData('web-interface/view?' + query, signal)
  const page = info.pages?.[part - 1]
  if ((byAv ? 'av' + info.aid : info.bvid) !== videoId || !/^BV[a-zA-Z0-9]{10}$/.test(info.bvid) ||
      !page || page.page !== part || !Number.isSafeInteger(page.cid)) throw Error('wrong video or part')
  const multi = info.pages.length > 1
  return {
    id: info.bvid + (part > 1 ? '_p' + part : ''),
    title: String((multi && page.part) || info.title || '').slice(0, 120),
    author: String(info.owner?.name || '').slice(0, 40),
    playback: page.duration <= 300 ? 'bvid=' + info.bvid + '&cid=' + page.cid : '',
    // 合集简介可能同时介绍多道菜，分 P 只使用指定视频的字幕。
    description: multi ? '' : String(info.desc || '').slice(0, 5000)
  }
}

async function biliStreams(playback, signal) {
  const play = await biliData('player/playurl?' + playback + '&qn=32&fnval=16', signal)
  // 仅取公开视频的 H.264 画面轨，沿用本地字幕识别。
  const stream = play.dash?.video?.find(v => v.codecid === 7 && v.width <= 1280 && v.height <= 1280)
  if (!stream) return []
  return [stream.baseUrl || stream.base_url, ...(stream.backupUrl || stream.backup_url || [])].filter(Boolean).slice(0, 3)
}

function pageNote(page, link) {
  const id = shareLink(page.url).id
  const parse = link.platform === 'douyin' ? douyinNote : xhsNote
  const note = parse(page.bytes.toString('utf8'), id)
  if ([link.id, id].some(key => !key.startsWith('short_') && key !== note.id)) throw Error('wrong item')
  return note
}

// 只对有明确其他主题、又缺少烹饪线索的作品提示。标题含糊或简介为空时仍然读字幕。
function needsConfirmation(note, link) {
  const text = note.title + '\n' + note.description
  const other = /游戏(?:实况|攻略|解说|通关)|赛事回放|足球集锦|影视解说|舞蹈教学|健身动作|数码测评|手机评测|编程教程|剪辑教程|化妆教程|吉他教学|股票分析|穿搭分享/
  const cooking = /食材|调料|食谱|菜谱|做菜|做饭|厨房|下厨|烹饪|家常菜|美食|烘焙|甜品|早餐|午餐|晚餐|下锅|出锅|焯水|翻炒|小火|大火/
  return other.test(text) && !cooking.test(text) && !recipeDraft(note, link).ingredients
}

async function importNote(url, signal = new AbortController().signal, confirmedId) {
  const link = shareLink(validate(url, false).href)
  const page = await download(url, signal, link.platform)
  const { videoUrl, playback, ...note } = link.platform === 'bilibili'
    ? await biliNote(shareLink(page.url), signal) : pageNote(page, link)
  if (confirmedId !== note.id && needsConfirmation(note, link)) return { id: note.id, needsConfirmation: true }
  let urls = videoUrl ? [videoUrl] : []
  if (playback && recipeDraft(note, link).steps.length < 2) urls = await biliStreams(playback, signal).catch(() => [])
  const { captions = [], cover = '' } = urls.length
    ? await readVideo(urls, signal, link.platform).catch(() => ({})) : {}
  return { ...note, captions, cover }
}

let running = false
const server = http.createServer(async (req, res) => {
  const reply = (status, data) => {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(data))
  }
  if (req.headers.host !== host) return reply(403, {})
  if (req.method === 'GET' && req.url === '/' && process.env.SHIJI_PREVIEW) {
    const html = await fs.readFile(process.env.SHIJI_PREVIEW).catch(() => null)
    if (!html) return reply(404, {})
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
    return res.end(html)
  }
  if (req.method !== 'POST' || !['/import', '/feedback'].includes(req.url)) return reply(404, {})
  if ((req.headers.origin && req.headers.origin !== 'http://' + host) ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) return reply(403, {})
  if (req.url === '/feedback') {
    try {
      req.setEncoding('utf8')
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 4096) return reply(413, {})
      }
      const { status, number } = await submitFeedback(JSON.parse(body), feedbackToken)
      return reply(status, { number })
    } catch {
      return reply(400, {})
    }
  }
  if (running) return reply(409, { error: '正在整理另一份菜谱，请稍后重试' })
  running = true
  const cancel = new AbortController()
  res.once('close', () => { if (!res.writableEnded) cancel.abort() })
  try {
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (body.length > 4096) return reply(413, {})
    }
    const { url, confirmedId } = JSON.parse(body)
    if (typeof url !== 'string') return reply(400, {})
    reply(200, await importNote(url, cancel.signal, confirmedId))
  } catch {
    reply(422, { error: '读不到这条教程，链接可能已失效或需要登录。请检查链接，或在下方补充做法。' })
  } finally {
    running = false
  }
})
if (require.main === module) server.listen(18746, '127.0.0.1', () => console.log('食记 http://' + host + '/#importer'))
module.exports = { validate, importNote }
