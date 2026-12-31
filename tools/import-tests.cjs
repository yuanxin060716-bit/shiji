const assert = require('node:assert/strict')
const { test } = require('node:test')
const { importNote, validate } = require('../local-import/server.cjs')
const { shareLink, recipeDraft } = require('../pages/importer/recipe')
const { sourceName } = require('../pages/recipes')
const { removePhoto } = require('../pages/photo')

const id = '7123456789012345678'
const url = 'https://v.douyin.com/AB-c_12/?from=share&code=x%2By'
const direct = 'https://www.douyin.com/video/' + id
const shared = 'https://www.iesdouyin.com/share/video/' + id + '/?region=CN'
const link = shareLink('3.21 复制打开抖音，看看【厨房的作品】蒸鸡蛋 ' + url + ' 09/07')

test('字幕里的同义食材合并，淀粉和香菜籽保持独立', () => {
  const draft = recipeDraft({ title: '蔬菜小炒', captions: [
    '切好落苏2个', '加入2根苞米', '撒上芫荽1把', '放入香菜', '放入玉米', '炒熟茄子',
    '倒入苞米淀粉', '加入芫荽籽', '加入马铃薯淀粉'
  ] }, link)
  assert.equal(draft.ingredients, '茄子 2个、玉米 2根、香菜 1把、玉米淀粉、香菜籽、土豆淀粉')
})

test('整段文案仅提取一个完整链接，保留原参数与长编号', () => {
  assert.equal(link.platform, 'douyin')
  assert.equal(link.url, url)
  for (const address of [direct, shared, direct.replace('/video/', '/share/video/')]) {
    assert.equal(shareLink(address).id, id)
  }
  const xhs = shareLink('https://www.xiaohongshu.com/explore/6a19301e0000000006030f51?xsec_token=a%2Bb')
  assert.equal(recipeDraft({}, xhs).source.url, xhs.url)
  assert.equal(recipeDraft({ title: '这碗番茄肥牛饭，超下饭', description: '#番茄肥牛[话题]#' }, xhs).dishName, '番茄肥牛饭')
  assert.equal(sourceName({ url: xhs.path }), '小红书')
  assert.equal(shareLink(url + ' ' + xhs.url), null)
  for (const bad of ['https://v.douyin.com.evil.test/a', 'https://v.douyin.com@evil.test/a',
    'https://www.douyin.com/user/abc', 'https://www.douyin.com/video/not-an-id']) {
    assert.equal(shareLink(bad), null)
    assert.throws(() => validate(bad, false))
  }
})

test('跟随短链，读取公开作品正文，按原顺序保留步骤和小数用量', async t => {
  const item = {
    aweme_id: id, author: { nickname: '小厨' },
    desc: '蒸鸡蛋\n食材：鸡蛋2个、温水\n做法：1.鸡蛋打散。2.加入1.5倍温水拌匀。3.上锅蒸8分钟。 #家常菜'
  }
  const data = { loaderData: { video_layout: null, 'video_(id)/page': { videoInfoRes: { item_list: [item] } } } }
  const calls = []
  t.mock.method(global, 'fetch', async (u, options) => {
    calls.push(u.href)
    assert.equal(options.redirect, 'manual')
    if (u.href === url) return Response.redirect(shared)
    return new Response('<script>window._ROUTER_DATA = ' + JSON.stringify(data) + ';</script>')
  })
  const note = await importNote(link.url)
  assert.deepEqual(calls, [url, shared])
  const draft = recipeDraft(note, link)
  assert.deepEqual(draft.source, { platform: 'douyin', id, url, author: '小厨' })
  assert.equal(draft.dishName, '蒸鸡蛋')
  assert.equal(draft.ingredients, '鸡蛋2个、温水')
  assert.deepEqual(draft.steps, ['鸡蛋打散', '加入1.5倍温水拌匀', '上锅蒸8分钟'])
  await importNote(direct)
  assert.equal(calls.at(-1), 'https://www.douyin.com/share/video/' + id + '/')
  item.aweme_id = '7123456789012345679'
  await assert.rejects(importNote(url), /wrong item/)
})

