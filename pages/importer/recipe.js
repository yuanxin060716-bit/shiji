const { normalize, ingredientNames } = require('../ingredients')

// 保存可回看的完整链接，另用路径和作品编号去重。抖音的长编号始终按字符串处理。
function shareLink(text) {
  const urls = text.replace(/\\:/g, ':').match(/https?:\/\/[^\s，。；！【】《》<>"'）「」“”]+/gi)
  if (!urls || urls.length !== 1) return null
  const url = urls[0].replace(/^https?:/i, 'https:').replace(/[.,;!)]+$/, '')
  if (url.length > 2048 || /[\\\x00-\x1f]|https?:\/\//i.test(url.slice(8))) return null
  const path = url.split(/[?#]/)[0]
  const xhs = /^https:\/\/(?:www\.)?(?:xhslink\.com\/(?:[oa]\/)?([\w-]+)|xiaohongshu\.com\/(?:explore|discovery\/item)\/([a-f0-9]{24}))\/?$/i.exec(path)
  if (xhs) return { url, path, platform: 'xhs', id: xhs[2] ? xhs[2].toLowerCase() : 'short_' + xhs[1] }
  const dy = /^https:\/\/(?:v\.douyin\.com\/([\w-]+)|(?:www\.)?(?:douyin\.com\/(?:share\/)?|iesdouyin\.com\/share\/)video\/(\d{15,22}))\/?$/i.exec(path)
  if (dy) return { url, path, platform: 'douyin', id: dy[2] || 'short_' + dy[1] }
  const bili = /^https:\/\/(?:b23\.tv\/([\w-]+)|(?:(?:www|m)\.)?bilibili\.com\/video\/(BV[a-z0-9]{10}|av[1-9]\d{0,15}))\/?$/i.exec(path)
  if (bili) {
    const pages = url.slice(path.length).split('#')[0].slice(1).split('&').filter(v => v.startsWith('p='))
    if (pages.length > 1 || (pages.length && !/^p=[1-9]\d{0,3}$/.test(pages[0]))) return null
    const part = pages.length ? Number(pages[0].slice(2)) : 1
    const videoId = bili[2] ? bili[2].replace(/^bv/i, 'BV').replace(/^av/i, 'av') : 'short_' + bili[1]
    return { url, path, platform: 'bilibili', videoId, part, id: videoId + (part > 1 ? '_p' + part : '') }
  }
  return null
}

function dishName(title, description) {
  const quoted = title.match(/[“「《]([^”」》]{2,20})[”」》]/)
  if (quoted && quoted[1].match(foods)) return quoted[1]
  const name = title.split(/[，。！!？?｜|#\n]/)[0].trim()
    .replace(/^(?:这[道碗盘份]|今天做|教你做|菜名[：:]|零失败|0失败)/, '')
    .replace(/的做法$/, '').trim().slice(0, 60)
  // 分享标题常带推荐语，优先使用同时出现在标题里的菜名话题。
  const tags = description.match(/#[^\s#，。！\[【]+/g) || []
  const dish = tags.map(tag => tag.slice(1)).find(tag => tag.length >= 3 && tag.match(foods) &&
    (name.endsWith('的' + tag) || (!name && action.test(tag))))
  return dish || name
}

const action = /加入|加水|加盐|下入|放入|放点|放少许|放水|倒入|倒油|油热|热锅|下锅|出锅|出汁|搅匀|拌匀|洗净|切(?!换|屏|镜头)|焯|煮|炖|收汁|炒(?!股)|扣上|盖上|黏稠|粘稠|撒|洒|烤|捞出|蒸|煎|炸|焖|腌|去皮|剥皮|烫|划刀|爆香|烧开|调味|搅拌|翻面|[大中小]火|铺[平上开放在]|淋|浇|打散|压碎|揉|倒掉|盛出|沥干|装盘|关火|预热|冷藏|静置/
// 字幕按长名称优先匹配，避免把“苞米淀粉”拆成苞米和淀粉。
const otherFoods = '茄汁|鸡蛋|鸡胸肉|鸡腿|鸡翅|鸡肉|肥牛卷|肥牛|牛肉|五花肉|肉末|排骨|猪肉|羊肉|虾仁|虾|鱼片|米饭|面粉|面条|豆腐|青椒|辣椒粉|辣椒|胡萝卜|香菇|青菜|白菜|菠菜|葱花|葱|蒜末|蒜蓉|花椒|八角|胡椒粉|小米辣|料酒|生抽|老抽|蚝油|酱油|豆瓣酱|香醋|陈醋|醋|白糖|糖|盐|鸡精|淀粉|清水|牛奶|黄油|香油|花生油|食用油'.split('|')
const foods = new RegExp(ingredientNames.concat(otherFoods).sort((a, b) => b.length - a.length).join('|'), 'g')
const quantity = /(?:\d+(?:[./]\d+)?|[一二两三四五六七八九十半]+)\s*(?:茶匙|汤匙|小勺|大勺|毫升|公斤|克|勺|碗|匙|根|个|只|片|瓣|块|把|棵|穗|条|斤|g|ml)|少许|适量/
const beforeFood = new RegExp('(' + quantity.source + ')的?\\s*$', 'i')
const afterFood = new RegExp('^\\s*(' + quantity.source + ')', 'i')

function fromCaptions(lines, dish) {
  const ingredients = new Map()
  const parts = []
  for (let text of lines) {
    if (parts.length && /制作完成|分享到这里/.test(text)) break
    text = text.replace(/小T/g, '小丁').replace(/快速点下水/g, '快速焯水').replace(/蛙油/g, '蚝油').replace(/(?:宝米|玉来)淀粉/g, '玉米淀粉')
      .replace(/^(?:来调味|调味用|调料[：:])/, '').replace(/^允上/, '兑上')
      .replace(/收个汁/g, '收汁').replace(/盖盖子/g, '盖上锅盖').replace(/^搅匀了下$/, '搅匀后倒入')
      .replace(/^(?:现在|接着|然后)?我们(?:这个时候)?(?:就可以|就去|就)?/, '')
      .replace(/^(先.+)先$/, '$1').replace(/同埋/g, '和').replace(/调调味/g, '调味')
      .replace(/^倒(.{1,6})倒下去/, '放入$1').replace(/^落少许个?/, '加入少许')
    if (text === dish || /点赞|关注|收藏|零失败|教程|有手就会|^小红书|^抖音|^推荐[：:]|^0失败|^为什么|就会做/.test(text)) continue
    if (/的原因$|^就是比较|本身会|(?:到|成)这样$|这样[煮炒做]$|咧$|就[煮炒蒸]不.+了$/.test(text)) continue
    const mentions = text.match(foods) || []
    const season = mentions.length && quantity.test(text)
    const step = action.test(text) || season || /^(?:挤一下|兑上)|^加.+盐|十字刀|备用|下蛋|摊开|起锅|[\d一二两三四五六七八九十半]+(?:秒|分钟|小时|度|℃)/.test(text)
    if (!step && !mentions.length) continue
    for (const food of mentions) {
      const name = normalize(food)
      const index = text.indexOf(food)
      const amount = (text.slice(0, index).match(beforeFood) || text.slice(index + food.length).match(afterFood) || [])[1] || ''
      if (!ingredients.get(name)) ingredients.set(name, amount && text.includes(amount + amount) ? '' : amount)
    }
    if (/倒油|热油/.test(text) && !ingredients.has('食用油')) ingredients.set('食用油', '')
    if (!step || text.length < 2 || /^(?:再)?调味$/.test(text) || parts.slice(-4).some(p => p.includes(text))) continue
    parts.push(text)
  }
  const steps = []
  let line = ''
  for (const part of parts) {
    if (line && (line.length + part.length > 27 || /备用$/.test(line) ||
      /^(?:起锅|热锅|下入|倒入|冒|扣上|装盘|另起|关火|撒上|出锅|将.+调味)/.test(part) && !/之后$/.test(line) ||
      /^[一两三四半\d]+勺/.test(part) && !/勺/.test(line))) {
      steps.push(line)
      line = ''
    }
    line += (line ? '，' : '') + part
  }
  if (line) steps.push(line)
  const actions = parts.filter(p => action.test(p)).length
  return {
    ingredients: Array.from(ingredients, ([name, qty]) => name + (qty ? ' ' + qty : '')).join('、'),
    steps: steps.length === 1 && actions > 1 ? parts : steps,
    actions
  }
}

function recipeDraft(note, link) {
  const description = note.description || ''
  const body = description.replace(/#[^#\n]*?\[话题\]#/g, '').replace(/\[[^\]]+R\]/g, '').replace(/#[^\s#]+/g, '')
  const title = note.title || ''
  const dish = dishName(title, description)
  const time = (title + ' ' + body.split(/做法|步骤/)[0]).match(/(?:^|用时[：:]?\s*|耗时[：:]?\s*|\s)(\d+\s*(?:分钟|小时))/)
  const lines = body.replace(/(食材|主料|用料|配料|调料|做法|制作步骤|烹饪步骤|步骤)[：:]/g, '\n$1：')
    .replace(/(^|[\s：:；;。])(?:步骤)?\d+[、.．](?!\d)|[①-⑳]|\d\uFE0F?\u20E3/g, '$1\n')
    .split(/[\n；;。]+/).map(s => s.trim()).filter(Boolean)
  const ingredients = []
  const steps = []
  let section = ''
  for (const line of lines) {
    const header = line.match(/^(食材|主料|用料|材料|配料|调料|调味|做法|步骤|制作步骤|烹饪步骤)(?:[：:]\s*|$)(.*)/)
    if (header) section = /做法|步骤/.test(header[1]) ? 'steps' : 'ingredients'
    const content = header ? header[2] : line
    if (!content || content === title || content.replace(/[：:]$/, '') === dish || /^#|关注|收藏|点赞/.test(content)) continue
    if (section === 'ingredients' && (header || !action.test(content))) ingredients.push(content)
    else if (section === 'steps' || action.test(content)) steps.push(content)
  }
  // 非菜谱教程也常有编号和“步骤”标题，不能仅凭排版认定是烹饪过程。
  const supported = note.origin || ingredients.length || steps.some(s => action.test(s) || s.match(foods))
  const writtenSteps = supported && (section === 'steps' || steps.length > 1 || note.origin) ? steps : []
  const useVideo = writtenSteps.length < 2 && note.captions && note.captions.length
  const parsed = fromCaptions(useVideo ? note.captions : steps, dish)
  const videoSteps = useVideo && parsed.actions > 0 && parsed.steps.length >= 2
  return {
    dishName: dish, time: time ? time[1] : '', cover: note.cover || '',
    ingredients: ingredients.join('、') || parsed.ingredients,
    steps: videoSteps ? parsed.steps : writtenSteps,
    origin: note.origin || (videoSteps ? '视频字幕识别' : { xhs: '笔记正文', douyin: '视频文案', bilibili: '视频简介' }[link.platform]),
    source: { platform: link.platform, id: note.id || link.id, url: link.url, author: note.author || '' }
  }
}

module.exports = { shareLink, recipeDraft }
