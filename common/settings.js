/**
 * 应用设置管理
 * 首页布局 / 主题色 / API 源 / 自定义卡片 的读写与持久化
 */

import { applyThemeVars } from '@/common/color.js'

export const SETTINGS_KEY = 'app_settings'

export const DEFAULT_SETTINGS = {
	homeLayout: 'card', // 'card' | 'grid' | 'custom'
	themeColor: '#3B7DD8',
	apiSource: 'next', // 'next'（新，推荐） | 'railgo'（RailGo 友商）
	customCards: [], // [{ id, title, color, bgImage, features: ['train-query', ...] }]
	keys: {}, // 接口密钥覆盖：{ amap: 'default' | '自定义值', ... }，'default' 表示官方默认
	uiFont: 'default' // 'default'（系统字体）| 'genshin'（原神字体）
}

/**
 * 可选界面字体
 *
 * 只用一组固定的「族名 + 文件路径」，字体文件随包分发。
 * 切换时若切回 default，把自定义族名移除，恢复系统字体。
 */
export const UI_FONTS = {
	default: { label: '系统默认', labelKey: 'uiFont.default', family: null },
	genshin: {
		label: '原神字体',
		labelKey: 'uiFont.genshin',
		family: 'RailKaleTheme',
		// 用相对路径：H5 可能部署在子路径（线上为 /h5/），
		// 以 '/' 开头会 404 导致字体永远加载不出来
		file: 'static/font/GeshinFont.ttf',
		// 预览图：预渲染「Aa 铁路万花筒」，不依赖字体加载
		preview: 'static/font/ui-font-genshin.png'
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
	if (typeof FontFace === 'undefined' || !document.fonts) return false
	try {
		const name = `RailKaleFont_${key}`
		if (!((document.fonts._railkaleLoaded || {})[name])) {
			const res = await fetch(opt.file)
			if (!res.ok) return false
			const buf = await res.arrayBuffer()
			const face = new FontFace(opt.family, buf)
			await face.load()
			document.fonts.add(face)
			document.fonts._railkaleLoaded = document.fonts._railkaleLoaded || {}
			document.fonts._railkaleLoaded[name] = true
		}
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
	return false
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
