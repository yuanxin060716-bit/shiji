const journal = require('../journal')
const kitchen = require('../kitchen')
const menu = require('../menu')
const {
  readBook, keyOf, sourceName, illustration, saveRecipe, findRecipe, categoryOf,
  guideFor, ingredientText, cookingSteps, readMeals
} = require('../recipes')

function parse(value) {
  return JSON.parse(decodeURIComponent(value).replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi, ''))
}

Page(journal('食谱详情', {
  data: {
    matchedRecipes: [], recipe: null, saved: false, filter: 0,
    tabs: ['全部', '我的谱本', '好友厨房', '只差一种']
  },

  onLoad: function (options) {
    try {
      if (options.bookId) {
        this.bookId = decodeURIComponent(options.bookId)
        this.displayRecipe(findRecipe(this.bookId))
      } else if (options.result) {
        const recipe = parse(options.result)
        if (options.photo && !recipe.recipeId && !recipe.id) {
          recipe.recipeId = 'photo_' + Date.now()
        }
        this.displayRecipe(recipe, options.photo ? decodeURIComponent(options.photo) : '')
      } else if (options.soon) {
        this.setData({ navTitle: '临期配菜', soonOnly: true })
        this.refreshMatches()
      } else if (options.ingredients) {
        this.selected = parse(options.ingredients)
        this.setData({ navTitle: '冰箱配菜', chosen: this.selected.join('、') })
        this.refreshMatches()
      }
    } catch (err) {
      this.notify('菜谱格式有误')
    }
  },

  refreshMatches: function () {
    const { filter, soonOnly } = this.data
    const stock = menu.stock()
    let rows = menu.choices(this.selected, 0, stock)
    if (soonOnly) {
      const { due } = menu.expirySummary(stock || [])
      this.setData({ chosen: due.map(item => item.name + item.deadline).join('，') })
      rows = rows.filter(row => row.soon).sort((a, b) => a.soon.days - b.soon.days)
    }
    const matchedRecipes = filter === 1 ? rows.filter(r => r.kind === 'book')
      : filter === 2 ? rows.filter(r => r.kind === 'friend')
        : menu.distinct(filter === 3 ? rows.filter(r => r.oneShort) : rows)
    matchedRecipes.forEach(row => { row.extraLabel = row.extra.join('、') })
    this.setData({ matchedRecipes, stockError: !stock })
  },

  openFridge: function () {
    wx.navigateTo({ url: '/pages/fridge/fridge' })
  },

  includeStock: function (e) {
    const { extra } = this.data.matchedRecipes[e.currentTarget.dataset.index]
    this.selected.push(...extra)
    this.setData({ chosen: this.selected.join('、') })
    this.refreshMatches()
  },

  filterMatches: function (e) {
    this.setData({ filter: Number(e.currentTarget.dataset.index) })
    this.refreshMatches()
  },

  onShow: function () {
    if (this.selected || this.data.soonOnly) return this.refreshMatches()
    const recipe = this.data.recipe
    if (recipe) this.setServings(this.data.servings)
    if (!this.bookId && recipe && kitchen.byId(recipe.recipeId)) {
      this.setData({
        social: kitchen.summary(recipe),
        saved: !!findRecipe(recipe.recipeId)
      })
    }
    if (this.editing) {
      this.editing = false
      this.displayRecipe(findRecipe(this.bookId))
    }
    if (this.bookId) {
      const history = readMeals().filter(item => item.recipeId === this.bookId)
      history.sort((a, b) => b.date.localeCompare(a.date))
      this.setData({ history, friend: !!kitchen.byId(this.bookId) })
    }
  },

  logMeal: function () {
    const query = this.bookId ? 'bookId=' + encodeURIComponent(this.bookId)
      : this.data.social ? 'friendId=' + encodeURIComponent(this.data.recipe.recipeId)
        : 'dish=' + encodeURIComponent(this.data.name)
    wx.navigateTo({ url: '/pages/calendar/calendar?' + query + '&servings=' + this.data.servings })
  },

  viewMeal: function (e) {
    const meal = this.data.history[e.currentTarget.dataset.index]
    wx.navigateTo({ url: '/pages/meal/meal?id=' + encodeURIComponent(meal.id) })
  },

  toggleHistory: function () {
    this.setData({ expanded: !this.data.expanded })
  },

  copySource: function () {
    wx.setClipboardData({
      data: this.data.recipe.source.url,
      success: () => this.notify('已复制，打开' + this.data.platform + '查看原教程'),
      fail: () => this.notify('未能复制链接，请重试')
    })
  },

  displayRecipe: function (recipe, photo) {
    if (!recipe) return this.setData({ recipe: null })
    const name = recipe.dishName || recipe.name
    if (!name) return
    // 冰箱里的匹配和缺料提示只属于当次配菜。
    if (this.bookId || recipe.recipeId === 'fridge_' + name) {
      delete recipe.matchRate
      delete recipe.missing
    }
    if (typeof recipe.calories === 'number') recipe.calories += ' 千卡'
    this.guide = guideFor(recipe)
    this.setData({
      recipe, name, shot: recipe.shot || null, photo: photo || '', art: recipe.art || illustration(name),
      platform: sourceName(recipe.source), ingredients: ingredientText(recipe.ingredients),
      steps: cookingSteps(recipe.steps || (this.guide && this.guide.steps)),
      servings: 0, inBook: !!this.bookId, category: categoryOf(recipe),
      saved: !!this.bookId || readBook().some(item => keyOf(item) === keyOf(recipe))
    })
    this.setServings(this.guide ? recipe.servings || 2 : 0)
  },

  editRecipe: function () {
    this.editing = true
    wx.navigateTo({ url: '/pages/editor/editor?bookId=' + encodeURIComponent(this.bookId) })
  },

  openShareCard: function () {
    const { recipe, name, category, art, shot, photo, servings, main, pantry, ingredients, steps } = this.data
    // 只传卡片上要展示的内容，保留详情页当前的人份和用量。
    const card = {
      name, category, art, steps, time: recipe.time, difficulty: recipe.difficulty,
      credit: recipe.source ? this.data.platform + (recipe.source.author ? ' · ' + recipe.source.author : '') : '',
      servings: servings || recipe.servings,
      ingredients: servings ? ingredientText(main) + '、' + pantry : ingredients,
      shot: shot || (photo ? { src: photo, style: 'round' } : null)
    }
    wx.navigateTo({
      url: '/pages/share/share',
      success: ({ eventChannel }) => eventChannel.emit('card', card),
      fail: () => this.notify('打开失败，请返回后重试')
    })
  },

  setServings: function (servings) {
    const amounts = menu.needs(this.data.recipe, servings)
    const pantry = menu.needs(this.data.recipe, servings, true)
    const fridge = menu.stock()
    const stockNotes = []
    if (fridge && fridge.length) {
      // 辅料只提醒过期，不参与缺主料判断。
      const warnings = menu.compare(pantry, fridge).filter(item => item.expiredCount)
      for (const check of menu.compare(amounts, fridge).concat(warnings)) {
        const { name, gap, expiredCount, expired, unknown } = check
        if (expiredCount) {
          const warning = expired ? '冰箱里的' + name + '已过期' : name + '有 ' + expiredCount + ' 批已过期'
          stockNotes.push({ warning: true, text: warning + '，请丢弃。', replacement: gap ? '另需新鲜' + gap : '' })
        } else if (gap) {
          stockNotes.push({ text: '还需 ' + gap })
        }
        if (unknown) stockNotes.push({ text: name + '请核对单位和用量' })
      }
    }
    this.setData({
      servings, stockNotes, stockError: !fridge,
      main: this.guide ? amounts : [],
      pantry: this.guide ? ingredientText(pantry) : ''
    })
  },

  retryStock: function () {
    if (this.selected || this.data.soonOnly) this.refreshMatches()
    else this.setServings(this.data.servings)
  },

  changeServings: function (e) {
    const count = this.data.servings + Number(e.currentTarget.dataset.index)
    if (count >= 1 && count <= 6) this.setServings(count)
  },

  viewRecipeDetail: function (e) {
    menu.open(this.data.matchedRecipes[e.currentTarget.dataset.index])
  },

  toggleLike: function () {
    const recipe = this.data.recipe
    if (kitchen.toggleLike(recipe.recipeId, this)) this.setData({ social: kitchen.summary(recipe) })
  },

  openComments: function () {
    kitchen.showComments(this.data.recipe.recipeId)
  },

  openCopy: function () {
    kitchen.showCopy(this.data.recipe.recipeId)
  },

  saveToMybook: function () {
    const recipe = Object.assign({}, this.data.recipe)
    if (this.guide) {
      recipe.servings = this.data.servings
      delete recipe.matchRate
      delete recipe.missing
      delete recipe.matched
      delete recipe.total
    }
    if (saveRecipe(recipe, this)) this.setData({ saved: true })
  }
}))
