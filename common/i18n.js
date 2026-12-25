/**
 * 国际化（i18n）
 *
 * 不引入 vue-i18n 依赖：uni-app 打包环境下多一个 npm 依赖就多一份体积和
 * 版本不确定性，而本项目只需要「查表替换」这一件事。
 *
 * 用法：
 *   import { t, setLocale, getLocale } from '@/common/i18n.js'
 *   t('common.ok')             → 确定
 *   t('home.hello', { name })  → 你好，{name}（占位替换）
 *
 * 语言跟随系统，可在设置里手动覆盖。系统语言不是中文时用英文。
 */

import { LANG } from '@/common/i18n-messages.js'

const STORAGE_KEY = 'app_locale'
const SUPPORTED = ['zh', 'en']

/**
 * 页面路径 → 导航栏标题的 i18n key
 *
 * pages.json 里的 navigationBarTitleText 是静态中文，
 * 语言切换后由 updateNavigationTitles() 按这张表覆盖。
 */
const NAV_TITLES = {
	'/pages/home/home': 'app.name',
	'/pages/settings/settings': 'settings.title',
	'/pages/operation-share/operation-share': 'travel.title',
	'/pages/scan-ticket/scan-ticket': 'scan.title',
	'/pages/travel-detail/travel-detail': 'travelDetail.title',
	'/pages/travel-ticket/travel-ticket': 'travelTicket.title',
	'/pages/raillog/raillog': 'raillog.title',
	'/pages/update/update': 'update.title',
	'/pages/mine/mine': 'tabbar.mine',
	'/pages/station-query/station-query': 'station.title',
	'/pages/train-query/train-query': 'train.queryTitle',
	'/pages/timetable/timetable': 'page.timetable',
	'/pages/train-detail/train-detail': 'page.trainDetail',
	'/pages/train-locate/train-locate': 'page.trainLocate',
	'/pages/train-radar/train-radar': 'page.trainRadar',
	'/pages/station-screen/station-screen': 'page.stationScreen',
	'/pages/ticket-gate/ticket-gate': 'page.ticketGate',
	'/pages/souvenir-ticket/souvenir-ticket': 'feature.souvenirTicket',
	'/pages/station-code/station-code': 'page.stationCode',
	'/pages/sale-time/sale-time': 'page.saleTime',
	'/pages/station-area/station-area': 'page.stationArea',
	'/pages/line-map/line-map': 'page.lineMap',
	'/pages/rail-network-map/rail-network-map': 'feature.railNetworkMap',
	'/pages/traffic-query/traffic-query': 'page.trafficQuery',
	'/pages/emu-query/emu-query': 'page.emuQuery',
	'/pages/route-planner/route-planner': 'page.routePlanner',
	'/pages/train-broadcast/train-broadcast': 'feature.trainBroadcast',
	'/pages/speed-test/speed-test': 'page.speedTest',
	'/pages/section-detail/section-detail': 'common.features',
	'/pages/custom-editor/custom-editor': 'page.customEditor',
	'/pages/big-data/big-data': 'feature.bigData',
	'/pages/ask-tietie/ask-tietie': 'feature.askTietie',
	'/pages/tietie-oauth-callback/tietie-oauth-callback': 'feature.askTietie'
}

/** 当前语言：'zh' | 'en' */
let current = 'zh'

/**
 * 读取系统语言
 * @returns {'zh'|'en'}
 */
export function systemLocale() {
	// #ifdef APP-PLUS
	try {
		const sys = (plus.os && plus.os.language) || ''
		// plus.os.language 形如 'zh-Hans' / 'en' / 'en-US'
		return /^zh/i.test(sys) ? 'zh' : 'en'
	} catch (e) {}
	// #endif

	// #ifdef H5
	try {
		const nav = (typeof navigator !== 'undefined' && (navigator.language || navigator.userLanguage)) || ''
		return /^zh/i.test(nav) ? 'zh' : 'en'
	} catch (e) {}
	// #endif

	return 'zh'
}

