const journal = require('../journal')
const { detectPlate } = require('../photo')

Page(journal('拍照识菜', {
  data: {
    shot: null, busy: false, flash: 'auto', cameraError: false,
    styles: ['圆形贴', '拍立得'], error: ''
  },

  toggleFlash: function () {
    const flash = { auto: 'on', on: 'off', off: 'auto' }[this.data.flash]
    this.setData({ flash })
    this.notify({ auto: '自动闪光', on: '闪光灯开', off: '闪光灯关' }[flash])
  },

  onCameraError: function () {
    this.setData({ cameraError: true })
  },

  retryCamera: function () {
    this.setData({ cameraError: false })
  },

  onShow: function () {
    this.opening = false
    if (this.savedId) {
      const id = this.savedId
      this.savedId = ''
      this.retake()
      wx.redirectTo({ url: '/pages/result/result?bookId=' + encodeURIComponent(id) })
    }
  },

  onUnload: function () {
    this.disposed = true
    this.cancelScan()
  },

  takePhoto: function () {
    if (this.taking || this.data.shot) return
    this.taking = true
    wx.createCameraContext().takePhoto({
      quality: 'normal',
      complete: () => { this.taking = false },
      fail: () => this.notify('拍照失败，可以从相册选一张'),
      success: res => this.preview(res.tempImagePath)
    })
  },

  chooseAlbum: function () {
    if (this.taking || this.data.busy) return
    this.taking = true
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['album'], sizeType: ['compressed'],
      complete: () => { this.taking = false },
      success: res => this.preview(res.tempFiles[0].tempFilePath),
      fail: err => {
        if (!/cancel/.test(err.errMsg)) this.notify('没能打开相册，请检查权限')
      }
    })
  },

  preview: function (src) {
    if (this.disposed) return
    this.outline = ''
    this.picked = false
    this.setData({
      shot: { src, style: 'round', clip: '' }, selected: 0, error: '',
      navTitle: '照片贴纸', styles: ['圆形贴', '拍立得']
    })
    detectPlate(src, clip => {
      if (this.disposed || !this.data.shot || this.data.shot.src !== src) return
      this.outline = clip
      this.setData({ styles: ['圆形贴', '拍立得', '轮廓贴'] })
      if (!this.picked && !this.data.busy && !this.opening) this.applyStyle(2)
    })
  },

  pickStyle: function (e) {
    this.picked = true
    this.applyStyle(Number(e.currentTarget.dataset.index))
  },

  applyStyle: function (selected) {
    const style = ['round', 'film', 'cut'][selected]
    this.setData({ selected, shot: { src: this.data.shot.src, style, clip: selected === 2 ? this.outline : '' } })
  },

  retake: function () {
    this.setData({ shot: null, error: '', navTitle: '拍照识菜' })
  },

  writePhoto: function () {
    this.openEditor(null)
  },

  openEditor: function (recipe) {
    if (this.opening || this.disposed) return
    this.opening = true
    const shot = this.data.shot
    wx.navigateTo({
      url: '/pages/editor/editor?capture=1',
      events: { recorded: id => { this.savedId = id } },
      success: res => res.eventChannel.emit('capture', { shot, recipe }),
      fail: () => { this.opening = false; this.notify('未能打开编辑页，请重试') }
    })
  },

  cancelScan: function () {
    this.scan = null
    if (this.request) this.request.abort()
    this.request = null
    if (!this.disposed) this.setData({ busy: false })
  },

  recognize: function () {
    if (this.data.busy || !this.data.shot) return
    const scan = this.scan = {}
    this.setData({ busy: true, error: '' })
    const fail = () => {
      if (scan !== this.scan) return
      this.scan = null
      this.request = null
      this.setData({ busy: false, error: '这次没认出来，照片还在。可以重试或自己写。' })
    }
    const done = recipe => {
      if (scan !== this.scan) return
      this.scan = null
      this.request = null
      this.setData({ busy: false })
      this.openEditor(recipe)
    }
    this.requestRecipe(scan, done, fail)
  },

  requestRecipe: function (scan, done, fail) {
    wx.compressImage({
      src: this.data.shot.src, quality: 78, compressedWidth: 1024, fail,
      success: res => {
        if (scan !== this.scan) return
        wx.getFileSystemManager().readFile({
          filePath: res.tempFilePath, encoding: 'base64', fail,
          success: file => {
            if (scan !== this.scan) return
            const format = file.data.startsWith('iVBOR') ? 'png' : 'jpeg'
            const image = 'data:image/' + format + ';base64,' + file.data
            const text = '识别照片中的主要菜品。只返回一个 JSON 对象，dishName 为菜名，ingredients 为含用量的字符串数组，steps 为家常做法的字符串数组，difficulty、time、calories 为含单位的字符串。热量写明每份或每100克，不确定的值留空。非食物或无法辨认时返回空对象。'
            this.request = wx.request({
              url: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
              method: 'POST', timeout: 35000,
              header: {
                'Authorization': 'Bearer ' + require('../../config.local.js').dashscopeKey,
                'Content-Type': 'application/json'
              },
              data: { model: 'qwen-vl-plus', input: { messages: [{ role: 'user', content: [{ image }, { text }] }] } },
              success: res => {
                if (scan !== this.scan) return
                let recipe
                try {
                  const output = res.data.output
                  const content = output.text || output.choices[0].message.content[0].text
                  recipe = JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1))
                  if (typeof recipe.dishName !== 'string' || !recipe.dishName.trim()) return fail()
                } catch (err) { return fail() }
                done(recipe)
              },
              fail
            })
          }
        })
      }
    })
  }
}))
