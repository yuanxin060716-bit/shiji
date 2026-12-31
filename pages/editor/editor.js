const journal = require('../journal')
const { savePhoto, removePhoto } = require('../photo')
const {
  findRecipe, changeRecipe, saveRecipe, keyOf, sourceName, categories, categoryOf,
  illustration, ingredientText, cookingSteps, guideFor, measure
} = require('../recipes')

Page(journal('手写菜谱', {
  data: {
    categories,
    draft: { dishName: '', category: '家常菜', time: '', difficulty: '', ingredients: '', steps: '', note: '' },
    art: '/images/bowl.svg'
  },

  onLoad: function (options) {
    if (options.imported) {
      this.getOpenerEventChannel().on('importRecipe', recipe => {
        const draft = Object.assign({}, this.data.draft, {
          dishName: recipe.dishName, time: recipe.time, ingredients: recipe.ingredients,
          steps: recipe.steps.join('\n'), category: categoryOf(recipe)
        })
        this.initial = Object.assign({}, draft)
        this.setData({
          draft, source: recipe.source, platform: sourceName(recipe.source), origin: recipe.origin,
          shot: recipe.cover ? { src: 'data:image/jpeg;base64,' + recipe.cover, style: 'round', clip: '' } : null,
          art: illustration(draft.dishName), navTitle: '核对导入菜谱'
        })
      })
      return
    }
    if (options.capture) {
      this.channel = this.getOpenerEventChannel()
      this.channel.on('capture', data => this.receivePhoto(data))
      return
    }
    if (options.bookId) {
      const recipe = findRecipe(decodeURIComponent(options.bookId))
      if (!recipe) {
        this.setData({ missing: true })
        return
      }
      this.original = recipe
      const guide = guideFor(recipe)
      const servings = recipe.servings || 2
      const dishName = recipe.dishName || recipe.name
      const ingredients = guide
        ? measure(guide.main, servings).concat(measure(guide.pantry, servings))
        : recipe.ingredients
      this.setData({
        navTitle: '编辑菜谱', shot: recipe.shot || null, art: recipe.art || illustration(dishName),
        guideServings: guide ? servings : 0,
        draft: {
          dishName, category: categoryOf(recipe), calories: recipe.calories || '',
          time: recipe.time || '', difficulty: recipe.difficulty || '',
          ingredients: ingredientText(ingredients),
          steps: cookingSteps(recipe.steps || (guide && guide.steps)).join('\n'),
          note: recipe.note || ''
        }
      })
    }
    this.initial = Object.assign({}, this.data.draft)
  },

  receivePhoto: function ({ shot, recipe }) {
    const draft = Object.assign({}, this.data.draft, { calories: '' })
    if (recipe) {
      draft.dishName = recipe.dishName.trim()
      draft.category = categoryOf(recipe)
      draft.time = String(recipe.time || '')
      draft.difficulty = String(recipe.difficulty || '')
      draft.calories = typeof recipe.calories === 'number' ? recipe.calories + ' 千卡' : String(recipe.calories || '')
      const lines = value => Array.isArray(value) ? value.filter(Boolean) : (typeof value === 'string' ? value : '')
      draft.ingredients = ingredientText(lines(recipe.ingredients))
      draft.steps = cookingSteps(lines(recipe.steps)).join('\n')
    }
    this.setData({ shot, draft, reviewing: !!recipe, navTitle: recipe ? '核对菜谱' : '看图记菜' })
    this.initial = Object.assign({}, draft)
  },

  onUnload: function () {
    this.disposed = true
  },

  storePhoto: function (changes) {
    this.saving = true
    this.setData({ writing: true })
    const id = changes.recipeId || 'photo_' + Date.now()
    const retry = () => {
      this.saving = false
      if (!this.disposed) this.setData({ writing: false })
    }
    savePhoto(this.data.shot, id, shot => {
      const recipe = Object.assign({ recipeId: id, shot }, changes)
      if (this.disposed || !saveRecipe(recipe, this)) {
        removePhoto(shot, id)
        return retry()
      }
      if (this.channel) this.channel.emit('recorded', id)
      wx.navigateBack({ delta: this.data.source ? 2 : 1 })
    }, () => {
      retry()
      if (!this.disposed) this.notify('照片未保存，请检查本机空间后重试')
    })
  },

  updateDraft: function (e) {
    const field = e.currentTarget.dataset.field
    this.setData({ ['draft.' + field]: e.detail.value })
  },

  chooseCategory: function (e) {
    this.setData({ 'draft.category': categories[e.currentTarget.dataset.index] })
  },

  goBack: function () {
    if (this.saving) return
    if (this.initial && Object.keys(this.initial).some(key => this.initial[key] !== this.data.draft[key])) {
      this.openPanel({
        title: '放弃这次修改？', content: '还没保存的内容会丢失。',
        action: '放弃修改', danger: true
      }, () => wx.navigateBack())
    } else {
      wx.navigateBack()
    }
  },

  saveDraft: function () {
    if (this.saving || !this.initial) return
    const draft = this.data.draft
    const dishName = draft.dishName.trim()
    if (!dishName) return this.notify('先给这道菜取个名字吧')
    const recipe = this.original
    const changes = {
      dishName, category: draft.category, time: String(draft.time).trim(),
      difficulty: String(draft.difficulty).trim(), note: draft.note.trim()
    }
    if (this.data.shot) changes.calories = String(draft.calories || '').trim()
    const editedIngredients = draft.ingredients.trim() !== this.initial.ingredients.trim()
    if (!recipe || editedIngredients) changes.ingredients = draft.ingredients.trim()
    if (!recipe || draft.steps !== this.initial.steps || (this.data.guideServings && editedIngredients)) {
      changes.steps = cookingSteps(draft.steps)
    }
    if (this.data.guideServings) changes.useGuide = !editedIngredients
    if (recipe && dishName !== this.initial.dishName) {
      changes.art = this.data.art === '/images/bowl.svg' ? illustration(dishName) : this.data.art
    }

    if (this.channel) return this.storePhoto(changes)
    if (this.data.source) {
      changes.source = this.data.source
      changes.recipeId = changes.source.platform + '_' + changes.source.id
      if (!changes.steps.length) return this.notify('请至少写下一步做法')
      if (this.data.shot) return this.storePhoto(changes)
    }
    this.saving = recipe
      ? changeRecipe(keyOf(recipe), changes, this)
      : saveRecipe(Object.assign({ recipeId: 'manual_' + Date.now() }, changes), this)
    if (this.saving) wx.navigateBack({ delta: this.data.source ? 2 : 1 })
  }
}))
