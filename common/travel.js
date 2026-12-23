/**
 * 运转分享 —— 行程数据层
 *
 * 行程持久化在本地缓存（uni.setStorageSync）里，键名约定的
 * 存储名为 travel，内容是一个数组，每项即一条行程记录：
 * {
 *   id, train, start, end, model, seatType, carNum, seatNum, name,
 *   gps: { "1": [lng, lat], "2": [lng, lat], ... },
 *   date, departTime, createdAt
 * }
 *
 * 导出/分享时写成 .travel 文件，内容就是这批 JSON。
 *
 * 另有「打票元数据」存在独立键 TICKET_META_KEY 下，不随行程导出：
 * 这些字段只有打印车票时才用得上（票种、座位代码、售票号、机器号、地区等）。
 */

const STORAGE_KEY = 'travel_v1'

/**
 * 座席类型
 *
 * 按铁路席别编码表补全（共 28 种），按常见程度排序，
 * 最后一项「其他」由用户自行填写。
 */
export const SEAT_TYPES = [
	// 动车组
	'二等座', '一等座', '商务座', '特等座', '优选一等座', '多功能座',
	'一等包座', '二等包座',
	// 卧铺动车
	'动卧', '一等卧', '二等卧',
	// 普速客车
	'硬座', '软座', '硬卧', '软卧', '包厢硬卧', '高级软卧',
	'一等软座', '二等软座', '特等软座', '包厢软座',
	// 其他席别
	'混编硬座', '混编硬卧', '混编软座', '混编软卧',
	'一人软包', '二人软包', '鸳鸯软卧',
	// 特殊
	'棚车', '无座', '其他'
]

/** 马卡龙配色：卡片背景取浅色，边框取同色系深一档 */
export const MACARON = [
	{ bg: '#FFE3EC', border: '#F5A8C2' },
	{ bg: '#E4F1FF', border: '#9CC7F0' },
	{ bg: '#E8F8EC', border: '#A5D9B6' },
	{ bg: '#FFF3DC', border: '#F0CB86' },
	{ bg: '#F0E9FF', border: '#C0AEE8' },
	{ bg: '#E3F7F7', border: '#9BD6D6' },
	{ bg: '#FFECE3', border: '#F3B69A' },
	{ bg: '#EDF3E4', border: '#BFD3A3' },
	{ bg: '#FCE8F5', border: '#E6A9D3' },
	{ bg: '#E9EEFB', border: '#AAB9E4' }
]

export function macaronOf(seed) {
	const s = String(seed || '')
	let h = 0
	for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
	return MACARON[h % MACARON.length]
}

