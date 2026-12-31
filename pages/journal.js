// 二级页面共用的导航、提示和确认卡片。
module.exports = function journal(title, page) {
  const load = page.onLoad
  const unload = page.onUnload
  Object.assign(page.data, { navTitle: title, navTop: 48, navHeight: 32, panel: null, notice: '' })

  return Object.assign(page, {
    onLoad(options) {
      const menu = wx.getMenuButtonBoundingClientRect()
      if (menu && menu.top && menu.height) {
        this.setData({ navTop: menu.top, navHeight: menu.height })
      }
      if (load) load.call(this, options)
    },

    onUnload() {
      clearTimeout(this.noticeTimer)
      if (unload) unload.call(this)
    },

    goBack: page.goBack || function () {
      if (getCurrentPages().length > 1) wx.navigateBack()
      else wx.reLaunch({ url: '/pages/index/index' })
    },

    openFeedback() {
      const source = this.data.friend ? title : this.data.navTitle
      wx.navigateTo({ url: '/pages/feedback/feedback?from=' + encodeURIComponent(source) })
    },

    notify(text) {
      clearTimeout(this.noticeTimer)
      this.setData({ notice: text })
      this.noticeTimer = setTimeout(() => this.setData({ notice: '' }), 1800)
    },

    openPanel(panel, confirm, alternative) {
      this.onPanelConfirm = confirm
      this.onPanelAlternative = alternative
      this.setData({ panel, notice: '' })
    },

    panelAlternative() {
      if (this.onPanelAlternative) this.onPanelAlternative()
    },

    closePanel() {
      this.onPanelConfirm = null
      this.onPanelAlternative = null
      this.setData({ panel: null })
    },

    confirmPanel() {
      const panel = this.data.panel
      if (!panel) return
      if (this.onPanelConfirm && this.onPanelConfirm(panel) === false) return
      if (this.data.panel === panel) this.closePanel()
    },

    editField(e) {
      const field = e.currentTarget.dataset.field
      this.setData({ ['panel.' + field]: e.detail.value, 'panel.error': '' })
      if (this.updateBatches) this.updateBatches(field)
    },

    clearExpiry() {
      this.setData({ 'panel.expiryDate': '' })
    },

    stopScroll() {}
  })
}
