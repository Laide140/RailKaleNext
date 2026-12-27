/**
 * 应用内更新
 *
 * 数据源：GET /api/v3/update/getUpdateInfo/list（按版本号新→旧）
 *
 * 各端策略差异很大，这里统一封装：
 *   Android —— 下载 APK 后调系统包管理器安装；新版可装，旧版只能下载
 *   iOS     —— 应用商店分发，只能"跳转链接更新"，永远只能装最新版；
 *              因此旧版/当前版只作为卡片展示，不提供任何按钮
 *   H5      —— 不需要应用内更新（网页刷新即可），整个功能移除
 *
 * 「当前端」的安装包可用性以接口返回的 app[platform] 为准，
 * 值为 '--' 或空时视为该端未提供安装包。
 */

import { getUpdateList } from '@/service/api.js'

/** 接口中表示「未提供」的占位值 */
const NONE = '--'

/**
 * 当前运行平台的键（与接口 app 对象一致）
 * @returns {'android'|'ios'|'windows'|'macos'|''}
 */
export function currentPlatform() {
	// #ifdef APP-PLUS
	try {
		const os = (typeof plus !== 'undefined' && plus.os && plus.os.name) || ''
		if (os === 'Android') return 'android'
		if (os === 'iOS') return 'ios'
		return os.toLowerCase()
	} catch (e) {
		return ''
	}
	// #endif
	return ''
}

/** 当前平台是否支持应用内更新（仅 App） */
export function isUpdateSupported() {
	// #ifdef APP-PLUS
	return true
	// #endif
	// #ifndef APP-PLUS
	return false
	// #endif
}

/** 当前是否 iOS（iOS 只能跳转商店，不能下载旧版） */
export function isIOS() {
	return currentPlatform() === 'ios'
}

/**
 * 取某版本在某端的安装包地址
 * @returns {string} 空串表示该端未提供
 */
export function installUrl(info, platform) {
	if (!info || !info.app) return ''
	const p = platform || currentPlatform()
	const u = info.app[p]
	if (!u || u === NONE) return ''
	return String(u)
}

/**
 * 当前应用版本号（整数，与接口 ver 对应）
 * @returns {number}
 */
export function currentVersionCode() {
	// #ifdef APP-PLUS
	try {
		if (typeof plus !== 'undefined' && plus.runtime) {
			const c = parseInt(plus.runtime.versionCode, 10)
			if (!isNaN(c)) return c
		}
	} catch (e) {}
	// #endif
	// #ifdef H5
	return 0
	// #endif
	return 0
}

/** 当前应用版本名（用于展示，如 1.2.0） */
export function currentVersionName() {
	// #ifdef APP-PLUS
	try {
		if (typeof plus !== 'undefined' && plus.runtime) {
			return plus.runtime.version || ''
		}
	} catch (e) {}
	// #endif
	return ''
}

/**
 * 拉取更新列表并按版本号从新到旧排序（接口本身有序，这里做一次保险）
 * @returns {Promise<Array>}
 */
export async function loadUpdateList() {
	const list = await getUpdateList()
	return (list || [])
		.filter((x) => x && typeof x.ver === 'number')
		.sort((a, b) => b.ver - a.ver)
}

/**
 * 版本关系
 * @param {object} info 某版本信息
 * @param {number} cur 当前版本号
 * @returns {'new'|'now'|'old'}
 */
export function versionState(info, cur) {
	const v = info && typeof info.ver === 'number' ? info.ver : 0
	if (v > cur) return 'new'
	if (v === cur) return 'now'
	return 'old'
}

/**
 * 该版本允许的操作
 *
 * Android：新版可安装、当前版不可下载、旧版只下载不安装
 * iOS    ：只有最新版可跳转，其余仅展示
 *
 * @returns {'install'|'download'|'store'|'none'}
 */
export function versionAction(info, cur, platform) {
	const p = platform || currentPlatform()
	const st = versionState(info, cur)
	if (p === 'ios') {
		// iOS 由商店分发：只允许最新版跳转
		return st === 'new' && installUrl(info, p) ? 'store' : 'none'
	}
	if (st === 'now') return 'none'
	if (st === 'old') return installUrl(info, p) ? 'download' : 'none'
	// 新版
	return installUrl(info, p) ? 'install' : 'none'
}

/**
 * 检查是否有可更新的新版本
 *
 * 只要接口里存在比当前版本号更大、且本端能安装/跳转的版本即视为有新版本。
 * 返回该版本信息（含 verName，用于提示条展示），无更新返回 null。
 *
 * @returns {Promise<object|null>}
 */
