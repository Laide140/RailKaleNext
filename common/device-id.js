/**
 * 设备唯一标识
 *
 * 用于 OAuth 加密盐值（salt = 密钥 + 设备标识），保证同一密钥在不同设备
 * 上产生的密文不同，且服务端无法仅凭密钥反推是哪台机器。
 *
 * 取值优先级：
 *   App    —— plus.device.uuid（Android=iMEI/序列号派生，iOS=identifierForVendor）
 *   H5     —— 首次生成随机 UUID 并持久化到 localStorage
 *
 * 注意：H5 的标识存在浏览器里，清缓存会变；App 的 plus.device.uuid 在
 * 恢复出厂设置或卸载重装后也可能变化，因此只用于加盐，不作为身份凭证。
 */

const STORAGE_KEY = 'rk_device_id'

/** 生成一个 UUID v4（优先用 crypto，退化到 Math.random） */
function genUuid() {
	try {
		const c = typeof crypto !== 'undefined' ? crypto : null
		if (c && c.randomUUID) return c.randomUUID()
		if (c && c.getRandomValues) {
			const b = new Uint8Array(16)
			c.getRandomValues(b)
			b[6] = (b[6] & 0x0f) | 0x40   // version 4
			b[8] = (b[8] & 0x3f) | 0x80   // variant
			const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
			return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
		}
	} catch (e) {}
	// 兜底：时间戳 + 随机串
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
		const r = (Math.random() * 16) | 0
		const v = c === 'x' ? r : (r & 0x3) | 0x8
		return v.toString(16)
	})
}

let cached = ''

/**
 * 取设备唯一标识
 * @returns {string}
 */
export function getDeviceId() {
	if (cached) return cached

	// #ifdef APP-PLUS
	try {
		const id = plus && plus.device && plus.device.uuid
		if (id) {
			cached = String(id)
			return cached
		}
	} catch (e) {}
	// #endif

	// H5 / 兜底：本地生成并持久化
	try {
		const stored = uni.getStorageSync(STORAGE_KEY)
		if (stored) {
			cached = String(stored)
			return cached
		}
	} catch (e) {}

	const fresh = genUuid()
	cached = fresh
	try { uni.setStorageSync(STORAGE_KEY, fresh) } catch (e) {}
	return fresh
}

/**
 * 设备标识的短摘要（用于日志，避免打印原值）
 * @returns {string}
 */
export function deviceIdHint() {
	const id = getDeviceId()
	return id.length > 8 ? id.slice(0, 4) + '…' + id.slice(-4) : id
}
