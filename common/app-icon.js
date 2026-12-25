/**
 * 应用图标切换
 *
 * Android 用自研 UTS 插件 uni_modules/kale-icon：
 *   插件自带 AndroidManifest.xml 声明 activity-alias、自带图标资源，
 *   打包时合并进主清单，因此云打包即可生效（不需要离线打包）。
 *
 * ⚠️ 不要在运行时禁用主 Activity（io.dcloud.PandoraEntry）：
 *   它是所有 alias 的 targetActivity，也是「默认图标」的入口。
 *   禁用后 alias 全部失去宿主 → 点击无反应、系统提示「应用已卸载」。
 *
 * iOS 需要 Info.plist 的 CFBundleAlternateIcons + 原生调用，
 * uni-app 无对应能力，当前不支持。
 */

// #ifdef APP-PLUS
import { switchIcon, getCurrentIcon, getSwitchList } from '@/uni_modules/kale-icon'
// #endif

// 图标定义：id 与插件里的 alias 名一致
export const APP_ICONS = [
	// 顺序即设置页展示顺序：RailKale（默认）→ NEXT → 铁路万花筒 → 铁铁
	{ id: 'IconRailKale', name: 'RailKale', desc: '默认图标', img: '/static/icon_rkicon.png' },
	{ id: 'IconDefault', name: 'NEXT', desc: '早期图标', img: '/static/icon_next.png' },
	{ id: 'IconRkKale', name: '铁路万花筒', desc: '旧版图标', img: '/static/icon_rk_kale.png' },
	{ id: 'IconTietie', name: '铁铁', desc: '使用一次问铁铁后解锁', img: '/static/icon_tietie.png', requireAskTietie: true }
]

/** 是否使用过问铁铁（解锁铁铁图标） */
export const ASK_TIETIE_USED_KEY = 'tietie_used_once'

/** 仅 Android 原生图标切换支持「铁铁」图标解锁 */
function iconUnlockSupported() {
	// #ifdef APP-PLUS
	try { return typeof plus !== 'undefined' && plus.os && plus.os.name === 'Android' } catch (e) { return false }
	// #endif
	// #ifndef APP-PLUS
	return false
	// #endif
}

export function hasUsedAskTietie() {
	if (!iconUnlockSupported()) return false
	try { return !!uni.getStorageSync(ASK_TIETIE_USED_KEY) } catch (e) { return false }
}

/** 标记已使用问铁铁；返回是否是第一次解锁（H5 / 非 Android 不记录、不提示） */
export function markAskTietieUsed() {
	if (!iconUnlockSupported()) return false
	const first = !hasUsedAskTietie()
	try { uni.setStorageSync(ASK_TIETIE_USED_KEY, 1) } catch (e) {}
	return first
}

/**
 * 该图标是否要求已安装 RailGo
 * @param {string} id 图标 id
 * @returns {boolean}
 */
export function iconNeedsRailgo(id) {
	const ic = APP_ICONS.find(x => x.id === id)
	return !!(ic && ic.requireRailgo)
}

/**
 * 是否已安装 RailGo
 * Android：按包名 com.azstudio.railgo 检测
 * iOS：系统禁止查询其它应用，无法检测
 * @returns {Promise<boolean>}
 */
export function hasRailgo() {
	// #ifdef APP-PLUS
	try {
		if (typeof plus === 'undefined') return Promise.resolve(false)
		if (plus.os && plus.os.name === 'iOS') return Promise.resolve(false)
		return Promise.resolve(!!plus.runtime.isApplicationExist({ pname: 'com.azstudio.railgo' }))
	} catch (e) {
		return Promise.resolve(false)
	}
	// #endif
	// #ifndef APP-PLUS
	return Promise.resolve(false)
	// #endif
}

const STORAGE_KEY = 'app_icon_id'
// 图标切换后通知各页面刷新
export const ICON_CHANGED_EVENT = 'app-icon-changed'

/** 默认图标 id */
export const DEFAULT_ICON_ID = 'IconRailKale'

/** 兼容 iOS：原生端可能回的是 Info.plist 的 CFBundleAlternateIcons 键（nil = 默认），这里统一成 id */
function normalizeIconId(id) {
	if (!id) return DEFAULT_ICON_ID
	if (id === 'AppIconDefault') return DEFAULT_ICON_ID
	return APP_ICONS.some(x => x.id === id) ? id : DEFAULT_ICON_ID
}

/** 当前已选图标 id */
export function getCurrentIconId() {
	try {
		const v = uni.getStorageSync(STORAGE_KEY)
		return APP_ICONS.some(x => x.id === v) ? v : DEFAULT_ICON_ID
	} catch (e) {
		return DEFAULT_ICON_ID
	}
}

/**
 * 是否支持切换图标
 * 仅 Android 支持（插件只实现了 app-android）
 * @returns {Promise<boolean>}
 */
export function isIconSwitchSupported() {
	// #ifdef APP-PLUS
	try {
		if (typeof plus === 'undefined') return Promise.resolve(false)
		if (plus.os.name !== 'Android') return Promise.resolve(false)
		// 插件可用性：能拿到列表即视为支持
		return getSwitchList()
			.then(() => true)
			.catch(() => false)
	} catch (e) {
		return Promise.resolve(false)
	}
	// #endif
	// #ifndef APP-PLUS
	return Promise.resolve(false)
	// #endif
}

/**
 * 切换图标
 * @param {string} id 图标 id（IconDefault / IconRkKale）
 * @returns {Promise<{ok:boolean, msg?:string}>}
 */
export function setAppIcon(id) {
	if (!APP_ICONS.some(x => x.id === id)) {
		return Promise.resolve({ ok: false, msg: '未知图标' })
	}

	// #ifdef APP-PLUS
	try {
		if (typeof plus === 'undefined' || plus.os.name !== 'Android') {
			return Promise.resolve({ ok: false, msg: '当前平台不支持切换图标' })
		}
		console.log('[图标] 调用 switchIcon:', id)
		return switchIcon(id)
			.then(() => {
				try { uni.setStorageSync(STORAGE_KEY, id) } catch (e) {}
				try { uni.$emit(ICON_CHANGED_EVENT, id) } catch (e) {}
				return { ok: true }
			})
			.catch((e) => {
				console.error('[图标] switchIcon 失败:', e)
				return { ok: false, msg: (e && e.message) || '切换失败' }
			})
	} catch (e) {
		console.error('[图标] switchIcon 同步异常:', e)
		return Promise.resolve({ ok: false, msg: (e && e.message) || '切换失败' })
	}
	// #endif
	// #ifndef APP-PLUS
	return Promise.resolve({ ok: false, msg: '当前版本不支持切换图标' })
	// #endif
}

/**
 * 读取系统当前实际启用的图标，校准本地记录
 * @returns {Promise<string>}
 */
export function syncCurrentIcon() {
	// #ifdef APP-PLUS
	try {
		if (typeof plus === 'undefined' || plus.os.name !== 'Android') {
			return Promise.resolve(getCurrentIconId())
		}
		return getCurrentIcon()
			.then((id) => {
				// 原生返回默认值时会被归一成 DEFAULT_ICON_ID，不能原样写上/返回
				const next = normalizeIconId(id)
				try { uni.setStorageSync(STORAGE_KEY, next) } catch (e) {}
				return next
			})
			.catch(() => getCurrentIconId())
	} catch (e) {
		return Promise.resolve(getCurrentIconId())
	}
	// #endif
	// #ifndef APP-PLUS
	return Promise.resolve(getCurrentIconId())
	// #endif
}
