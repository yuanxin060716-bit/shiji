const journal = require('../journal')
const kitchen = require('../kitchen')
const menu = require('../menu')
const { readMeals, findRecipe } = require('../recipes')

function stockKey(inventory) {
  return JSON.stringify(inventory.filter(row => !menu.expiry(row.expiryDate).expired))
}

Page(journal('这一餐', {
  data: { meal: null, portions: [], message: '', friend: null },

  onLoad: function (options) {
    this.id = decodeURIComponent(options.id || '')
    if (options.justSaved) this.setData({ justSaved: true, navTitle: '已记入日历' })
  },

  onShow: function () {
    const meal = readMeals().find(m => m.id === this.id)
    if (!meal) return this.setData({ meal: null })
    const recipe = meal.recipeId && findRecipe(meal.recipeId)
    const friend = kitchen.byId(meal.recipeId) || null
    if (meal.used) return this.setData({ meal, friend, portions: [], stockError: false })
    const inventory = menu.stock()
    if (!inventory) return this.setData({ meal, friend, stockError: true })
    const items = meal.needs ? menu.uniqueNeeds(meal.needs) : (recipe ? menu.needs(recipe) : [])
    const portions = []
    const expired = []
    for (const item of items) {
      const previous = this.data.portions.find(p => p.name === menu.normalize(item.name) && p.edited)
      const [check] = menu.compare([previous || item], inventory)
      if (check.expiredCount) expired.push(check.name)
      if (previous) {
        const available = check.available * menu.factor(check.unit, previous.unit)
        portions.push({ ...previous, available: Number(available.toFixed(6)) })
      } else if (check.row) {
        portions.push({ name: check.name, unit: check.unit, available: check.available,
          amount: check.unknown || check.gap ? '' : String(check.use) })
      }
    }
    const key = stockKey(inventory)
    const stockChanged = !!this.stockKey && this.stockKey !== key
    this.stockKey = key
    this.setData({ meal, portions, friend, stockError: false, stockChanged, expiredNames: expired.join('、') })
  },

  editMeal: function () {
    wx.navigateTo({ url: '/pages/calendar/calendar?editId=' + encodeURIComponent(this.id) })
  },

  typeAmount: function (e) {
    const index = Number(e.currentTarget.dataset.field)
    this.setData({ ['portions[' + index + '].amount']: e.detail.value, ['portions[' + index + '].edited']: true })
  },

  useStock: function () {
    if (this.data.meal.used || this.data.stockError) return
    const stock = menu.stock()
    if (!stock || this.stockKey !== stockKey(stock)) {
      this.onShow()
      return this.notify('库存有变化，请重新核对')
    }
    // 弹窗和实际扣减共用同一份用量快照。
    const rows = this.data.portions.filter(i => i.amount.trim() && Number(i.amount) !== 0)
      .map(i => ({ ...i }))
    if (!rows.length) return this.notify('请填入实际用量')
    const bad = rows.find(i => !/^\d+(\.\d{1,3})?$/.test(i.amount) || Number(i.amount) > i.available)
    if (bad) return this.notify(bad.name + '用量有误或库存不足')
    const used = rows.map(i => i.name + ' ' + i.amount + i.unit).join('、')
    const confirmedStock = this.stockKey
    this.openPanel({ title: '从冰箱扣除这些食材？', content: used, action: '确认扣除' }, () => {
      const meals = readMeals()
      const meal = meals.find(m => m.id === this.id)
      if (!meal || meal.used) return this.onShow()
      const before = menu.stock()
      if (!before || confirmedStock !== stockKey(before)) {
        this.onShow()
        return this.notify('库存有变化，请重新核对')
      }
      const after = before.slice()
      const checks = menu.compare(rows, before)
      for (let i = 0; i < rows.length; i++) {
        const item = rows[i]
        let remaining = Number(item.amount)
        for (const batch of checks[i].batches) {
          const take = Math.min(remaining, batch.quantity * menu.factor(batch.unit, item.unit))
          after[before.indexOf(batch)] = menu.adjustBatch(batch, -take, item.unit)
          remaining = Number((remaining - take).toFixed(9))
          if (!remaining) break
        }
        if (remaining) return this.notify('库存不足，请重新核对')
      }
      let changed = false
      try {
        wx.setStorageSync('fridgeIngredients', after.filter(i => i.quantity > 0))
        changed = true
        meal.used = used
        wx.setStorageSync('shijiMeals', meals)
      } catch (err) {
        if (changed) {
          try {
            wx.setStorageSync('fridgeIngredients', before)
          } catch (restoreError) {
            this.onShow()
            return this.notify('请到冰箱核对库存，勿重复扣除')
          }
        }
        return this.notify('没有扣除，请检查本机空间')
      }
      this.onShow()
      this.notify('已更新冰箱库存')
    })
  },

  typeMessage: function (e) {
    this.setData({ message: e.detail.value })
  },

  homework: function () {
    const { friend, meal, message } = this.data
    if (!friend || !meal.shot) return
    const undo = !!meal.homework
    this.openPanel({
      title: undo ? '撤回这份作业？' : '交到' + friend.friendName + '的示例厨房？',
      content: undo ? '私人记录和照片会保留。' : '仅展示成品照片和本次留言。评分和私人心得会保留在日历里。仅本机可见。',
      action: undo ? '撤回' : '确认交作业', danger: undo, art: meal.shot.src
    }, () => {
      const meals = readMeals()
      const current = meals.find(m => m.id === this.id)
      if (!current || !current.shot || current.shot.src !== meal.shot.src) return this.onShow()
      if (undo) delete current.homework
      else current.homework = { message: message.trim().slice(0, 120) }
      try {
        wx.setStorageSync('shijiMeals', meals)
      } catch (err) {
        return this.notify('没有保存，请重试')
      }
      this.setData({ message: '' })
      this.onShow()
      this.notify(undo ? '作业已撤回' : '已放入示例厨房')
    })
  },

  seeHomework: function () {
    kitchen.showComments(this.data.meal.recipeId)
  }
}))
