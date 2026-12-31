const journal = require('../journal')
const { removePhoto } = require('../photo')
const { readBook, keyOf, sourceName, illustration, changeRecipe, categories, categoryOf } = require('../recipes')

Page(journal('我的谱本', {
  data: { recipes: [], total: 0, filters: [], filter: '全部' },

  onShow: function () {
    this.entries = readBook().map(recipe => {
      const dishName = recipe.dishName || recipe.name
      return {
        recipeId: keyOf(recipe), dishName, shot: recipe.shot || null, art: recipe.art || illustration(dishName),
        time: recipe.time, difficulty: recipe.difficulty, favorite: !!recipe.favorite,
        category: categoryOf(recipe), note: recipe.note, friendName: recipe.friendName, platform: sourceName(recipe.source)
      }
    })
    const available = categories.filter(name => this.entries.some(item => item.category === name))
    const filters = ['全部', '收藏'].concat(available)
    const added = this.entries.length > this.data.total
    this.setData({ total: this.entries.length, filters })
    this.showFilter(!added && filters.includes(this.data.filter) ? this.data.filter : '全部')
  },

  showFilter: function (filter) {
    const recipes = this.entries.filter(item =>
      filter === '全部' || (filter === '收藏' ? item.favorite : item.category === filter)
    )
    this.setData({ filter, recipes })
  },

  chooseFilter: function (e) {
    this.showFilter(this.data.filters[e.currentTarget.dataset.index])
  },

  viewRecipe: function (e) {
    const recipe = this.data.recipes[e.currentTarget.dataset.index]
    wx.navigateTo({ url: '/pages/result/result?bookId=' + encodeURIComponent(recipe.recipeId) })
  },

  toggleFavorite: function (e) {
    const recipe = this.data.recipes[e.currentTarget.dataset.index]
    if (changeRecipe(recipe.recipeId, { favorite: !recipe.favorite }, this)) this.onShow()
  },

  deleteRecipe: function (e) {
    const recipe = this.data.recipes[e.currentTarget.dataset.index]
    this.openPanel({
      title: '移出谱本？', art: recipe.shot ? recipe.shot.src : recipe.art,
      content: '确定移除「' + recipe.dishName + '」吗？',
      action: '移除', danger: true
    }, () => {
      if (changeRecipe(recipe.recipeId, null, this)) {
        if (recipe.shot) removePhoto(recipe.shot, recipe.recipeId)
        this.onShow()
        this.notify('已移出谱本')
      }
    })
  },

  importLink: function () {
    wx.navigateTo({ url: '/pages/importer/importer' })
  },

  writeRecipe: function () {
    wx.navigateTo({ url: '/pages/editor/editor' })
  },

  goToCamera: function () {
    wx.navigateTo({ url: '/pages/camera/camera' })
  }
}))
