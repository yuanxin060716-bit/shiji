const journal = require('../journal')
const menu = require('../menu')

const categoryRules = [
  ['肉类', /猪|牛肉|牛腩|肥牛|牛排|牛腱|羊肉|羊排|鸡肉|鸭肉|鸡胸|鸡翅|鸡腿|鸡爪|鸭腿|排骨|五花|里脊|肉末|肉馅|香肠|火腿|培根|腊肉|肉丝|肉片|[鸡鸭鹅肉]$/],
  ['蔬菜', /菜|番茄|西红柿|土豆|马铃薯|茄子|辣椒|青椒|彩椒|黄瓜|冬瓜|南瓜|丝瓜|苦瓜|西葫芦|萝卜|笋|山药|豆角|豆芽|豌豆|毛豆|四季豆|豇豆|西兰花|菇|菌|木耳|银耳|藕|秋葵|葱|姜|蒜/],
  ['水产', /鱼|虾|蟹|贝|蛤|蚝|海带|海鲜|鱿/],
  ['蛋奶', /蛋|牛奶|酸奶|奶酪|奶油|芝士|鲜奶/],
  ['水果', /苹果|香蕉|梨|橙|橘|桔|柠檬|莓|葡萄|桃|李子|芒果|西瓜|甜瓜|哈密瓜|火龙果|牛油果|菠萝|荔枝|樱桃|猕猴桃|榴莲|柚|枣/],
  ['豆制品', /豆腐|豆浆|豆干|豆皮|腐竹|千张/],
  ['主食', /米饭|大米|面条|面包|面粉|饺子|馒头|包子|吐司|燕麦|玉米|红薯|年糕|米粉|饼|面$/],
  ['调味品', /醋|盐|糖|料酒|生抽|老抽|胡椒|调味/]
]
const categories = ['自动分类', ...categoryRules.map(rule => rule[0]), '其他']

function validateItem(name, qty, unit) {
  if (!name) return '请填写食材名称'
  if (!unit || unit.length > 4) return '请填写单位，如克、个或根'
  if (!/^\d{1,9}(\.\d{1,3})?$/.test(qty) || Number(qty) <= 0) return '数量请填正整数或最多三位小数'
}

function categoryOf(item) {
  if (item.category && categories.includes(item.category)) return item.category
  const name = menu.normalize(item.name)
  if (/酱$|蚝油$|食用油$|香油$|辣椒油$|花生油$|橄榄油$|香菜籽$|淀粉$/.test(name)) return '调味品'
  const rule = categoryRules.find(([, pattern]) => pattern.test(name))
  return rule ? rule[0] : '其他'
}

// 只调整展示顺序，点选和编辑仍用原清单的下标。
function groupIngredients(list, info) {
  const groups = ['已过期', '即将到期', ...categories.slice(1)].map(title => ({ title, indices: [] }))
  list.forEach((item, i) => {
    const title = info[i].expired ? '已过期' : info[i].soon ? '即将到期' : categoryOf(item)
    groups.find(group => group.title === title).indices.push(i)
  })
  for (const group of groups.slice(0, 2)) {
    group.indices.sort((a, b) => list[a].expiryDate.localeCompare(list[b].expiryDate))
  }
  return groups.filter(group => group.indices.length)
}

