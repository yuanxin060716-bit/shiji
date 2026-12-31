const directions = require('./fridge/directions')
const { ingredientText, measure, readMeals } = require('./recipes')

// 本地示例。个人互动和谱本副本分开保存。
const friends = [
  { name: '阿禾', avatar: '/images/rice.png', bio: '一口锅，慢慢炖一顿晚饭。' },
  { name: '小梨', avatar: '/images/croissant.png', bio: '喜欢快手菜，也喜欢慢慢吃。' },
  { name: '阿川', avatar: '/images/matcha.png', bio: '厨房里总备着一罐豆瓣酱。' }
]

function fromGuide(recipeId, friendName, dishName, time, difficulty, likes) {
  const { main, pantry, steps } = directions[dishName]
  const ingredients = ingredientText(measure(main, 2).concat(measure(pantry, 2)))
  return { recipeId, friendName, dishName, time, difficulty, likes, ingredients, steps, servings: 2 }
}

const recipes = [
  {
    friendName: '阿禾',
    dishName: '秘制大盘鸡',
    ingredients: '鸡肉、土豆、青椒、洋葱、干辣椒、花椒、八角、生抽、老抽、冰糖',
    steps: '1. 鸡肉切块焯水备用\n2. 土豆、青椒、洋葱切块\n3. 热锅下油，放入干辣椒、花椒、八角炒香\n4. 下鸡肉翻炒，加生抽、老抽、冰糖上色\n5. 加适量清水没过鸡肉，大火烧开后转小火炖煮20分钟\n6. 放入土豆、青椒、洋葱，大火收汁，加盐调味，出锅！',
    difficulty: '较难',
    time: '50分钟',
    calories: '280千卡/100克',
    likes: 128,
    recipeId: 'hall_001'
  },
  {
    friendName: '小梨',
    dishName: '地三鲜',
    ingredients: '茄子、土豆、青椒、蒜、生抽、蚝油、盐、糖、淀粉、食用油',
    steps: '1. 茄子、土豆、青椒洗净切块，茄子撒盐腌制10分钟去水分\n2. 热锅下油，分别将土豆和茄子炸至金黄捞出\n3. 锅中留底油，下蒜末爆香\n4. 加入青椒翻炒断生，再倒入炸好的土豆和茄子\n5. 调入生抽、蚝油、少许糖，大火翻炒均匀，水淀粉勾芡出锅',
    difficulty: '中等',
    time: '35分钟',
    calories: '150千卡/100克',
    likes: 96,
    recipeId: 'hall_002'
  },
  {
    friendName: '阿川',
    dishName: '麻婆豆腐',
    ingredients: '嫩豆腐、肉末、豆瓣酱、花椒粉、蒜、葱、生抽、淀粉、花椒油',
    steps: '1. 嫩豆腐切小块，放入加盐的开水中焯烫2分钟去腥，捞出沥干\n2. 热锅下油，下肉末炒散至变色\n3. 加入豆瓣酱、蒜末炒出红油\n4. 加入适量清水中火煮3分钟入味\n5. 倒入水淀粉勾芡，撒花椒粉和葱花，淋少许花椒油出锅！',
    difficulty: '简单',
    time: '20分钟',
    calories: '160千卡/100克',
    likes: 215,
    recipeId: 'hall_003'
  },
  fromGuide('hall_004', '阿禾', '番茄牛腩', '60分钟', '较难', 76),
  fromGuide('hall_005', '小梨', '番茄炒蛋', '15分钟', '简单', 52),
  fromGuide('hall_006', '阿川', '小炒肉', '20分钟', '中等', 89)
]

const examples = {
  hall_001: [
    { author: '小梨', text: '土豆总是一炖就散，什么时候下锅好？' },
    { author: '阿禾', replyTo: '小梨', text: '我等鸡肉快炖好再放土豆，切大一点，收汁时少翻动。' }
  ],
  hall_002: [
    { author: '阿川', text: '我把茄子先蒸了几分钟，煎的时候省了不少油。' }
  ],
  hall_003: [
    { author: '阿禾', text: '豆腐怎么才能不碎呀？' },
    { author: '阿川', replyTo: '阿禾', text: '用锅铲背面轻轻推，别来回翻。' }
  ],
  hall_004: [{ author: '阿川', text: '第二天用汤汁煮面也好吃。' }],
  hall_005: [{ author: '阿禾', text: '一半切丁一半切块，真的更容易出汁！' }]
}

function byId(id) {
  return recipes.find(item => item.recipeId === id)
}

function read(id) {
  return wx.getStorageSync('kitchen_' + id) || { liked: false, comments: [] }
}

function write(id, activity, page) {
  try {
    wx.setStorageSync('kitchen_' + id, activity)
    return true
  } catch (err) {
    page.notify('没能保存，请重试')
    return false
  }
}

function homework(id, meals = readMeals()) {
  return meals.filter(m => m.recipeId === id && m.homework && m.shot)
    .map(m => ({ id: m.id, photo: m.shot.src, message: m.homework.message }))
}

function summary(recipe) {
  const { recipeId, likes } = recipe
  const { liked, comments } = read(recipeId)
  return {
    liked, likeCount: likes + (liked ? 1 : 0),
    commentCount: comments.length + (examples[recipeId] || []).length
  }
}

function toggleLike(id, page) {
  const activity = read(id)
  activity.liked = !activity.liked
  return write(id, activity, page)
}

function showComments(id) {
  wx.navigateTo({ url: '/pages/comments/comments?id=' + encodeURIComponent(id) })
}

function showCopy(id) {
  wx.navigateTo({ url: '/pages/result/result?bookId=' + encodeURIComponent(id) })
}

module.exports = { friends, recipes, examples, byId, read, write, homework, summary, toggleLike, showComments, showCopy }
