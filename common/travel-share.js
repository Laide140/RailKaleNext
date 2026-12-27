/**
 * 行程分享：字段白名单、分享载荷编解码、分享文案
 *
 * 安全边界：
 *  - 分享内容只从下面的白名单读取；
 *  - 证件号、身份证、原始票码（ticket-code raw）、票面元数据永不进入分享载荷。
 */

export const SHARE_REQUIRED = [
	{ key: 'train', label: '车次' },
	{ key: 'start', label: '出发站' },
	{ key: 'end', label: '到达站' }
]

/** 可选分享字段（按界面展示顺序） */
export const SHARE_OPTIONS = [
	{ key: 'date', label: '乘车日期' },
	{ key: 'departTime', label: '发车时间' },
	{ key: 'seatType', label: '席别' },
	{ key: 'carNum', label: '车厢' },
	{ key: 'seatNum', label: '座位号' },
	{ key: 'model', label: '车型' },
	{ key: 'name', label: '乘车人' },
	{ key: 'price', label: '票价' },
	{ key: 'mileageKm', label: '里程' },
	{ key: 'operator', label: '担当' },
	{ key: 'note', label: '行程笔记' },
	{ key: 'route', label: '列车线路图' }
]

const OPTIONAL_KEYS = SHARE_OPTIONS.map(o => o.key)

/** 取行程对象里的分享值（只映射白名单字段，绝不读取 identity / raw / 票号） */
export function fieldValue(item, key) {
	const t = item || {}
	switch (key) {
		case 'train': return String(t.train || '').trim()
		case 'start': return String(t.start || '').trim()
		case 'end': return String(t.end || '').trim()
		case 'date': return String(t.date || '').trim()
		case 'departTime': return String(t.departTime || '').trim()
		case 'seatType': return String(t.seatType || '').trim()
		case 'carNum': return String(t.carNum || '').trim()
		case 'seatNum': return String(t.seatNum || '').trim()
		case 'model': return String(t.model || '').trim()
		case 'name': return String(t.name || '').trim()
		case 'price': return t.price === undefined || t.price === null ? '' : String(t.price).trim()
		case 'mileageKm': return t.mileageKm === undefined || t.mileageKm === null ? '' : String(t.mileageKm).trim()
		case 'operator': return String(t.companyName || t.operator || '').trim()
		case 'note': return String(t.note || '').trim()
		case 'route': return '1'
		default: return ''
	}
}

export function availableOptions(item) {
	if (!item) return []
	return SHARE_OPTIONS.filter(o => {
		if (o.key === 'route') return !!fieldValue(item, 'train')
		return fieldValue(item, o.key) !== ''
	})
}

export function defaultSelection(item) {
	const sel = {}
	availableOptions(item).forEach(o => {
		// 姓名默认不勾选，其他有值的默认勾选；用户可自行选择
		sel[o.key] = o.key !== 'name'
	})
	return sel
}

/** 根据勾选结果生成只含白名单字段的分享载荷 */
export function buildSharePayload(item, selected) {
	const p = {
		train: fieldValue(item, 'train'),
		start: fieldValue(item, 'start'),
		end: fieldValue(item, 'end')
	}
	OPTIONAL_KEYS.forEach(k => {
		if (!selected || !selected[k]) return
		if (k === 'route') { p.route = true; return }
		const v = fieldValue(item, k)
		if (v !== '') p[k] = v
	})
	return p
}

/** 海报/预览共用的展示模型：只包含已勾选的字段 */
export function shareDisplay(payload) {
	const p = payload || {}
	const when = [p.date || '', p.departTime ? p.departTime + ' 开' : ''].filter(Boolean).join(' · ')
	const seat = [p.seatType, p.carNum ? p.carNum + ' 车' : '', p.seatNum].filter(Boolean).join(' · ')
	const metaRows = []
	if (p.model) metaRows.push({ key: 'model', label: '车型', value: p.model })
	if (p.name) metaRows.push({ key: 'name', label: '乘车人', value: p.name })
	if (p.price) metaRows.push({ key: 'price', label: '票价', value: '¥' + p.price })
	if (p.mileageKm) metaRows.push({ key: 'mileageKm', label: '里程', value: p.mileageKm + ' km' })
	if (p.operator) metaRows.push({ key: 'operator', label: '担当', value: p.operator })
	return { when, seatText: seat, metaRows, note: p.note || '', route: !!p.route }
}

