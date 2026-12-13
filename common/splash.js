/**
 * 版本开屏页
 *
 * 规则：每个版本**第一次**打开时先展示开屏页（版本海报 + 更新内容），
 * 之后同版本的启动直接进主页。
 *
 * 实现：本地记录「已浏览过开屏页的版本号」，与 package.json 的 version 比较。
 * 直接用 version 而不是自增计数，好处是发新版时无需改代码——
 * 版本号一变，判定自然成立。
 */

/** 存储键：已浏览开屏页的版本号 */
const SEEN_KEY = 'splash_seen_version'

/** 开屏页路由 */
export const SPLASH_ROUTE = '/pages/splash/splash'

/** 读取已浏览过的版本号（未浏览过返回空串） */
export function getSeenVersion() {
	try {
		return String(uni.getStorageSync(SEEN_KEY) || '')
	} catch (e) {
		return ''
	}
}

/**
 * 本版本是否需要展示开屏页
 * @param {string} version 当前版本号
 * @returns {boolean}
 */
export function shouldShowSplash(version) {
	if (!version) return false
	return getSeenVersion() !== String(version)
}

/**
 * 记录某版本的开屏页已浏览
 * @param {string} version 当前版本号
 */
export function markVersionSeen(version) {
	try {
		uni.setStorageSync(SEEN_KEY, String(version || ''))
	} catch (e) {}
}

/**
 * 启动时按需进入开屏页
 *
 * 在首页 onLoad / onShow 里调用：若当前是首次打开本版本，
 * 用 reLaunch 跳到开屏页（reLaunch 会清空页面栈，避免用户返回时
 * 又能退回到首页造成循环）。
 *
 * @param {string} version 当前版本号
 * @returns {boolean} 是否已跳转
 */
export function redirectToSplashIfNeeded(version) {
	if (!shouldShowSplash(version)) return false
	uni.reLaunch({ url: SPLASH_ROUTE })
	return true
}
