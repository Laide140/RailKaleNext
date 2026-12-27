/**
 * 权威时间 + 2026 年度报告时间窗口
 *
 * 顺序：调试覆盖 → time.is（优先）→ timeapi.io → 服务器 Date 头 → 本机时间。
 * 说明：H5 直接 fetch time.is 会被浏览器 CORS 拦住（time.is 不返回 ACAO），
 *       因此跨域不可读时自动降级；App 端 uni.request 不受 CORS 限制，
 *       time.is 通常可以直接成功。
 */

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const DEBUG_STORAGE_KEY = 'railkale_debug_now'
const CACHE_TTL = 45 * 1000
let cache = { ms: 0, source: '', at: 0 }

const IS_APP = (function () {
	try { return typeof plus !== 'undefined' && !!plus.runtime } catch (e) { return false }
})()

function rawGet(url, headers, timeout) {
	const ms = timeout || 2600
	return new Promise((resolve, reject) => {
		// #ifdef H5
		if (typeof fetch === 'function') {
			let ctrl = null
			try { ctrl = new AbortController() } catch (e) {}
			const timer = setTimeout(() => {
				try { if (ctrl) ctrl.abort() } catch (e) {}
				reject(new Error('timeout'))
			}, ms)
			fetch(url, { method: 'GET', headers: headers || {}, cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
				.then(r => { clearTimeout(timer); if (!r.ok) throw new Error('http ' + r.status); return r.text() })
				.then(resolve)
				.catch(e => { clearTimeout(timer); reject(e) })
			return
		}
		// #endif
		uni.request({
			url, method: 'GET', header: headers || {}, dataType: 'text', responseType: 'text', timeout: ms,
			success: (r) => {
				if (r.statusCode >= 200 && r.statusCode < 300) {
					const d = r.data
					resolve(typeof d === 'string' ? d : JSON.stringify(d || ''))
				} else reject(new Error('http ' + r.statusCode))
			},
			fail: (e) => reject(new Error((e && e.errMsg) || 'request failed'))
		})
	})
}

/** time.is 页面里 `_tD(serverTimestampMs)` 就是服务器时间 */
export function parseTimeIsHtml(html) {
	const s = String(html || '')
	const m = s.match(/_tD\((\d{13})\)/) || s.match(/"serverTime"\s*:\s*(\d{13})/) || s.match(/\b(1[7-9]\d{11})\b/)
	if (!m) return 0
	const ms = Number(m[1])
	return (ms > 1700000000000 && ms < 2100000000000) ? ms : 0
}

function parseTimeInput(v) {
	if (v === undefined || v === null || v === '') return 0
	if (typeof v === 'number' || /^\d{10,13}$/.test(String(v))) {
		const n = Number(v)
		return String(v).length <= 10 ? n * 1000 : n
	}
	const s = String(v).trim()
	// 没有时区时按北京时间理解
	const withTz = /[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : s.replace(' ', 'T') + '+08:00'
	const t = Date.parse(withTz)
	return isFinite(t) ? t : 0
}

/** 调试用：URL 参数 debugTime / annualDebugNow，或 localStorage railkale_debug_now */
export function getDebugTimeOverride() {
	try {
		let qs = ''
		// #ifdef H5
		qs = (window.location.search || '') + '&' + (window.location.hash || '').replace(/^#/, '')
		// #endif
		const m = qs.match(/(?:[?&])(?:debugTime|annualDebugNow|debugNow)=([^&]+)/)
		if (m) {
			const t = parseTimeInput(decodeURIComponent(m[1]))
			if (t) return t
		}
	} catch (e) {}
	try {
		const v = uni.getStorageSync(DEBUG_STORAGE_KEY)
		if (v) {
			const t = parseTimeInput(v)
			if (t) return t
		}
	} catch (e) {}
	return 0
}

async function tryTimeIs() {
	const html = await rawGet('https://time.is/Beijing?_=' + Date.now(), {
		Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
		'Accept-Language': 'zh-CN,zh;q=0.9',
		// App 端 uni.request 可以设置 UA；H5 浏览器会忽略这个头
		'User-Agent': UA
	}, 3000)
	const ms = parseTimeIsHtml(html)
	if (!ms) throw new Error('time.is parse failed')
	return ms
}

async function tryTimeApi() {
	const txt = await rawGet('https://timeapi.io/api/Time/current/zone?timeZone=Asia%2FShanghai', { Accept: 'application/json' }, 2600)
	const j = JSON.parse(txt)
	if (!j || !j.year) throw new Error('timeapi parse failed')
	// timeapi.io 返回的是 Asia/Shanghai 的本地年月日时分秒
	const ms = Date.UTC(j.year, j.month - 1, j.day, j.hour, j.minute, j.seconds || 0, j.milliSeconds || 0) - 8 * 3600 * 1000
	if (!isFinite(ms)) throw new Error('timeapi invalid')
	return ms
}

function parseHeaderDate(r) {
	try {
		const h = (r && r.header) || {}
		const d = h.Date || h.date || h['date']
		const ms = d ? Date.parse(d) : 0
		return isFinite(ms) ? ms : 0
	} catch (e) { return 0 }
}

async function tryServerDate() {
	if (IS_APP) {
		return await new Promise((resolve, reject) => {
			uni.request({
				url: 'https://next.laide.net.cn/h5/?_t=' + Date.now(),
				method: 'GET', dataType: 'text', responseType: 'text', timeout: 2200,
				success: (r) => {
					const ms = parseHeaderDate(r)
					if (ms) resolve(ms); else reject(new Error('no date header'))
				},
				fail: reject
			})
		})
	}
	// #ifdef H5
	const r = await fetch((location.origin || '') + '/h5/?_t=' + Date.now(), { method: 'GET', cache: 'no-store' })
	const d = r.headers.get('date')
	const ms = d ? Date.parse(d) : 0
	if (!ms) throw new Error('no date header')
	return ms
	// #endif
	return 0
}

/**
 * 取当前权威时间。
 * @param {{force?: boolean, timeout?: number}} [opts]
 * @returns {Promise<{ms:number, source:string, offset:number}>}
 */
export async function getAuthoritativeNow(opts) {
	const o = opts || {}
	const dbg = getDebugTimeOverride()
	if (dbg) return { ms: dbg, source: 'debug', offset: dbg - Date.now() }

	if (!o.force && cache.ms && Date.now() - cache.at < CACHE_TTL) {
		return { ms: cache.ms + (Date.now() - cache.at), source: cache.source, offset: cache.ms - cache.at }
	}

	const probes = [
		{ name: 'time.is', fn: tryTimeIs },
		{ name: 'timeapi.io', fn: tryTimeApi },
		{ name: 'server-date', fn: tryServerDate }
	]
	for (const p of probes) {
		try {
			const ms = await p.fn()
			if (ms && ms > 1700000000000 && ms < 2100000000000) {
				const nowLocal = Date.now()
				cache = { ms, source: p.name, at: nowLocal }
				return { ms, source: p.name, offset: ms - nowLocal }
			}
		} catch (e) {}
	}
	const ms = Date.now()
	return { ms, source: 'device', offset: 0 }
}

/** 2026 年度报告时间窗口（北京时间） */
export const ANNUAL_WINDOWS = {
	// 2026-12-31 23:30:00 ~ 23:59:59.999 (+08:00)
	entryStart: Date.UTC(2026, 11, 31, 15, 30, 0),
	entryEnd: Date.UTC(2026, 11, 31, 15, 59, 59, 999),
	// 2027-01-01 00:00:00 ~ 05:00:00 (+08:00)
	splashStart: Date.UTC(2026, 11, 31, 16, 0, 0),
	splashEnd: Date.UTC(2026, 11, 31, 21, 0, 0)
}

export function getAnnualTimeState(ms) {
	const t = Number(ms) || 0
	return {
		entry: t >= ANNUAL_WINDOWS.entryStart && t <= ANNUAL_WINDOWS.entryEnd,
		splash: t >= ANNUAL_WINDOWS.splashStart && t < ANNUAL_WINDOWS.splashEnd
	}
}
