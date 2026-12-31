const fs = require('fs')
const harness = fs.readFileSync(__dirname + '/verify-final.cjs', 'utf8')
eval(harness.slice(0, harness.indexOf('const app=JSON')) + `;${testInventory}\ntestInventory()`)

function testInventory() {
  const menu = require(path.resolve('pages/menu'))
  const item = (name, quantity, expiryDate = '', unit = '个') => ({ name, quantity, expiryDate, unit })
  const tomato = item('番茄', 3)
  const eggs = item('鸡蛋', 4)
  const past = '2000-03-01'
  const today = new Date()
  const due = [today.getFullYear(), today.getMonth() + 1, today.getDate()].map(v => String(v).padStart(2, '0')).join('-')
  const dish = '番茄炒蛋'
  const choice = (selected, list) => menu.choices(selected, 0, list).find(r => r.kind === 'base' && r.name === dish)
  for (const n of [4, 2, 0]) {
    const stock = [tomato, ...(n ? [item('鸡蛋', n)] : [])]
    const match = choice(['番茄'], stock)
    assert.equal(match.ready, n === 4)
    assert.equal(match.oneShort, n !== 4)
    assert.equal(match.hint, choice(['番茄', '鸡蛋'], stock).hint)
    if (n < 4) assert(match.hint.includes('鸡蛋 ' + (4 - n) + '个'))
  }
  const two = [item('番茄', 1), item('西红柿', 1, due), item('番茄', 3, past), eggs]
  for (const list of [two, two.slice().reverse()]) {
    assert(choice(null, list).ready)
    assert.equal(choice(null, list).soon.days, 0)
    assert(choice(['西红柿'], list).ready)
  }
  const beef = [{ name: '牛肉', amount: 350, unit: '克' }]
  const weights = [item('牛肉', 0.5, due, '斤'), item('牛肉', 0.2, '', '千克')]
  assert(!menu.compare(beef, weights)[0].gap)
  assert(menu.compare(beef, [weights[0], item('牛肉', 1, '', '块')])[0].unknown)
  console.log('PASS checked ingredients, fresh quantities, aliases, weights and expiry order')

  const base = menu.builtins[0]
  const friend = require(path.resolve('pages/kitchen')).byId('hall_005')
  store.fridgeIngredients = [tomato, item('鸡蛋', 4, past)]
  store.myRecipes = [{ recipeId: 'private', dishName: dish, ingredients: '番茄 2 个、鸡蛋 4 个' }]
  const open = recipe => page('result', { result: encodeURIComponent(JSON.stringify(recipe)) })
  for (const p of [open(base), open(friend), page('result', { bookId: 'private' })]) {
    assert(p.data.stockNotes.some(n => n.warning && n.text.includes('鸡蛋已过期') && n.replacement === '另需新鲜鸡蛋 4个'))
  }
  const detail = open(base)
  detail.changeServings(e(1))
  assert.match(detail.data.stockNotes[0].replacement, /鸡蛋 6个/)
  store.fridgeIngredients.push(eggs)
  detail.onShow()
  assert.match(detail.data.stockNotes[0].text, /1 批已过期/)
  assert.match(detail.data.stockNotes[0].replacement, /鸡蛋 2个/)
  const list = page('result', { ingredients: encodeURIComponent('["番茄"]') })
  const index = list.data.matchedRecipes.findIndex(r => r.name === dish)
  assert.equal(list.data.matchedRecipes[index].extraLabel, '鸡蛋')
  list.includeStock(e(index))
  assert.equal(list.data.chosen, '番茄、鸡蛋')
  list.filterMatches(e(3))
  assert(!list.data.matchedRecipes.some(r => r.name === dish))
  store.fridgeIngredients = [tomato, eggs, item('食用油', 50, past, '毫升')]
  store.myRecipes[0].ingredients += '、食用油 20 毫升'
  for (const p of [open(base), open(friend), page('result', { bookId: 'private' })]) {
    assert(p.data.stockNotes.some(n => n.warning && n.text.includes('食用油已过期')))
  }
  const seasoning = choice(['番茄'], store.fridgeIngredients)
  assert.equal(seasoning.expiredNames, '食用油')
  assert(seasoning.ready && !seasoning.oneShort)
  console.log('PASS expiry across sources, serving changes, supplement and one-short filter')

  function dinner(stock, needs = menu.needs(base)) {
    store.fridgeIngredients = clone(stock)
    store.shijiMeals = [{ id: 'dinner', needs }]
    return page('meal', { id: 'dinner' })
  }
  const field = (field, value) => ({ currentTarget: { dataset: { field } }, detail: { value } })
  for (const [name, alias, category] of [
    ['番茄', '西红柿', '蔬菜'], ['土豆', '马铃薯', '蔬菜'], ['香菜', '芫荽', '蔬菜'],
    ['玉米', '苞米', '主食'], ['茄子', '落苏', '蔬菜'], ['奶酪', '芝士', '蛋奶']
  ]) {
    assert.equal(menu.normalize(' ' + alias + ' '), name)
    store.fridgeIngredients = [item(alias, 1), item(name, 1)]
    const fridge = page('fridge')
    assert.equal(fridge.data.groups.length, 1)
    assert.equal(fridge.data.groups[0].title, category)
    fridge.addIngredientNew()
    fridge.editField(field('name', alias))
    assert.equal(fridge.data.panel.batchLabels.length, 3)
    fridge.handleAiResult(JSON.stringify({ ingredients: [alias, name] }))
    assert.equal(fridge.data.panel.scanItems.length, 1)
    assert.equal(fridge.data.panel.scanItems[0].name, name)
    for (const [early, late] of [[alias, name], [name, alias]]) {
      const recipe = { recipeId: 'test', dishName: '小炒', ingredients: late + ' 2个', steps: ['下锅炒熟'] }
      store.myRecipes = [recipe]
      const stock = [item(early, 1, due), item(late, 1), item(early, 8, past)]
      for (const rows of [stock, stock.slice().reverse()]) {
        const pick = menu.choices(null, 0, rows).find(r => r.id === 'test')
        assert(pick.ready && pick.soon.days === 0 && pick.soon.names === early)
        assert(menu.choices([early], 0, rows).some(r => r.id === 'test' && r.ready))
        const meal = dinner(rows, menu.needs(recipe))
        assert.equal(meal.data.portions[0].available, 2)
        meal.typeAmount(field(0, '1'))
        meal.useStock()
        meal.confirmPanel()
        assert.deepEqual(store.fridgeIngredients, rows.filter(row => row.expiryDate !== due))
      }
    }
  }
  for (const [name, alias] of [['玉米', '苞米淀粉'], ['香菜', '芫荽籽'], ['茄子', '落苏干'], ['土豆', '马铃薯淀粉']]) {
    assert.notEqual(menu.normalize(alias), name)
  }
  const old = dinner([item('苞米', 2)], ['玉米', '苞米'].map(name => ({ name, amount: 1, unit: '个' })))
  assert.equal(old.data.portions.length, 1)
  assert.equal(old.data.portions[0].amount, '')
  store.myRecipes = []
  console.log('PASS ingredient aliases, fridge categories, scan deduplication, recipe matching, expiry order and legacy meals')
  const meal = dinner([tomato, eggs])
  for (const value of ['', '0', '1']) {
    meal.typeAmount(field(0, value))
    meal.typeAmount(field(1, '0'))
    meal.editMeal()
    meal.onShow()
    assert.equal(meal.data.portions[0].amount, value)
    assert.equal(meal.data.portions[1].amount, '0')
  }
  meal.useStock()
  assert.equal(meal.data.panel.content, '番茄 1个')
  // 确认框打开后才送达的输入事件不能改变本次扣减。
  meal.typeAmount(field(0, '2'))
  meal.confirmPanel()
  assert.equal(store.fridgeIngredients[0].quantity, 2)
  assert.equal(store.fridgeIngredients[1].quantity, 4)
  const changed = dinner([tomato, eggs])
  changed.typeAmount(field(0, '1'))
  store.fridgeIngredients.shift()
  changed.onShow()
  assert(changed.data.stockChanged)
  assert.equal(changed.data.portions[0].amount, '1')
  assert.equal(changed.data.portions[0].available, 0)
  changed.useStock()
  assert(!changed.data.panel)
  const batch = dinner([tomato, item('西红柿', 1, due), item('番茄', 5, past), eggs])
  assert.equal(batch.data.expiredNames, '番茄')
  batch.useStock()
  batch.confirmPanel()
  assert.deepEqual(store.fridgeIngredients, [item('番茄', 2), item('番茄', 5, past)])
  const steak = dinner(weights.slice().reverse(), beef)
  steak.useStock()
  steak.confirmPanel()
  assert.deepEqual(store.fridgeIngredients, [item('牛肉', 0.1, '', '千克')])
  console.log('PASS edited drafts including zero and empty, stock changes, expiry-first deductions')

  store.fridgeIngredients = [item('番茄', 1, due), item('鸡蛋', 3, past)]
  const fridge = page('fridge')
  const enter = (key, value) => fridge.editField(field(key, value))
  const save = wx.setStorageSync
  const read = wx.getStorageSync
  function failWrite(action) {
    const original = clone(store.fridgeIngredients)
    const displayed = clone(fridge.data.ingredients)
    wx.setStorageSync = () => { throw Error('full') }
    try { action() } finally { wx.setStorageSync = save }
    assert.deepEqual(store.fridgeIngredients, original)
    assert.deepEqual(clone(fridge.data.ingredients), displayed)
    assert.match(fridge.data.panel ? fridge.data.panel.error : fridge.data.notice, /保存失败/)
  }
  fridge.addIngredientNew()
  enter('name', '西红柿')
  enter('qty', '2')
  enter('expiryDate', '2099-03-01')
  failWrite(() => fridge.confirmPanel())
  assert.equal(fridge.data.panel.qty, '2')
  fridge.confirmPanel()
  assert.equal(store.fridgeIngredients[2].expiryDate, '2099-03-01')
  assert.equal(store.fridgeIngredients[0].expiryDate, due)
  fridge.addIngredientNew()
  enter('name', '番茄')
  assert.equal(fridge.data.panel.batchLabels.length, 3)
  enter('batch', '2')
  failWrite(() => fridge.confirmPanel())
  fridge.confirmPanel()
  assert.equal(store.fridgeIngredients[2].quantity, 3)
  assert.equal(store.fridgeIngredients.length, 3)
  failWrite(() => fridge.qtyPlus(e(0)))
  failWrite(() => fridge.qtyMinus(e(2)))
  fridge.editIngredient(e(0))
  enter('expiryDate', '2099-11-01')
  failWrite(() => fridge.confirmPanel())
  assert.equal(fridge.data.panel.expiryDate, '2099-11-01')
  fridge.confirmPanel()
  fridge.discardBatch(e(1))
  failWrite(() => fridge.confirmPanel())
  fridge.confirmPanel()
  assert.equal(store.fridgeIngredients.length, 2)
  wx.getStorageSync = key => {
    if (key === 'fridgeIngredients') throw Error('read failed')
    return read(key)
  }
  fridge.onShow()
  assert(fridge.data.stockError && fridge.data.ingredients.length === 2)
  assert(page('index').data.stockError)
  assert(open(friend).data.stockError)
  const first = page('fridge')
  first.addIngredientNew()
  first.editField(field('name', '豆腐'))
  first.confirmPanel()
  assert.equal(store.fridgeIngredients.length, 2)
  wx.getStorageSync = read
  fridge.loadIngredients()
  assert(!fridge.data.stockError)
  fridge.addIngredientNew()
  enter('name', '豆腐')
  wx.getStorageSync = () => { throw Error('read failed') }
  fridge.onShow()
  fridge.confirmPanel()
  assert.match(fridge.data.panel.error, /重试/)
  assert.equal(fridge.data.panel.name, '豆腐')
  wx.getStorageSync = read
  fridge.confirmPanel()
  assert(!fridge.data.panel && !fridge.data.stockError)
  assert.equal(store.fridgeIngredients.filter(r => r.name === '豆腐').length, 1)
  for (const action of ['discard', 'edit', 'merge']) {
    store.fridgeIngredients = [item('番茄', 1, action === 'discard' ? past : due), eggs]
    fridge.onShow()
    if (action === 'discard') fridge.discardBatch(e(0))
    if (action === 'edit') { fridge.editIngredient(e(0)); enter('qty', '7') }
    if (action === 'merge') { fridge.addIngredientNew(); enter('name', '番茄'); enter('batch', '1') }
    store.fridgeIngredients.shift()
    if (action !== 'edit') fridge.onShow()
    fridge.confirmPanel()
    assert.deepEqual(store.fridgeIngredients, [eggs])
    assert.match(fridge.data.panel.error, /变化/)
    assert.equal(fridge.data.panel.stale, action !== 'merge')
    fridge.closePanel()
  }
  console.log('PASS separate and merged batches, failed read and write, discard and safe retry')

  const milk = { ...item('牛奶', 2, due, '盒'), category: '蛋奶' }
  store.fridgeIngredients = [milk, item('牛奶', 1, past, '盒')]
  fridge.onShow()
  fridge.restock(e(0))
  const form = fridge.data.panel
  assert.equal(form.name, '牛奶')
  assert.equal(form.unit, '盒')
  assert.equal(form.categories[form.categoryIndex], '蛋奶')
  assert.equal(form.expiryDate, '')
  assert.equal(form.batch, 0)
  assert.equal(form.batchLabels.length, 2)
  enter('qty', '3')
  enter('expiryDate', '2099-12-31')
  fridge.confirmPanel()
  assert.deepEqual(store.fridgeIngredients.map(i => i.expiryDate), [due, past, '2099-12-31'])
  fridge.finishBatch(e(0))
  failWrite(() => fridge.confirmPanel())
  fridge.confirmPanel()
  assert.match(fridge.data.notice, /已吃完/)
  assert.deepEqual(store.fridgeIngredients.map(i => i.quantity), [1, 3])
  fridge.finishBatch(e(0))
  fridge.confirmPanel()
  assert.match(fridge.data.notice, /过期/)
  assert.equal(store.fridgeIngredients.length, 2)
  fridge.discardBatch(e(1))
  fridge.confirmPanel()
  assert.match(fridge.data.notice, /已丢弃/)
  assert.equal(store.fridgeIngredients[0].expiryDate, past)
  assert.equal(store.fridgeIngredients.length, 1)
  console.log('PASS batch restock, independent dates, consumption, spoilage and expired guard')

  store.fridgeIngredients = [item('牛肉', 300, due, '克')]
  fridge.onShow()
  fridge.handleAiResult('{"ingredients":["牛肉","鸡蛋"]}')
  fridge.confirmPanel()
  assert.equal(fridge.data.panel.scanItems[0].qty, '')
  assert.equal(store.fridgeIngredients[0].quantity, 300)
  enter('scanItems[0].qty', '150')
  failWrite(() => fridge.confirmPanel())
  fridge.confirmPanel()
  assert.deepEqual(store.fridgeIngredients.map(r => r.quantity), [300, 150])
  assert.equal(store.fridgeIngredients[1].expiryDate, '')

  let capture, compress, file, settings, aborted = 0
  const requests = []
  wx.chooseMedia = o => { capture = o }
  wx.openSetting = o => { settings = o }
  wx.compressImage = o => { compress = o }
  wx.getFileSystemManager = () => ({ readFile: o => { file = o } })
  wx.request = o => {
    requests.push(o)
    return { abort() { aborted++; o.fail({ errMsg: 'abort' }) } }
  }
  fridge.scanFridge()
  assert.match(fridge.data.panel.content, /通义千问/)
  fridge.panelAlternative()
  assert(fridge.data.panel.form)
  fridge.scanFridge()
  fridge.confirmPanel()
  capture.fail({ errMsg: 'chooseMedia:fail cancel' })
  assert(!fridge.data.panel)
  fridge.takePhoto()
  capture.fail({ errMsg: 'chooseMedia:fail auth deny' })
  assert.equal(fridge.data.panel.action, '去设置')
  fridge.confirmPanel()
  settings.success({ authSetting: { 'scope.camera': true } })
  const photo = () => capture.success({ tempFiles: [{ tempFilePath: 'sample.jpg' }] })
  const compressed = () => compress.success({ tempFilePath: 'small.jpg' })
  const loaded = () => file.success({ data: 'demo' })
  photo()
  fridge.confirmPanel()
  compressed()
  assert(!file)
  photo()
  compressed()
  fridge.confirmPanel()
  loaded()
  assert.equal(requests.length, 0)
  photo()
  compressed()
  loaded()
  requests[0].fail({ errMsg: 'timeout' })
  assert.equal(fridge.data.panel.action, '重新识别')
  fridge.confirmPanel()
  compressed()
  loaded()
  fridge.confirmPanel()
  assert.equal(aborted, 1)
  assert(!fridge.data.panel)
  const reply = { data: { output: { text: '{"ingredients":["鸡蛋"]}' } } }
  requests[1].success(reply)
  assert(!fridge.data.panel)
  photo()
  compressed()
  loaded()
  requests[1].success(reply)
  assert(fridge.data.panel.busy)
  fridge.onUnload()
  requests[2].success(reply)
  assert.equal(aborted, 2)
  assert.equal(requests.length, 3)
  assert(!fridge.data.panel.scanItems)
  console.log('PASS photo quantity review, cancel, settings, retry, abort, obsolete callback and unload')
}