test('每次跳转核对目标平台和视频域名', async t => {
  const mock = t.mock.method(global, 'fetch', async () => Response.redirect('https://xhslink.com/o/alice'))
  await assert.rejects(importNote(url), /invalid share/)
  assert.equal(mock.mock.callCount(), 1)
  validate('https://aweme.snssdk.com/aweme/v1/playwm/?video_id=demo', true, 'douyin')
  validate('https://v-test.douyinvod.com/a.mp4', true, 'douyin')
  for (const bad of ['https://aweme.snssdk.com/other', 'https://v.douyinvod.com.evil.test/a',
    'https://v.xhscdn.com/a', 'https://127.0.0.1/a']) {
    assert.throws(() => validate(bad, true, 'douyin'))
  }
})

test('小红书网页笔记按作品编号读取，单行正文拆为用料和做法', async t => {
  const noteId = '6a19301e0000000006030f51'
  const address = 'https://www.xiaohongshu.com/explore/' + noteId + '?xsec_token=abc%2B123'
  const note = { noteId, title: '香煎豆腐', desc: '食材：豆腐一块 做法：①豆腐切片②中火煎至两面金黄' }
  const state = { note: { noteDetailMap: { [noteId]: { note } } } }
  t.mock.method(global, 'fetch', async () => new Response('<script>window.__INITIAL_STATE__=' + JSON.stringify(state) + '</script>'))
  const draft = recipeDraft(await importNote(address), shareLink(address))
  assert.equal(draft.source.url, address)
  assert.equal(draft.source.platform, 'xhs')
  assert.equal(draft.ingredients, '豆腐一块')
  assert.deepEqual(draft.steps, ['豆腐切片', '中火煎至两面金黄'])
})

test('从字幕整理准备、火候、用量和装盘，缺少做法时不编造步骤', () => {
  const title = '今天来一份下饭的番茄炒蛋'
  const note = { title, description: title + ' #番茄炒蛋 #家常菜', captions: ['番茄炒蛋', '喜欢记得收藏'] }
  assert.deepEqual(recipeDraft(note, link).steps, [])
  note.captions.push('一勺白糖', '一勺番茄酱', '一勺醋', '一勺生抽', '一勺蚝油', '一勺玉米淀粉', '一勺清水')
  assert.deepEqual(recipeDraft(note, link).steps, [])
  note.captions = ['番茄炒蛋', '为什么喜欢炒蛋', '今天我们来做饭']
  note.captions.push('番茄烫一下去皮', '鸡蛋 2 个打散', '热锅冷油', '倒入蛋液', '加入少许盐', '中火翻炒', '30秒', '撒上葱花装盘')
  const draft = recipeDraft(note, link)
  assert.equal(draft.dishName, '番茄炒蛋')
  assert.equal(draft.origin, '视频字幕识别')
  assert.match(draft.ingredients, /鸡蛋 2 个.*盐 少许/)
  assert.match(draft.steps.join(' '), /^番茄烫一下去皮.*打散.*热锅.*中火.*30秒.*装盘$/)
})

test('仅删除属于当前抖音菜谱的本地封面', () => {
  const removed = []
  global.wx = { env: { USER_DATA_PATH: '/session' }, getFileSystemManager: () => ({ unlink: o => removed.push(o.filePath) }) }
  const shot = { src: '/session/shiji-douyin_' + id + '.jpg' }
  removePhoto(shot, 'douyin_7123456789012345679')
  removePhoto(shot, 'douyin_' + id)
  assert.deepEqual(removed, [shot.src])
})

const bv = 'BV1uY8vzkEmx'
const video = 'https://www.bilibili.com/video/' + bv + '/'

