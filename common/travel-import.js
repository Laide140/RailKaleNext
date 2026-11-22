/**
 * 行程导入
 *
 * 支持两种来源：
 *   1) RailTrack 历史导出（railtracker-public-history-export，JSON）
 *      结构：{ format, formatVersion, records: [ { trip: {...} } ] }
 *      其中 routeSnapshot.routeJson 是一长串经由轨迹，导入时整体丢弃。
 *   2) 万花筒自己导出的 .travel 文件（单条行程的 JSON 对象）
 *   3) 万花筒批量导出的 .travels 文件（行程 JSON 数组）
 *
 * 统一转换成 travel.js 里卡片使用的字段：
 *   train / start / end / model / seatType / carNum / seatNum / name / date / departTime
 */

/** RailTrack 导出的 format 标识 */
const RAILTRACK_FORMAT = 'railtracker-public-history-export'

/**
 * 从「8车10A号」这类座席串里拆出车厢号与座位号
 * @param {string} seatNumber
 * @returns {{carNum:string, seatNum:string}}
 */
function splitSeat(seatNumber) {
	const s = String(seatNumber || '').trim()
	const m = /^(\d+)\s*车\s*(.+)$/.exec(s)
	if (m) return { carNum: m[1], seatNum: m[2].replace(/号$/, '') }
	return { carNum: '', seatNum: s.replace(/号$/, '') }
}

/**
 * RailTrack trip → 万花筒行程
 * @param {object} trip
 * @returns {object|null}
 */
function fromRailTrackTrip(trip) {
	if (!trip || typeof trip !== 'object') return null
	const train = String(trip.trainNumber || '').trim()
	const start = String(trip.fromStation || '').trim()
	const end = String(trip.toStation || '').trim()
	if (!train && !start) return null

	const seat = splitSeat(trip.seatNumber)

	return {
		train,
		start,
		end,
		model: String(trip.trainModel || ''),
		seatType: String(trip.seatClass || ''),
		carNum: seat.carNum,
		seatNum: seat.seatNum,
		name: '',
		date: String(trip.date || ''),
		departTime: String(trip.departTime || ''),
		// 备注：RailTrack 的 note 字段，没有就留空
		note: String(trip.note || ''),
		gps: {}
	}
}

/**
 * .travel 文件 → 万花筒行程
 *
 * .travel 本身就是 travel.js 的字段结构，直接取用即可，
 * 但要过滤掉非卡片字段（gps 保留，可用于测速点）。
 * @param {object} obj
 * @returns {object|null}
 */
function fromTravelFile(obj) {
	if (!obj || typeof obj !== 'object') return null
	const train = String(obj.train || '').trim()
	const start = String(obj.start || '').trim()
	if (!train && !start) return null

	return {
		train,
		start,
		end: String(obj.end || ''),
		model: String(obj.model || ''),
		seatType: String(obj.seatType || ''),
		carNum: String(obj.carNum || ''),
		seatNum: String(obj.seatNum || ''),
		name: String(obj.name || ''),
		date: String(obj.date || ''),
		departTime: String(obj.departTime || ''),
		note: String(obj.note || ''),
		gps: obj.gps && typeof obj.gps === 'object' ? obj.gps : {}
	}
}

/**
 * 解析导入文件内容
 *
 * @param {string} text 文件文本
 * @returns {{ok:boolean, source?:string, trips?:Array, msg?:string}}
 */
export function parseImport(text) {
	let data = null
	try {
		data = JSON.parse(String(text || ''))
	} catch (e) {
		return { ok: false, msg: '文件不是合法的 JSON' }
	}

	// ① RailTrack 导出
	if (data && data.format === RAILTRACK_FORMAT) {
		const records = Array.isArray(data.records) ? data.records : []
		const trips = []
		for (const r of records) {
			// 只取 trip；routeSnapshot（含超长 routeJson）直接丢弃
			const t = fromRailTrackTrip(r && r.trip)
			if (t) trips.push(t)
		}
		if (!trips.length) return { ok: false, msg: '该文件里没有可导入的行程' }
		return { ok: true, source: 'railtrack', trips }
	}

	// ② RailTrack 单条记录（没有外层包装的情况）
	if (data && data.trip && typeof data.trip === 'object') {
		const t = fromRailTrackTrip(data.trip)
		if (t) return { ok: true, source: 'railtrack', trips: [t] }
	}

	// ③ .travel 单条
	const single = fromTravelFile(data)
	if (single) return { ok: true, source: 'travel', trips: [single] }

	// ④ .travel 数组（多条的导出）
	if (Array.isArray(data)) {
		const trips = data.map(fromTravelFile).filter(Boolean)
		if (trips.length) return { ok: true, source: 'travel', trips }
	}

	return { ok: false, msg: '无法识别的文件格式' }
}

/**
 * 生成去重键：同车次 + 同日期 + 同起终站 视为同一条
 * @param {object} t
 */
export function tripKey(t) {
	return [
		String(t.train || '').trim().toUpperCase(),
		String(t.date || '').trim(),
		String(t.start || '').trim(),
		String(t.end || '').trim()
	].join('|')
}
