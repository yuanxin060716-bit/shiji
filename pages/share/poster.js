const ink = '#42322b'
const center = 382
const font = size => size + 'px ShijiNote, sans-serif'

function wrap(ctx, text, width) {
  const rows = []
  let row = ''
  let breakAt = 0
  for (const char of String(text)) {
    const punctuation = /[，。！？、；：）,.!?]/.test(char)
    if (char === '\n' || ctx.measureText(row + char).width > width + (punctuation ? 32 : 0)) {
      const end = char !== '\n' && breakAt >= row.length / 2 ? breakAt : row.length
      if (row.slice(0, end).trim()) rows.push(row.slice(0, end).trim())
      row = row.slice(end)
      breakAt = 0
    }
    if (char !== '\n') row += char
    if (punctuation) breakAt = row.length
  }
  if (row.trim()) rows.push(row.trim())
  return rows
}

function label(ctx, text, x, y, size, color = ink, marked = false) {
  ctx.font = font(size)
  if (marked) {
    const width = ctx.measureText(text).width
    const left = ctx.textAlign === 'center' ? x - width / 2 : x
    ctx.fillStyle = '#ffe3a0'
    ctx.beginPath()
    ctx.moveTo(left - 5, y + size * .34)
    ctx.quadraticCurveTo(left + width * .25, y + size * .14, left + width + 7, y + size * .18)
    ctx.quadraticCurveTo(left + width + 10, y + size * .47, left, y + size * .46)
    ctx.fill()
    ctx.lineWidth = size * .032
    ctx.strokeStyle = color
    ctx.strokeText(text, x, y)
  }
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function paper(ctx, height, date, category) {
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, 720, height)
  ctx.fillStyle = '#fffaf0'
  roundedRect(ctx, 0, 0, 720, height, 36)
  ctx.fill()
  ctx.fillStyle = '#ede2d3'
  for (let y = 184; y < height - 48; y += 56) {
    for (let x = 76; x < 680; x += 19) ctx.fillRect(x, y, 9, 1.5)
  }
  const holes = Math.round(height / 108)
  for (let i = 0; i < holes; i++) {
    const y = (i + .5) * height / holes
    ctx.fillStyle = '#e0d4c5'
    ctx.beginPath()
    ctx.arc(36, y, 13, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.arc(36, y + 2, 12, 0, Math.PI * 2)
    ctx.fill()
  }
  label(ctx, '今日食记', 92, 86, 54, ink, true)
  label(ctx, date, 94, 146, 29, '#947966')
  ctx.save()
  ctx.translate(567, 98)
  ctx.rotate(.075)
  ctx.fillStyle = '#e2ead1'
  ctx.fillRect(-96, -32, 192, 64)
  ctx.textAlign = 'center'
  label(ctx, '# ' + category, 0, 0, 32, '#566549')
  ctx.restore()
}

// 照片沿用取景时的居中裁剪和轮廓坐标，拍立得比圆形贴多留一条白边。
function photo(ctx, image, shot) {
  const film = shot.style === 'film'
  const points = shot.style === 'cut' && shot.clip && shot.clip.match(/[\d.]+(?=%)/g)
  const w = film ? 346 : 414
  const h = film ? w * 85 / 92 : w
  function edge(scale) {
    const half = w * scale / 2
    if (film) {
      return roundedRect(ctx, -half, -half, half * 2, scale === 1 ? h : half * 2, scale === 1 ? 16 : 26)
    }
    ctx.beginPath()
    if (points && points.length >= 6) {
      for (let i = 0; i < points.length; i += 2) {
        const x = (points[i] / 50 - 1) * half
        const y = (points[i + 1] / 50 - 1) * half
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      }
      ctx.closePath()
    } else {
      ctx.arc(0, 0, half, 0, Math.PI * 2)
    }
  }
  edge(1 / .92)
  ctx.fillStyle = '#fff'
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.save()
  edge(1)
  ctx.clip()
  const scale = Math.max(w / image.width, h / image.height)
  const dw = image.width * scale
  const dh = image.height * scale
  ctx.drawImage(image, -dw / 2, (h - w - dh) / 2, dw, dh)
  ctx.restore()
  if (film) {
    ctx.rotate(-.06)
    ctx.fillStyle = 'rgba(246,211,136,.84)'
    ctx.fillRect(-76, -209, 152, 42)
  }
}

function collage(ctx, images, shot) {
  ctx.drawImage(images.doodles, 78, 178, 606, 500)
  ctx.save()
  const film = shot && shot.style === 'film'
  ctx.translate(film ? 360 : center, film ? 440 : 430)
  ctx.rotate(-.1)
  ctx.shadowColor = 'rgba(79,48,20,.22)'
  ctx.shadowOffsetY = 12
  ctx.shadowBlur = 22
  if (shot) {
    photo(ctx, images.main, shot)
  } else {
    const image = images.main
    const scale = (images.bowl ? 330 : 458) / Math.max(image.width, image.height)
    const w = image.width * scale
    const h = image.height * scale
    ctx.drawImage(image, -w / 2, -h / 2, w, h)
  }
  if (images.extra) {
    ctx.translate(-192, 144)
    ctx.rotate(.24)
    ctx.drawImage(images.extra, -86, -82, 172, 164)
  }
  ctx.restore()
}

// 先按实际字宽排版，再确定画布高度，避免保存时裁掉最后几步。
module.exports = function drawPoster(canvas, card, images, withRecipe) {
  const ctx = canvas.getContext('2d')
  const titleSize = card.name.length > 9 ? 46 : 60
  ctx.font = font(titleSize)
  const title = wrap(ctx, card.name, 562)
  const facts = [card.servings && card.servings + ' 人份', card.time, card.difficulty].filter(Boolean)
  ctx.font = font(31)
  const info = wrap(ctx, facts.join('  ·  '), 562)
  if (card.credit) info.push(...wrap(ctx, card.credit, 562))
  const rows = []
  if (withRecipe) {
    if (card.ingredients) {
      rows.push({ heading: '食材和用量' })
      wrap(ctx, card.ingredients, 560).forEach(text => rows.push({ text }))
    }
    if (card.steps.length) {
      rows.push({ heading: '做法' })
      card.steps.forEach((step, i) => {
        wrap(ctx, step, 500).forEach((text, j) => rows.push({ text, step: j ? '' : (i + 1) + '.' }))
      })
    }
  }
  const contentY = 828 + (title.length - 1) * 68 + info.length * 52
  const height = Math.max(960, contentY + rows.length * 56 + 80)
  if (height > 4096) return false
  const scale = Math.min(1.5, 4096 / height)
  canvas.width = Math.round(720 * scale)
  canvas.height = Math.round(height * scale)
  ctx.scale(canvas.width / 720, canvas.height / height)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  paper(ctx, height, card.date, card.category)
  collage(ctx, images, card.shot)
  ctx.textAlign = 'center'
  title.forEach((text, i) => label(ctx, text, center, 724 + i * 68, titleSize, ink, true))
  info.forEach((text, i) => label(ctx, text, center, 804 + (title.length - 1) * 68 + i * 52, 31, '#897161'))
  ctx.textAlign = 'left'
  rows.forEach((row, i) => {
    const y = contentY + i * 56
    if (row.heading) return label(ctx, row.heading, 98, y, 36, ink, true)
    if (row.step) label(ctx, row.step, 98, y, 31, '#aa603e')
    label(ctx, row.text, row.step === undefined ? 98 : 159, y, 31, '#605048')
  })
  return true
}