export async function checkNewVersion() {
	if (!isUpdateSupported()) return null
	const list = await loadUpdateList()
	const cur = currentVersionCode()
	let best = null
	for (const it of list) {
		// 需要有本端可用的安装包/商店链接才算可更新
		if (it.ver > cur && installUrl(it)) {
			if (!best || it.ver > best.ver) best = it
		}
	}
	return best
}

/**
 * 检查是否有「强制更新」
 *
 * 版本列表新增 strongPush 字段：
 *   'no'        不强推
 *   '<平台>'    该平台需要强制更新（如 'android' / 'ios'）
 *
 * 命中条件（全部满足）：
 *   ① 非 H5 环境（浏览器里没法装包，强推没意义）
 *   ② 当前平台 === strongPush
 *   ③ 该版本 ver > 当前 versionCode
 *   ④ 该端有可用的安装包地址
 *
 * 命中多个时取版本号最高的一个。
 *
 * @returns {Promise<object|null>} 需要强推的版本信息，不需要则 null
 */
export async function checkForceUpdate() {
	// #ifdef H5
	return null
	// #endif
	// #ifndef H5
	if (!isUpdateSupported()) return null
	const platform = currentPlatform()
	if (!platform) return null

	let list = []
	try { list = await loadUpdateList() } catch (e) { return null }

	const cur = currentVersionCode()
	let best = null
	for (const it of list) {
		const sp = String((it && it.strongPush) || 'no').trim().toLowerCase()
		if (!sp || sp === 'no') continue
		// strongPush 可能是单平台名，也可能逗号分隔
		const targets = sp.split(/[,，\s]+/).filter(Boolean)
		if (targets.indexOf(platform) < 0) continue
		const ver = typeof it.ver === 'number' ? it.ver : 0
		if (ver <= cur) continue
		if (!installUrl(it)) continue
		if (!best || ver > best.ver) best = it
	}
	return best
	// #endif
}

// ────────────────────────── 下载与安装 ──────────────────────────

function isRunning() {
	return typeof plus !== 'undefined' && plus.downloader && plus.runtime
}

/**
 * 下载并安装 APK（仅 Android）
 *
 * @param {string} url
 * @param {object} [hooks]
 *   onProgress(percent)  0~100
 *   onState(text)        状态文字
 * @returns {Promise<void>}
 */
export function downloadAndInstall(url, hooks) {
	const h = hooks || {}
	return new Promise((resolve, reject) => {
		if (!isRunning()) {
			reject(new Error('当前环境不支持安装'))
			return
		}
		if (plus.os.name !== 'Android') {
			reject(new Error('当前平台不支持安装安装包'))
			return
		}
		const task = plus.downloader.createDownload(url, { filename: '_downloads/' }, (d, status) => {
			if (status === 200 && d.filename) {
				if (h.onState) h.onState('正在安装…')
				plus.runtime.install(
					d.filename,
					{ force: false },
					() => resolve(),
					(err) => reject(new Error((err && err.message) || '安装失败'))
				)
			} else {
				reject(new Error('下载失败（' + status + '）'))
			}
		})
		task.addEventListener('statechanged', (d) => {
			if (d.state === 3 && d.totalSize > 0 && h.onProgress) {
				h.onProgress(Math.min(100, Math.round((d.downloadedSize / d.totalSize) * 100)))
			}
		})
		task.start()
	})
}

/**
 * 仅下载不安装（旧版用）
 *
 * 下载到系统下载目录，完成后返回文件路径，由调用方提示用户手动安装。
 * 新版存在时系统会拒绝降级安装，因此旧版只能下载。
 *
 * @param {string} url
 * @param {object} [hooks] onProgress / onState
 * @returns {Promise<string>} 本地文件路径
 */
export function downloadOnly(url, hooks) {
	const h = hooks || {}
	return new Promise((resolve, reject) => {
		if (!isRunning()) {
			reject(new Error('当前环境不支持下载'))
			return
		}
		const task = plus.downloader.createDownload(url, { filename: '_downloads/' }, (d, status) => {
			if (status === 200 && d.filename) {
				if (h.onState) h.onState('已下载完成')
				resolve(d.filename)
			} else {
				reject(new Error('下载失败（' + status + '）'))
			}
		})
		task.addEventListener('statechanged', (d) => {
			if (d.state === 3 && d.totalSize > 0 && h.onProgress) {
				h.onProgress(Math.min(100, Math.round((d.downloadedSize / d.totalSize) * 100)))
			}
		})
		task.start()
	})
}

/**
 * 打开商店链接（iOS）
 * @param {string} url
 */
export function openStore(url) {
	if (!url) return
	try {
		plus.runtime.openURL(url)
	} catch (e) {
		// 退回系统浏览器
		try { uni.setClipboardData({ data: url, showToast: false }) } catch (e2) {}
	}
}
