const journal = require('../journal')

Page(journal('使用反馈', {
  data: { feedbackPage: true, source: '首页', text: '', busy: false, error: '', number: 0 },

  onLoad: function (options) {
    if (options.from) {
      let source
      try { source = decodeURIComponent(options.from) } catch { return }
      if (/^[\u4e00-\u9fff]{2,10}$/.test(source)) this.setData({ source })
    }
  },

  typeFeedback: function (e) {
    if (!this.data.busy) this.setData({ text: e.detail.value, error: '' })
  },

  submitFeedback: function () {
    if (this.data.busy || this.data.number) return
    const text = this.data.text.trim()
    if (!text) return this.setData({ error: '请先写下遇到的问题或建议。' })
    if (text.length > 500) return this.setData({ error: '请把反馈缩短到 500 字以内。' })
    this.setData({ busy: true, error: '' })
    wx.request({
      url: require('../../config.local.js').feedbackUrl || 'http://127.0.0.1:18746/feedback',
      method: 'POST', data: { source: this.data.source, text },
      header: { 'content-type': 'application/json' }, timeout: 16000,
      success: ({ statusCode, data }) => {
        if (this.disposed) return
        if (statusCode === 201 && data && Number.isSafeInteger(data.number) && data.number > 0) {
          return this.setData({ busy: false, number: data.number, text: '' })
        }
        const errors = {
          409: '上一条反馈正在提交，请稍等。',
          429: '反馈较频繁，请稍后再试。',
          503: '反馈服务还未配置 GitHub 授权，请联系开发者。'
        }
        this.setData({ busy: false, error: errors[statusCode] || '未能确认提交结果，请稍后重试。' })
      },
      fail: () => {
        if (!this.disposed) this.setData({ busy: false, error: '连接反馈服务失败，请检查网络或本机服务后重试。' })
      }
    })
  },

  copyIssue: function () {
    wx.setClipboardData({
      data: 'https://github.com/yuanxin060716-bit/shiji/issues/' + this.data.number,
      success: () => this.notify('已复制反馈链接'),
      fail: () => this.notify('复制失败，请重试')
    })
  },

  onUnload: function () {
    this.disposed = true
  }
}))
