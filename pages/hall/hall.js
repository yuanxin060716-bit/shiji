const journal = require('../journal')
const kitchen = require('../kitchen')
const { readBook, readMeals, keyOf, illustration, saveRecipe, showRecipe } = require('../recipes')

const captions = {
  hall_001: '多留一点汤汁，明天拌面刚刚好。',
  hall_002: '土豆两面煎得焦黄，趁热偷吃了两块。',
  hall_003: '今天的花椒是现磨的，开锅就闻到了。',
  hall_004: '番茄分两次放，汤浓了，还能吃到果肉。',
  hall_005: '赶时间的傍晚，还是这盘最省心。',
  hall_006: '青椒先干煸，等表皮起皱了再炒肉。'
}

Page(journal('好友厨房', {
  data: { friendsRecipes: [], tabs: ['全部', '我赞过的', '已收入谱本'], filter: 0, friend: null },

  onLoad: function (options) {
    const source = kitchen.byId(options.friend)
    if (source) {
      const friend = kitchen.friends.find(person => person.name === source.friendName)
      this.setData({ friend, navTitle: friend.name + '的厨房' })
    }
  },

  onShow: function () {
    const { filter, friend } = this.data
    const meals = readMeals()
    const book = new Set(readBook().map(keyOf))
    const friendsRecipes = kitchen.recipes
      .filter(recipe => !friend || friend.name === recipe.friendName)
      .map(recipe => Object.assign({}, recipe, kitchen.summary(recipe), {
        art: illustration(recipe.dishName), caption: captions[recipe.recipeId],
        avatar: kitchen.friends.find(person => person.name === recipe.friendName).avatar,
        saved: book.has(recipe.recipeId), homeworkCount: kitchen.homework(recipe.recipeId, meals).length
      }))
      .filter(item => filter === 1 ? item.liked : filter === 2 ? item.saved : true)
    this.setData({ friendsRecipes })
  },

  chooseTab: function (e) {
    this.setData({ filter: Number(e.currentTarget.dataset.index) })
    this.onShow()
  },

  recipeAt: function (e) {
    return this.data.friendsRecipes[e.currentTarget.dataset.index]
  },

  viewKitchen: function (e) {
    wx.navigateTo({ url: '/pages/hall/hall?friend=' + this.recipeAt(e).recipeId })
  },

  viewRecipe: function (e) {
    showRecipe(kitchen.byId(this.recipeAt(e).recipeId))
  },

  toggleLike: function (e) {
    if (kitchen.toggleLike(this.recipeAt(e).recipeId, this)) this.onShow()
  },

  openComments: function (e) {
    kitchen.showComments(this.recipeAt(e).recipeId)
  },

  stealRecipe: function (e) {
    const item = this.recipeAt(e)
    if (item.saved) return kitchen.showCopy(item.recipeId)
    if (saveRecipe(kitchen.byId(item.recipeId), this)) this.onShow()
  }
}))
