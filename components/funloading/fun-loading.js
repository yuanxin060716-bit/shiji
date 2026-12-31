// 趣味 Loading 组件 —— 控制逻辑

// 内置「吃货」趣味文案库
var loadingTexts = [
  '🍳 AI 正在疯狂切菜中，请稍候...',
  '🔎 正在翻箱倒柜查看剩余食材...',
  '🤫 嘘，正在偷偷潜入好友的厨房...',
  '🍲 大火收汁中，美味马上出锅！',
  '🧑‍🍳 大厨正在颠勺，请勿打扰~',
  '🥘 锅里的香气已经飘出来了...',
  '🌶️ 放了一点秘制辣椒，嘿嘿',
  '🧂 正在调整最后一点调料比例',
  '🥄 偷偷尝了一口，味道不错！',
  '✨ 撒上葱花，准备装盘~'
 ]
 
 Component({
  properties: {
  isLoading: {
  type: Boolean,
  value: false,
  observer: function (newVal) {
  if (newVal) {
  this.startTextRotation()
  } else {
  this.stopTextRotation()
  }
  }
  },
  customTexts: {
  type: Array,
  value: []
  }
  },
 
  data: {
  currentText: '🍳 AI 正在疯狂切菜中，请稍候...'
  },
 
  lifetimes: {
  attached: function () {
  this.textPool = this.properties.customTexts.length > 0
  ? this.properties.customTexts
  : loadingTexts
  this.timer = null
  },
  detached: function () {
  this.stopTextRotation()
  }
  },
 
  methods: {
  startTextRotation: function () {
  var that = this
  this.setData({ currentText: this.randomText() })
  this.timer = setInterval(function () {
  that.setData({ currentText: that.randomText() })
  }, 1500)
  },
 
  stopTextRotation: function () {
  if (this.timer) {
  clearInterval(this.timer)
  this.timer = null
  }
  },
 
  randomText: function () {
  var pool = this.textPool
  var lastText = this.data.currentText
  var text
  do {
  text = pool[Math.floor(Math.random() * pool.length)]
  } while (text === lastText && pool.length > 1)
  return text
  },
 
  preventMove: function () {
  }
  }
 })