Page(journal('我的冰箱', {
  data: {
    ingredients: []
  },

  setIngredients: function (ingredients) {
    const summary = menu.expirySummary(ingredients)
    ingredients.forEach((item, i) => {
      if (summary.expiryInfo[i].expired) item.selected = false
    })
    const groups = groupIngredients(ingredients, summary.expiryInfo)
    this.setData({ ingredients, groups, actionsIndex: -1, hasSelected: ingredients.some(item => item.selected), ...summary })
  },

  onShow: function () {
    this.loadIngredients()
  },

  onUnload: function () {
    this.disposed = true
    this.cancelScan()
  },

  loadIngredients: function () {
    const ingredients = menu.stock()
    this.setData({ stockError: !ingredients })
    if (ingredients) {
      this.savedStock = JSON.stringify(ingredients)
      this.setIngredients(ingredients)
    }
  },

  // 弹窗打开后清单可能刷新。写入前核对原批次，不能只凭下标修改。
  listForWrite: function (index, expected) {
    const current = menu.stock()
    if (!current) {
      this.setData({ stockError: true })
      if (this.data.panel) this.setData({ 'panel.error': '库存读取失败，请重试' })
      return null
    }
    const key = JSON.stringify(current)
    if (this.data.stockError || this.savedStock !== key) {
      this.savedStock = key
      this.setData({ stockError: false })
      this.setIngredients(current)
    }
    const list = this.data.ingredients.slice()
    const row = list[index]
    if (expected && (!row || ['name', 'quantity', 'unit', 'expiryDate', 'category'].some(field => row[field] !== expected[field]))) {
      if (this.data.panel) {
        if (this.data.panel.adding) this.updateBatches('name')
        this.setData({
          'panel.stale': !this.data.panel.adding,
          'panel.error': this.data.panel.adding ? '库存有变化，请重新核对批次' : '库存有变化，请返回清单重新选择'
        })
      } else this.notify('库存有变化，请重新核对')
      return null
    }
    return list
  },

  // 写入成功后再替换画面，失败时保留原清单和正在填写的表单。
  saveIngredients: function (list, message) {
    try {
      wx.setStorageSync('fridgeIngredients', list)
    } catch (err) {
      const error = '保存失败，请检查本机空间后重试'
      if (this.data.panel) this.setData({ 'panel.error': error })
      else this.notify(error)
      return false
    }
    this.savedStock = JSON.stringify(list)
    this.setIngredients(list)
    if (message) this.notify(message)
    return true
  },

  toggleSelect: function (e) {
    if (this.data.panel || this.data.stockError) return
    const index = e.currentTarget.dataset.index
    const list = this.data.ingredients.slice()
    if (menu.expiry(list[index].expiryDate).expired) {
      this.setIngredients(list)
      return this.notify('食材已过期，请丢弃')
    }
    list[index] = Object.assign({}, list[index], { selected: !list[index].selected })
    this.setIngredients(list)
  },

  qtyPlus: function (e) {
    this.changeQuantity(e.currentTarget.dataset.index, 1)
  },

  qtyMinus: function (e) {
    this.changeQuantity(e.currentTarget.dataset.index, -1)
  },

  changeQuantity: function (index, delta) {
    const list = this.listForWrite(index, this.data.ingredients[index])
    if (!list) return
    if (list[index].quantity + delta <= 0) return this.confirmRemoval(index)
    list[index] = menu.adjustBatch(list[index], delta, list[index].unit)
    this.saveIngredients(list)
  },

  toggleActions: function (e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData({ actionsIndex: this.data.actionsIndex === index ? -1 : index })
  },

  finishBatch: function (e) {
    this.confirmRemoval(e.currentTarget.dataset.index, '吃完')
  },

  discardBatch: function (e) {
    this.confirmRemoval(e.currentTarget.dataset.index, '丢弃')
  },

  confirmRemoval: function (index, reason) {
    const item = this.data.ingredients[index]
    const eaten = reason === '吃完'
    const stock = item.name + ' ' + item.quantity + item.unit + (item.expiryDate ? ' · ' + item.expiryDate + ' 到期' : '')
    this.openPanel({
      title: reason ? '这批' + reason + '了？' : '移出冰箱？', art: '/images/groceries.png',
      content: stock + '\n只移除这一批，其他批次保留。',
      action: reason ? '确认' + reason : '移除', danger: !eaten
    }, () => {
      const list = this.listForWrite(index, item)
      if (!list) return false
      if (eaten && menu.expiry(item.expiryDate).expired) {
        this.setIngredients(list)
        return this.notify('这批已过期，请丢弃')
      }
      list.splice(index, 1)
      return this.saveIngredients(list, reason ? item.name + '已' + reason : '已移出冰箱')
    })
  },

  restock: function (e) {
    this.ingredientForm(-1, this.data.ingredients[e.currentTarget.dataset.index])
  },

  addIngredientNew: function () {
    this.ingredientForm(-1)
  },

  editIngredient: function (e) {
    this.ingredientForm(Number(e.currentTarget.dataset.index))
  },

  updateBatches: function (field) {
    const panel = this.data.panel
    if (!panel.adding || (field !== 'name' && field !== 'unit')) return
    const labels = ['另记一批']
    this.batchTargets = [null]
    this.data.ingredients.forEach((row, index) => {
      if (menu.normalize(row.name) !== menu.normalize(panel.name) || menu.expiry(row.expiryDate).expired ||
          !menu.factor(panel.unit.trim(), row.unit)) return
      labels.push('补到 ' + row.quantity + row.unit + ' · ' + (row.expiryDate || '未填日期'))
      this.batchTargets.push({ index, row })
    })
    this.setData({ 'panel.batchLabels': labels, 'panel.batch': 0 })
  },

  ingredientForm: function (index, restock) {
    const item = this.data.ingredients[index]
    const source = item || restock
    this.openPanel({
      form: true, adding: !item, batch: 0, batchLabels: [], title: item ? '修改食材' : restock ? '补货' : '添加食材',
      name: source ? source.name : '', qty: item ? item.quantity : restock ? '' : 1,
      categories, categoryIndex: source ? Math.max(0, categories.indexOf(source.category)) : 0,
      expiryDate: (item && item.expiryDate) || '',
      unit: source ? source.unit : '个', action: item ? '保存' : restock ? '新增一批' : '放入冰箱'
    }, panel => {
      const name = panel.name.trim()
      const quantity = Number(panel.qty)
      const unit = panel.unit.trim()
      const error = validateItem(name, panel.qty, unit)
      if (error) {
        this.setData({ 'panel.error': error })
        return false
      }
      const batch = Number(panel.batch) ? this.batchTargets[panel.batch] : null
      const list = batch ? this.listForWrite(batch.index, batch.row) : this.listForWrite(index, item)
      if (!list) return false
      const category = Number(panel.categoryIndex) ? categories[panel.categoryIndex] : ''
      const entry = { name, quantity, unit, category, expiryDate: panel.expiryDate }
      if (item) list[index] = Object.assign({}, item, entry)
      else if (batch) {
        const target = batch.index
        const row = list[target]
        if (menu.expiry(row.expiryDate).expired) {
          this.updateBatches('name')
          this.setData({ 'panel.error': '这批已过期，请另记一批' })
          return false
        }
        list[target] = menu.adjustBatch(row, quantity, unit)
      } else list.push({ ...entry, selected: false })
      return this.saveIngredients(list, item ? '已更新食材' : '已放入冰箱')
    })
    if (restock) this.updateBatches('name')
  },

  // ============================================================
  // 【底部按钮】用选中的食材做菜
  // ============================================================
  cookWithSelected: function () {
    const selected = this.data.ingredients.filter(item => item.selected && !menu.expiry(item.expiryDate).expired)
      .map(item => item.name)
    if (selected.length === 0) { this.notify('请先勾选食材'); return }
    this.smartMatch([...new Set(selected.map(menu.normalize))])
  },

  // ========== 以下为「拍照识别冰箱」相关代码 ==========

  scanFridge: function () {
    this.openPanel({
      title: '拍照录入', art: '/images/groceries.png',
      content: '拍摄后，照片会发给通义千问识别食材。核对名称、数量和单位后再放入冰箱。',
      action: '去拍照', alternative: '手动添加食材'
    }, () => this.takePhoto(), () => this.addIngredientNew())
  },

  startScan: function () {
    this.scan = {}
    this.openPanel({ title: '正在整理冰箱清单', art: '/images/tomatoes.png', busy: true, action: '取消识别' },
      () => this.cancelScan())
  },

  cancelScan: function () {
    this.scan = null
    if (this.scanRequest) this.scanRequest.abort()
    this.scanRequest = null
    this.scanPhoto = ''
    if (!this.disposed) this.closePanel()
  },

  scanFailed: function (message) {
    this.scan = null
    this.scanRequest = null
    this.openPanel({
      title: '没能识别食材', content: message, action: '重新识别', alternative: '手动添加食材'
    }, () => this.recognize(this.scanPhoto), () => this.addIngredientNew())
  },

  takePhoto: function () {
    wx.chooseMedia({
      count: 1, mediaType: ['image'], sourceType: ['camera'], camera: 'back',
      success: res => {
        if (!this.disposed) this.recognize(res.tempFiles[0].tempFilePath)
      },
      fail: err => {
        if (this.disposed) return
        const reason = err.errMsg || ''
        if (/auth|denied|permission|authorize|拒绝|权限/i.test(reason)) {
          this.openPanel({
            title: '未获得相机权限', content: '请在设置中允许使用相机，也可以手动添加食材。',
            action: '去设置', alternative: '手动添加食材'
          }, () => wx.openSetting({
            success: res => {
              if (this.disposed) return
              if (res.authSetting['scope.camera']) this.takePhoto()
              else this.notify('相机权限未开启，可手动添加')
            },
            fail: () => { if (!this.disposed) this.notify('请在微信设置中检查相机权限') }
          }), () => this.addIngredientNew())
        } else if (/cancel/i.test(reason)) this.notify('已取消拍照')
        else this.openPanel({
          title: '暂时无法拍照', content: '请检查相机是否可用，或手动添加食材。',
          action: '重新拍摄', alternative: '手动添加食材'
        }, () => this.takePhoto(), () => this.addIngredientNew())
      }
    })
  },

  recognize: function (path) {
    this.scanPhoto = path
    this.startScan()
    const scan = this.scan
    const failed = () => {
      if (scan === this.scan) this.scanFailed('未能读取照片，请重试或重新拍摄。')
    }
    wx.compressImage({
      src: path, quality: 78, compressedWidth: 1024, fail: failed,
      success: res => {
        if (scan !== this.scan) return
        wx.getFileSystemManager().readFile({
          filePath: res.tempFilePath, encoding: 'base64', fail: failed,
          success: file => {
            if (scan === this.scan) this.callAiApi('data:image/jpeg;base64,' + file.data)
          }
        })
      }
    })
  },

  callAiApi: function (image) {
    const scan = this.scan
    if (!scan) return
    const text = '请识别照片里的食材，只返回 JSON 格式的食材名称列表。格式：{"ingredients":["食材1","食材2"]}。无法辨认时返回空列表。'
    this.scanRequest = wx.request({
      url: 'https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation',
      method: 'POST', timeout: 35000,
      header: { 'Authorization': 'Bearer ' + require('../../config.local.js').dashscopeKey, 'Content-Type': 'application/json' },
      data: { model: 'qwen-vl-plus', input: { messages: [{ role: 'user', content: [{ image }, { text }] }] } },
      success: res => {
        if (scan !== this.scan) return
        const output = res.data && res.data.output
        const choice = output && output.choices && output.choices[0]
        const content = choice && choice.message && choice.message.content
        this.handleAiResult(output && (output.text || (content && content[0] && content[0].text)))
      },
      fail: () => {
        if (scan === this.scan) this.scanFailed('网络连接失败，照片还在。请检查网络后重试。')
      }
    })
  },

  handleAiResult: function (aiText) {
    let ingredients
    try {
      const match = String(aiText).match(/\{[\s\S]*\}/)
      ingredients = match && JSON.parse(match[0]).ingredients
    } catch (err) {
      return this.scanFailed('未能读到清单，请重试。')
    }
    const names = Array.isArray(ingredients) ? ingredients.filter(s => typeof s === 'string' && s.trim()) : []
    if (!names.length) return this.scanFailed('没认出食材，请重试或重新拍摄。')
    this.scan = null
    this.scanRequest = null
    this.scanPhoto = ''
    const scanItems = [...new Set(names.map(menu.normalize))].map((name, id) => {
      const existing = this.data.ingredients.find(row => menu.normalize(row.name) === name)
      return { id, name, qty: '', unit: existing ? existing.unit : '' }
    })
    this.openPanel({
      title: '认出了 ' + scanItems.length + ' 种食材', scanItems, action: '放入冰箱'
    }, panel => {
      const list = this.listForWrite()
      if (!list) return false
      for (const row of panel.scanItems) {
        if (!row.qty.trim()) continue
        const name = row.name.trim()
        const unit = row.unit.trim()
        const error = validateItem(name, row.qty, unit)
        if (error) {
          this.setData({ 'panel.error': (name ? name + '：' : '') + error })
          return false
        }
        list.push({ name, quantity: Number(row.qty), unit, selected: false, expiryDate: '' })
      }
      if (list.length === this.data.ingredients.length) {
        this.setData({ 'panel.error': '请至少填写一种食材的数量' })
        return false
      }
      return this.saveIngredients(list, '已放入冰箱')
    })
  },

  smartMatch: function (ingredients) {
    const stock = menu.stock()
    if (!stock) return this.setData({ stockError: true })
    if (!menu.choices(ingredients, 0, stock).length) {
      this.openPanel({ title: '还没配到合适的菜', art: '/images/groceries.png',
        content: '多选几种食材，再试一次吧', single: true, action: '重新选食材' })
      return
    }
    wx.navigateTo({
      url: '/pages/result/result?ingredients=' + encodeURIComponent(JSON.stringify(ingredients))
    })
  }
}))
