/**
 * 铁路 / 轨道交通大数据
 *
 * 两组接口：
 *   铁路板块   GET  /api/v3/big-data/query
 *   轨交统计   GET  /api/v3/big-data/subway/statistic
 *   轨交上报   POST /api/v3/big-data/subway/upload
 *
 * 服务端统一用字符串 code 表示状态（"200" / "404" / "1002" …），
 * 这里统一转成数字并附带原始 msg，调用方只判断 code 即可。
 */

const BASE = 'https://next.laide.net.cn/api/v3'

/** 业务码（字符串→数字，服务端可能返回字符串或数字） */
export const CODE = {
	OK: 200,
	NOT_FOUND: 404,
	SERVER_ERROR: 500,
	UNAVAILABLE: 503,
	REGION_BLOCKED: 1001,
	SERVICE_CLOSED: 1002,
	HINT: 1003,        // 泛指「其他提示信息」
	NO_DATA: 1002
}

/**
 * 统一的响应规范化
 *
 * @param {Object} raw 服务端原始 JSON
 * @returns {{code:number, msg:string, data:Object|null, raw:Object}}
 */
function normalize(raw) {
	const o = raw && typeof raw === 'object' ? raw : {}
	// 上传接口成功时只返回 {"msg":"上传成功"}，没有 code 字段：
	// 此时不能当成失败，只要 msg 里没有否定词就按成功处理。
	const hasCode = o.code !== undefined && o.code !== null && o.code !== ''
	if (hasCode) {
		const code = Number(o.code)
		return {
			code: Number.isFinite(code) ? code : 500,
			msg: String(o.msg || o.message || ''),
			data: o,
			raw: o
		}
	}
	const msg = String(o.msg || o.message || '')
	const failed = /失败|错误|异常|error|fail|unavailable/i.test(msg)
	return {
		code: failed ? 500 : 200,
		msg,
		data: o,
		raw: o
	}
}

/** 基础请求（GET） */
function get(path, params) {
	const qs = []
	const p = params || {}
	Object.keys(p).forEach((k) => {
		const v = p[k]
		if (v === undefined || v === null || v === '') return
		qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(v))
	})
	const url = BASE + path + (qs.length ? '?' + qs.join('&') : '')
	return new Promise((resolve) => {
		uni.request({
			url,
			method: 'GET',
			timeout: 20000,
			success: (res) => {
				const d = res.data
				resolve(normalize(typeof d === 'string' ? safeParse(d) : d))
			},
			// 网络层失败也走统一的 code，避免页面里到处判断 errMsg
			fail: () => resolve({ code: 503, msg: '网络请求失败', data: null, raw: null })
		})
	})
}

/** 基础请求（POST JSON） */
function post(path, body) {
	return new Promise((resolve) => {
		uni.request({
			url: BASE + path,
			method: 'POST',
			data: body,
			header: { 'content-type': 'application/json' },
			timeout: 30000,
			success: (res) => {
				const d = res.data
				resolve(normalize(typeof d === 'string' ? safeParse(d) : d))
			},
			fail: () => resolve({ code: 503, msg: '网络请求失败', data: null, raw: null })
		})
	})
}

function safeParse(t) {
	try { return JSON.parse(t) } catch (e) { return null }
}

/**
 * 铁路大数据
 *
 * 服务端尚未上线时会返回 500 / 503 / 1001 / 1002 / 1003，
 * 调用方按 code 展示对应的提示文案。
 *
 * @param {Object} [params] 预留筛选参数
 * @returns {Promise<{code:number, msg:string, data:Object|null}>}
 */
export function getRailBigData(params) {
	return get('/big-data/query', params)
}

/**
 * 轨道交通统计
 *
 * @param {Object} p
 * @param {string} p.city  城市中文名，必填
 * @param {string} p.line  线路中文名，必填
 * @param {string} [p.start] 出发站中文名
 * @param {string} [p.end]   到达站中文名（传了 start 则 end 必填）
 * @returns {Promise<{code:number, msg:string, data:Object|null}>}
 *   code 200 时 data 形如：
 *   { city, line, start, end, yujiStart, yujiEnd, nowTime }
 */
export function getSubwayStatistic(p) {
	const o = p || {}
	return get('/big-data/subway/statistic', {
		city: o.city,
		line: o.line,
		start: o.start,
		end: o.end,
		// 时间参数：四位数字 HHmm（0930 表示 09:30）
		time: normalizeTimeParam(o.time)
	})
}

/**
 * 把时间规范成后端的 time 参数格式
 *
 * 接受 '09:30' / '0930' / '9:30'，统一输出 '0930'。
 * 无法识别时返回空串（不传该参数）。
 *
 * @param {string} v
 * @returns {string}
 */
export function normalizeTimeParam(v) {
	const s = String(v == null ? '' : v).trim()
	if (!s) return ''
	const m = /^(\d{1,2}):?(\d{2})$/.exec(s)
	if (!m) return ''
	const h = Number(m[1])
	const mi = Number(m[2])
	if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi <= 59)) return ''
	return String(h).padStart(2, '0') + String(mi).padStart(2, '0')
}

/**
 * 轨道交通行程上报
 *
 * @param {Object} record 形如
 *   { city:'广州', line:'1号线', start:'公园前', end:'西塱',
 *     startTime:'11:00', endTime:'11:15' }
 * @returns {Promise<{code:number, msg:string, data:Object|null}>}
 */
export function uploadSubwayRecord(record) {
	return post('/big-data/subway/upload', {
		type: 'record',
		data: record || {}
	})
}

/**
 * 上报整份 TrafArch 档案（type=TA）
 *
 * 服务端要求的是一份「由 TrafArch Record 精简而来的 subway 行程 JSON」，
 * 因此这里只保留行程必需字段，并合并进出站记录。
 *
 * @param {Array<Object>} records 精简后的行程数组
 * @returns {Promise<{code:number, msg:string, data:Object|null}>}
 */
export function uploadSubwayRecords(records) {
	const list = Array.isArray(records) ? records : []
	return post('/big-data/subway/upload', {
		type: 'TA',
		data: list
	})
}

