const journal = require('../journal')
const drawPoster = require('./poster')

function loadImage(canvas, src) {
  return new Promise((resolve, reject) => {
    if (!src || /^(?:https?:)?\/\/(?!(?:tmp|usr)\/)/i.test(src)) return reject()
    const image = canvas.createImage()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = src
  })
}

Page(journal('美食分享卡', {
  data: { file: '', error: '', busy: false, withRecipe: false },

  onLoad: function () {
    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (!channel || !channel.on) return this.setData({ error: '请从菜谱详情制作分享卡' })
    channel.on('card', card => {
      const today = new Date()
      const date = [today.getFullYear(), today.getMonth() + 1, today.getDate()]
      card.date = date.map(n => n < 10 ? '0' + n : n).join('.') + '  星期' + '日一二三四五六'[today.getDay()]
      this.card = card
      this.setData({
        name: card.name,
        recipeLabel: card.steps.length ? '附上做法' : card.ingredients ? '附上食材' : ''
      })
      this.prepareCard()
    })
  },

  onReady: function () {
    wx.createSelectorQuery().select('#poster').node().exec(result => {
      this.canvas = result[0] && result[0].node
      if (!this.canvas) return this.cardError()
      this.prepareCard()
    })
  },

  onUnload: function () {
    this.disposed = true
  },

  prepareCard: function () {
    const { card, canvas } = this
    if (!card || !canvas) return
    const art = /^\/images\/[\w-]+\.png$/.test(card.art) ? card.art : '/images/bowl.png'
    const read = src => loadImage(canvas, src)
    const main = card.shot ? read(card.shot.src).catch(() => {
      card.shot = null
      if (!this.disposed) this.notify('照片未能读取，已改用插画')
      return read(art)
    }) : read(art)
    const tomatoes = art === '/images/egg.png' || art === '/images/soup.png'
    Promise.all([main, read('/images/doodles.png'), tomatoes && read('/images/tomatoes.png')])
      .then(([main, doodles, extra]) => {
        if (this.disposed) return
        this.images = { main, doodles, extra, bowl: !card.shot && art === '/images/bowl.png' }
        this.renderCard(false)
      }).catch(() => this.cardError())
  },

  cardError: function () {
    if (this.disposed) return
    this.setData({ busy: false })
    if (this.data.file) this.notify('制作失败，请重试')
    else this.setData({ error: '卡片制作失败，请返回重试' })
  },

  renderCard: function (withRecipe) {
    if (this.data.busy) return
    const canvas = this.canvas
    this.setData({ busy: true })
    try {
      if (!drawPoster(canvas, this.card, this.images, withRecipe)) {
        this.setData({ busy: false })
        return this.notify('菜谱太长，请先保存贴纸卡')
      }
      wx.canvasToTempFilePath({
        canvas, fileType: 'png', width: canvas.width, height: canvas.height,
        destWidth: canvas.width, destHeight: canvas.height,
        success: ({ tempFilePath }) => {
          if (this.disposed) return
          this.setData({
            file: tempFilePath, height: Math.round(640 * canvas.height / canvas.width),
            withRecipe, busy: false
          })
        },
        fail: () => this.cardError()
      })
    } catch (err) {
      this.cardError()
    }
  },

  toggleRecipe: function () {
    this.renderCard(!this.data.withRecipe)
  },

  saveCard: function () {
    if (!this.data.file || this.data.busy) return
    this.setData({ busy: true, saving: true })
    wx.saveImageToPhotosAlbum({
      filePath: this.data.file,
      success: () => {
        if (!this.disposed) this.notify('已保存到相册')
      },
      fail: err => {
        if (this.disposed) return
        if (/auth deny|auth denied|authorize|permission/i.test(err.errMsg)) {
          this.openPanel({
            title: '需要相册权限', content: '允许保存到相册后，再点一次「保存图片」。', action: '去设置'
          }, () => wx.openSetting({}))
        } else {
          this.notify(/cancel/i.test(err.errMsg) ? '已取消保存' : '未能保存图片，请重试')
        }
      },
      complete: () => {
        if (!this.disposed) this.setData({ busy: false, saving: false })
      }
    })
  }
}))
