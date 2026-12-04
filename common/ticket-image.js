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
import { getBackgroundPack } from '@/common/ticket-bg-pack.js'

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
		// #ifdef H5
		// H5 用矢量包：按输出倍率放大，得到高清 SVG
		const svg = await decryptAsset(getVectorBackgroundPack(), {
			width: Math.round(760 * TICKET_SCALE)
		})
		bgSrcCache = 'data:image/svg+xml;base64,' + utf8ToBase64(svg)
		return bgSrcCache
		// #endif

		// #ifndef H5
		// App / 小程序必须用位图包：原生 canvas 的 drawImage 不支持 SVG。
		// 之前这里误用了矢量包，解出来是 "<?xml ... <svg"，却标成 image/jpeg，
		// drawImage 静默失败 —— 表现就是导出一张空白票。
		const bytes = await decryptAsset(getBackgroundPack(), { binary: true })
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
 * 取当前页面实例
 *
 * createCanvasContext 需要组件实例来定位 canvas 节点，
 * 调用方没传时用页面栈里最上面那个兜底。
 */
function currentPageVm() {
	try {
		const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
		const page = pages[pages.length - 1]
		if (!page) return null
		// createCanvasContext 要的是 Vue 组件实例（page.$vm），
		// 直接传页面对象在 App 端定位不到 canvas 节点。
		return page.$vm || page
	} catch (e) {
		return null
	}
}

/** 底纹临时文件路径缓存 */

/**
 * UTF-8 字符串 → base64
 *
 * 同样避开 btoa：H5 与 App 走同一份纯 JS 实现，行为完全一致。
 */
function utf8ToBase64(str) {
	const s = String(str)
	const bytes = []
	for (let i = 0; i < s.length; i++) {
		let c = s.charCodeAt(i)
		if (c < 0x80) {
			bytes.push(c)
		} else if (c < 0x800) {
			bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
		} else if (c >= 0xd800 && c <= 0xdbff) {
			// 代理对：合成完整码点后按 4 字节编码
			const hi = c
			const lo = s.charCodeAt(++i)
			const cp = 0x10000 + ((hi - 0xd800) << 10) + (lo - 0xdc00)
			bytes.push(
				0xf0 | (cp >> 18),
				0x80 | ((cp >> 12) & 0x3f),
				0x80 | ((cp >> 6) & 0x3f),
				0x80 | (cp & 0x3f)
			)
		} else {
			bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
		}
	}
	return bytesToBase64(bytes)
}

/** base64 字母表 */
const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

/**
 * 字节数组 → base64（纯 JS，零依赖）
 *
 * 不能用 btoa：App（Android/iOS 的 JSCore）没有该全局函数，
 * 调用会抛 ReferenceError，导致底纹写入与出票整体失败。
 *
 * @param {Uint8Array|Array} bytes
 * @returns {string}
 */
function bytesToBase64(bytes) {
	const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
	const len = arr.length
	let out = ''
	for (let i = 0; i < len; i += 3) {
		const b0 = arr[i]
		const b1 = i + 1 < len ? arr[i + 1] : 0
		const b2 = i + 2 < len ? arr[i + 2] : 0
		out += B64_CHARS[b0 >> 2]
		out += B64_CHARS[((b0 & 0x03) << 4) | (b1 >> 4)]
		out += i + 1 < len ? B64_CHARS[((b1 & 0x0f) << 2) | (b2 >> 6)] : '='
		out += i + 2 < len ? B64_CHARS[b2 & 0x3f] : '='
	}
	return out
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
		// App：uni.loadFontFace 没有超时参数，回调在个别基座上可能永远不触发，
		// 那样这里的 Promise 永久挂起，renderTicketImage 就卡在第一步不动，
		// 界面表现是「点了生成一直转圈」。每个字体单独限时，超时就跳过，
		// 宁可票面字体回退，也不能让整个出票流程卡死。
		await Promise.all(files.map((f) => new Promise((resolve) => {
			let settled = false
			const done = () => {
				if (settled) return
				settled = true
				clearTimeout(timer)
				resolve()
			}
			// 大字体（CRfont 8MB）弱网下需要时间，给 12 秒
			const timer = setTimeout(done, 12000)
			// App 端 loadFontFace 对路径很挑：先用相对路径与 /static/...，
			// 再退到 _www 前缀，最后用 plus 转换出的真实 file:// 路径。
			// 少这一项时安卓真机上可能四个路径全部失败（纪念车票页
			// 一直是这么写的，所以那边能加载、这边不能）。
			const rel = String(f.url).replace(/^\//, '')
			const abs = '/' + rel
			const candidates = [abs, rel, '_www' + abs]
			try {
				const real = plus.io.convertLocalFileSystemURL('_www' + abs)
				if (real) candidates.push(real)
			} catch (e) {}
			let idx = 0
			const tryNext = () => {
				if (settled) return
				if (idx >= candidates.length) {
					done()
					return
				}
				const src = candidates[idx++]
				try {
					uni.loadFontFace({
						global: true,
						family: f.family,
						source: `url("${src}")`,
						success: () => done(),
						fail: () => tryNext()
					})
				} catch (e) {
					tryNext()
				}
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
 * @param {object} [vm] 当前页面/组件实例（App 端必须传）
 *   uni.createCanvasContext(id, vm) 的第二个参数是「组件实例」，
 *   传空对象或无 canvas 的页面时，内部取不到节点会抛
 *   Cannot read property 'id' of undefined（栈里显示 createCanvasContext）。
 * @returns {Promise<string>} 图片 data URL / 临时路径
 */
export async function renderTicketImage(params, vm) {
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
	// App 端 canvas 的 drawImage 直接支持 data URL，不必写临时文件。
	// 纪念车票页一直这么用且能正常出票；而「写文件再按路径绘制」
	// 那条路依赖文件系统，在本项目基座上会静默出问题（白票）。
	const src = await loadTicketBgSrc()
	const useVm = vm || currentPageVm()
	const actx = uni.createCanvasContext('ticketCanvas', useVm)

	// 预热字体：canvas 只在真正用到字形时才去取，先给每套字体各设一次，
	// 确保后续 fillText 拿到自定义字体而不是系统回退。
	try {
		actx.font = '12px ' + FONT_UITTI
		actx.font = '12px ' + FONT_NUMBER
		actx.font = '12px ' + FONT_TRAINCODE
		actx.font = '12px ' + FONT_TICKETNO
	} catch (e) {}

	renderTicket(actx, src, params, 1)

	// draw 的回调在个别基座上不会触发，留一个兜底，避免整个出票流程卡死
	await new Promise((resolve) => {
		let done = false
		const finish = () => {
			if (done) return
			done = true
			clearTimeout(timer)
			resolve()
		}
		const timer = setTimeout(finish, 8000)
		try {
			actx.draw(true, finish)
		} catch (e) {
			finish()
		}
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
