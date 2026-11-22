/**
 * 车票生成（公共）
 *
 * 纪念车票页与行程车票页共用同一套离线渲染流程：
 *   解密底纹 → 加载字体 → 画布绘制 → 导出图片
 *
 * 之所以抽到公共模块：底纹解密、字体注册、H5/App 画布差异这些细节
 * 在两个页面里各写一遍很容易走样（历史上就因为两处实现不一致导致
 * 预览只显示左上角）。这里只暴露一个 renderTicketImage(params)。
 */

import {
	renderTicket, ticketCanvasSize, TICKET_SCALE,
	TICKET_LOGICAL_SIZE, FONT_UITTI, FONT_NUMBER, FONT_TRAINCODE
} from '@/common/ticket-render.js'
import { decryptAsset } from '@/common/asset-crypto.js'
import { getVectorBackgroundPack } from '@/common/ticket-bg-vector.js'

// 底纹缓存：解密一次后复用
let bgSrcCache = ''
let bgSrcPromise = null

/** 字体是否已注册 */
let fontsReady = false
let fontsPromise = null

/** H5 用的离屏画布 */
let h5Canvas = null

/**
 * 解密底纹，得到可直接用于 drawImage 的地址
 * @returns {Promise<string>}
 */
export function loadTicketBgSrc() {
	if (bgSrcCache) return Promise.resolve(bgSrcCache)
	if (bgSrcPromise) return bgSrcPromise

	bgSrcPromise = (async () => {
		const data = getVectorBackgroundPack()

		// #ifdef H5
		// H5 用 SVG 矢量底纹：按输出倍率放大，得到高清图
		const svg = await decryptAsset(data, {
			width: Math.round(760 * TICKET_SCALE)
		})
		const b64 = utf8ToBase64(svg)
		bgSrcCache = 'data:image/svg+xml;base64,' + b64
		return bgSrcCache
		// #endif

		// #ifndef H5
		// App：底纹是预渲染位图，走二进制解密
		const bytes = await decryptAsset(data, { binary: true })
		bgSrcCache = 'data:image/jpeg;base64,' + bytesToBase64(bytes)
		return bgSrcCache
		// #endif
	})().catch((e) => {
		bgSrcPromise = null
		throw e
	})

	return bgSrcPromise
}

/** UTF-8 字符串 → base64 */
function utf8ToBase64(str) {
	// #ifdef H5
	return btoa(unescape(encodeURIComponent(str)))
	// #endif
	// #ifndef H5
	const bytes = []
	const s = String(str)
	for (let i = 0; i < s.length; i++) {
		let c = s.charCodeAt(i)
		if (c < 0x80) bytes.push(c)
		else if (c < 0x800) {
			bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
		} else {
			bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
		}
	}
	return bytesToBase64(bytes)
	// #endif
}

/** 字节数组 → base64 */
function bytesToBase64(bytes) {
	const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
	let bin = ''
	const chunk = 0x8000
	for (let i = 0; i < arr.length; i += chunk) {
		bin += String.fromCharCode.apply(null, arr.subarray(i, i + chunk))
	}
	// #ifdef H5
	return btoa(bin)
	// #endif
	// #ifndef H5
	return plus.nativeObj ? btoa(bin) : btoa(bin)
	// #endif
}

/**
 * 注册票面字体
 *
 * canvas 不会自动触发字体加载，必须先显式注册并预热，
 * 否则票面会出现「部分字回退成系统字体」。
 */
export function ensureTicketFonts() {
	if (fontsReady) return Promise.resolve()
	if (fontsPromise) return fontsPromise

	fontsPromise = (async () => {
		const files = [
			{ family: FONT_UITTI, url: '/static/font/CRfont.ttf' },
			{ family: FONT_NUMBER, url: '/static/font/RailNumber.ttf' },
			{ family: FONT_TRAINCODE, url: '/static/font/traincode.ttf' }
		]

		// #ifdef H5
		if (typeof FontFace !== 'undefined' && document.fonts) {
			await Promise.all(files.map(async (f) => {
				try {
					const face = new FontFace(f.family, `url("${f.url}")`)
					await face.load()
					document.fonts.add(face)
				} catch (e) {}
			}))
			try { await document.fonts.ready } catch (e) {}
		}
		// #endif

		// #ifndef H5
		await Promise.all(files.map((f) => new Promise((resolve) => {
			const candidates = [
				f.url,
				f.url.replace(/^\//, ''),
				'_www' + f.url
			]
			let idx = 0
			const tryNext = () => {
				if (idx >= candidates.length) {
					resolve()
					return
				}
				const src = candidates[idx++]
				uni.loadFontFace({
					global: true,
					family: f.family,
					source: `url("${src}")`,
					success: () => resolve(),
					fail: () => tryNext()
				})
			}
			tryNext()
		})))
		// #endif

		fontsReady = true
	})().catch(() => {
		fontsPromise = null
	})

	return fontsPromise
}

/** H5：取一个离屏画布 */
function getH5Canvas() {
	// #ifdef H5
	if (!h5Canvas) h5Canvas = document.createElement('canvas')
	return h5Canvas
	// #endif
	// #ifndef H5
	return null
	// #endif
}

/**
 * 生成车票图片
 *
 * @param {object} params 票面数据（字段见 ticket-render.js 的 renderTicket）
 * @returns {Promise<string>} 图片 data URL / 临时路径
 */
export async function renderTicketImage(params) {
	await ensureTicketFonts()

	// #ifdef H5
	const [bgSrc, canvas] = await Promise.all([loadTicketBgSrc(), getH5Canvas()])
	const bg = await new Promise((resolve, reject) => {
		const img = new Image()
		img.onload = () => resolve(img)
		img.onerror = () => reject(new Error('底纹解码失败'))
		img.src = bgSrc
	})
	if (!canvas) throw new Error('画布未就绪')

	const size = ticketCanvasSize()
	canvas.width = size.width
	canvas.height = size.height
	const ctx = canvas.getContext('2d')
	renderTicket(ctx, bg, params, TICKET_SCALE)
	// JPEG：票面是照片级底纹，PNG 体积过大
	return canvas.toDataURL('image/jpeg', 0.85)
	// #endif

	// #ifndef H5
	// App：画布尺寸固定为逻辑尺寸（manifest 声明的 800×535），
	// 倍率必须传 1，截取范围也只能用逻辑尺寸，否则会截到画布外导致卡死。
	const src = await loadTicketBgSrc()
	const ctx = uni.createCanvasContext('ticketCanvas', {})
	try {
		ctx.font = '12px ' + FONT_UITTI
		ctx.font = '12px ' + FONT_NUMBER
		ctx.font = '12px ' + FONT_TRAINCODE
	} catch (e) {}
	renderTicket(ctx, src, params, 1)
	await new Promise((resolve) => {
		ctx.draw(true, resolve)
	})
	const logical = TICKET_LOGICAL_SIZE
	return await new Promise((resolve, reject) => {
		uni.canvasToTempFilePath({
			canvasId: 'ticketCanvas',
			fileType: 'jpg',
			quality: 0.9,
			width: logical.width,
			height: logical.height,
			destWidth: logical.width,
			destHeight: logical.height,
			success: (res) => resolve(res.tempFilePath),
			fail: (err) => reject(new Error(err.errMsg || '导出图片失败'))
		})
	})
	// #endif
}
