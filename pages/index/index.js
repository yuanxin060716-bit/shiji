const menu = require('../menu')
const { readMeals } = require('../recipes')

Page({
  data: { date: '', top: 48, barHeight: 32, limits: [0, 20, 30], limit: 0, picks: [] },

  onLoad: function () {
    const menu = wx.getMenuButtonBoundingClientRect()
    if (menu && menu.top && menu.height) {
      this.setData({ top: menu.top, barHeight: menu.height })
    }
  },

  onShow: function () {
    const today = new Date()
    const month = ('0' + (today.getMonth() + 1)).slice(-2)
    const date = ('0' + today.getDate()).slice(-2)
    this.setData({ date: month + '.' + date + '   星期' + '日一二三四五六'[today.getDay()] })
    this.refreshPicks()
  },

  refreshPicks: function () {
    const meals = readMeals()
    const recent = new Map()
    for (const meal of meals) {
      if (meal.date > (recent.get(meal.name) || '')) recent.set(meal.name, meal.date)
    }
    const inventoryRows = menu.stock()
    const stock = inventoryRows || []
    const rows = menu.choices(null, this.data.limit, stock)
    const { soonCount, expiredCount, due } = menu.expirySummary(stock)
    this.setData({ soonCount, expiredCount, due: due.slice(0, 2), dueCount: due.length, stockError: !inventoryRows })
    const inventory = stock.length - expiredCount
    const previous = this.pool || []
    this.pool = menu.distinct(rows).map(row => {
      const last = recent.get(row.name)
      const hint = !inventory || !row.matched
        ? last ? '上次 ' + last.slice(5).replace('-', '/') + ' 做过' : row.difficulty || '看看做法'
        : row.hint
      return Object.assign({}, row, { hint })
    })
    // 换一桌后看完菜谱仍回到原桌。临期食材发生变化时，从新推荐的第一桌开始。
    const changed = this.pool.some((row, i) => {
      const old = previous[i]
      return !old || old.name !== row.name || (old.soon && old.soon.names) !== (row.soon && row.soon.names)
    })
    this.offset = changed ? 0 : this.offset % this.pool.length
    this.showPicks()
  },

  showPicks: function () {
    const picks = this.pool.slice(this.offset, this.offset + 3)
    if (picks.length < 3) picks.push(...this.pool.slice(0, Math.min(this.offset, 3 - picks.length)))
    this.setData({ picks, more: this.pool.length > 3 })
  },

  chooseTime: function (e) {
    this.offset = 0
    this.setData({ limit: this.data.limits[e.currentTarget.dataset.index] })
    this.refreshPicks()
  },

  changeMenu: function () {
    this.offset = (this.offset + 3) % this.pool.length
    this.showPicks()
  },

  pickDish: function (e) {
    menu.open(this.data.picks[e.currentTarget.dataset.index])
  },

  decide: function () {
    const ready = this.data.picks.filter(item => item.ready)
    const choices = ready.length ? ready : this.data.picks
    const due = choices.filter(item => item.soon)
    const earliest = Math.min(...due.map(item => item.soon.days))
    const group = due.length ? due.filter(item => item.soon.days === earliest) : choices
    menu.open(group[Math.floor(Math.random() * group.length)])
  },

  quickMeal: function () {
    wx.navigateTo({ url: '/pages/calendar/calendar?quick=1' })
  },

  openFeedback: function () {
    wx.navigateTo({ url: '/pages/feedback/feedback' })
  },

  goToCamera: function () {
    wx.navigateTo({ url: '/pages/camera/camera' })
  },
  goToMyBook: function () {
    wx.navigateTo({ url: '/pages/mybook/mybook' })
  },
  goToCalendar: function () {
    wx.navigateTo({ url: '/pages/calendar/calendar' })
  },
  goToFridge: function () {
    wx.navigateTo({ url: '/pages/fridge/fridge' })
  },
  showDue: function () {
    wx.navigateTo({ url: '/pages/result/result?soon=1' })
  },
  goToHall: function () {
    wx.navigateTo({ url: '/pages/hall/hall' })
  }
})