/** 分享文案（可直接粘贴到聊天框） */
export function buildShareText(payload) {
	const p = payload || {}
	const lines = []
	lines.push(`${p.train || '—'}  ${p.start || '—'} → ${p.end || '—'}`)
	const when = [p.date || '', p.departTime ? p.departTime + ' 开' : ''].filter(Boolean).join(' · ')
	if (when) lines.push(when)
	const seat = [p.seatType, p.carNum ? p.carNum + ' 车' : '', p.seatNum].filter(Boolean).join(' · ')
	if (seat) lines.push(seat)
	if (p.model) lines.push('车型：' + p.model)
	if (p.name) lines.push('乘车人：' + p.name)
	if (p.price) lines.push('票价：¥' + p.price)
	if (p.mileageKm) lines.push('里程：' + p.mileageKm + ' km')
	if (p.operator) lines.push('担当：' + p.operator)
	if (p.note) lines.push('笔记：' + p.note)
	lines.push('—— 来自 RailKale 铁路万花筒')
	return lines.join('\n')
}

/* ---------------- 链接载荷编码 ----------------
 * v1 紧凑数组：
 * [1, train, start, end, date, departTime, model, seatType, carNum, seatNum, name, price, mileageKm, operator, note, route]
 * base64url 后放进 #/pages/travel-share/travel-share?d=
 */
const ORDER = ['train', 'start', 'end', 'date', 'departTime', 'model', 'seatType', 'carNum', 'seatNum', 'name', 'price', 'mileageKm', 'operator', 'note']
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function utf8Bytes(s) {
	const out = []
	for (let i = 0; i < s.length; i++) {
		const c = s.charCodeAt(i)
		if (c < 0x80) out.push(c)
		else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63))
		else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
			const cp = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00)
			out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63))
		} else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63))
	}
	return out
}

function bytesToB64(bytes) {
	let out = ''
	for (let i = 0; i < bytes.length; i += 3) {
		const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2]
		out += B64[a >> 2]
		out += B64[((a & 3) << 4) | ((b || 0) >> 4)]
		if (b === undefined) break
		out += B64[((b & 15) << 2) | ((c || 0) >> 6)]
		if (c === undefined) break
		out += B64[c & 63]
	}
	return out
}

function b64ToBytes(str) {
	const s = String(str || '').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
	const out = []
	for (let i = 0; i < s.length; i += 4) {
		const a = B64.indexOf(s[i]), b = B64.indexOf(s[i + 1]), c = B64.indexOf(s[i + 2]), d = B64.indexOf(s[i + 3])
		if (a < 0) continue
		out.push((a << 2) | (b >> 4))
		if (c >= 0) out.push(((b & 15) << 4) | (c >> 2))
		if (d >= 0) out.push(((c & 3) << 6) | d)
	}
	return out
}

function bytesToUtf8(bytes) {
	let out = ''
	for (let i = 0; i < bytes.length;) {
		const c = bytes[i++]
		if (c < 0x80) out += String.fromCharCode(c)
		else if (c < 0xe0) out += String.fromCharCode(((c & 31) << 6) | (bytes[i++] & 63))
		else if (c < 0xf0) out += String.fromCharCode(((c & 15) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63))
		else {
			const cp = ((c & 7) << 18) | ((bytes[i++] & 63) << 12) | ((bytes[i++] & 63) << 6) | (bytes[i++] & 63)
			out += String.fromCodePoint(cp)
		}
	}
	return out
}

export function encodeSharePayload(payload) {
	const p = payload || {}
	const arr = [1]
	ORDER.forEach(k => arr.push(p[k] == null ? '' : String(p[k])))
	arr.push(p.route ? 1 : 0)
	return bytesToB64(utf8Bytes(JSON.stringify(arr)))
}

export function decodeSharePayload(token) {
	try {
		const arr = JSON.parse(bytesToUtf8(b64ToBytes(String(token || ''))))
		if (!Array.isArray(arr) || arr[0] !== 1) return null
		const p = {}
		ORDER.forEach((k, i) => { if (arr[i + 1]) p[k] = String(arr[i + 1]) })
		if (!p.train || !p.start || !p.end) return null
		p.route = !!arr[ORDER.length + 1]
		return p
	} catch (e) {
		return null
	}
}

export const SHARE_BASE_URL = 'https://next.laide.net.cn/h5/#/pages/travel-share/travel-share'

export function buildShareLink(payload) {
	return SHARE_BASE_URL + '?d=' + encodeSharePayload(payload)
}

