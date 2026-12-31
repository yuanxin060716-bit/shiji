// 在照片中央的方形区域取样，沿各个方向寻找餐盘与背景的边界。
function plateOutline(pixels) {
  const radii = []
  const angles = 48
  let edges = 0
  for (let i = 0; i < angles; i++) {
    const angle = i * 2 * Math.PI / angles
    const offset = r => 4 * (Math.floor(64 + r * Math.cos(angle)) + 128 * Math.floor(64 + r * Math.sin(angle)))
    let best = 0
    let radius = 58
    for (let r = 62; r >= 24; r--) {
      const a = offset(r - 2)
      const b = offset(r + 1)
      const alpha = Math.abs(pixels[a + 3] - pixels[b + 3])
      const color = Math.abs(pixels[a] - pixels[b]) + Math.abs(pixels[a + 1] - pixels[b + 1]) + Math.abs(pixels[a + 2] - pixels[b + 2])
      const score = (color + alpha * 3) * r / 60
      if (score > best) { best = score; radius = r }
      if (score > 160) break
    }
    if (best > 90) edges++
    radii.push(radius)
  }
  if (edges < 32) return ''
  const points = radii.map((r, i) => {
    const sample = [-2, -1, 0, 1, 2].map(k => radii[(i + k + angles) % angles]).sort((a, b) => a - b)
    const radius = Math.min(64, (sample[1] + sample[2] + sample[3]) / 3 + 2)
    const angle = i * 2 * Math.PI / angles
    const pct = n => (50 + radius * n / 1.28).toFixed(1) + '%'
    return pct(Math.cos(angle)) + ' ' + pct(Math.sin(angle))
  })
  return 'clip-path:polygon(' + points.join(',') + ')'
}

function detectPlate(src, ready) {
  if (!wx.createOffscreenCanvas) return
  try {
    const canvas = wx.createOffscreenCanvas({ type: '2d', width: 128, height: 128 })
    const image = canvas.createImage()
    image.onload = () => {
      try {
        const side = Math.min(image.width, image.height)
        const ctx = canvas.getContext('2d')
        ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128)
        const clip = plateOutline(ctx.getImageData(0, 0, 128, 128).data)
        if (clip) ready(clip)
      } catch (err) { /* 读取像素失败时，仍可使用圆形贴和拍立得。 */ }
    }
    image.src = src
  } catch (err) { /* 旧客户端可能只支持 WebGL 离屏画布。 */ }
}

function savePhoto(shot, recipeId, success, fail) {
  const suffix = /\.(png|webp|jpe?g|heic)$/i.exec(shot.src)
  const destPath = wx.env.USER_DATA_PATH + '/shiji-' + recipeId + (suffix ? suffix[0] : '.jpg')
  const files = wx.getFileSystemManager()
  const saved = () => success(Object.assign({}, shot, { src: destPath }))
  if (shot.src.startsWith('data:image/jpeg;base64,')) {
    return files.writeFile({
      filePath: destPath, data: shot.src.split(',')[1], encoding: 'base64', success: saved, fail
    })
  }
  files.copyFile({ srcPath: shot.src, destPath, success: saved, fail })
}

function removePhoto(shot, recipeId) {
  if (!shot || !/^(?:(?:photo|meal)_\d+|xhs_[a-f0-9]{24}|douyin_\d{15,22}|bilibili_BV[a-z0-9]{10}(?:_p[1-9]\d{0,3})?)$/i.test(recipeId)) return
  const prefix = wx.env.USER_DATA_PATH + '/shiji-' + recipeId
  if (!shot.src.startsWith(prefix) || !/^\.(png|webp|jpe?g|heic)$/i.test(shot.src.slice(prefix.length))) return
  wx.getFileSystemManager().unlink({ filePath: shot.src, fail() {} })
}

module.exports = { detectPlate, savePhoto, removePhoto }
