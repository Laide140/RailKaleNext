/**
 * 路局 logo 自动抠图
 *
 * 路局 logo 是 JPG（带浅蓝底），在车次详情卡片的主题色背景上会显得突兀。
 * 这里把「占面积最大的颜色」（即底色）当作背景抠掉，得到透明底的 PNG。
 *
 * 两端都做真正的像素处理，不跳过：
 *   H5  ：Image + 离屏 canvas → getImageData → 抠掉主色 → toDataURL PNG
 *   App ：uni.createCanvasContext + canvasGetImageData（读像素）→
 *         canvasPutImageData 写回 → canvasToTempFilePath 导出 PNG
 */

/** 主色判定：按 RGB 量化（步长 16）统计，返回面积最大的颜色 */
function findDominantColor(data) {
	const counts = new Map()
	for (let i = 0; i < data.length; i += 4) {
		const a = data[i + 3]
		if (a < 8) continue
		const r = data[i], g = data[i + 1], b = data[i + 2]
		const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
		counts.set(key, (counts.get(key) || 0) + 1)
	}
	let best = -1
	let bestCount = 0
	for (const [k, c] of counts) {
		if (c > bestCount) { bestCount = c; best = k }
	}
	if (best < 0) return null
	return {
		r: (((best >> 8) & 0xF) << 4) | 8,
		g: (((best >> 4) & 0xF) << 4) | 8,
		b: ((best & 0xF) << 4) | 8
	}
}

/** 把接近主色的像素 alpha 设为 0 */
function removeBackground(data, dom, tolerance) {
	const tol = tolerance == null ? 30 : tolerance
	for (let i = 0; i < data.length; i += 4) {
		const r = data[i], g = data[i + 1], b = data[i + 2]
		const dist = Math.abs(r - dom.r) + Math.abs(g - dom.g) + Math.abs(b - dom.b)
		if (dist <= tol) data[i + 3] = 0
	}
	return data
}

/**
 * 抠图（入口）
 * @param {string} src   图片地址（/static/bureaus/H.jpg）
 * @param {object} [ctx] App 端需要：{ canvasId, component }（uni.createCanvasContext 第二参数）
 * @returns {Promise<string>} 透明底图片地址，失败时回退原 src
 */
export function cutoutLogo(src, ctxArg) {
	// #ifdef H5
	// 线上 H5 部署在 /h5/ 子路径下：/static/... 直接请求会打到站点根目录 404，
	// 必须按 document.baseURI 解析成 /h5/static/... 再加载
	const resolved = (() => {
		try {
			const x = String(src || '')
			if (/^(data:|blob:|https?:)/.test(x)) return x
			return new URL(x.replace(/^\/+/, ''), document.baseURI).href
		} catch (e) { return src }
	})()
	return new Promise((resolve) => {
		const img = new Image()
		img.crossOrigin = 'anonymous'
		img.onload = () => {
			try {
				const cv = document.createElement('canvas')
				cv.width = img.naturalWidth || 640
				cv.height = img.naturalHeight || 640
				const ctx = cv.getContext('2d')
				ctx.drawImage(img, 0, 0)
				const id = ctx.getImageData(0, 0, cv.width, cv.height)
				const dom = findDominantColor(id.data)
				if (dom) removeBackground(id.data, dom)
				ctx.putImageData(id, 0, 0)
				resolve(cv.toDataURL('image/png'))
			} catch (e) {
				console.warn('[logo] H5 抠图失败', e)
				resolve(resolved)
			}
		}
		img.onerror = () => resolve(resolved)
		img.src = resolved
	})
	// #endif

	// #ifndef H5
	return appCutout(src, ctxArg)
	// #endif
}

// #ifndef H5
/**
 * App 端抠图：uni canvas 读像素 → 改 alpha → 写回 → 导出临时 PNG
 * @param {string} src
 * @param {{canvasId:string, component?:object}} ctxArg
 */
function appCutout(src, ctxArg) {
	return new Promise((resolve) => {
		const canvasId = (ctxArg && ctxArg.canvasId) || 'bureauLogoCanvas'
		const comp = (ctxArg && ctxArg.component) || undefined
		const SIZE = 96   // 抠图用的小尺寸，足够显示且像素处理快
		try {
			const ctx = uni.createCanvasContext(canvasId, comp)
			ctx.drawImage(src, 0, 0, SIZE, SIZE)
			ctx.draw(false, () => {
				uni.canvasGetImageData({
					canvasId,
					x: 0, y: 0, width: SIZE, height: SIZE,
					success: (res) => {
						try {
							const data = new Uint8ClampedArray(res.data)
							const dom = findDominantColor(data)
							if (dom) removeBackground(data, dom)
							uni.canvasPutImageData({
								canvasId,
								x: 0, y: 0, width: SIZE, height: SIZE,
								data,
								success: () => {
									uni.canvasToTempFilePath({
										canvasId,
										fileType: 'png',
										x: 0, y: 0, width: SIZE, height: SIZE,
										destWidth: SIZE, destHeight: SIZE,
										success: (r) => resolve(r.tempFilePath || src),
										fail: () => resolve(src)
									}, comp)
								},
								fail: () => resolve(src)
							})
						} catch (e) {
							console.warn('[logo] App 抠图处理失败', e)
							resolve(src)
						}
					},
					fail: (e) => {
						console.warn('[logo] canvasGetImageData 失败', e)
						resolve(src)
					}
				}, comp)
			})
		} catch (e) {
			console.warn('[logo] App 抠图异常', e)
			resolve(src)
		}
	})
}
// #endif
