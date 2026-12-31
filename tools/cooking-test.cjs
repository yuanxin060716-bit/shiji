const fs = require('fs')
const vm = require('vm')
const assert = require('assert').strict
const path = require('path')
const helpers = require(path.resolve('pages/recipes.js'))
let page, url
const storage = {}
const wx = global.wx = {
  getMenuButtonBoundingClientRect:()=>({top:44,height:32}),
  navigateTo:e=>{url=e.url},
  getStorageSync:key=>structuredClone(storage[key]),
  setStorageSync:(key,value)=>{storage[key]=structuredClone(value)}
}
function open(name, options={}) {
  let p
  const file = path.resolve('pages',name,name+'.js')
  vm.runInNewContext(fs.readFileSync(file,'utf8'),{ Page:x=>p=x, wx, require:require('module').createRequire(file), clearTimeout,setTimeout })
  p.setData=values=>Object.assign(p.data,values)
  p.onLoad?.(options)
  if(name==='mybook')p.onShow()
  return p
}
const result=()=>open('result',Object.fromEntries(url.split('?')[1].split('&').map(s=>s.split('='))))
const e=i=>({currentTarget:{dataset:{index:i}}})
const {builtins:db,needs}=require(path.resolve('pages/menu.js'))
const fridge=open('fridge')
assert.equal(db.length,15)
for(const dish of db){
  storage.fridgeIngredients=needs(dish).map(({name,amount,unit})=>({name,unit,quantity:amount}))
  fridge.smartMatch(dish.ingredients)
  const choices=result()
  const i=choices.data.matchedRecipes.findIndex(x=>x.name===dish.name)
  assert(i>=0,dish.name)
  choices.viewRecipeDetail(e(i))
  const item=result()
  const d=item.data
  assert(d.steps.length>=3,dish.name+' should have cooking instructions')
  assert.equal(d.servings,2)
  assert.deepEqual(Array.from(d.main,m=>m.name).sort(),Array.from(dish.ingredients).sort())
  assert(d.pantry && !d.pantry.includes('NaN'))
  const amounts=d.main.map(m=>m.amount)
  item.changeServings(e(-1));item.changeServings(e(-1))
  assert.equal(d.servings,1)
  for(let k=0;k<d.main.length;k++)assert.equal(d.main[k].amount*2,amounts[k])
  for(let j=0;j<7;j++)item.changeServings(e(1))
  assert.equal(d.servings,6)
  for(let k=0;k<d.main.length;k++)assert.equal(d.main[k].amount,amounts[k]*3)
  assert(!/undefined|NaN/.test(d.pantry))
  item.saveToMybook()
  item.saveToMybook()
  const book=open('mybook')
  assert.equal(book.data.recipes[0].dishName,dish.name)
  book.viewRecipe(e(0))
  const stored=result()
  assert(stored.data.saved)
  assert.equal(stored.data.servings,6)
  assert.equal(stored.data.steps.length,d.steps.length)
  assert(!stored.data.recipe.matchRate && !stored.data.missing)
}
assert.equal(storage.myRecipes.length,15)
storage.myRecipes=[]
storage.fridgeIngredients=[{name:'鸡蛋',unit:'个',quantity:4}]
fridge.smartMatch(['鸡蛋'])
const list=result()
list.viewRecipeDetail(e(list.data.matchedRecipes.findIndex(r=>r.kind==='base'&&r.name==='蛋炒饭')))
const partial=result()
assert.equal(partial.data.stockNotes.length,1)
assert.match(partial.data.stockNotes[0].text,/还需 米饭/)
helpers.showRecipe({name:'番茄炒蛋',recipeId:'fridge_番茄炒蛋',matchRate:50,missing:['鸡蛋'],ingredients:['番茄','鸡蛋']})
const old=result()
assert(old.data.steps.length && !old.data.missing && !old.data.recipe.matchRate)
helpers.showRecipe({name:'番茄炒蛋',recipeId:'hall_005',ingredients:['鸡蛋'],steps:['手写的做法']})
const personal=result()
assert.equal(personal.data.steps[0],'手写的做法')
assert(!personal.data.servings)
assert.equal(personal.data.ingredients,'鸡蛋')
console.log('PASS 15 recipes incl 1 to 6 portion scaling, save, reopen, missing items, no duplicates, custom and legacy recipes')