/** 初始化：优先用用户手动设置，其次跟随系统 */
export function initLocale() {
	let saved = ''
	try {
		saved = uni.getStorageSync(STORAGE_KEY) || ''
	} catch (e) {}
	current = SUPPORTED.indexOf(saved) >= 0 ? saved : systemLocale()
	return current
}

/** 当前语言 */
export function getLocale() {
	return current
}

/**
 * 切换语言并持久化
 * @param {'zh'|'en'|''} lang 传空表示恢复「跟随系统」
 */
export function setLocale(lang) {
	if (SUPPORTED.indexOf(lang) >= 0) {
		current = lang
		try { uni.setStorageSync(STORAGE_KEY, lang) } catch (e) {}
	} else {
		current = systemLocale()
		try { uni.removeStorageSync(STORAGE_KEY) } catch (e) {}
	}
	try { uni.$emit('locale-changed', current) } catch (e) {}
	// 导航栏标题写在 pages.json 里，切换语言后需要逐页更新
	updateNavigationTitles()
	return current
}

/**
 * 按当前语言刷新导航栏标题
 *
 * pages.json 里的标题是静态中文，语言切换后统一覆盖。
 * 页面对应关系见 NAV_TITLES。
 */
export function updateNavigationTitles() {
	const map = NAV_TITLES
	try {
		const pages = getCurrentPages ? getCurrentPages() : []
		const cur = pages[pages.length - 1]
		if (!cur) return
		const route = '/' + String(cur.route || '')
		const key = map[route]
		if (!key) return
		uni.setNavigationBarTitle({ title: t(key) })
	} catch (e) {}
}

/**
 * 按当前语言刷新原生 tabBar 的文字
 *
 * pages.json 里 tabBar.list[].text 是静态中文，uni 没有「批量改 tab 文字」
 * 的接口，只能逐项调 uni.setTabBarItem 覆盖。图标路径保持不变。
 */
export function updateTabBarText() {
	// #ifdef H5 || APP-PLUS
	try {
		// 2.0：首页 / 设置 / 关于
		// 顺序与 pages.json 的 tabBar.list 保持一致（首页 / 关于 / 设置）
		const items = [
			{ index: 0, key: 'tabbar.home', icon: 'static/home.png', active: 'static/home-active.png' },
			{ index: 1, key: 'tabbar.about', icon: 'static/logo.png', active: 'static/logo-active.png' },
			{ index: 2, key: 'tabbar.settings', icon: 'static/gear.png', active: 'static/gear-active.png' }
		]
		for (const it of items) {
			uni.setTabBarItem({
				index: it.index,
				text: t(it.key),
				iconPath: it.icon,
				selectedIconPath: it.active,
				fail: () => {}
			})
		}
	} catch (e) {}
	// #endif
}

/**
 * 页面级混入：每次 onShow 都按当前语言刷新导航栏标题
 *
 * 页面标题写在 pages.json 里是静态中文，仅靠 App 级监听不够
 * （切换语言后进入的新页面仍是原文），因此在页面显示时再校正一次。
 */
export const navTitleMixin = {
	onShow() {
		updateNavigationTitles()
		updateTabBarText()
	}
}

/** 是否手动指定了语言（用于设置页显示「跟随系统」状态） */
export function hasManualLocale() {
	try {
		return SUPPORTED.indexOf(uni.getStorageSync(STORAGE_KEY)) >= 0
	} catch (e) {
		return false
	}
}

/**
 * 取文案
 *
 * @param {string} key 形如 'common.ok'
 * @param {object} [params] 占位替换参数，如 { name: '张三' }
 * @returns {string}
 */
export function t(key, params) {
	const table = LANG[current] || LANG.zh || {}
	const fallback = LANG.zh || {}
	let text = table[key]
	// 没有英文时回退中文，避免界面上直接露出 key
	if (text == null) text = fallback[key]
	if (text == null) return String(key)

	if (params && typeof params === 'object') {
		text = String(text).replace(/\{(\w+)\}/g, (m, k) => {
			return params[k] != null ? String(params[k]) : m
		})
	}
	return String(text)
}

/** 便捷别名 */
export const $t = t