/** 把分享载荷还原成行程对象（不含任何证件号/票码） */
export function payloadToItem(p) {
	const x = p || {}
	return {
		train: x.train || '', start: x.start || '', end: x.end || '',
		date: x.date || '', departTime: x.departTime || '', model: x.model || '',
		seatType: x.seatType || '', carNum: x.carNum || '', seatNum: x.seatNum || '',
		name: x.name || '', price: x.price || '', mileageKm: x.mileageKm || '',
		companyName: x.operator || '', note: x.note || '', _shared: true
	}
}

/** 分享载荷还原成勾选状态（只选对方分享出来的字段） */
export function selectionFromPayload(p) {
	const sel = {}
	SHARE_OPTIONS.forEach(o => {
		sel[o.key] = o.key === 'route' ? !!p.route : (p[o.key] !== undefined && p[o.key] !== '')
	})
	return sel
}


/** 从 getMapLine 响应里取途经站名（按运行顺序） */
export function extractMapLineStations(res) {
	const data = res && res.success ? res.data : (res && res.data) || res
	if (!data || !Array.isArray(data.stations)) return []
	return data.stations.map(s => (s && typeof s === 'object') ? String(Object.keys(s)[0] || '').trim() : '').filter(Boolean)
}

/** 列车线路图展示行：≤8 站全列，否则首尾各 2 站 + 中间概要 */
export function buildLineMapRows(stations) {
	const list = (stations || []).map(s => String(s || '').trim()).filter(Boolean)
	const n = list.length
	const rankOf = (i) => i === 0 ? '始发' : (i === n - 1 ? '终到' : '第' + (i + 1) + '站')
	if (n <= 8) return list.map((name, i) => ({ name, rank: rankOf(i), index: i, start: i === 0, end: i === n - 1 }))
	const rows = [
		{ name: list[0], rank: '始发', index: 0, start: true },
		{ name: list[1], rank: '第2站', index: 1 },
		{ name: '… 中间还有 ' + (n - 4) + ' 站 …', rank: '', ellipsis: true },
		{ name: list[n - 2], rank: '第' + (n - 1) + '站', index: n - 2 },
		{ name: list[n - 1], rank: '终到', index: n - 1, end: true }
	]
	return rows
}

/** 把经纬度轨迹投影到 width×height 的绘制区域内（保持比例，居中） */
export function projectRoute(points, width, height, pad = 0) {
	const pts = (points || []).filter(p => p && isFinite(Number(p[0])) && isFinite(Number(p[1]))).map(p => [Number(p[0]), Number(p[1])])
	if (pts.length < 2) return []
	let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
	for (const p of pts) {
		if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0]
		if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1]
	}
	const innerW = Math.max(1, width - pad * 2)
	const innerH = Math.max(1, height - pad * 2)
	const dx = Math.max(1e-6, maxX - minX)
	const dy = Math.max(1e-6, maxY - minY)
	const scale = Math.min(innerW / dx, innerH / dy)
	const usedW = dx * scale
	const usedH = dy * scale
	const ox = pad + (innerW - usedW) / 2
	const oy = pad + (innerH - usedH) / 2
	return pts.map(p => ({ x: ox + (p[0] - minX) * scale, y: oy + (maxY - p[1]) * scale }))
}

/** 从 getMapLine 响应里抽出一整条线路折线 */
export function extractMapLinePoints(res) {
	const data = res && res.success ? res.data : (res && res.data) || res
	const pts = []
	if (data && data.train && typeof data.train === 'object') {
		Object.keys(data.train).forEach(k => {
			const seg = data.train[k]
			if (seg && Array.isArray(seg.line) && seg.line.length > 1) {
				seg.line.forEach(p => { if (Array.isArray(p) && p.length >= 2) pts.push([Number(p[0]), Number(p[1])]) })
			}
		})
	}
	return pts
}

/** 行程自带 GPS 轨迹点（兼容 gps 为对象或数组） */
export function gpsRoutePoints(item) {
	const g = item && item.gps
	if (!g) return []
	if (Array.isArray(g)) return g.filter(p => Array.isArray(p) && p.length >= 2).map(p => [Number(p[0]), Number(p[1])])
	const keys = Object.keys(g).filter(k => Array.isArray(g[k]) && g[k].length >= 2).sort((a, b) => Number(a) - Number(b))
	return keys.map(k => [Number(g[k][0]), Number(g[k][1])]).filter(p => isFinite(p[0]) && isFinite(p[1]))
}
