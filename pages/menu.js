const kitchen = require('./kitchen')
const { normalize } = require('./ingredients')
const guides = require('./fridge/directions')
const { readBook, keyOf, showRecipe, illustration, guideFor, measure, ingredientText, cookingSteps } = require('./recipes')

const builtins = [
  { name: '番茄炒蛋', difficulty: '简单', time: '15分钟' },
  { name: '番茄蛋汤', difficulty: '简单', time: '10分钟' },
  { name: '番茄牛腩', difficulty: '较难', time: '60分钟' },
  { name: '葱爆牛肉', difficulty: '中等', time: '20分钟' },
  { name: '青椒肉丝', difficulty: '简单', time: '15分钟' },
  { name: '青椒炒蛋', difficulty: '简单', time: '10分钟' },
  { name: '小炒肉', difficulty: '中等', time: '20分钟' },
  { name: '地三鲜', difficulty: '中等', time: '30分钟' },
  { name: '麻婆豆腐', difficulty: '中等', time: '20分钟' },
  { name: '番茄炒茄子', difficulty: '简单', time: '15分钟' },
  { name: '土豆炖牛肉', difficulty: '较难', time: '45分钟' },
  { name: '蛋炒饭', difficulty: '简单', time: '10分钟' },
  { name: '紫菜蛋花汤', difficulty: '简单', time: '10分钟' },
  { name: '糖醋排骨', difficulty: '中等', time: '40分钟' },
  { name: '素炒青菜', difficulty: '简单', time: '8分钟' }
].map(item => Object.assign(item, { ingredients: Object.keys(guides[item.name].main) }))

function stock() {
  try {
    const list = wx.getStorageSync('fridgeIngredients')
    if (list == null || list === '') {
      if (wx.getStorageInfoSync && wx.getStorageInfoSync().keys.includes('fridgeIngredients')) return null
      return []
    }
    if (!Array.isArray(list)) return null
    return list.map(row => typeof row === 'string' ? { name: row, quantity: 1, unit: '个', selected: false } : row)
  } catch (err) {
    return null
  }
}

// 只比较本地日历上的日期，过期日当天仍提醒尽快吃掉。
function expiry(date, now = new Date()) {
  if (!date) return {}
  const [year, month, day] = date.split('-').map(Number)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const days = (Date.UTC(year, month - 1, day) - today) / 86400000
  if (days < 0) return { expired: true, label: '过期 ' + -days + ' 天，请丢弃' }
  if (days > 3) return { label: date + ' 到期' }
  const when = days === 0 ? '今天' : days === 1 ? '明天' : days + '天后'
  return { soon: true, days, deadline: when + '到期', label: when + '到期，尽快吃掉' }
}

function expirySummary(list) {
  const now = new Date()
  const expiryInfo = list.map(item => expiry(item.expiryDate, now))
  const due = new Map()
  expiryInfo.forEach((info, i) => {
    if (!info.soon) return
    const name = list[i].name
    const key = normalize(name)
    if (!due.has(key) || info.days < due.get(key).days) {
      due.set(key, { name, days: info.days, deadline: info.deadline })
    }
  })
  return {
    expiryInfo,
    due: Array.from(due.values()).sort((a, b) => a.days - b.days),
    soonCount: expiryInfo.filter(info => info.soon).length,
    expiredCount: expiryInfo.filter(info => info.expired).length
  }
}

// 旧记餐记录也可能同时列出两种叫法。保留一行，让用户核对实际用量。
function uniqueNeeds(items) {
  const rows = new Map()
  for (const item of items) {
    const name = normalize(item.name)
    if (rows.has(name)) rows.get(name).amount = 0
    else rows.set(name, { ...item, name })
  }
  return Array.from(rows.values())
}

const quantity = /(\d+(?:\.\d+)?|一|两|二|三|四|五|半)\s*(千克|公斤|毫升|克|斤|个|只|根|把|颗|棵|穗|条|枚|碗|片|块|份|盒|瓶|瓣|kg|g|ml)/
const beforeName = new RegExp('^' + quantity.source, 'i')
const afterName = new RegExp(quantity.source + '$', 'i')

