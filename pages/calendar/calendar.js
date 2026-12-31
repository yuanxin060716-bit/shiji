const journal = require('../journal')
const menu = require('../menu')
const kitchen = require('../kitchen')
const { readMeals, readBook, keyOf, findRecipe, guideFor, illustration } = require('../recipes')
const { savePhoto, removePhoto } = require('../photo')

function dateKey(year, month, day) {
  return year + '-' + ('0' + month).slice(-2) + '-' + ('0' + day).slice(-2)
}

Page(journal('美食日历', {
  data: { weekdays: ['一', '二', '三', '四', '五', '六', '日'], days: [], meals: [], draft: null, stars: [1, 2, 3, 4, 5] },

  onLoad: function (options) {
    const now = new Date()
    this.today = dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate())
    this.selectDate(this.today)
    if (options.editId) {
      const meal = readMeals().find(m => m.id === decodeURIComponent(options.editId))
      if (!meal) return this.notify('这条记录已删除')
      this.editing = meal
      this.selectDate(meal.date)
      this.setData({
        navTitle: '补记这一餐', editing: true, linked: !!meal.recipeId || !!meal.used,
        draft: { name: meal.name, note: meal.note, rating: meal.rating || 0 },
        photo: meal.shot ? meal.shot.src : '', shared: !!meal.homework
      })
    } else if (options.quick || options.bookId || options.friendId || options.dish) {
      this.servings = Number(options.servings)
      if (options.bookId) this.recipe = findRecipe(decodeURIComponent(options.bookId))
      else if (options.friendId) this.recipe = kitchen.byId(decodeURIComponent(options.friendId))
      else if (options.dish) this.recipe = menu.builtins.find(item => item.name === decodeURIComponent(options.dish))
      if (!options.quick && !this.recipe) return this.notify('没找到这道菜，请返回重试')
      this.startMeal()
    }
  },

  onShow: function () {
    if (!this.data.draft && this.data.date) this.selectDate(this.data.date)
  },

  viewMeal: function (e) {
    const meal = this.data.meals[e.currentTarget.dataset.index]
    wx.navigateTo({ url: '/pages/meal/meal?id=' + encodeURIComponent(meal.id) })
  },

  rateMeal: function (e) {
    const value = Number(e.currentTarget.dataset.index)
    this.setData({ 'draft.rating': this.data.draft.rating === value ? 0 : value })
  },

  selectDate: function (date) {
    const [year, month, day] = date.split('-').map(Number)
    const first = (new Date(year, month - 1, 1).getDay() + 6) % 7
    const last = new Date(year, month, 0).getDate()
    const monthly = readMeals().filter(item => item.date.slice(0, 7) === date.slice(0, 7))
    const days = []
    for (let i = 1 - first; i <= last; i++) {
      if (i <= 0) {
        days.push({ date: 'pad' + i })
        continue
      }
      const key = dateKey(year, month, i)
      const meal = monthly.find(item => item.date === key)
      days.push({
        date: key, number: i, future: key > this.today, today: key === this.today,
        art: meal ? (meal.shot ? meal.shot.src : meal.art) : '', photo: !!(meal && meal.shot)
      })
    }
    this.setData({
      year, month, date, days, total: monthly.length,
      current: date.slice(0, 7) === this.today.slice(0, 7),
      label: (date === this.today ? '今天 · ' : '') + month + '月' + day + '日',
      meals: monthly.filter(item => item.date === date)
    })
  },

  turnMonth: function (e) {
    const { year, month } = this.data
    const first = new Date(year, month - 1 + Number(e.currentTarget.dataset.index), 1)
    const date = dateKey(first.getFullYear(), first.getMonth() + 1, 1)
    if (date <= this.today) this.selectDate(date.slice(0, 7) === this.today.slice(0, 7) ? this.today : date)
  },

  chooseDay: function (e) {
    const day = this.data.days[e.currentTarget.dataset.index]
    if (day.number && !day.future) this.selectDate(day.date)
  },

  startMeal: function () {
    const recipe = this.recipe
    const name = recipe ? recipe.dishName || recipe.name : ''
    this.setData({ navTitle: '记一餐', linked: !!recipe, servings: this.servings || (recipe && recipe.servings) || 0,
      draft: { name, note: '', rating: 0 }, photo: '' })
  },

  typeMeal: function (e) {
    this.setData({ ['draft.' + e.currentTarget.dataset.field]: e.detail.value })
  },

  choosePhoto: function () {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'],
      success: res => {
        if (!this.disposed && this.data.draft) this.setData({ photo: res.tempFiles[0].tempFilePath })
      },
      fail: err => {
        if (!this.disposed && !/cancel/.test(err.errMsg)) this.notify('未能选择照片，可以先记菜名')
      },
      complete() {}
    })
  },

  closeDraft: function () {
    if (this.data.saving) return
    if (this.recipe || this.editing) return wx.navigateBack()
    this.setData({ draft: null, navTitle: '美食日历', photo: '' })
  },

  goBack: function () {
    if (this.data.draft) return this.closeDraft()
    if (getCurrentPages().length > 1) wx.navigateBack()
    else wx.reLaunch({ url: '/pages/index/index' })
  },

  saveMeal: function () {
    const { draft, date, photo, saving } = this.data
    if (!draft || saving) return
    const name = draft.name.trim()
    if (!name) return this.notify('写下这道菜的名字吧')
    const matches = this.recipe ? [] : readBook().filter(r => (r.dishName || r.name) === name)
    const old = this.editing
    const recipe = this.recipe || (matches.length === 1 ? matches[0]
      : !matches.length && menu.builtins.find(item => item.name === name))
    const servings = this.servings || (recipe && (recipe.servings || (guideFor(recipe) ? 2 : 0))) || 0
    const meal = old && name === old.name ? Object.assign({}, old) : {
      id: old ? old.id : 'meal_' + Date.now(), date, name,
      recipeId: recipe ? String(keyOf(recipe)) : '', art: (recipe && recipe.art) || illustration(name),
      needs: recipe ? menu.needs(recipe, servings) : [], servings
    }
    meal.note = draft.note.trim()
    meal.rating = draft.rating || 0
    const newPhoto = photo && (!old || !old.shot || photo !== old.shot.src)
    const photoId = old ? 'meal_' + Date.now() : meal.id
    this.setData({ saving: true })
    const fail = () => {
      if (!this.disposed) {
        this.setData({ saving: false })
        this.notify('保存失败，请检查本机空间')
      }
    }
    const finish = shot => {
      if (this.disposed) return removePhoto(shot, photoId)
      if (shot) {
        meal.shot = shot
        meal.photoId = photoId
      } else if (old && old.shot) {
        meal.shot = old.shot
        meal.photoId = old.photoId || old.id
      }
      try {
        const meals = readMeals()
        if (old) {
          const index = meals.findIndex(m => m.id === old.id)
          if (index < 0) throw Error('missing meal')
          meals[index] = meal
        } else meals.unshift(meal)
        wx.setStorageSync('shijiMeals', meals)
      } catch (err) {
        removePhoto(shot, photoId)
        return fail()
      }
      if (old && shot) removePhoto(old.shot, old.photoId || old.id)
      // 直接替换已保存的表单，完成或返回时回到原菜谱。
      if (this.recipe) {
        return wx.redirectTo({
          url: '/pages/meal/meal?id=' + encodeURIComponent(meal.id) + '&justSaved=1',
          fail: () => {
            this.recipe = null
            this.servings = 0
            this.setData({ saving: false })
            this.closeDraft()
            this.selectDate(date)
            this.notify('已保存，点这一餐可核对库存')
          }
        })
      }
      this.setData({ saving: false })
      this.closeDraft()
      if (!old) {
        this.selectDate(date)
        this.notify('已记在美食日历里')
      }
    }
    if (newPhoto) savePhoto({ src: photo, style: 'round' }, photoId, finish, fail)
    else finish()
  },

  deleteMeal: function (e) {
    const meal = this.data.meals[e.currentTarget.dataset.index]
    this.openPanel({
      title: '删除这条记录？', content: '谱本里的菜谱会保留。' + (meal.homework ? '这份作业也会撤回。' : '') + (meal.used ? '已扣的库存不会退回。' : ''),
      action: '删除', danger: true
    }, () => {
      try {
        wx.setStorageSync('shijiMeals', readMeals().filter(item => item.id !== meal.id))
      } catch (err) {
        return this.notify('删除失败，请重试')
      }
      removePhoto(meal.shot, meal.photoId || meal.id)
      this.selectDate(this.data.date)
    })
  },

  onUnload: function () {
    this.disposed = true
  }
}))
