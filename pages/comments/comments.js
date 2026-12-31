const journal = require('../journal')
const kitchen = require('../kitchen')
const { illustration } = require('../recipes')

Page(journal('厨房留言', {
  data: { recipe: null, comments: [], text: '', replyTo: '', focus: false },

  onLoad: function (options) {
    const recipe = kitchen.byId(options.id)
    if (!recipe) return
    this.id = recipe.recipeId
    this.setData({ recipe, art: illustration(recipe.dishName) })
  },

  onShow: function () {
    if (this.id) this.refreshComments()
  },

  refreshComments: function () {
    const mine = kitchen.read(this.id).comments
    const examples = kitchen.examples[this.id] || []
    const comments = mine.concat(examples.map((item, index) => {
      const author = kitchen.friends.find(person => person.name === item.author)
      return Object.assign({}, item, { id: 'example_' + index, avatar: author.avatar })
    }))
    this.setData({ comments, homework: kitchen.homework(this.id) })
  },

  manageWork: function (e) {
    const item = this.data.homework[e.currentTarget.dataset.index]
    wx.navigateTo({ url: '/pages/meal/meal?id=' + encodeURIComponent(item.id) })
  },

  typeComment: function (e) {
    this.setData({ text: e.detail.value })
  },

  reply: function (e) {
    const item = this.data.comments[e.currentTarget.dataset.index]
    this.setData({ replyTo: item.author, focus: true })
  },

  cancelReply: function () {
    this.setData({ replyTo: '', focus: false })
  },

  postComment: function () {
    const text = this.data.text.trim()
    if (!text) return this.notify('写点内容再留言吧')
    if (text.length > 180) return this.notify('留言最多写 180 个字')
    const activity = kitchen.read(this.id)
    activity.comments.unshift({
      id: 'mine_' + Date.now(), mine: true, author: '我', avatar: '/images/bowl.svg',
      replyTo: this.data.replyTo, text
    })
    if (!kitchen.write(this.id, activity, this)) return
    this.setData({ text: '', replyTo: '', focus: false })
    this.refreshComments()
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },

  removeComment: function (e) {
    const item = this.data.comments[e.currentTarget.dataset.index]
    if (!item.mine) return
    this.openPanel({
      title: '删除这条留言？', content: item.text, action: '删除', danger: true
    }, () => {
      const activity = kitchen.read(this.id)
      activity.comments = activity.comments.filter(entry => entry.id !== item.id)
      if (kitchen.write(this.id, activity, this)) this.refreshComments()
    })
  }
}))
