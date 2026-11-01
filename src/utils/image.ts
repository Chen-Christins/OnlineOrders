/**
 * 菜品图片选择与本地压缩。
 *
 * 当前为演示实现：
 * - H5 使用 canvas 压缩成 JPEG base64 后存入本地
 * - 微信小程序使用 compressImage + 文件系统读取为 base64
 *
 * 正式环境建议替换为：uni.chooseImage -> 上传到对象存储（OSS/COS/云存储）
 * -> 只把返回的 HTTPS URL 写入 dish.image，避免占用本地存储。
 */
export async function pickDishImage(): Promise<string> {
  const res = await new Promise<any>((resolve, reject) => {
    uni.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: resolve,
      fail: reject,
    })
  })

  const path = res?.tempFilePaths?.[0]
  if (!path) throw new Error('未获取到图片')
  return imageFileToDataUrl(path)
}

/** 把本地图片路径压缩成持久化可用的 data URL（H5 / 微信小程序） */
export async function imageFileToDataUrl(
  filePath: string,
  maxSize = 720,
  quality = 0.72,
): Promise<string> {
  let result = filePath
  // #ifdef H5
  result = await compressH5Image(filePath, maxSize, quality)
  // #endif
  // #ifdef MP-WEIXIN
  result = await compressMiniProgramImage(filePath)
  // #endif
  return result
}

// #ifdef H5
function compressH5Image(
  src: string,
  maxSize = 720,
  quality = 0.72,
): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image()
    image.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(image.width, image.height))
      const width = Math.max(1, Math.round(image.width * scale))
      const height = Math.max(1, Math.round(image.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const context = canvas.getContext('2d')
      if (!context) {
        resolve(src)
        return
      }
      context.fillStyle = '#ffffff'
      context.fillRect(0, 0, width, height)
      context.drawImage(image, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    image.onerror = () => resolve(src)
    image.src = src
  })
}
// #endif

// #ifdef MP-WEIXIN
function compressMiniProgramImage(src: string): Promise<string> {
  return new Promise((resolve) => {
    const compress = (uni as any).compressImage
    if (typeof compress !== 'function') {
      readMiniProgramFile(src)
        .then(resolve)
        .catch(() => resolve(src))
      return
    }
    compress({
      src,
      quality: 70,
      success: (res: any) => {
        readMiniProgramFile(res.tempFilePath || src)
          .then(resolve)
          .catch(() => resolve(src))
      },
      fail: () => {
        readMiniProgramFile(src)
          .then(resolve)
          .catch(() => resolve(src))
      },
    })
  })
}

function readMiniProgramFile(filePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const fs = (uni as any).getFileSystemManager?.()
    if (!fs) {
      reject(new Error('当前环境不支持读取图片'))
      return
    }
    fs.readFile({
      filePath,
      encoding: 'base64',
      success: (res: any) => {
        const mime = /\.png$/i.test(filePath) ? 'png' : 'jpeg'
        resolve(`data:image/${mime};base64,${res.data}`)
      },
      fail: reject,
    })
  })
}
// #endif