function genId() {
	return 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

/** 读取全部行程（按创建时间倒序，最新的在前） */
export function loadTravels() {
	try {
		const raw = uni.getStorageSync(STORAGE_KEY)
		if (!raw) return []
		const list = typeof raw === 'string' ? JSON.parse(raw) : raw
		if (!Array.isArray(list)) return []
		return list.filter(Boolean).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
	} catch (e) {
		return []
	}
}

/** 覆盖写入 */
export function saveTravels(list) {
	try {
		uni.setStorageSync(STORAGE_KEY, JSON.stringify(list || []))
		return true
	} catch (e) {
		return false
	}
}

/** 新增一条行程 */
export function addTravel(item) {
	const list = loadTravels()
	const record = Object.assign({
		id: genId(),
		gps: {},
		createdAt: Date.now()
	}, item)
	// 新行程放在最前，列表即按时间倒序
	list.unshift(record)
	saveTravels(list)
	return record
}

/**
 * RailLog 行程的临时缓存
 *
 * RailLog 行程是只读的远端数据，不进本地存储（否则会和 RailLog 上的
 * 真实数据不同步）。但「生成车票」「分享」等操作需要按 id 再取一次，
 * 因此把最近一次同步到的列表放在内存里备查。
 */
let railCache = []

/** 由行程页在同步 RailLog 数据后调用，刷新缓存 */
export function setRailTravels(list) {
	railCache = Array.isArray(list) ? list.slice() : []
}

/** 取 RailLog 行程缓存（只读） */
export function getRailTravels() {
	return railCache.slice()
}

/** 所有行程（本机 + RailLog 缓存，按日期/车次/起终站去重，按创建时间倒序） */
export function loadAllTravels() {
	const locals = loadTravels()
	const keyOf = (t) => [t.date || '', t.train || '', t.start || '', t.end || '', t.departTime || ''].join('|')
	const seen = new Set(locals.map(keyOf))
	const rails = railCache.filter(t => !seen.has(keyOf(t)))
	return locals.concat(rails).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
}

/** 按 id 取一条（先查本机，再查 RailLog 缓存） */
export function getTravel(id) {
	const key = String(id || '')
	if (!key) return null
	return loadTravels().find(t => t.id === key)
		|| railCache.find(t => t.id === key)
		|| null
}

/** 按 id 更新 */
export function updateTravel(id, patch) {
	const list = loadTravels()
	const i = list.findIndex(t => t.id === id)
	if (i < 0) return null
	list[i] = Object.assign({}, list[i], patch)
	saveTravels(list)
	return list[i]
}

/** 删除一条 */
export function removeTravel(id) {
	// 行程删除后，打票元数据也一并清掉
	removeTicketMeta(id)
	const list = loadTravels().filter(t => t.id !== id)
	saveTravels(list)
	return list
}

/**
 * 追加一个测速点（序号从 1 起）
 * @param {string} id 行程 id
 * @param {number} lng 经度
 * @param {number} lat 纬度
 */
export function addGpsPoint(id, lng, lat) {
	const list = loadTravels()
	const t = list.find(x => x.id === id)
	if (!t) return null
	if (!t.gps) t.gps = {}
	const n = Object.keys(t.gps).length + 1
	t.gps[String(n)] = [Number(lng), Number(lat)]
	saveTravels(list)
	return n
}

// ===== 打票元数据 =====

/**
 * 打票元数据的存储键。
 * 与行程本体分开放，导出 .travel 时只走 travelFileContent 的白名单，
 * 因此元数据不会外泄。
 */
const TICKET_META_KEY = 'travel_ticket_meta_v1'

/** 读取全部打票元数据：{ [travelId]: meta } */
function loadAllTicketMeta() {
	try {
		const raw = uni.getStorageSync(TICKET_META_KEY)
		if (!raw) return {}
		const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
		return obj && typeof obj === 'object' ? obj : {}
	} catch (e) {
		return {}
	}
}

function saveAllTicketMeta(map) {
	try {
		uni.setStorageSync(TICKET_META_KEY, JSON.stringify(map || {}))
	} catch (e) {}
}

/**
 * 写入某条行程的打票元数据（覆盖）
 * @param {string} travelId 行程 id
 * @param {Object} meta 由 parseTicketCode 结果裁剪出的打票字段
 */
export function setTicketMeta(travelId, meta) {
	if (!travelId) return
	const map = loadAllTicketMeta()
	map[travelId] = Object.assign({}, meta || {})
	saveAllTicketMeta(map)
}

/**
 * 读取某条行程的打票元数据
 * @returns {Object|null}
 */
export function getTicketMeta(travelId) {
	if (!travelId) return null
	const map = loadAllTicketMeta()
	return map[travelId] || null
}

/** 删除某条行程的打票元数据 */
export function removeTicketMeta(travelId) {
	if (!travelId) return
	const map = loadAllTicketMeta()
	if (!(travelId in map)) return
	delete map[travelId]
	saveAllTicketMeta(map)
}

/**
 * 从解析结果中裁出「只有打票才用」的字段。
 *
 * 行程本身只用：票号、发到站、车次、乘车日期、车厢、席别、票价。
 * 其余（票种、座位代码、售票号、机器号、地区、结算日、发售日等）
 * 一律归入元数据。
 */
export function pickTicketMeta(parsed) {
	const r = parsed || {}
	return {
		// 票面标识
		ticketNo: r.ticketNo || '',
		ticketLetter: r.ticketLetter || '',
		ticketDigits: r.ticketDigits || '',
		originCode: r.originCode || '',
		destCode: r.destCode || '',
		originValue: r.originValue,
		destValue: r.destValue,

		// 车次/席别原始码
		trainPrefixCode: r.trainPrefixCode,
		trainNumber: r.trainNumber || '',
		classCode: r.classCode,
		classText: r.classText || '',
		carriage: r.carriage || '',
		seatCode: r.seatCode,
		seatNumber: r.seatNumber || '',
		seatNote: r.seatNote || '',

		// 票种与标志
		ticketType: r.ticketType,
		ticketMark: r.ticketMark || '',
		ticketMarks: r.ticketMarks || null,
		flag: r.flag,
		transferFlag: r.transferFlag,
		firstValue: r.firstValue,
		finalStation: r.finalStation,

		// 票价原始值
		fare: r.fare,
		fareHalf: r.fareHalf,
		fareYuan: r.fareYuan || '',

		// 售票信息
		sellingNumber: r.sellingNumber || '',
		machineNo: r.machineNo || '',
		machineFirstDigit: r.machineFirstDigit,
		machineLastTwo: r.machineLastTwo || '',

		// 地区
		regionLetter: r.regionLetter || '',
		regionOther: r.regionOther || '',

		// 日期细分
		settlementMonth: r.settlementMonth,
		settlementDay: r.settlementDay,
		issueMonth: r.issueMonth,
		issueDay: r.issueDay,
		yearRemainder: r.yearRemainder,

		// 原始票码（打票可能要用）
		raw: r.raw || '',
		createdAt: Date.now()
	}
}

/** 转成 .travel 文件内容（单条行程） */
export function travelFileContent(item) {
	const t = item || {}
	const gps = t.gps && Object.keys(t.gps).length ? { gps: t.gps } : {}
	return JSON.stringify(Object.assign({
		train: t.train || '',
		start: t.start || '',
		end: t.end || '',
		model: t.model || '',
		seatType: t.seatType || '',
		carNum: t.carNum || '',
		seatNum: t.seatNum || '',
		name: t.name || '',
		date: t.date || '',
		departTime: t.departTime || '',
		note: t.note || ''
	}, gps), null, 2)
}

/** 'YYYY-MM-DD' → 'MM.DD' */
export function shortDate(d) {
	const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(String(d || ''))
	return m ? `${m[1]}.${m[2]}` : (d || '')
}
