const journal = require('../journal')
const { readBook, keyOf } = require('../recipes')
const { shareLink, recipeDraft } = require('./recipe')

Page(journal('导入菜谱', {
  data: { share: '', text: '', busy: false, error: '', offline: false },

  typeImport: function (e) {
    this.setData({ [e.currentTarget.dataset.field]: e.detail.value, error: '' })
  },

  pasteLink: function () {
    wx.getClipboardData({
      success: res => {
        if (!this.disposed && !this.data.busy) this.setData({ share: res.data.slice(0, 3000), error: '' })
      },
      fail: () => {
        if (!this.disposed) this.notify('请长按输入框粘贴链接')
      }
    })
  },

  generate: function () {
    if (this.data.busy) return
    const link = shareLink(this.data.share)
    if (!link) return this.setData({ error: '请粘贴一条小红书、抖音或 B 站的教程链接，可以包含分享文案。' })
    if (this.alreadySaved(link)) return
    const text = this.data.text.trim()
    if (text) {
      let heading = this.data.share.split(/https?\\?:\/\//i)[0].replace(/^.*?复制打开抖音.*?】/, '').trim()
      if (link.platform === 'bilibili') heading = heading.replace(/^【|(?:-哔哩哔哩)?】$/g, '')
      const title = heading || (/^(食材|主料|用料|做法|步骤|\d|[①-⑳])/.test(text) ? '' : text.split('\n')[0])
      return this.review({ title, description: text, origin: '手动补充的文字' }, link)
    }
    this.requestTutorial(link)
  },

  requestTutorial: function (link, confirmedId) {
    if (this.disposed || this.data.busy) return
    this.setData({ busy: true, error: '' })
    const turn = ++this.turn
    this.task = wx.request({
      url: require('../../config.local.js').importUrl || 'http://127.0.0.1:18746/import',
      method: 'POST', data: confirmedId ? { url: link.url, confirmedId } : { url: link.url },
      header: { 'content-type': 'application/json' }, timeout: 145000,
      success: ({ statusCode, data }) => {
        if (this.disposed || turn !== this.turn) return
        this.setData({ busy: false })
        const validId = {
          xhs: /^[a-f0-9]{24}$/i, douyin: /^\d{15,22}$/, bilibili: /^BV[a-zA-Z0-9]{10}(?:_p[1-9]\d{0,3})?$/
        }[link.platform]
        if (statusCode !== 200 || !data || typeof data.id !== 'string' || !validId.test(data.id)) {
          return this.setData({ error: (data && data.error) || '没能读取教程，请补充下方的做法。' })
        }
        if (this.alreadySaved(link, data.id)) return
        if (data.needsConfirmation) {
          return this.openPanel({
            title: '这条视频是做饭教程吗？',
            content: '标题和简介看起来和做饭无关，还没读取视频画面。如果视频里有做法，可以继续识别。',
            action: '继续识别'
          }, () => this.requestTutorial(link, data.id))
        }
        this.review(data, link)
      },
      fail: () => {
        if (this.disposed || turn !== this.turn) return
        this.setData({ busy: false, error: '暂时连不上导入服务。可以在下方粘贴教程正文或字幕，直接整理。' })
      }
    })
  },

  alreadySaved: function (link, id = link.id) {
    const existing = readBook().find(({ source }) => {
      if (!source || (source.platform || 'xhs') !== link.platform) return false
      const saved = shareLink(source.url)
      return source.id === id || (saved && saved.id === link.id)
    })
    if (existing) {
      this.openPanel({
        title: '这道菜已经收过了', content: '保留之前的修改，直接打开谱本里的版本。', action: '查看菜谱'
      }, () => wx.navigateTo({ url: '/pages/result/result?bookId=' + encodeURIComponent(keyOf(existing)) }))
    }
    return !!existing
  },

  review: function (note, link) {
    const recipe = recipeDraft(note, link)
    if (!recipe.steps.length) {
      return this.setData({ error: '没读到足够的烹饪步骤。请在下方补充做法，保存时会保留原链接。' })
    }
    wx.navigateTo({
      url: '/pages/editor/editor?imported=1',
      success: ({ eventChannel }) => eventChannel.emit('importRecipe', recipe)
    })
  },

  onLoad: function () {
    this.turn = 0
  },

  cancelImport: function () {
    this.turn++
    if (this.task) this.task.abort()
    if (!this.disposed) this.setData({ busy: false })
  },

  onUnload: function () {
    this.disposed = true
    if (this.data.busy) this.cancelImport()
  }
}))
