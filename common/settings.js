/**
 * 应用设置管理
 * 首页布局 / 主题色 / API 源 / 自定义卡片 的读写与持久化
 */

import { applyThemeVars } from '@/common/color.js'

export const SETTINGS_KEY = 'app_settings'

export const DEFAULT_SETTINGS = {
	homeLayout: 'card', // 'card' | 'grid' | 'custom'
	themeColor: '#3B7DD8',
	apiSource: 'next', // 'next'（新，推荐） | 'railgo'（RailGo API）
	customCards: [], // [{ id, title, color, bgImage, features: ['train-query', ...] }]
	keys: {}, // 接口密钥覆盖：{ amap: 'default' | '自定义值', ... }，'default' 表示官方默认
	uiFont: 'default' // 'default'（系统字体）| 'wenhei'（汉仪文黑85W）
}

/**
 * 可选界面字体
 *
 * 汉仪文黑85W 有 6.9MB，打进包体会让 APK 凭空胖一大截，
 * 而大部分用户根本不会切换它 —— 所以改为首次切换时按需下载，并缓存到本地。
 *
 * 切换时若切回 default，把自定义族名移除，恢复系统字体。
 */
export const UI_FONTS = {
	default: { label: '系统默认', labelKey: 'uiFont.default', family: null },
	wenhei: {
		label: '汉仪文黑85W',
		labelKey: 'uiFont.wenhei',
		family: 'RailKaleTheme',
		// 远程字体地址（不随包分发）
		remote: 'https://res.laide.net.cn/resources/RKUpdate/fonts/GeshinFont.ttf',
		// 补丁包/离线包场景下仍优先使用本地副本（存在就用）
		file: 'static/font/GeshinFont.ttf',
		// 预览图：预渲染「Aa 铁路万花筒」，不依赖字体加载
		// 设置页用 CSS background-image 引用，相对路径按文档基址解析，
		// 子路径部署（/h5/）下同样能取到
		preview: 'static/font/ui-font-wenhei.png'
	}
}

/**
 * 读取设置，合并默认值
 */
export function loadSettings() {
	let saved = {}
	try {
		const raw = uni.getStorageSync(SETTINGS_KEY)
		if (raw) saved = typeof raw === 'string' ? JSON.parse(raw) : raw
	} catch (e) {}
	// 兼容旧值：字体 key 由 'genshin' 更名为 'wenhei'
	if (saved && saved.uiFont === 'genshin') saved.uiFont = 'wenhei'
	return { ...DEFAULT_SETTINGS, ...saved }
}

/**
 * 保存设置（持久化）
 */
export function saveSettings(settings) {
	try {
		uni.setStorageSync(SETTINGS_KEY, JSON.stringify(settings))
	} catch (e) {}
}

/**
 * 应用主题色到全局 CSS 变量
 *
 * 仅 H5 生效（App 端没有 document）。App 端的主题由页面根节点
 * :style="themeStyle" 绑定，见 main.js 的全局 mixin。
 *
 * @param {string} color - 十六进制颜色
 */
export function applyTheme(color) {
	if (!color) return
	applyThemeVars(color)
}

/**
 * 解析字体实际地址
 *
 * 本地副本存在就用本地（某些离线包/历史版本仍带字体），
 * 否则回退到远程；都没有则返回空串表示不可用。
 *
 * @param {Object} opt UI_FONTS 的单项
 * @returns {Promise<string>}
 */
async function resolveFontUrl(opt) {
	if (!opt) return ''
	// 本地副本：只有补丁包/历史包才会带，正常发行版已移除随包字体。
	// 用一次 HEAD 探测即可，404 属预期，不当作错误。
	if (opt.file) {
		try {
			const local = new URL(opt.file, document.baseURI).href
			const head = await fetch(local, { method: 'HEAD', cache: 'no-store' })
			if (head && head.ok) return local
		} catch (e) {
			// 本地没有就走远程
		}
	}
	return opt.remote || ''
}

/**
 * 确保字体已注册并可用
 *
 * 跨域字体必须走 CORS：直接 <style> 引远程 url 或 no-cors 拉取
 * 都会被浏览器拒绝（实测报 network error）。
 * 因此这里用 fetch 取字节、再交给 FontFace 注册。
 *
 * 要求字体服务器返回 Access-Control-Allow-Origin；
 * 未配置时返回 false，由调用方提示「字体加载失败」，
 * 不会把设置写坏。
 *
 * @param {string} key UI_FONTS 的键（用于去重）
 * @param {string} family 字体族名
 * @param {string} url 字体地址
 * @returns {Promise<boolean>}
 */
