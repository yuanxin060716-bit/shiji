const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')

// 在请求到达本机服务之前拦截，避免回归测试创建公开 Issue。
;(async () => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe' })
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
    const file = path.join(__dirname, 'interactive.html')
    const origin = 'http://127.0.0.1:18746'
    const requests = [], errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.setDefaultTimeout(4000)
    await page.route('**/*', route => {
      const req = route.request()
      if (req.url() === origin + '/') return route.fulfill({ path: file, contentType: 'text/html' })
      if (req.url() === origin + '/feedback') {
        requests.push(req.postDataJSON())
        if (requests.length === 1) return route.abort()
        if (requests.length === 2) return route.fulfill({ status: 201, json: {} })
        return route.fulfill({ status: 201, json: { number: 42 } })
      }
      if (req.url().startsWith('file:')) return route.continue()
      errors.push('Unexpected request')
      return route.abort()
    })
    const f = page.frameLocator('iframe')
    const button = name => f.locator('[data-act="' + name + '"]').last()
    const text = f.locator('#feedback-text')
    const click = name => button(name).click()
    const snap = async name => {
      await page.evaluate(() => document.querySelector('select').style.display = 'none')
      await page.frames()[1].evaluate(() => document.fonts.ready)
      await page.screenshot({ path: path.join(__dirname, 'shiji-feedback-' + name + '.png') })
    }
    await page.goto(pathToFileURL(file).href)
    await click('openFeedback')
    assert.equal(await button('submitFeedback').innerText(), '打开本机反馈页')
    assert.equal(requests.length, 0)
    await page.goto(origin)
    for (const [width, height] of [[320, 568], [430, 932], [390, 844]]) {
      await page.setViewportSize({ width, height })
      for (const id of ['index', 'fridge', 'editor', 'calendar', 'importer']) {
        await page.evaluate(id => start(id), id)
        assert(await button('openFeedback').evaluate(el => {
          const btn = el.getBoundingClientRect()
          const doc = el.ownerDocument
          return ['.nav-back','.nav-name','.more','.logo'].every(selector => {
            const other = doc.querySelector(selector)?.getBoundingClientRect()
            return !other || other.right <= btn.left || other.left >= btn.right
          })
        }), id + ' ' + width)
      }
      await click('openFeedback')
      assert.equal(await f.locator('.tape').innerText(), '导入菜谱')
      assert.equal(await button('openFeedback').count(), 0)
      assert(await page.frames()[1].evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      if (width === 320) await snap('narrow')
      await click('goBack')
    }
    await page.evaluate(() => start('fridge'))
    await click('openFeedback')
    await snap('form')
    await text.fill('   ')
    await click('submitFeedback')
    assert.match(await f.locator('.field-error').innerText(), /请先写/)
    assert.equal(requests.length, 0)
    await text.fill('试'.repeat(510))
    assert.equal((await text.inputValue()).length, 500)
    const problem = '补货以后，能不能提示还有几批？'
    await text.fill(problem)
    await click('submitFeedback')
    assert.match(await f.locator('.field-error').innerText(), /连接/)
    assert.equal(await text.inputValue(), problem)
    await click('submitFeedback')
    assert.match(await f.locator('.field-error').innerText(), /未能确认/)
    await click('submitFeedback')
    await f.getByText(/Issue #42/).waitFor()
    assert.deepEqual(requests, Array(3).fill({ source: '我的冰箱', text: problem }))
    await snap('success')
    await click('goBack')
    assert.equal(await f.locator('.nav-name').innerText(), '我的冰箱')
    assert.deepEqual(errors, [])
    console.log('PASS 离线入口、三种宽度、空内容、字数上限、保留原文重试、编号和返回，全程未访问 GitHub')
  } finally {
    await browser.close()
  }
})()
