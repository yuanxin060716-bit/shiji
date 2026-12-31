const { test } = require('node:test')
const assert = require('node:assert/strict')
const { submitFeedback } = require('../local-import/feedback.cjs')

test('只把来源和反馈发到食记，忽略客户端指定的仓库、作者和私有数据', async t => {
  const request = t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.github.com/repos/yuanxin060716-bit/shiji/issues')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    assert.equal(options.redirect, 'error')
    const issue = JSON.parse(options.body)
    assert.deepEqual(Object.keys(issue).sort(), ['body', 'title'])
    assert.match(issue.title, /我的冰箱.*补货/)
    assert.match(issue.body, /补货\n    @demo/)
    assert(!issue.body.includes('私人笔记'))
    return Response.json({ number: 42 }, { status: 201 })
  })
  const input = { source: '我的冰箱', text: ' 补货\n@demo ', repo: 'elsewhere', note: '私人笔记' }
  const first = await submitFeedback(input, 'test-token')
  assert.deepEqual(first, { status: 201, number: 42 })
  assert.deepEqual(await submitFeedback(input, 'test-token'), first)
  assert.equal(request.mock.callCount(), 1)
})

test('缺少授权和无效反馈不会请求 GitHub', async t => {
  const request = t.mock.method(global, 'fetch', () => { throw Error('unexpected request') })
  const valid = { source: '首页', text: '无法换一桌' }
  assert.equal((await submitFeedback(valid, '')).status, 503)
  for (const input of [null, {}, { ...valid, source: '@user' }, { ...valid, text: '   ' },
    { ...valid, text: '菜'.repeat(501) }, { ...valid, text: 123 }]) {
    assert.equal((await submitFeedback(input, 'test-token')).status, 400)
  }
  assert.equal(request.mock.callCount(), 0)
})

test('网络错误、拒绝写入或缺少编号时不报成功，连点只提交一次', async t => {
  const responses = [new Response('', { status: 403 }), Response.json({}, { status: 201 })]
  const request = t.mock.method(global, 'fetch', async () => {
    if (responses.length) return responses.shift()
    throw Error('network')
  })
  const input = { source: '首页', text: '筛选后列表为空' }
  const first = submitFeedback(input, 'test-token')
  assert.equal((await submitFeedback(input, 'test-token')).status, 409)
  assert.equal((await first).status, 502)
  assert.equal((await submitFeedback(input, 'test-token')).status, 502)
  assert.equal((await submitFeedback(input, 'test-token')).status, 502)
  assert.equal(request.mock.callCount(), 3)
})