function ensureFontFace(key, family, url, onProgress) {
	if (!url) return Promise.resolve(false)
	const done = document.fonts._railkaleLoaded || (document.fonts._railkaleLoaded = {})
	if (done[key]) return Promise.resolve(true)
	if (typeof FontFace === 'undefined') return Promise.resolve(false)

	const report = (loaded, total) => {
		if (typeof onProgress !== 'function') return
		try { onProgress(loaded, total) } catch (e) {}
	}

	return new Promise((resolve) => {
		let settled = false
		const finish = (ok) => {
			if (settled) return
			settled = true
			if (ok) done[key] = true
			resolve(ok)
		}
		// 字体 6.9MB，弱网下可能要几十秒
		const timer = setTimeout(() => finish(false), 180000)

		fetch(url, { mode: 'cors' })
			.then((res) => {
				if (!res.ok) throw new Error('HTTP ' + res.status)
				const total = Number(res.headers.get('Content-Length')) || 0
				// 没有流式读取能力时退回整体读取（无进度，但能完成）
				if (!res.body || typeof res.body.getReader !== 'function') {
					return res.arrayBuffer().then((buf) => {
						report(buf.byteLength, total || buf.byteLength)
						return buf
					})
				}
				// 流式读取：一边下一边报进度，避免用户对着静止转圈干等
				const reader = res.body.getReader()
				const chunks = []
				let loaded = 0
				const pump = () => reader.read().then(({ done: end, value }) => {
					if (end) {
						const all = new Uint8Array(loaded)
						let off = 0
						for (const c of chunks) { all.set(c, off); off += c.byteLength }
						return all.buffer
					}
					chunks.push(value)
					loaded += value.byteLength
					report(loaded, total)
					return pump()
				})
				return pump()
			})
			.then((buf) => {
				const face = new FontFace(family, buf)
				return face.load()
			})
			.then((face) => {
				document.fonts.add(face)
				clearTimeout(timer)
				finish(true)
			})
			.catch(() => {
				clearTimeout(timer)
				finish(false)
			})
	})
}

/**
 * 应用界面字体
 *
 * 仅 H5 生效：注册 @font-face 后写 document.documentElement 的 font-family，
 * 全局 UI 立即切换；传 'default' 则移除注册并恢复系统字体栈。
 *
 * App / 小程序没有 document，字体切换在 H5 端提供，其他端静默跳过。
 *
 * @param {string} key UI_FONTS 的键
 * @returns {Promise<boolean>} 是否成功应用
 */
export async function applyUiFont(key, options) {
	const onProgress = options && options.onProgress
	// #ifdef H5
	if (typeof document === 'undefined') return false
	const opt = UI_FONTS[key] || UI_FONTS.default
	// 全局字体由 App.vue 里的 --font 变量驱动（page { font-family: var(--font) }），
	// 覆写这个变量即可整体切换，且不会影响页面里单独指定字体的局部元素。
	const root = document.documentElement
	if (!opt.family) {
		root.style.removeProperty('--font')
		return true
	}
	if (typeof document === 'undefined') return false
	try {
		// 字体源：优先本地副本（存在时），否则用远程地址
		const url = await resolveFontUrl(opt)
		if (!url) return false
		const ok = await ensureFontFace(key, opt.family, url, onProgress)
		if (!ok) return false
		// 保留系统字体作为回退，避免字体缺字时出现方框
		root.style.setProperty(
			'--font',
			`"${opt.family}", -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", "Helvetica Neue", Arial, sans-serif`
		)
		return true
	} catch (e) {
		return false
	}
	// #endif

	// #ifndef H5
	// App / 小程序：用 uni.loadFontFace 注册远程字体，
	// 字体文件同样不随包分发，首次切换时下载。
	const appFont = UI_FONTS[key] || UI_FONTS.default
	if (!appFont || !appFont.family) return false
	const appSrc = appFont.remote || appFont.file
	if (!appSrc) return false
	return new Promise((resolve) => {
		try {
			uni.loadFontFace({
				global: true,
				family: appFont.family,
				source: `url("${appSrc}")`,
				scopes: ['webview', 'native'],
				timeout: 60000,
				success: () => resolve(true),
				fail: () => resolve(false)
			})
		} catch (e) {
			resolve(false)
		}
	})
	// #endif
}

/**
 * 读取当前 API 源设置
 * @returns {string} 'next' | 'railgo'
 */
export function getApiSource() {
	try {
		return loadSettings().apiSource || 'next'
	} catch (e) {
		return 'next'
	}
}

/**
 * 生成唯一 id
 */
export function genId(prefix) {
	return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)
}