test('B 站短链和 AV 链接归并到 BV，保留原链接且简介足够时不下载视频', async t => {
  const short = 'https://b23.tv/tEsT123?share_source=copy_link'
  const link = shareLink('【鸡蛋羹-哔哩哔哩】 ' + short)
  const info = {
    bvid: bv, aid: 123456, title: '鸡蛋羹 | 家常做法', owner: { name: '小厨' },
    desc: '鸡蛋羹：\n1.鸡蛋打散。\n2.加水拌匀。\n3.小火蒸8分钟。', pages: [{ page: 1, cid: 35, duration: 90 }]
  }
  const calls = []
  t.mock.method(global, 'fetch', async u => {
    calls.push(u.href)
    if (u.href === short) return Response.redirect('https://m.bilibili.com/video/av123456/')
    return Response.json({ code: 0, data: info })
  })
  const draft = recipeDraft(await importNote(link.url), link)
  assert.equal(draft.origin, '视频简介')
  assert.deepEqual(draft.steps, ['鸡蛋打散', '加水拌匀', '小火蒸8分钟'])
  assert.deepEqual(draft.source, { platform: 'bilibili', author: '小厨', url: short, id: bv })
  assert.equal(sourceName(draft.source), '哔哩哔哩')
  assert.deepEqual(calls, [short, 'https://api.bilibili.com/x/web-interface/view?aid=123456'])
  assert.equal((await importNote(video)).id, bv)
  await assert.rejects(importNote(video + '?p=2'), /wrong video or part/)
  for (const bad of [video + '?p=0', video + '?p=2&p=3', 'https://b23.tv.example.org/abc',
    'https://www.bilibili.com/other/' + bv, 'https://api.bilibili.com/x/web-interface/view?aid=123456']) {
    assert.equal(shareLink(bad), null)
    assert.throws(() => validate(bad, false))
  }
})

test('合集只读目标分 P，视频地址每一跳都受限', async t => {
  const calls = []
  const info = {
    bvid: bv, title: '一周晚餐', desc: '做法：炒鸡蛋。加盐出锅。',
    pages: [{ page: 1, cid: 11, part: '炒蛋' }, { page: 2, cid: 22, part: '红烧肉', duration: 90 }]
  }
  t.mock.method(global, 'fetch', async u => {
    calls.push(u)
    if (u.pathname.endsWith('/view')) return Response.json({ code: 0, data: info })
    if (u.pathname.endsWith('/playurl')) return Response.json({ code: 0, data: { dash: { video: [{
      codecid: 7, width: 854, height: 480, baseUrl: 'https://v.bilivideo.com/test',
      backupUrl: ['https://backup.bilivideo.com/test']
    }] } } })
    return Response.redirect('https://other.invalid/video')
  })
  const link = shareLink(video + '?from=share&p=2')
  const note = await importNote(link.url)
  assert.equal(note.id, bv + '_p2')
  assert.notEqual(note.id, shareLink(video).id)
  assert.equal(note.title, '红烧肉')
  assert.deepEqual(recipeDraft(note, link).steps, [])
  assert.equal(calls[1].searchParams.get('cid'), '22')
  assert.deepEqual(calls.slice(2).map(u => u.hostname), ['v.bilivideo.com', 'backup.bilivideo.com'])
})

test('明确无关时先暂停，用户可继续。标题模糊或有烹饪线索时直接识别', async t => {
  const info = { bvid: bv, title: '剪辑教程', desc: '步骤：切换镜头。添加滤镜。', pages: [{ page: 1, cid: 35, duration: 60 }] }
  let playback = 0
  t.mock.method(global, 'fetch', async u => {
    if (u.pathname.endsWith('/view')) return Response.json({ code: 0, data: info })
    playback++
    return Response.json({ code: 0, data: {} })
  })
  assert.deepEqual(await importNote(video), { id: bv, needsConfirmation: true })
  assert.equal(playback, 0)
  const confirmed = await importNote(video, undefined, bv)
  assert.equal(playback, 1)
  assert.deepEqual(recipeDraft(confirmed, shareLink(video)).steps, [])
  assert.equal((await importNote(video, undefined, 'other')).needsConfirmation, true)
  for (const title of ['今天也有小惊喜', '美食剪辑教程：从下锅到摆盘', '']) {
    info.title = title
    info.desc = ''
    assert.equal((await importNote(video)).needsConfirmation, undefined)
  }
  assert.equal(playback, 4)
})

test('片名和片尾推荐不是步骤，字幕中重复的量词不当作食材用量', () => {
  const note = { title: '三分钟学做菜', captions: ['番茄炒蛋', '3分铺', '推荐：番茄炒蛋的做法'] }
  assert.deepEqual(recipeDraft(note, shareLink(video)).steps, [])
  const dish = recipeDraft({
    title: '厨师长教你：“炝炒大白菜”的家常做法',
    captions: ['炝炒大白菜', '将白菜一片一片剥下', '洗净切段', '热锅倒油', '大火翻炒均匀即可出锅']
  }, shareLink(video))
  assert.equal(dish.dishName, '炝炒大白菜')
  assert.doesNotMatch(dish.ingredients, /一片/)
})
