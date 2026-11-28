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
	TICKET_LOGICAL_SIZE, FONT_UITTI, FONT_NUMBER, FONT_TRAINCODE, FONT_TICKETNO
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

/**
 * 把底纹 data URI 写成临时文件（App 端专用）
 *
 * uni.createCanvasContext 的 drawImage 需要本地文件路径，
 * 传 data URI 在部分基座上会画不出东西。
 *
 * @param {string} dataUri 形如 data:image/jpeg;base64,xxxx
 * @returns {Promise<string>} 本地临时文件路径
 */
function saveBgToTemp(dataUri) {
	// #ifndef H5
	return new Promise((resolve, reject) => {
		const uri = String(dataUri || '')
		const comma = uri.indexOf(',')
		if (comma < 0) {
			reject(new Error('底纹数据无效'))
			return
		}
		const isBase64 = uri.slice(0, comma).indexOf('base64') >= 0
		// 已缓存过就直接复用
		if (bgTempPath) {
			resolve(bgTempPath)
			return
		}
		const finish = (path) => {
			bgTempPath = path
			resolve(path)
		}
		const writeWith = (base64) => {
			// #ifdef APP-PLUS
			try {
				const filename = '_doc/ticket_bg_' + Date.now() + '.jpg'
				plus.io.resolveLocalFileSystemURL('_doc/', (entry) => {
					entry.getFile(filename, { create: true }, (fe) => {
						fe.createWriter((w) => {
							w.onwrite = () => finish(fe.toLocalURL())
							w.onerror = () => reject(new Error('底纹写入失败'))
							w.write(base64)
						}, () => reject(new Error('底纹写入失败')))
					}, () => reject(new Error('底纹写入失败')))
				}, () => reject(new Error('存储不可用')))
				return
			} catch (e) {}
			// #endif
			// 兜底：部分小程序环境支持这种写法
			try {
				const path = uni.env && uni.env.USER_DATA_PATH
				if (path) {
					const fp = path + '/ticket_bg_' + Date.now() + '.jpg'
					uni.getFileSystemManager().writeFile({
						filePath: fp,
						data: base64,
						encoding: 'base64',
						success: () => finish(fp),
						fail: () => reject(new Error('底纹写入失败'))
					})
					return
				}
			} catch (e) {}
			reject(new Error('当前环境不支持底纹写入'))
		}

		// 统一转成 base64 文本
		if (isBase64) {
			writeWith(uri.slice(comma + 1))
			return
		}
		// 非 base64 的 data URI：先解码成二进制再转 base64
		try {
			const raw = decodeURIComponent(uri.slice(comma + 1))
			const bytes = []
			for (let i = 0; i < raw.length; i++) bytes.push(raw.charCodeAt(i) & 0xff)
			writeWith(bytesToBase64(bytes))
		} catch (e) {
			reject(new Error('底纹数据无效'))
		}
	})
	// #endif
	// #ifdef H5
	return Promise.resolve(dataUri)
	// #endif
}

/** 底纹临时文件路径缓存 */
let bgTempPath = ''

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
		// 字体 URL 必须相对站点基址：
		// H5 可能部署在子路径下（本项目线上是 /h5/），
		// 写死 '/static/...' 会 404，字体注册静默失败后
		// 票面全部回退系统字体，数字还会被补偿系数放大而显得突兀。
		const files = [
			{ family: FONT_UITTI, url: 'static/font/CRfont.ttf' },
			{ family: FONT_NUMBER, url: 'static/font/RailNumber.ttf' },
			{ family: FONT_TRAINCODE, url: 'static/font/traincode.ttf' },
			{ family: FONT_TICKETNO, url: 'static/font/Arial.ttf' }
		]

		// #ifdef H5
		if (typeof FontFace !== 'undefined' && document.fonts) {
			await Promise.all(files.map(async (f) => {
				try {
					// 按站点基址解析，兼容根路径与子路径部署
					let url = f.url
					try {
						url = new URL(f.url, document.baseURI).href
					} catch (e) {}
					const face = new FontFace(f.family, `url("${url}")`)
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
	//
	// 注意：App 的 uni.createCanvasContext().drawImage 不能直接吃 data URI，
	// 必须先落成临时文件、再按文件路径绘制。部分基座对 data URI 会静默画空，
	// 表现为「底纹解码失败」或票面没有底纹。
	const dataUri = await loadTicketBgSrc()
	const src = await saveBgToTemp(dataUri)
	const actx = uni.createCanvasContext('ticketCanvas', {})
	try {
		actx.font = '12px ' + FONT_UITTI
		actx.font = '12px ' + FONT_NUMBER
		actx.font = '12px ' + FONT_TRAINCODE
		actx.font = '12px ' + FONT_TICKETNO
	} catch (e) {}
	renderTicket(actx, src, params, 1)
	await new Promise((resolve) => {
		actx.draw(true, resolve)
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