// 只有明确给出的用量才参与计算。私人食谱里的调味料不作为缺主料的依据。
function needs(recipe, servings, pantryOnly = false) {
  const guide = guideFor(recipe)
  if (guide) return measure(pantryOnly ? guide.pantry : guide.main, servings || recipe.servings || 2)
  const rows = []
  for (const part of ingredientText(recipe.ingredients).split(/[，、,；;\n]+/)) {
    const raw = part.trim().replace(/^(?:食材|主料|配料)\s*[：:]\s*/, '')
    const match = raw.match(beforeName) || raw.match(afterName)
    const name = normalize(match ? raw.replace(match[0], '') : raw.replace(/[\s（(].*|适量$|少许$/, ''))
    const seasoning = /^(盐|食盐|糖|白糖|冰糖|酱油|生抽|老抽|醋|油|食用油|蚝油|淀粉|玉米淀粉|香油|料酒|胡椒粉|清水|水|葱|姜|葱花|蒜|蒜末|花椒|花椒油|花椒粉|干辣椒|八角)$/.test(name)
    if (!name || seasoning !== pantryOnly) continue
    const [, count, unit = ''] = match || []
    const amount = Number(count) || ({ 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5, 半: .5 })[count] || 0
    rows.push({ name, amount, unit })
  }
  return uniqueNeeds(rows)
}

const grams = { 克: 1, g: 1, 斤: 500, 公斤: 1000, 千克: 1000, kg: 1000 }

function factor(from, to) {
  from = from.toLowerCase().replace(/^ml$/, '毫升')
  to = to.toLowerCase().replace(/^ml$/, '毫升')
  return from === to ? 1 : grams[from] && grams[to] ? grams[from] / grams[to] : 0
}

function adjustBatch(row, change, unit) {
  const quantity = Number((row.quantity + change * factor(unit, row.unit)).toFixed(9))
  if (Number(quantity.toFixed(3)) !== quantity && grams[row.unit.toLowerCase()]) {
    return { ...row, quantity: Number((quantity * factor(row.unit, '克')).toFixed(3)), unit: '克' }
  }
  return { ...row, quantity }
}

// 同一批次顺序用于临期推荐和实际扣减。未填日期的排在最后。
function compare(items, inventory) {
  return items.map(item => {
    const name = normalize(item.name)
    const matches = inventory.filter(s => normalize(s.name) === name)
    const fresh = matches.filter(s => !expiry(s.expiryDate).expired)
      .sort((a, b) => (a.expiryDate || '9999').localeCompare(b.expiryDate || '9999') || a.name.localeCompare(b.name))
    const row = fresh.find(s => factor(item.unit, s.unit)) || fresh[0]
    const batches = fresh.filter(s => factor(s.unit, row.unit))
    let unit = row ? row.unit : item.unit
    // 混合重量单位时用克核对，避免把小份用量舍入为零。
    if (grams[unit.toLowerCase()] && (batches.some(s => s.unit !== unit) ||
        !Number.isInteger(item.amount * factor(item.unit, unit) * 1000))) unit = '克'
    const available = Number(batches.reduce((sum, s) => sum + s.quantity * factor(s.unit, unit), 0).toFixed(3))
    const use = Number((item.amount * factor(item.unit, unit)).toFixed(3))
    const unknown = !!row && (!use || (available < use && batches.length < fresh.length))
    const short = unknown ? 0 : Math.max(0, Number((item.amount - available * factor(unit, item.unit)).toFixed(6)))
    const gap = short ? name + ' ' + short + item.unit : !row ? name : ''
    const expiredCount = matches.length - fresh.length
    return { name, row, batches, unit, available, use, gap, unknown, expiredCount, expired: !row && expiredCount > 0 }
  })
}

function minutes(text) {
  const match = String(text || '').trim().match(/^(?:(\d+(?:\.\d+)?)\s*小时)?\s*(?:(\d+)\s*(?:分钟|分|min))?$/i)
  return match ? Number(match[1] || 0) * 60 + Number(match[2] || 0) : 0
}

function choices(selected, limit, fridge = stock()) {
  if (!fridge) return []
  const fresh = new Set()
  const expired = new Set()
  const upcoming = new Map()
  for (const row of fridge) {
    const info = expiry(row.expiryDate)
    if (info.expired) expired.add(normalize(row.name))
    else fresh.add(normalize(row.name))
    if (!selected && info.soon) upcoming.set(row, { name: row.name, days: info.days, deadline: info.deadline })
  }
  const names = selected ? selected.map(normalize).filter(name => fresh.has(name)) : [...fresh]
  const list = []
  function add(recipe, kind) {
    const name = recipe.dishName || recipe.name
    const time = minutes(recipe.time)
    if (!name || (limit && (!time || time > limit))) return
    // 只记了菜名或食材的条目仍可在谱本和手选配菜里找到。
    if (!selected && kind === 'book') {
      const guide = guideFor(recipe)
      if (!cookingSteps(recipe.steps || (guide && guide.steps)).length) return
    }
    const items = needs(recipe)
    const matched = items.filter(s => names.includes(s.name)).length
    if (selected && !matched) return
    const check = compare(items, fridge)
    const due = check.map(i => upcoming.get(i.row)).filter(Boolean).sort((a, b) => a.days - b.days)
    const soon = due.length ? {
      names: due.map(i => i.name).join('、'),
      days: due[0].days,
      label: (due[0].days === due[due.length - 1].days ? '' : '最早') + due[0].deadline
    } : null
    const gaps = check.filter(i => i.gap)
    const unknown = check.some(i => i.unknown)
    const ready = items.length > 0 && !gaps.length && !unknown
    const expiredNames = expired.size ? items.concat(needs(recipe, 0, true))
      .filter(i => expired.has(i.name)).map(i => i.name).join('、') : ''
    const hint = !items.length || !names.length ? '查看食材' : gaps.length
      ? (gaps.length === 1 && !unknown ? '只差 ' : '还需 ') + gaps.map(i => i.gap).join('、')
      : unknown ? '种类齐了，核对用量' : '主料够用'
    list.push({
      name, kind, id: String(keyOf(recipe)), time: recipe.time || '', difficulty: recipe.difficulty || '',
      source: kind === 'book' ? '我的谱本' : kind === 'friend' ? recipe.friendName + '的厨房' : '家常菜',
      art: recipe.shot ? recipe.shot.src : recipe.art || illustration(name), photo: !!recipe.shot,
      extra: selected ? check.filter(i => i.row && !names.includes(i.name)).map(i => i.row.name) : [],
      expiredNames,
      gapCount: items.length ? gaps.length : 9999, oneShort: gaps.length === 1 && !unknown,
      matched, ready, soon, hint, favorite: !!recipe.favorite
    })
  }
  readBook().forEach(recipe => add(recipe, 'book'))
  builtins.forEach(recipe => add(recipe, 'base'))
  kitchen.recipes.forEach(recipe => add(recipe, 'friend'))
  // 同名菜优先打开私人版本。首页可尝试好友做法，冰箱优先展示能调整人份的版本。
  const order = selected ? ['book', 'base', 'friend'] : ['book', 'friend', 'base']
  // 首页先看主料是否够用，再优先用掉最早到期的食材。手选配菜保留原排序。
  return list.sort((a, b) => b.ready - a.ready ||
    Number(!!b.soon) - Number(!!a.soon) || (a.soon && a.soon.days - b.soon.days) ||
    Number(!!b.matched) - Number(!!a.matched) ||
    (names.length && (a.gapCount - b.gapCount || b.matched - a.matched)) ||
    order.indexOf(a.kind) - order.indexOf(b.kind) || b.favorite - a.favorite)
}

function distinct(rows) {
  const seen = new Set()
  return rows.filter(item => {
    if (seen.has(item.name)) return false
    seen.add(item.name)
    return true
  })
}

function open(item) {
  if (item.kind === 'book') return kitchen.showCopy(item.id)
  if (item.kind === 'friend') return showRecipe(kitchen.byId(item.id))
  const recipe = builtins.find(r => r.name === item.name)
  showRecipe(recipe)
}

module.exports = { builtins, choices, distinct, open, stock, needs, uniqueNeeds, compare, expiry, expirySummary, normalize, factor, adjustBatch }
