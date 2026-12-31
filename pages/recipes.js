const directions = require('./fridge/directions')
const categories = ['家常菜', '快手菜', '减脂餐', '汤羹', '主食', '其他']

function categoryOf(recipe) {
  if (recipe.category) return recipe.category
  const name = recipe.dishName || recipe.name
  if (/[汤羹]$/.test(name)) return '汤羹'
  if (/[饭面饼]$/.test(name)) return '主食'
  return '家常菜'
}

// 兼容早期冰箱推荐使用的索引，以及好友厨房保存的完整菜谱。
function legacyRecipe(item) {
  const detail = item.id && wx.getStorageSync(item.id)
  return detail ? Object.assign({ id: item.id }, detail) : item
}

function readBook() {
  const recipes = wx.getStorageSync('myRecipes') || []
  const legacy = wx.getStorageSync('myRecipeList') || []
  return recipes.concat(legacy.map(legacyRecipe))
}

function keyOf(recipe) {
  return recipe.recipeId || recipe.id || 'fridge_' + (recipe.dishName || recipe.name)
}

// 早期的导入记录只来自小红书，没有 platform 字段。
function sourceName(source) {
  if (!source) return ''
  return { douyin: '抖音', bilibili: '哔哩哔哩' }[source.platform] || '小红书'
}

function saveRecipe(recipe, page) {
  const recipeId = keyOf(recipe)
  if (readBook().some(item => keyOf(item) === recipeId)) return true
  const recipes = wx.getStorageSync('myRecipes') || []
  recipes.unshift(Object.assign({}, recipe, { recipeId }))
  try {
    wx.setStorageSync('myRecipes', recipes)
    page.notify('已收入谱本')
    return true
  } catch (err) {
    page.notify('保存失败，请重试')
    return false
  }
}

function illustration(name) {
  const images = {
    '秘制大盘鸡': 'chicken', '地三鲜': 'vegetables', '麻婆豆腐': 'tofu',
    '番茄炒蛋': 'egg', '番茄蛋汤': 'soup', '番茄鸡蛋汤': 'soup',
    '番茄牛腩': 'brisket', '葱爆牛肉': 'scallions', '青椒肉丝': 'peppers',
    '青椒炒蛋': 'pepper-egg', '小炒肉': 'pork', '番茄炒茄子': 'eggplant',
    '土豆炖牛肉': 'potato', '蛋炒饭': 'fried-rice', '紫菜蛋花汤': 'seaweed',
    '糖醋排骨': 'ribs', '素炒青菜': 'greens',
    '西红柿炒鸡蛋': 'egg', '番茄炒鸡蛋': 'egg'
  }
  return images[name] ? '/images/' + images[name] + '.png' : '/images/bowl.svg'
}

function showRecipe(recipe) {
  wx.navigateTo({ url: '/pages/result/result?result=' + encodeURIComponent(JSON.stringify(recipe)) })
}

function ingredientText(ingredients) {
  if (!Array.isArray(ingredients)) return ingredients || ''
  return ingredients.map(item => {
    if (typeof item === 'string') return item
    return [item.name, item.amount || item.quantity, item.unit].filter(Boolean).join(' ')
  }).join('、')
}

function cookingSteps(steps) {
  const lines = Array.isArray(steps) ? steps : (steps || '').split(/\n+/)
  return lines.map(line => {
    const text = typeof line === 'string' ? line : line.description || line.text || ''
    return text.replace(/^\s*(?:\d+(?:、|[.．](?!\d))|[①-⑳])\s*/, '').trim()
  }).filter(Boolean)
}

function findRecipe(id) {
  return readBook().find(item => String(keyOf(item)) === id)
}

function readMeals() {
  return wx.getStorageSync('shijiMeals') || []
}

// 只更新选中的那道菜。旧版将详情和索引分开保存，删除时仅移除索引。
function changeRecipe(id, patch, page) {
  try {
    const recipes = wx.getStorageSync('myRecipes') || []
    const index = recipes.findIndex(item => keyOf(item) === id)
    if (index >= 0) {
      if (patch) Object.assign(recipes[index], patch, { recipeId: id })
      else recipes.splice(index, 1)
      wx.setStorageSync('myRecipes', recipes)
    } else {
      const legacy = wx.getStorageSync('myRecipeList') || []
      const i = legacy.findIndex(entry => keyOf(legacyRecipe(entry)) === id)
      if (i < 0) {
        page.notify('菜谱已移出谱本')
        return false
      }
      const entry = legacy[i]
      const detail = entry.id && wx.getStorageSync(entry.id)
      if (patch && detail) {
        wx.setStorageSync(entry.id, Object.assign({}, detail, patch, { recipeId: id }))
      } else {
        if (patch) Object.assign(entry, patch, { recipeId: id })
        else legacy.splice(i, 1)
        wx.setStorageSync('myRecipeList', legacy)
      }
    }
    return true
  } catch (err) {
    page.notify('保存失败，请重试')
    return false
  }
}

function guideFor(recipe) {
  const id = String(keyOf(recipe))
  if (id.indexOf('fridge_') !== 0 || (recipe.steps && !recipe.useGuide)) return null
  return directions[id.slice(7)]
}

function measure(items, servings) {
  return Object.keys(items).map(name => ({
    name, amount: items[name][0] * servings, unit: items[name][1]
  }))
}

module.exports = {
  readBook, keyOf, sourceName, saveRecipe, illustration, showRecipe, findRecipe, changeRecipe,
  categories, categoryOf, ingredientText, cookingSteps, guideFor, measure, readMeals
}
