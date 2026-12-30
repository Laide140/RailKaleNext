/**
 * 铁路万花筒 - API 服务层
 * 统一封装所有铁路信息查询接口
 *
 * 支持两套数据源（可在设置中切换，默认“新”）：
 *   next   ：新（推荐）  https://next.laide.net.cn/api/v3
 *   railgo ：RailGo API https://rg-api.zenglingkun.cn / data.railgo.zenglingkun.cn / emu.railgo.zenglingkun.cn
 *
 * 说明：RailGo 仅支持部分端点（车站大屏 / 检票口 / 线路图）。
 * 其它端点若选择了 RailGo，会自动回退到「新」数据源。
 */

import { getKey } from '@/common/keys.js'
import { getApiSource } from '@/common/settings.js'
import { getTelecode } from '@/common/station.js'
import { railLogRequest } from '@/common/raillog.js'

// 「新」数据源 V3：/api/v3，路径为短名、不带 .php 与尾斜杠
const NEXT_BASE = 'https://next.laide.net.cn/api/v3'
// 「新」数据源 V2：/api，基于 Node，车次 / 余票等端点在此
const NEXT_V2_BASE = 'https://next.laide.net.cn/api'
// /api/v3 下的端点名。旧名 /api/getXxx 在 v3 下都是 404，
// 车次 / 余票 / 路网索引等未进 v3 的端点仍留在 /api。
const V3_PATH = {
	getStationCode: 'stationCode',
	getStationBigScreen: 'stationBigScreen',
	getExit: 'stationExit',
	getStationArea: 'stationArea',
	getLineTrains: 'lineTrains',
	getStationInfo: 'stationInfo',
	getStationSaleTimeInfo: 'stationSaleTimeInfo',
	getTrainTimeTable: 'trainTimeTable',
	priceByStation: 'priceByStation',
	getTrainLocate: 'trainLocate',
	getTrainData: 'emu',
	bureauMap: 'bureauMap',
	mapLine: 'mapLine',
	getTrains: 'getTrains',
	trainStatus: 'trainStatus',
	ticketDecode: 'ticketDecode',
	trainDept: 'trainDept',
	// 车站评价（非公开接口，勿写入对外接口清单）
	getStationEvaluate: 'station/getEvaluate',
	putStationEvaluate: 'station/putEvaluate'
}
// RailGo 分域部署：主接口、V1 数据、动车组各用不同域名
const RAILGO_BASE = 'https://rg-api.zenglingkun.cn'
const RAILGO_DATA_BASE = 'https://data.railgo.zenglingkun.cn'
const RAILGO_EMU_BASE = 'https://emu.railgo.zenglingkun.cn'

/**
 * RailGo 返回体适配函数
 *
 * 每个函数把 RailGo 的响应转换成万花筒页面期望的结构，
 * 这样 switchDataSource 时页面无需改任何解析代码。
 */
const RAILGO_ADAPTER = {
	/** 车站大屏：结构与自有源一致，原样返回 */
	bigScreen(res) { return res },

	/** 检票口/停台：结构与自有源一致 */
	exit(res) { return res },

	/** 线路点：结构与自有源一致 */
	mapLine(res) { return res },

	/**
	 * 车次时刻表：RailGo getTrainMain → 万花筒 trainTimeTable
	 *   RailGo: { data: { timetable: [{ station, stationTelecode, arrive, depart, stopTime, day }], car, runner } }
	 *   万花筒: { code: 0, data: { train_number, date, origin, destination,
	 *            depart_time, arrive_time, total_stops, stops: [{ station_no, station_name, ... }] } }
	 */
	trainMain(res, params) {
		const d = (res && res.data) || {}
		const tt = d.timetable || []
		if (!tt.length) return { code: -1, msg: '暂无时刻表', data: null }
		const stops = tt.map((x, i) => ({
			station_no: i + 1,
			station_name: x.station || '',
			arrive_time: x.arrive || '',
			depart_time: x.depart || '',
			stopover_minutes: x.stopTime || 0,
			stopover_display: x.stopTime ? `${x.stopTime}分钟` : null
		}))
		const first = stops[0] || {}
		const last = stops[stops.length - 1] || {}
		return {
			code: 0,
			msg: 'success',
			data: {
				train_number: (d.numberFull && d.numberFull[0]) || params.train || '',
				train_no: '',
				date: params.date || '',
				total_stops: stops.length,
				origin: first.station_name || '',
				destination: last.station_name || '',
				depart_time: first.depart_time || '',
				arrive_time: last.arrive_time || '',
				stops
			}
		}
	},

	/**
	 * 动车组运用：RailGo emu/query → 万花筒 getTrainData
	 *   RailGo: { data: [{ trainNum, trainCode: [车组号], runDate, coupling }] }
	 *   万花筒: { list: [{ train, trainSet, date }], single: {...} }
	 * 注意：RailGo 返回的是多日运行记录，需要按日期过滤后再取。
	 */
	emuQuery(res, params, mode) {
		const arr = (res && res.data) || []
		const wantDay = String(params.date || '').replace(/-/g, '')
		const norm = arr.map(x => ({
			train: x.trainNum || '',
			// trainCode 是数组（重联时两段），取第一个作为车组号
			trainSet: (x.trainCode && x.trainCode[0]) || '',
			date: (x.runDate || '').replace(/ .*$/, '').replace(/-/g, '')
		})).filter(x => x.train && x.trainSet)

		// 指定日期时只保留当天的记录
		const list = wantDay ? norm.filter(x => x.date === wantDay) : norm
		const use = list.length ? list : norm
		if (mode === 'emu') return { list: use, single: null }
		return { list: use.slice(0, 1), single: use[0] || null }
	},

	/**
	 * 站到站车次：RailGo sts_query → 万花筒 getTrains
	 *   RailGo: [{ number, numberKind, type, timetable: [{ station, stationTelecode, arrive, depart }] }]
	 *   万花筒: { success, from, to, date, total, trains: [{ trainNo, fromStation, toStation, fromTime, toTime, duration }] }
	 */
	stsQuery(res, params) {
		const arr = Array.isArray(res) ? res : ((res && res.data) || [])
		const trains = arr.map(x => {
			const tt = x.timetable || []
			const first = tt[0] || {}
			const last = tt[tt.length - 1] || {}
			return {
				trainNo: x.number || '',
				fromStation: params.from || first.station || '',
				toStation: params.to || last.station || '',
				fromTime: first.depart || first.arrive || '',
				toTime: last.arrive || last.depart || '',
				duration: durationText(first.depart || first.arrive, last.arrive || last.depart)
			}
		}).filter(x => x.trainNo)
		return {
			success: true,
			from: params.from || '',
			to: params.to || '',
			date: params.date || '',
			total: trains.length,
			trains
		}
	},

	/** 车次查询：RailGo train/query → 万花筒车次主数据（含时刻表与担当） */
	trainQuery(res, params) {
		const d = res || {}
		const tt = d.timetable || []
		const stops = tt.map((x, i) => ({
			station_no: i + 1,
			station_name: x.station || '',
			arrive_time: x.arrive || '',
			depart_time: x.depart || '',
			stopover_minutes: x.stopTime || 0,
			stopover_display: x.stopTime ? `${x.stopTime}分钟` : null
		}))
		const first = stops[0] || {}
		const last = stops[stops.length - 1] || {}
		return {
			code: 0,
			msg: 'success',
			data: {
				train_number: d.number || params.train || '',
				train_no: '',
				date: '',
				total_stops: stops.length,
				origin: first.station_name || '',
				destination: last.station_name || '',
				depart_time: first.depart_time || '',
				arrive_time: last.arrive_time || '',
				// 额外字段：路局/担当/车底，页面用不到也无害
				bureau: d.bureauName || '',
				runner: d.runner || '',
				car: d.car || '',
				stops
			}
		}
	}
}

/** 'HH:MM' 两时刻的间隔文案，跨零点自动 +24h */
function durationText(a, b) {
	const pa = /^(\d{1,2}):(\d{2})/.exec(String(a || ''))
	const pb = /^(\d{1,2}):(\d{2})/.exec(String(b || ''))
	if (!pa || !pb) return ''
	let s = (+pa[1] * 60 + +pa[2])
	let e = (+pb[1] * 60 + +pb[2])
	if (e < s) e += 24 * 60
	const m = e - s
	return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/**
 * RailGo 端点映射表：铁路万花筒端点 → RailGo 端点
 *
 * 每项字段：
 *   host    RailGo 域名（RailGo 按服务分域部署，必须逐个指定）
 *   path    RailGo 路径
 *   params  { 本地参数名: RailGo 参数名 }
 *   defaults 固定附加参数（如车站大屏必传 ver=3）
 *
 * 未登记的端点自动回退到「新」数据源（设置页选 RailGo 时部分功能不可用）。
 */
const RAILGO_MAP = {
	// ── 主域 rg-api.zenglingkun.cn ──────────────────────────────
	// 功能：车站大屏            万花筒 getStationBigScreen → RailGo /api/v2/getStationBigScreen
	getStationBigScreen: {
		host: RAILGO_BASE,
		path: '/api/v2/getStationBigScreen',
		params: { stationTelecode: 'stationTelecode' },
		defaults: { ver: 3 }
	},
	// 功能：检票口/停台/出站口    万花筒 getExit → RailGo /api/v2/getExit
	getExit: {
		host: RAILGO_BASE,
		path: '/api/v2/getExit',
		params: { trainNum: 'trainNum', stationTelecode: 'stationTelecode' }
	},
	// 功能：列车运行线路点       万花筒 mapLine → RailGo /api/v2/mapLine
	mapLine: {
		host: RAILGO_BASE,
		path: '/api/v2/mapLine',
		params: { train: 'train' }
	},
	// 功能：车次主数据（含路局/车型/时刻表） 万花筒 getTrainTimeTable → RailGo /api/v2/getTrainMain
	getTrainMain: {
		host: RAILGO_BASE,
		path: '/api/v2/getTrainMain',
		params: { train: 'trainNum', date: 'date' },
		adapter: 'trainMain'
	},
	// 功能：车次正晚点           万花筒（暂无对应页）→ RailGo /api/v2/getTrainDelayAll
	getTrainDelayAll: {
		host: RAILGO_BASE,
		path: '/api/v2/getTrainDelayAll',
		params: { trainNum: 'trainNum', date: 'date' }
	},
	// 功能：列车车厢图           万花筒 getCoachPic → RailGo /api/v2/getCoachPic
	getCoachPic: {
		host: RAILGO_BASE,
		path: '/api/v2/getCoachPic',
		params: { train: 'train' }
	},

	// ── V1 数据域 data.railgo.zenglingkun.cn ──────────────────
	// 功能：车次查询             万花筒 getTrainInfo → RailGo /api/train/query
	trainQuery: {
		host: RAILGO_DATA_BASE,
		path: '/api/train/query',
		params: { train: 'train' },
		adapter: 'trainQuery'
	},
	// 功能：站到站车次查询       万花筒 getTrains → RailGo /api/train/sts_query
	stsQuery: {
		host: RAILGO_DATA_BASE,
		path: '/api/train/sts_query',
		params: { from: 'from', to: 'to', date: 'date' },
		adapter: 'stsQuery'
	},
	// 功能：车次预选词           万花筒（暂无对应页）→ RailGo /api/train/preselect
	trainPreselect: {
		host: RAILGO_DATA_BASE,
		path: '/api/train/preselect',
		params: { keyword: 'keyword' }
	},
	// 功能：车站查询             万花筒 getStationCode → RailGo /api/station/query
	stationQuery: {
		host: RAILGO_DATA_BASE,
		path: '/api/station/query',
		params: { telecode: 'telecode' }
	},
	// 功能：车站预选词           万花筒（暂无对应页）→ RailGo /api/station/preselect
	stationPreselect: {
		host: RAILGO_DATA_BASE,
		path: '/api/station/preselect',
		params: { keyword: 'keyword' }
	},
	// 功能：随机车次             万花筒（暂无对应页）→ RailGo /api/lucky
	lucky: {
		host: RAILGO_DATA_BASE,
		path: '/api/lucky',
		params: {}
	},

	// ── 动车组域 emu.railgo.zenglingkun.cn ────────────────────
	// 功能：动车组运用           万花筒 getTrainData → RailGo /api/query
	emuQuery: {
		host: RAILGO_EMU_BASE,
		path: '/api/query',
		params: { keyword: 'keyword' },
		adapter: 'emuQuery'
	},
	// 功能：配属预查询           万花筒（暂无对应页）→ RailGo /api/car/query
	carQuery: {
		host: RAILGO_EMU_BASE,
		path: '/api/car/query',
		params: { keyword: 'keyword', keywordType: 'keywordType' }
	},
	// 功能：配属详细信息         万花筒（暂无对应页）→ RailGo /api/car/info
	carInfo: {
		host: RAILGO_EMU_BASE,
		path: '/api/car/info',
		params: { id: 'id' }
	}
}

/**
 * 当前源的基础地址（供需要拼接自定义路径的场景使用）
 * @param {string} [endpoint] - 可选端点名，用于判断该端点是否回退
 * @returns {string} 形如 https://next.laide.net.cn/api
 */
export function getApiBase(endpoint) {
	return resolveBase(endpoint || '').base
}

/**
 * 当前选中的数据源
 * @returns {'next'|'railgo'}
 */
export function currentSource() {
	const s = getApiSource()
	return (s === 'railgo' || s === 'next') ? s : 'next'
}

/**
 * 解析某端点实际使用的 base url
 * @param {string} endpoint - 端点名，如 'getStationBigScreen'
 * @returns {{ base: string, source: string }}
 */
export function resolveBase(endpoint) {
	const src = currentSource()
	if (src === 'railgo' && RAILGO_MAP[endpoint]) {
		return { base: RAILGO_MAP[endpoint].host, source: 'railgo' }
	}
	// 已进 v3 的端点走 /api/v3；其余（车次 / 余票等）仍走 /api
	if (V3_PATH[endpoint]) {
		return { base: NEXT_BASE, source: 'next' }
	}
	return { base: NEXT_V2_BASE, source: 'next-v2' }
}

/**
 * 取某端点的完整 URL（供页面自己拼查询串的场景，如路网地图、雷达）
 * @param {string} endpoint 端点名，如 'getLineTrains'
 * @returns {string}
 */
export function endpointHref(endpoint) {
	return endpointUrl(endpoint, resolveBase(endpoint))
}

/**
 * 端点路径（不同源对尾斜杠要求不同）
 * @param {string} endpoint
 * @param {{base:string, source:string}} r
 * @returns {string} 完整 url
 */
function endpointUrl(endpoint, r) {
	// RailGo：按映射表取路径
	if (r.source === 'railgo') {
		const m = RAILGO_MAP[endpoint]
		return r.base + (m ? m.path : '/' + endpoint)
	}
	// v3：短名、不带 .php 与尾斜杠
	if (r.source === 'next') {
		return r.base + '/' + V3_PATH[endpoint]
	}
	// /api 上的端点（未进 v3 的少数接口）部分需要尾斜杠，避免 301
	const slashed = ['getStationBigScreen', 'getExit', 'mapLine', 'getStationArea', 'getLineTrains', 'getStationInfo', 'getStationSaleTimeInfo']
	if (slashed.indexOf(endpoint) >= 0) {
		return r.base + '/' + endpoint + '/'
	}
	return r.base + '/' + endpoint
}

/**
 * 按映射表改写参数名（RailGo 的参数名与自有接口不完全一致）
 * @param {string} endpoint
 * @param {Object} data 本地参数
 * @param {'next'|'next-v2'|'railgo'} source
 * @returns {Object} 实际下发的参数
 */
function mapParams(endpoint, data, source) {
	if (source !== 'railgo') return data
	const m = RAILGO_MAP[endpoint]
	if (!m || !m.params) return data
	const out = Object.assign({}, m.defaults || {})
	for (const key of Object.keys(data)) {
		const target = m.params[key] || key
		const v = data[key]
		if (v === undefined || v === null || v === '') continue
		out[target] = v
	}
	return out
}

/**
 * 通用请求封装
 */
async function request(url, options = {}) {
	return new Promise((resolve, reject) => {
		uni.request({
			url,
			method: options.method || 'GET',
			data: options.data || {},
			header: options.header || {},
			timeout: options.timeout || 15000,
			success: (res) => {
				resolve(res.data)
			},
			fail: (err) => {
				console.error('请求失败:', url, err)
				reject(err)
			}
		})
	})
}

/**
 * 按端点名请求（自动解析 base / 路径 / 回退）
 * @param {string} endpoint
 * @param {Object} [data]
 * @param {Object} [opts]
 */
async function requestEndpoint(endpoint, data = {}, opts = {}) {
	const r = resolveBase(endpoint)
	const res = await request(endpointUrl(endpoint, r), {
		data: mapParams(endpoint, data, r.source),
		method: opts.method,
		timeout: opts.timeout
	})
	// RailGo 源：把返回体转换成万花筒页面期望的结构
	if (r.source === 'railgo') {
		const m = RAILGO_MAP[endpoint]
		const fnName = m && m.adapter
		const fn = fnName && RAILGO_ADAPTER[fnName]
		if (fn) {
			try {
				return fn(res, data, opts.mode)
			} catch (e) {
				console.error('RailGo 适配失败', endpoint, e)
				return res
			}
		}
	}
	return res
}

/**
 * 1. 获取车站代码映射
 * GET /api/v3/stationCode
 * @returns {Promise<Array<string>>} 车站代码列表
 */
export function getStationCode() {
	return requestEndpoint('getStationCode')
}

/**
 * 2. 查询车次
 * GET /api/v3/getTrains
 */
export async function getTrains(from, to, date) {
	// RailGo 源：sts_query 只认电报码与 YYYYMMDD，这里先做参数转换
	if (currentSource() === 'railgo') {
		const [f, t] = await Promise.all([resolveTelecodeSafe(from), resolveTelecodeSafe(to)])
		const day = String(date || '').replace(/-/g, '')
		return requestEndpoint('stsQuery', { from: f, to: t, date: day })
	}
	const data = { from, to }
	if (date) data.date = date
	return requestEndpoint('getTrains', data)
}

/** 站名 → 电报码（RailGo 参数转换用，失败则原样返回） */
async function resolveTelecodeSafe(input) {
	const v = String(input || '').trim()
	if (!v) return v
	// 已经是电报码形态（纯字母）直接返回
	if (/^[A-Za-z]{3}$/.test(v)) return v.toUpperCase()
	try {
		const tc = await getTelecode(v)
		return tc || v
	} catch (e) {
		return v
	}
}

/**
 * 3. 获取车次时刻表
 * GET /api/v3/trainTimeTable
 */
export async function getTrainTimeTable(train, date) {
	// RailGo 源：用 getTrainMain，返回体由 trainMain 适配器转成同一结构
	if (currentSource() === 'railgo') {
		return requestEndpoint('getTrainMain', { train, date })
	}
	return requestEndpoint('getTrainTimeTable', { train, date })
}

/**
 * 区间票价查询
 * GET /api/v3/priceByStation?from={站名}&to={站名}&date={YYYY-MM-DD}
 *
 * 返回该区间所有车次的席别票价：
 *   { success, from(电报码), to, date, total, trains: [{
 *       trainCode, fromStation, toStation, startTime, arriveTime,
 *       seats: [{ code(席别码), name, price }] }] }
 *
 * @param {string} from 发站名或电报码
 * @param {string} to   到站名或电报码
 * @param {string} [date] 'YYYY-MM-DD'
 * @returns {Promise<{success:boolean, trains:Array}|null>}
 */
export function getPriceByStation(from, to, date) {
	const f = String(from || '').trim()
	const t = String(to || '').trim()
	if (!f || !t) return Promise.resolve(null)
	const data = { from: f, to: t }
	if (date) data.date = String(date).replace(/-/g, '')
	return requestEndpoint('priceByStation', data).then((res) => {
		if (!res) return null
		const trains = Array.isArray(res.trains) ? res.trains : []
		return { success: !!res.success, trains }
	}).catch(() => null)
}

/**
 * 查某车次在某区间的各席别票价
 *
 * @param {string} from 发站名
 * @param {string} to   到站名
 * @param {string} trainCode 车次号，如 C7680
 * @param {string} [date]
 * @param {string} [seatCode] 限定席别码；不传则返回全部
 * @returns {Promise<Array<{code:string,name:string,price:number}>>}
 */
export async function getSeatPrices(from, to, trainCode, date, seatCode) {
	const r = await getPriceByStation(from, to, date)
	if (!r || !r.trains.length) return []
	const tn = String(trainCode || '').trim().toUpperCase()
	const one = r.trains.find((x) => String(x.trainCode || '').toUpperCase() === tn)
	if (!one) return []
	const seats = Array.isArray(one.seats) ? one.seats : []
	if (seatCode) {
		return seats.filter((s) => String(s.code || '').toUpperCase() === String(seatCode).toUpperCase())
	}
	return seats
}

/**
 * 3.1 余票查询
 * GET /getLeftTicket
 */
export function getLeftTickets(from, to, date) {
	const data = { from, to }
	if (date) data.date = date
	return requestEndpoint('getLeftTicket', data)
}

/**
 * 3.2 站台规模查询
 * GET /api/v3/stationArea
 */
export function getStationArea(station) {
	return requestEndpoint('getStationArea', { station })
}

/**
 * 4. 查询列车实时位置
 * GET /api/v3/trainLocate
 */
/**
 * 列车实时定位
 * GET /api/v3/trainLocate?train={车次}&date={YYYYMMDD}
 *
 * date 约定为「跨天车的发车日期」：跨天车在次日仍在运行，
 * 需要按发车日区分是哪一趟。留空则按当前时刻推算。
 *
 * @param {string} train 车次号
 * @param {string} [date] 'YYYY-MM-DD' 或 'YYYYMMDD'
 */
export function getTrainLocate(train, date) {
	const data = { train }
	const day = String(date || '').replace(/-/g, '')
	if (/^\d{8}$/.test(day)) data.date = day
	return requestEndpoint('getTrainLocate', data)
}

/**
 * 列车在某站的实时状态（早/晚点）
 * GET /api/v3/trainStatus?station=站名&train=车次
 *
 * 返回：
 *   { type: 'late'|'early'|'ok', time: 分钟数, realTime, scheduledTime }
 *   查不到时：{ type: 'ok', time: null, msg: '查询失败！' }
 *
 * @param {string} station 车站名（中文，可带/不带「站」后缀）
 * @param {string} train   车次号（如 V553）
 * @param {object} [opts]
 *   cxlx 0=到达时间（默认）| 1=出发时间
 *   date 时刻表日期（默认今天）
 * @returns {Promise<object>}
 */
export function getTrainStatus(station, train, opts = {}) {
	const data = { station: String(station || '').trim(), train: String(train || '').trim() }
	if (opts.cxlx === 1 || opts.cxlx === '1') data.cxlx = 1
	// trainStatus 的 date 要求 YYYY-MM-DD（与 getTrainLocate 的 8 位数字不同）
	const raw = String(opts.date || '').trim()
	const digits = raw.replace(/[^0-9]/g, '')
	if (digits.length === 8) {
		data.date = digits.slice(0, 4) + '-' + digits.slice(4, 6) + '-' + digits.slice(6, 8)
	} else if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
		data.date = raw
	}
	return requestEndpoint('trainStatus', data)
}

/**
 * 解析车票码（144 位火车票码）
 * GET /api/v3/ticketDecode?code=...
 *
 * @param {string} code 144 位纯数字票码
 * @returns {Promise<object>}
 */
export function ticketDecode(code) {
	const c = String(code || '').trim()
	if (!/^\d{144}$/.test(c)) return Promise.resolve(null)
	return requestEndpoint('ticketDecode', { code: c })
}

/**
 * 列车路局与客运段
 * GET /api/v3/trainDept?train=G1
 *
 * @param {string} train
 * @returns {Promise<{bureau:string, dept:string}>}
 */
export function getTrainDept(train) {
	const t = String(train || '').trim().toUpperCase()
	if (!t) return Promise.resolve(null)
	return requestEndpoint('trainDept', { train: t })
}

/**
 * 5. 生成纪念车票
 * GET /getTicket
 * @returns {Promise<ArrayBuffer>} 图片二进制数据
 */
export function getTicket(params) {
	const r = resolveBase('getTicket')
	return new Promise((resolve, reject) => {
		uni.request({
			url: endpointUrl('getTicket', r),
			data: params,
			method: 'GET',
			responseType: 'arraybuffer',
			timeout: 30000,
			success: (res) => resolve(res.data),
			fail: (err) => reject(err)
		})
	})
}

/**
 * 6. 车站大屏
 * GET /getStationBigScreen
 */
export function getStationBigScreen(stationTelecode) {
	return requestEndpoint('getStationBigScreen', { stationTelecode })
}

/**
 * 7. 检票口/站台查询
 * GET /getExit
 */
export function getExit(trainNum, stationTelecode) {
	return requestEndpoint('getExit', { trainNum, stationTelecode })
}

/**
 * 8. 铁路线路图数据
 * GET /mapLine
 */
export function getMapLine(train) {
	return requestEndpoint('mapLine', { train })
}

/**
 * 8.1 按车站查询线路上运行的车次（列车雷达）
 * GET /api/v3/lineTrains?station=站1&station=站2
 * @param {string[]} stations - 车站名列表
 */
export function getLineTrains(stations) {
	const list = stations || []
	return requestEndpoint('getLineTrains', { station: list })
}

/**
 * 8.2 车站交通接驳信息（交通查询）
 * GET /api/v3/stationInfo?stationCode=IZQ
 * @param {string} stationCode - 车站电报码
 */
export function getStationInfo(stationCode) {
	return requestEndpoint('getStationInfo', { stationCode })
}


/**
 * 10. 获取铁路 GeoJSON 文件列表
 * GET /getTrainTimeTable/railway/index.php
 */
export function getRailwayIndex() {
	return requestEndpoint('getTrainTimeTable/railway/index.php')
}

/**
 * 11. 获取铁路 GeoJSON 数据
 * GET /getTrainTimeTable/railway/{filename}
 */
export function getRailwayGeoJSON(filename) {
	return requestEndpoint('getTrainTimeTable/railway/' + filename, {}, { timeout: 30000 })
}

/**
 * 12. 高德地图静态图（含路线路径和标记）
 */
export function getAmapStaticMap(size, markers, paths) {
	const key = getKey('amap')
	let url = `https://restapi.amap.com/v3/staticmap?size=${size}&key=${key}`
	if (markers) url += `&markers=${encodeURIComponent(markers)}`
	if (paths) url += `&paths=${encodeURIComponent(paths)}`
	return url
}


/**
 * WGS-84 → GCJ-02 坐标转换（高德坐标拾取接口）
 *
 * 系统定位与 .travel 文件里的坐标都是 WGS-84，
 * 而高德地图、静态图与路径绘制都要求 GCJ-02，必须在前端转一次。
 * 一次最多 40 个点（接口限制），批量按批请求。
 *
 * @param {Array<{lng:number, lat:number}>} points
 * @returns {Promise<Array<{lng:number, lat:number}>>} 与入参等长、同序；失败返回原坐标
 */
export function wgs84ToGcj02(points) {
	const pts = Array.isArray(points) ? points : []
	if (!pts.length) return Promise.resolve([])

	const key = getKey('amap')
	// 没配密钥时不做转换：返回原坐标，避免整条路径消失
	if (!key) return Promise.resolve(pts.map(p => ({ lng: p.lng, lat: p.lat })))

	const CHUNK = 40
	const chunks = []
	for (let i = 0; i < pts.length; i += CHUNK) chunks.push(pts.slice(i, i + CHUNK))

	const convertOne = (list) => new Promise((resolve) => {
		const locations = list.map(p => `${p.lng},${p.lat}`).join('|')
		uni.request({
			url: 'https://restapi.amap.com/v3/assistant/coordinate/convert'
				+ `?locations=${encodeURIComponent(locations)}&coordsys=gps&output=json&key=${key}`,
			responseType: 'text',
			dataType: 'text',
			timeout: 10000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res || res.status !== '1' || !res.locations) return resolve(null)
					const out = String(res.locations).split(';').map(s => {
						const [lng, lat] = s.split(',').map(Number)
						return { lng, lat }
					})
					// 接口可能只回一个点（批量不识别时），此时不可用
					if (out.length !== list.length) return resolve(null)
					resolve(out)
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})

	return Promise.all(chunks.map(convertOne)).then(parts => {
		const out = []
		parts.forEach((part, i) => {
			if (part && part.length === chunks[i].length) out.push(...part)
			// 某批失败就保留该批原始坐标，不至于整条轨迹丢失
			else out.push(...chunks[i].map(p => ({ lng: p.lng, lat: p.lat })))
		})
		return out
	})
}

/**
 * 算路器 —— 任意两站之间的最短走行线路（CRTrainRoute）
 * GET /api/v3/stationRoute?from={站名或电报码}&to={...}&same_line=1&km={可选目标里程}
 *
 * 响应要点：
 *   distance.meters / kilometers  走行距离
 *   stations[]                    途经车站（按沿线里程升序，含 km / offsetM）
 *   geometry.coordinates          LineString [lng, lat] 数组（GCJ-02，可直接上高德地图）
 *   ferry                         跨海轮渡信息
 *   kmPlan                        指定里程规划详情，未指定为 null
 *
 * 注：该端点冷启动较慢（实测首个请求 10s+），故超时放宽到 60s。
 *
 * @param {string} from 起点站名或电报码
 * @param {string} to   终点站名或电报码
 * @param {number} [km] 目标里程（公里），留空走最短路
 * @param {number} [ver] 指定里程模式：1=整段（大概里程，默认，快）；2=微调（精确里程，慢）
 * @returns {Promise<Object|null>}
 */
export function getStationRoute(from, to, km, ver) {
	let url = 'https://next.laide.net.cn/api/v3/stationRoute'
		+ '?from=' + encodeURIComponent(from)
		+ '&to=' + encodeURIComponent(to)
		+ '&same_line=1'
	if (km) url += '&km=' + encodeURIComponent(km)
	if (ver) url += '&ver=' + encodeURIComponent(ver)
	return new Promise((resolve) => {
		uni.request({
			url,
			responseType: 'text',
			dataType: 'text',
			// 指定里程模式在服务端要跑 45s+，最慢见过 62s，
			// 超时给到 120s 以免正常请求被提前掐断
			timeout: 120000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res) {
						// 504/502 时服务端返回的是 HTML 错误页，提示更明确
						if (r.statusCode === 504) return resolve({ ok: false, error: '算路超时，请稍后重试', hint: '指定里程模式计算较慢' })
						if (r.statusCode === 502) return resolve({ ok: false, error: '算路服务暂不可用' })
						return resolve(null)
					}
					// 接口用 ok 字段表示成功，失败时带 error / hint
					if (res.ok === false) {
						return resolve({ ok: false, error: res.error || '', hint: res.hint || '', statusCode: r.statusCode })
					}
					resolve(res)
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})
}

/**
 * 算路候选模式：返回多个候选方案（all=1）
 * GET /api/v3/stationRoute?from=…&to=…&same_line=1&all=1
 */
export function getStationRouteAll(from, to) {
	const url = 'https://next.laide.net.cn/api/v3/stationRoute?from=' + encodeURIComponent(from)
		+ '&to=' + encodeURIComponent(to) + '&same_line=1' + '&all=1'
	return requestStationRouteUrl(url)
}

/**
 * 多途径站算路
 * GET /api/v3/stationRoute?stations=广州南,长沙南,武汉,北京西&same_line=1
 * @param {string[]} stations 按顺序的途径站名
 */
export function getStationRouteMulti(stations, all) {
	const names = (stations || []).map(s => String(s || '').trim()).filter(Boolean)
	if (names.length < 2) return Promise.resolve(null)
	let url = 'https://next.laide.net.cn/api/v3/stationRoute?stations=' + encodeURIComponent(names.join(','))
		+ '&same_line=1'
	if (all) url += '&all=1'
	return requestStationRouteUrl(url)
}

/** stationRoute 统一请求处理 */
function requestStationRouteUrl(url) {
	return new Promise((resolve) => {
		uni.request({
			url,
			responseType: 'text',
			dataType: 'text',
			timeout: 120000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res) {
						if (r.statusCode === 504) return resolve({ ok: false, error: '算路超时，请稍后重试' })
						if (r.statusCode === 502) return resolve({ ok: false, error: '算路服务暂不可用' })
						return resolve(null)
					}
					if (res.ok === false) return resolve({ ok: false, error: res.error || '', hint: res.hint || '', statusCode: r.statusCode })
					resolve(res)
				} catch (e) { resolve(null) }
			},
			fail: () => resolve(null)
		})
	})
}

/**
 * 全量列车实时定位 —— 一次性返回当前所有列车位置
 * GET /api/v3/allLocate
 *
 * 返回：{ time, total, trains: { [车次]: { train, status, position:{lng,lat}, ... } } }
 *   status: running 运行中 / stopping 停站中 / arrived 已到达 / not_departed 未发车
 *   position 已是 GCJ-02，可直接上高德地图，无需转换
 *
 * 数据量约 3.7MB（1.5 万趟），超时放宽到 40s。
 *
 * @returns {Promise<{time:string, total:number, trains:Object}|null>}
 */
export function getAllLocate() {
	return new Promise((resolve) => {
		uni.request({
			url: NEXT_BASE + '/allLocate',
			responseType: 'text',
			dataType: 'text',
			// 全量定位数据量很大（约 3.7MB），服务端常需 20–40 秒才返回，
			// 超时必须留足余量，否则正常请求也会被判超时。
			timeout: 90000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res || !res.trains) return resolve(null)
					resolve(res)
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})
}

/**
 * 车站车次时刻 —— 该站当天办理的全部车次
 * GET /api/v3/stationTrains?station={电报码}
 *
 * 返回：{ success, station, date, total, data: [{ station_train_code,
 *        start_station_name, end_station_name, start_time, arrive_time,
 *        stopover_time, train_style, bureau_code, ... }] }
 *
 * @param {string} telecode 电报码
 * @returns {Promise<Object|null>}
 */
export function getStationTrains(telecode) {
	const tc = String(telecode || '').trim().toUpperCase()
	if (!tc) return Promise.resolve(null)
	return new Promise((resolve) => {
		uni.request({
			url: NEXT_BASE + '/stationTrains?station=' + encodeURIComponent(tc),
			responseType: 'text',
			dataType: 'text',
			timeout: 30000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					resolve(res && res.success ? res : null)
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})
}

/**
 * 车站查询 —— 按电报码取车站信息
 *   新源：/api/v3/station?telecode={电报码}
 *   RailGo：data.railgo.zenglingkun.cn/api/station/query?telecode={电报码}
 *
 * 两者返回字段一致：telecode / name / city / province / bureau / belong /
 * pinyin / pinyinTriple / type（如 ['客','高']）。
 * 新源没有 trainList、sameCityStationList（页面未用到）。
 *
 * @param {string} telecode 电报码
 * @returns {Promise<Object|null>}
 */
export function getStationByTelecode(telecode) {
	const tc = String(telecode || '').trim().toUpperCase()
	if (!tc) return Promise.resolve(null)
	const url = currentSource() === 'railgo'
		? RAILGO_DATA_BASE + '/api/station/query?telecode=' + encodeURIComponent(tc)
		: NEXT_BASE + '/station?telecode=' + encodeURIComponent(tc)
	return new Promise((resolve) => {
		uni.request({
			url,
			responseType: 'text',
			dataType: 'text',
			timeout: 15000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					// 新源把车站放在 res.data，RailGo 同样在 res.data
					const d = (res && res.data) || null
					resolve(d && d.telecode ? d : null)
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})
}

/**
 * 车次预选 —— 按关键词联想车次
 *   新源：/api/v3/preselectTrain?keyword={关键词}
 *   RailGo：data.railgo.zenglingkun.cn/api/train/preselect?keyword={关键词}
 * 两者请求方式与返回一致：字符串数组，如 ['G1','G10','G100/G97', ...]
 *
 * @param {string} keyword
 * @returns {Promise<string[]>}
 */
export function preselectTrain(keyword) {
	const kw = String(keyword || '').trim()
	if (!kw) return Promise.resolve([])
	const base = currentSource() === 'railgo'
		? RAILGO_DATA_BASE + '/api/train/preselect'
		: NEXT_BASE + '/preselectTrain'
	return new Promise((resolve) => {
		uni.request({
			url: base + '?keyword=' + encodeURIComponent(kw),
			responseType: 'text',
			dataType: 'text',
			timeout: 15000,
			success: (r) => {
				try {
					const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					resolve(Array.isArray(d) ? d.filter(x => typeof x === 'string') : [])
				} catch (e) {
					resolve([])
				}
			},
			fail: () => resolve([])
		})
	})
}

/**
 * RailLog 车站评价
 * GET https://api.raillog.top/api/entities/station/{车站名}/reviews
 *
 * 与万花筒自己的评价分开：本函数只取 RailLog 侧的数据，
 * 在评价列表里排在万花筒评价之后展示。
 *
 * ⚠️ RailLog 未返回 CORS 头，H5 端浏览器会拦截该请求，
 * 因此网页版拿不到 RailLog 评价（App 端不受同源策略限制，正常显示）。
 * 调用方需容忍失败：拿不到时只是不展示 RailLog 部分。
 *
 * @param {string} stationName 车站中文名（如「北京南」）
 * @returns {Promise<Array>}
 */
export function getRailLogStationReviews(stationName) {
	const name = String(stationName || '').trim()
	if (!name) return Promise.resolve([])
	return railLogRequest('https://api.raillog.top/api/entities/station/' + encodeURIComponent(name) + '/reviews')
		.then((d) => (Array.isArray(d) ? d : []))
		.catch(() => [])
}

/**
 * 车站评价：读取该车站的全部评价
 * GET /api/v3/station/getEvaluate?station={电报码}
 *
 * ⚠️ 非公开接口，不得写入对外接口清单与文档。
 *
 * @param {string} station 车站电报码，如 BJP
 * @returns {Promise<Array>} 评价数组
 */
export function getStationEvaluate(station) {
	return new Promise((resolve, reject) => {
		uni.request({
			url: endpointUrl('getStationEvaluate', resolveBase('getStationEvaluate')),
			data: { station: String(station || '') },
			method: 'GET',
			timeout: 15000,
			success: (res) => {
				const d = res && res.data
				if (Array.isArray(d)) resolve(d)
				else if (d && Array.isArray(d.data)) resolve(d.data)
				else resolve([])
			},
			fail: reject
		})
	})
}

/**
 * 车站评价：提交一条评价
 * POST /api/v3/station/putEvaluate
 *
 * ⚠️ 非公开接口，不得写入对外接口清单与文档。
 *
 * @param {object} p
 *   station 车站电报码
 *   type    方面（车站服务 / 交通接驳 / 换乘体验）
 *   star    星级 0~5
 *   context 正文
 * @returns {Promise<any>}
 */
export function putStationEvaluate(p) {
	const body = p || {}
	return new Promise((resolve, reject) => {
		uni.request({
			url: endpointUrl('putStationEvaluate', resolveBase('putStationEvaluate')),
			data: {
				station: String(body.station || ''),
				type: String(body.type || ''),
				star: Number(body.star) || 0,
				context: String(body.context || '')
			},
			method: 'POST',
			header: { 'Content-Type': 'application/json' },
			timeout: 20000,
			success: (res) => {
				if (res.statusCode >= 200 && res.statusCode < 300) resolve(res.data)
				else reject(new Error('提交失败（' + res.statusCode + '）'))
			},
			fail: reject
		})
	})
}

/**
 * 版本更新列表
 * GET /api/v3/update/getUpdateInfo/list
 *
 * 返回按版本号从新到旧排列的数组，每项：
 *   { ver: 1200, verName: '1.2.0', changeLog: '...',
 *     app: { android: url|'--', ios: url|'--', windows: ..., macros: ... } }
 * 某端未提供安装包时对应字段为 '--'。
 *
 * @returns {Promise<Array>}
 */
export function getUpdateList() {
	return new Promise((resolve, reject) => {
		uni.request({
			url: NEXT_BASE + '/update/getUpdateInfo/list',
			method: 'GET',
			timeout: 15000,
			success: (res) => {
				const d = res && res.data
				if (Array.isArray(d)) {
					resolve(d)
				} else {
					reject(new Error('更新列表格式异常'))
				}
			},
			fail: reject
		})
	})
}

/**
 * 车站 TMISM 码（机器码前 5 位）
 * GET /api/v3/tmis?station=站名
 *
 * 实测返回：[{ "station": "北京南", "tmis": 10010 }]
 * tmis 已是数字，需补零到 5 位（如 10010 / 66100）。
 *
 * @param {string} station 车站名（可带/不带「站」后缀）
 * @returns {Promise<string>} 5 位 TMISM，取不到时返回空串
 */
export function getTmism(station) {
	const name = String(station || '').trim()
	if (!name) return Promise.resolve('')
	return new Promise((resolve) => {
		uni.request({
			url: NEXT_BASE + '/tmis',
			method: 'GET',
			data: { station: name },
			timeout: 10000,
			success: (res) => {
				const d = res && res.data
				if (!Array.isArray(d) || !d.length) { resolve(''); return }
				// 优先取站名完全匹配的一项
				const hit = d.find(x => x && String(x.station || '').trim() === name) || d[0]
				const raw = hit && hit.tmis != null ? String(hit.tmis).replace(/\D/g, '') : ''
				resolve(raw ? raw.slice(-5).padStart(5, '0') : '')
			},
			fail: () => resolve('')
		})
	})
}

/**
 * 随机车次（RailGo）—— 原为纪念车票定制
 * GET data.railgo.zenglingkun.cn/api/lucky
 * 返回：{ number, fromStation: {name}, toStation: {name}, departTime }
 *
 * @returns {Promise<{trainNo:string, startStation:string, endStation:string, departTime:string}|null>}
 */
export function getLuckyTrain() {
	return new Promise((resolve) => {
		uni.request({
			url: RAILGO_DATA_BASE + '/api/lucky',
			responseType: 'text',
			dataType: 'text',
			timeout: 15000,
			success: (r) => {
				try {
					const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!d || !d.number) return resolve(null)
					resolve({
						trainNo: d.number,
						startStation: (d.fromStation && d.fromStation.name) || '',
						endStation: (d.toStation && d.toStation.name) || '',
						departTime: d.departTime || ''
					})
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})
}

/**
 * 算路器（RailGo）—— 按途经站推算线路
 * POST /api/v2/resolveTimetable?fromStation=&toStation=
 * body: { stops: [{ station: "站名" }, ...] }  至少两站
 *
 * 返回：segments（分段线路）、stations/stationMileages（沿线站与里程）、
 *       points（线路几何 [lat, lng]）、totalMileageKm、trackCoverage 等。
 * 适配成算路器页面期望的结构（与 getStationRoute 同构）。
 *
 * @param {string} from 起点站
 * @param {string} to   终点站
 * @param {string[]} [stops] 途经站（不含起讫点时自动补在两端）
 */
export function resolveTimetable(from, to, stops) {
	const mid = Array.isArray(stops) ? stops.filter(Boolean) : []
	// 起讫点必须都在 stops 里，否则服务端会报错
	const list = [from, ...mid.filter(s => s !== from && s !== to), to]
	const body = { stops: list.map(s => ({ station: s })) }
	const url = 'https://next.railgo.zenglingkun.cn/api/v2/resolveTimetable'
		+ '?fromStation=' + encodeURIComponent(from)
		+ '&toStation=' + encodeURIComponent(to)

	return new Promise((resolve) => {
		uni.request({
			url,
			method: 'POST',
			header: { 'Content-Type': 'application/json' },
			data: body,
			responseType: 'text',
			dataType: 'text',
			timeout: 90000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res || !res.success) {
						return resolve({
							ok: false,
							error: (res && res.msg) || '算路失败',
							hint: ''
						})
					}
					resolve(adaptResolve(res.data || {}, from, to))
				} catch (e) {
					resolve({ ok: false, error: '算路结果解析失败', hint: '' })
				}
			},
			fail: () => resolve({ ok: false, error: '网络异常，请稍后重试', hint: '' })
		})
	})
}

/**
 * RailGo 算路结果 → 算路器页面结构
 *   points 是 [lat, lng]，页面与高德静态图要 [lng, lat]，此处统一换序
 */
function adaptResolve(d, from, to) {
	const stations = d.stations || []
	const mileages = d.stationMileages || []
	// 沿线站点：里程升序（服务端已排好），补上 km 字段
	const list = stations.map((name, i) => ({
		code: '',
		name,
		km: Number(mileages[i] || 0)
	}))
	// 线路几何：RailGo 给 [lat, lng]，这里转成 GeoJSON 的 [lng, lat]
	const coords = (d.points || []).map(p => (Array.isArray(p) ? [Number(p[1]), Number(p[0])] : null)).filter(Boolean)
	return {
		ok: true,
		source: 'railgo',
		from: { name: from },
		to: { name: to },
		distance: {
			kilometers: Number(d.totalMileageKm || 0),
			meters: Number(d.totalMileageKm || 0) * 1000
		},
		stationCount: list.length,
		stations: list,
		geometry: { type: 'LineString', coordinates: coords },
		nodeCount: Number(d.pointCount || coords.length),
		kmPlan: null,
		ferry: { hasFerry: false, km: 0, segments: [] },
		segments: d.segments || [],
		inferenceLog: d.inferenceLog || [],
		trackCoverage: d.trackCoverage,
		missingLegs: d.missingLegs || [],
		warnings: []
	}
}

/**
 * 车站开售时间 —— 自有数据源
 * GET /api/v3/stationSaleTimeInfo   （返回全部车站，约 3149 条 / 800KB，忽略入参）
 *
 * 返回项：{ bureau_code, station_name, station_telecode, sale_time, ... }
 * sale_time 为 4 位字符串，如 "1630" 表示每日 16:30 起售。
 */
export function getStationSaleTimeInfo() {
	return requestEndpoint('getStationSaleTimeInfo')
}

/** 铁路局代码 → 名称 */
export const BUREAU_NAMES = {
	B: '哈尔滨局', C: '呼和浩特局', F: '郑州局', G: '南昌局', H: '上海局',
	I: '边境口岸', J: '兰州局', K: '济南局', M: '昆明局', N: '武汉局',
	O: '青藏铁路公司', P: '北京局', Q: '广铁集团', R: '乌鲁木齐局', T: '沈阳局',
	U: '广东城际铁路公司', V: '太原局', W: '成都局', X: '香港铁路公司',
	Y: '西安局', Z: '南宁局'
}

/** 路局简码 → 简称（如 B → 哈局） */
export const BUREAU_SHORT_NAMES = {
	B: '哈局', C: '呼局', F: '郑局', G: '南局', H: '上局',
	I: '口岸', J: '兰局', K: '济局', M: '昆局', N: '武局',
	O: '青藏', P: '京局', Q: '广铁', R: '乌局', T: '沈局',
	U: '广东城际', V: '太局', W: '成局', X: '港铁',
	Y: '西局', Z: '宁局'
}

/**
 * 路局中文名 → 代码
 * static/bureaus 下的 logo 以代码命名（App 打包不接受中文文件名）
 * 例：'北京局' → 'P'，对应 /static/bureaus/P.jpg
 */
export const BUREAU_CODES = Object.keys(BUREAU_NAMES).reduce((acc, code) => {
	acc[BUREAU_NAMES[code]] = code
	return acc
}, {})

/**
 * 路局备注（号段来历等，供设置页/文档展示）
 * 「-」（国际联运）实际不使用，故不列入上表。
 */
export const BUREAU_NOTES = {
	I: '实际作为转义字符，不作常规使用',
	U: '原归属上海局徐州分局，铁路分局建制撤销后号段清空，后由广东城际接手使用',
	X: '原归属齐齐哈尔局，并入哈尔滨局后号段清空，后由港铁接手使用'
}

/**
 * 是否为已改名的车站
 *
 * 数据源中 bureau_code 为空即表示该站已改名：原站名对应的记录不再
 * 归属任何路局，station_telecode 也一并为空（电报码随旧站名作废）。
 */
export function isRenamedStation(item) {
	return !String((item && item.bureau_code) || '').trim()
}

/** 取路局全称；未收录的代码返回空串 */
export function bureauName(code) {
	return BUREAU_NAMES[String(code || '').trim().toUpperCase()] || ''
}

/** 取路局简称；未收录时回退为全称 */
export function bureauShortName(code) {
	const c = String(code || '').trim().toUpperCase()
	return BUREAU_SHORT_NAMES[c] || BUREAU_NAMES[c] || ''
}

/** "1630" → "16:30" */
export function formatSaleTime(t) {
	const s = String(t || '').trim()
	if (!/^\d{4}$/.test(s)) return s || '—'
	return s.slice(0, 2) + ':' + s.slice(2)
}


/**
 * 按日期查询车次担当车组 —— 自有数据源
 * GET /api/v3/emu?train={车次}&date={YYYYMMDD}
 *
 * 与 getTrainData 的区别：本端点支持日期，同一车次在不同日期的担当
 * 车组可能不同（例：G1 在 20261016 为 CR400BF-A-5057，20261017 为
 * CR400BF-A-5059）。getTrainData 不接受 date，只返回当前记录。
 *
 * 注意：日期格式必须是 8 位 YYYYMMDD；服务端数据只覆盖近期，
 * 超出范围的日期会回退到最近可用日期（见返回的 metadata.date_used）。
 *
 * @param {string} train 车次号
 * @param {string} [date] 日期，'YYYY-MM-DD' 或 'YYYYMMDD'
 * @returns {Promise<{trainSet: string, date: string, dateUsed: string}>}
 */
export function getTrainInfoByDate(train, date) {
	const day = String(date || '').replace(/-/g, '')
	// RailGo 源：复用 emu/query（已带日期过滤），返回结构由适配器统一
	if (currentSource() === 'railgo') {
		return getTrainData('train', train, date).then(r => {
			const one = (r && r.single) || (r && r.list && r.list[0])
			if (!one || !one.trainSet) return null
			return { trainSet: one.trainSet, date: one.date || day, dateUsed: one.date || day }
		})
	}
	let url = NEXT_BASE + '/emu?train=' + encodeURIComponent(train)
	if (/^\d{8}$/.test(day)) url += '&date=' + day
	return new Promise((resolve) => {
		uni.request({
			url,
			responseType: 'text',
			timeout: 15000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res || !res.success || !res.data) return resolve(null)
					resolve({
						trainSet: res.data.carGroup || '',
						date: res.data.date || '',
						dateUsed: (res.metadata && res.metadata.date_used) || res.data.date || ''
					})
				} catch (e) {
					resolve(null)
				}
			},
			fail: () => resolve(null)
		})
	})
}

/** 'YYYY-MM-DD' → 'YYYYMMDD' */
export function compactDate(d) {
	return String(d || '').replace(/-/g, '')
}

/** 今天，'YYYY-MM-DD' */
export function todayStr() {
	const d = new Date()
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * 车组运用数据（车次 ↔ 车组号 担当关系）— 自有数据源
 * GET /api/v3/emu?train={车次}&date={YYYYMMDD}   按车次查
 * GET /api/v3/emu?tn={车组号}&date={YYYYMMDD}    按车组查
 *
 * 注意参数名不同：按车次查用 train，按车组查必须用 tn。
 * 传错参数会报「未找到车次」/「缺少 train 参数」，不会自动识别。
 *
 * 返回形态：
 *   传车次 → data 为对象 { train, carGroup, date }
 *   传车组 → data 为数组 [{ train, carGroup, date }, ...]
 *
 * @param {'train'|'emu'} mode
 * @param {string} value 车次号或车组号
 * @param {string} date  可选，'YYYY-MM-DD' 或 'YYYYMMDD'
 * @returns {Promise<{list: Array, single: Object|null}>}
 */
export function getTrainData(mode, value, date) {
	// RailGo 源：统查 emu/query，返回体由 emuQuery 适配器转成 { list, single }
	if (currentSource() === 'railgo') {
		return requestEndpoint('emuQuery', { keyword: value, date }, { mode })
	}
	const key = mode === 'emu' ? 'tn' : 'train'
	const day = String(date || '').replace(/-/g, '')
	let url = NEXT_BASE + '/emu?' + key + '=' + encodeURIComponent(value)
	if (/^\d{8}$/.test(day)) url += '&date=' + day
	return new Promise((resolve) => {
		uni.request({
			url,
			responseType: 'text',
			timeout: 15000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!res || !res.success) return resolve({ list: [], single: null })
					// 字段名统一为 trainSet，方便页面复用
					const norm = (o) => (o ? { train: o.train, trainSet: o.carGroup || '', date: o.date || '' } : null)
					const data = res.data
					if (Array.isArray(data)) return resolve({ list: data.map(norm).filter(Boolean), single: null })
					return resolve({ list: data ? [norm(data)] : [], single: norm(data) })
				} catch (e) {
					resolve({ list: [], single: null })
				}
			},
			fail: () => resolve({ list: [], single: null })
		})
	})
}

/**
 * 查询某车次在指定车站的发车时间
 *
 * 二维码里不含发车时间（那是时刻表数据），扫码导入时用它补全。
 * 走车次时刻表接口，在 stops 里定位发车站，取 depart_time；
 * 始发站没有 depart_time 时退用 arrive_time。
 *
 * @param {string} train  车次号，如 C7680
 * @param {string} date   乘车日期（当前不参与查询，保留参数位）
 * @param {string} station 车站名，如 珠海（可带「站」字）
 * @returns {Promise<string>} 'HH:MM'，取不到返回空串
 */
export async function getTrainDepartTime(train, date, station) {
	const tn = String(train || '').trim()
	if (!tn) return ''
	try {
		// 注意：该接口带 date 时会返回 code -3（票面日期往往超出可查范围），
		// 不传日期走最新时刻表，发车时间对固定车次是稳定的。
		const r = await getTrainTimeTable(tn, '')
		const d = (r && r.code === 0 && r.data) ? r.data : null
		const stops = (d && d.stops) || []
		if (!stops.length) return ''
		const norm = (v) => String(v || '').replace(/站$/, '').trim()
		const want = norm(station)
		// 定位发车站；找不到时退回第一站（始发）
		let stop = stops[0]
		if (want) {
			const hit = stops.find((x) => norm(x.station_name) === want)
			if (hit) stop = hit
			else return ''
		}
		const t = String(stop.depart_time || stop.arrive_time || '').trim()
		return /^\d{1,2}:\d{2}$/.test(t) ? t : ''
	} catch (e) {
		return ''
	}
}

/**
 * 查询某车次的担当车组号
 * @param {string} train
 * @returns {Promise<string>}
 */
export async function getTrainSetOfTrain(train, date) {
	const res = await getTrainData('train', train, date)
	if (res.single && res.single.trainSet) return res.single.trainSet
	return (res.list[0] && res.list[0].trainSet) || ''
}

/**
 * 查询某车组担当的全部车次
 * @param {string} trainSet 车组号，如 CR400BF-A-5054
 * @returns {Promise<Array>}
 */
export async function getTrainsOfTrainSet(trainSet, date) {
	const res = await getTrainData('emu', trainSet, date)
	return res.list
}


/**
 * 列车（车组）资料 —— 自有数据源 /12306/train/
 *
 * 目录约定：
 *   /12306/train/{车型}/carInfo.json   列车信息（编组/长度/定员/时速/餐车…）
 *   /12306/train/{车型}/carPic.png     列车大图
 *   /12306/train/{车组号}/{0-7}.png    车厢图（按标号取，缺图时跳过）
 *
 * 其中 carInfo.json 的 pictureUrl 为 MD5 文件名，实际图片地址是
 *   https://wifi.12306.cn/resourcecenter/cateringimages/{md5}.png
 */

const RAILWAY_ASSET_BASE = 'https://next.laide.net.cn/12306/train'
const CATERING_BASE = 'https://wifi.12306.cn/resourcecenter/cateringimages'

/** 车型（去掉车组序号与短横线）：CR400BF-A-5061 → CR400BF-A */
export function carModelOf(trainSet) {
	const s = String(trainSet || '').trim()
	const m = s.match(/^(.*?)-?\d+$/)
	return m ? m[1] : s
}

/** 列车信息 JSON 地址 */
export function carInfoUrl(trainSet) {
	return `${RAILWAY_ASSET_BASE}/${encodeURIComponent(carModelOf(trainSet))}/carInfo.json`
}

/**
 * 列车大图地址
 * RailGo 源没有可拼的固定路径（图片地址由 getCoachPic 返回），返回空串，
 * 由调用方使用 getTrainSetInfo 得到的 carPic。
 */
export function carPicUrl(trainSet) {
	if (currentSource() === 'railgo') return ''
	return `${RAILWAY_ASSET_BASE}/${encodeURIComponent(carModelOf(trainSet))}/carPic.png`
}

/** 车厢图地址：index 0~7 */
/** 车厢图地址：按车型取，index 为车厢序号（从 0 开始） */
export function carDiagramUrl(trainSet, index) {
	return `${RAILWAY_ASSET_BASE}/${encodeURIComponent(carModelOf(trainSet))}/${index}.png`
}

/** 车型 → 编组节数 的内存缓存（本次会话内有效） */
const formationCache = {}

/**
 * 编组车厢数探测
 *
 * 首选 carInfo.json 里的「列车编组」字段（pictureValue 形如 "16辆"）——
 * 该文件与 API 同域，跨域可读，且一次请求就能拿到全部资料。
 *
 * 拿不到时退回图片探测，图片按序号命名、序号从 0 开始，N 编组共 N 张图：
 *   8 编组  → 0.png ~ 7.png
 *   16 编组 → 0.png ~ 15.png
 *   17 编组 → 0.png ~ 16.png
 * 即 16.png 存在 → 17 编组，15.png 存在 → 16 编组，都不存在 → 8 编组。
 *
 * 注意：图片目录不带 CORS 头，浏览器端跨域时探测会失败，
 * 因此正常路径必须走 carInfo.json；探测仅作非浏览器端的兜底。
 *
 * @param {string} trainSet 车组号
 * @returns {Promise<number>} 编组节数（8 | 16 | 17）
 */
export async function detectFormation(trainSet) {
	const model = carModelOf(trainSet)
	if (!model) return 8
	// 同一车型的编组固定，探测结果按车型缓存，避免每个车组重复请求
	if (formationCache[model] !== undefined) return formationCache[model]

	// 首选：carInfo.json 的「列车编组」
	const fromInfo = await formationFromCarInfo(model)
	if (fromInfo) {
		formationCache[model] = fromInfo
		return fromInfo
	}

	// 兜底：探测末张图是否存在
	const exists = (n) => new Promise((resolve) => {
		uni.request({
			url: `${RAILWAY_ASSET_BASE}/${encodeURIComponent(model)}/${n}.png`,
			method: 'HEAD',
			responseType: 'text',   // 避免 404 响应体被当 JSON 解析
			dataType: 'text',
			timeout: 8000,
			success: (r) => resolve(r.statusCode === 200),
			fail: () => resolve(false)
		})
	})

	let n = 8
	if (await exists(16)) n = 17
	else if (await exists(15)) n = 16

	formationCache[model] = n
	return n
}

/**
 * 从 carInfo.json 读取编组节数
 * 「列车编组」条目的 pictureValue 形如 "16辆"，取其中的数字即可。
 * @returns {Promise<number>} 读不到时返回 0
 */
function formationFromCarInfo(model) {
	return new Promise((resolve) => {
		uni.request({
			url: `${RAILWAY_ASSET_BASE}/${encodeURIComponent(model)}/carInfo.json`,
			responseType: 'text',
			dataType: 'text',
			timeout: 10000,
			success: (r) => {
				try {
					const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					if (!Array.isArray(d)) return resolve(0)
					const row = d.find(x => x && x.pictureName === '列车编组')
					const m = /(\d+)/.exec(String((row && row.pictureValue) || ''))
					resolve(m ? Number(m[1]) : 0)
				} catch (e) {
					resolve(0)
				}
			},
			fail: () => resolve(0)
		})
	})
}

/**
 * 生成某车型全部车厢图地址
 * @param {string} trainSet
 * @param {number} count 编组节数
 */
export function carDiagramUrls(trainSet, count) {
	const out = []
	for (let i = 0; i < count; i++) out.push(carDiagramUrl(trainSet, i))
	return out
}

/** carInfo 的 pictureUrl（MD5 文件名）→ 12306 实际图片地址 */
export function cateringImageUrl(pictureUrl) {
	const md5 = String(pictureUrl || '').trim()
	if (!md5) return ''
	if (/^https?:\/\//.test(md5)) return md5
	return `${CATERING_BASE}/${md5.replace(/\.png$/i, '')}.png`
}

/**
 * 拉取车组资料：carInfo.json + 车厢图地址
 *
 * 车厢图按约定直接生成 0~7 的地址，不做存在性探测
 * （HEAD 请求在 App/小程序端支持不稳定，且会带来 8 个多余请求；
 *   个别标号缺图时交由 <image> 的 error 事件处理）。
 *
 * @param {string} trainSet 车组号，如 CR400BF-A-5061
 * @returns {Promise<{info: Array, diagrams: string[], carPic: string}>}
 */
export async function getTrainSetInfo(trainSet, trainNo) {
	const set = String(trainSet || '').trim()
	if (!set) return { info: [], diagrams: [], carPic: '', formation: 0 }

	// RailGo 源：一次 getCoachPic 就能拿到资料 + 车厢图 + 外观图
	// 该接口只认车次号，故优先传 trainNo
	if (currentSource() === 'railgo') {
		return railgoTrainSetInfo(trainNo || set)
	}

	// carInfo.json 同时提供资料与编组节数，只请求一次
	const info = await fetchCarInfo(set)
	let count = formationOfInfo(info)
	if (!count) {
		// carInfo 里没有编组字段时才退回探测（按车型缓存）
		count = await detectFormation(set)
	} else {
		formationCache[carModelOf(set)] = count
	}

	return {
		info,
		diagrams: carDiagramUrls(set, count || 8),
		carPic: carPicUrl(set),
		formation: count || 0
	}
}

/**
 * RailGo 车组资料：GET rg-api.zenglingkun.cn/api/v2/getCoachPic?train={车次号}
 *
 * 注意：该接口只认车次号（train），传车组号会返回空的 coachPicList。
 *
 * 返回 data：
 *   carInfo           车组资料（与自有 carInfo.json 同构，item.pictureUrl 是完整 URL）
 *   coachPicList      车厢图，长度即编组节数
 *   carPic            列车外观大图
 *   coachDetailPicList 车厢内部详情图
 *   carCode / carType / trainStyle
 *
 * 适配成与自有源相同的 { info, diagrams, carPic, formation }。
 * @param {string} query 车次号（RailGo 只认车次号）
 */
function railgoTrainSetInfo(query) {
	return new Promise((resolve) => {
		uni.request({
			url: RAILGO_BASE + '/api/v2/getCoachPic?train=' + encodeURIComponent(query),
			responseType: 'text',
			dataType: 'text',
			timeout: 20000,
			success: (r) => {
				try {
					const res = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					const d = (res && res.success !== false && res.data) || null
					if (!d) return resolve({ info: [], diagrams: [], carPic: '', formation: 0 })

					const sortByOrder = (arr) => (Array.isArray(arr) ? arr.slice() : [])
						.sort((a, b) => (a.picOrder || 0) - (b.picOrder || 0))

					// 资料：pictureUrl 已是完整地址，直接可用
					const info = sortByOrder(d.carInfo)
					// 车厢图：每条一个 URL，长度就是编组节数
					const diagrams = sortByOrder(d.coachPicList)
						.map(x => x.pictureUrl)
						.filter(Boolean)
					// 编组节数：优先用车厢图数量，其次读「列车编组」字段
					let formation = diagrams.length || formationOfInfo(info) || 0
					// 注意：这里必须用本函数的参数 query，不能误用外层的 set
					if (formation) formationCache[carModelOf(query)] = formation

					resolve({
						info,
						diagrams,
						carPic: d.carPic || '',
						formation,
						// RailGo 额外提供：车厢内部详情图、车型
						detailPics: sortByOrder(d.coachDetailPicList),
						carType: d.carType || '',
						carCode: d.carCode || ''
					})
				} catch (e) {
					resolve({ info: [], diagrams: [], carPic: '', formation: 0 })
				}
			},
			fail: () => resolve({ info: [], diagrams: [], carPic: '', formation: 0 })
		})
	})
}

/** 拉 carInfo.json，按 picOrder 排序；失败返回空数组 */
function fetchCarInfo(trainSet) {
	return new Promise((resolve) => {
		uni.request({
			url: carInfoUrl(trainSet),
			responseType: 'text',
			dataType: 'text',
			timeout: 15000,
			success: (r) => {
				try {
					const d = typeof r.data === 'string' ? JSON.parse(r.data) : r.data
					resolve(Array.isArray(d) ? d.slice().sort((a, b) => (a.picOrder || 0) - (b.picOrder || 0)) : [])
				} catch (e) { resolve([]) }
			},
			fail: () => resolve([])
		})
	})
}

/** 从已拉到的 carInfo 数组里取编组节数，读不到返回 0 */
function formationOfInfo(info) {
	if (!Array.isArray(info)) return 0
	const row = info.find(x => x && x.pictureName === '列车编组')
	const m = /(\d+)/.exec(String((row && row.pictureValue) || ''))
	return m ? Number(m[1]) : 0
}

/**
 * 车次综合信息（时刻表 + 停台 + 线路 + 实时位置 + 担当车组）
 *
 * 全部为自有数据源，各子项互不阻塞：任一失败只影响对应区块。
 *
 * @param {string} train 车次号，如 G1
 * @param {string} [date] 日期 YYYY-MM-DD，默认今天
 */
export async function getTrainDetail(train, date, onPartial) {
	const trainNo = String(train || '').trim().toUpperCase()
	const d = date ? new Date(date) : new Date()
	const day = date || `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

	const result = {
		train: trainNo,
		date: day,
		timetable: null,
		platformMap: {},
		line: null,
		locate: null,
		trainSet: '',
		trainSetTrains: []
	}

	// 四个接口互相独立，各自返回后立刻通过 onPartial 回传，
	// 让页面能分步渲染，而不是等最慢的一个（实测冷缓存下可达 10s+）
	const emit = (patch) => {
		if (!onPartial) return
		try { onPartial(patch) } catch (e) {}
	}

	const [tt, line, loc, td] = await Promise.all([
		getTrainTimeTable(trainNo, day).catch(() => null).then(r => {
			const v = (r && r.code === 0 && r.data) ? r.data : null
			if (v) emit({ timetable: v })
			return v
		}),
		getMapLine(trainNo).catch(() => null).then(r => {
			const v = (r && r.success && r.data) ? r.data : null
			if (v) emit({ line: v })
			return v
		}),
		getTrainLocate(trainNo).catch(() => null).then(r => {
			const v = (r && r.code === 0) ? (r.data || null) : null
			if (v) emit({ locate: v })
			return v
		}),
		// 担当车组按日期查询：getTrainData 不支持 date，
		// 同一车次不同日期的车组可能不同，必须走 getTrainInfo
		getTrainInfoByDate(trainNo, day).then(r => {
			const v = (r && r.trainSet) || ''
			if (v) emit({ trainSet: v })
			return v
		})
	])

	result.timetable = tt
	result.line = line
	result.locate = loc
	result.trainSet = td

	// 停台查询需要先下载整张车站表（约 167KB），耗时可观，
	// 不在主流程里做，由页面单独调用 getPlatformMap() 异步补充。

	// 该车组担当的全部车次（独立补充，不阻塞主体）
	// 必须带上查询日期：RailGo 返回的是多日运行记录，不传日期会混在一起
	if (result.trainSet) {
		result.trainSetTrains = await getTrainsOfTrainSet(result.trainSet, day)
	}

	return result
}

/**
 * 停台查询（独立于主流程）
 *
 * 需要车站中文名 → 电报码，而电报码来自整张车站表（约 167KB）。
 * 因此这里单独调用，让页面主体先渲染，停台后到后填。
 *
 * @param {string} trainNo
 * @param {Array} stops 时刻表站点列表
 * @returns {Promise<Object>} { 站名: { platform, entrance, exit } }
 */
export async function getPlatformMap(trainNo, stops) {
	if (!trainNo || !stops || !stops.length) return {}
	return fetchPlatforms(trainNo, stops)
}

/**
 * 批量查询某车次在各站的停靠站台
 */
async function fetchPlatforms(trainNo, stops) {
	const map = {}
	await Promise.all(stops.map(async (stop) => {
		const name = stop && stop.station_name
		if (!name || map[name]) return
		try {
			const telecode = await getTelecode(name)
			if (!telecode) return
			const res = await getExit(trainNo, telecode)
			if (res && res.success && res.data) {
				map[name] = {
					platform: res.data.platform || '',
					entrance: res.data.entrance || [],
					exit: res.data.exit || []
				}
			}
		} catch (e) {}
	}))
	return map
}

/**
 * 解析车站代码数据
 */
export function parseStationCode(rawData) {
	if (!Array.isArray(rawData)) return []
	return rawData.map(item => {
		const parts = item.split('|')
		return {
			code: parts[0] ? parts[0].replace('@', '') : '',
			name: parts[1] || '',
			telecode: parts[2] || '',
			pinyin: parts[3] || '',
			abbr: parts[4] || '',
			cityCode: parts[6] || '',
			city: parts[7] || ''
		}
	})
}

/**
 * 13. 列车广播 TTS 语音合成 - 讯飞（自有接口，始终走新源）
 */
export function getTrainBroadcastUrl(text, opts = {}) {
	const _t = Date.now()
	const speed = opts.speed ? '&speed=' + opts.speed : ''
	const pitch = opts.pitch ? '&pitch=' + opts.pitch : ''
	return NEXT_BASE + '/xiaoyanTTS?context=' + encodeURIComponent(text) + speed + pitch + '&_t=' + _t
}

/**
 * 易程 / 北海 / 京张 广播 TTS
 * GET /api/v3/tts?text=...&type=yicheng|beihai|jingzhang
 */
export function getTypedBroadcastUrl(text, type) {
	const t = String(type || 'yicheng')
	return NEXT_BASE + '/tts?text=' + encodeURIComponent(String(text || '')) + '&type=' + encodeURIComponent(t) + '&_t=' + Date.now()
}

/**
 * 问铁铁 Agent 对话
 * POST /api/v3/askTietie
 *
 * Authorization: Bearer <tietie access_token>
 * body: { messages, state }
 * 返回：{ ok, reply, need, state, plans, actions, usage, quota }
 */
export function askTietie(messages, state, accessToken) {
	return new Promise((resolve) => {
		uni.request({
			url: NEXT_BASE + '/askTietie',
			method: 'POST',
			header: {
				'content-type': 'application/json',
				'Authorization': 'Bearer ' + String(accessToken || '')
			},
			data: { messages: messages || [], state: state || {} },
			timeout: 100000,
			success: (r) => {
				let d = r.data
				if (typeof d === 'string') {
					try { d = JSON.parse(d) } catch (e) { d = null }
				}
				if (r.statusCode === 200 && d && d.ok !== false) return resolve(Object.assign({ ok: true }, d))
				resolve(Object.assign({
					ok: false,
					code: (d && d.code) || (r.statusCode === 401 ? 'TIETIE_AUTH_REQUIRED' : 'AI_UNAVAILABLE'),
					message: (d && (d.message || d.msg)) || '网络异常',
					statusCode: r.statusCode || 0
				}, d || {}))
			},
			fail: () => resolve({ ok: false, code: 'AI_UNAVAILABLE', message: '网络异常', statusCode: 0 })
		})
	})
}

/** 解析 SSE 文本流：把所有 data: 事件 JSON 回调出去 */
function createSseParser(onEvent) {
	let buf = ''
	function handleBlock(block) {
		let payload = ''
		block.split('\n').forEach((line) => {
			if (line.indexOf('data:') !== 0) return
			payload += line.slice(5).replace(/^ /, '')
		})
		if (!payload) return
		try {
			const ev = JSON.parse(payload)
			if (ev && typeof onEvent === 'function') onEvent(ev)
		} catch (e) {}
	}
	return {
		push(text) {
			buf += String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n')
			let i
			while ((i = buf.indexOf('\n\n')) >= 0) {
				const block = buf.slice(0, i)
				buf = buf.slice(i + 2)
				handleBlock(block)
			}
		},
		flush() {
			if (buf.trim()) handleBlock(buf)
			buf = ''
		}
	}
}

function sseErrorResult(statusCode, data, raw) {
	let d = data
	if (!d && raw) {
		try { d = JSON.parse(raw) } catch (e) { d = null }
	}
	const code = (d && d.code) || (statusCode === 401 ? 'TIETIE_AUTH_REQUIRED' : (statusCode === 429 ? 'AI_QUOTA_EXCEEDED' : 'AI_UNAVAILABLE'))
	return Object.assign({
		ok: false,
		code,
		message: (d && (d.message || d.msg)) || (statusCode === 429 ? '今日免费额度已用完，充值后可继续使用' : '网络异常'),
		statusCode: statusCode || 0
	}, d || {})
}

/**
 * 问铁铁 SSE 流式对话
 * POST /api/v3/askTietie
 * Accept: text/event-stream
 *
 * onEvent(ev) 会收到 reasoning / tool / delta 事件；final 事件由 Promise 返回完整 data。
 * 返回：与 askTietie 相同的完整结果对象（ok/reply/plans/usage/quota...）
 *
 * H5 用 fetch + ReadableStream；App 用 uni.request 的 enableChunked + onChunkReceived。
 */
export function askTietieStream(messages, state, accessToken, onEvent) {
	const url = NEXT_BASE + '/askTietie'
	const token = String(accessToken || '')
	const body = { messages: messages || [], state: state || {}, stream: true }
	const headers = {
		'Content-Type': 'application/json',
		'Accept': 'text/event-stream',
		'Authorization': 'Bearer ' + token
	}
	let finalData = null
	let streamError = null
	let sawEvent = false
	const parser = createSseParser((ev) => {
		sawEvent = true
		if (ev && ev.type === 'final') {
			finalData = ev.data || null
			return
		}
		if (ev && ev.type === 'error') {
			streamError = {
				ok: false,
				code: ev.code || (ev.data && ev.data.code) || 'AI_UNAVAILABLE',
				message: ev.message || (ev.data && ev.data.message) || '网络异常',
				statusCode: 0
			}
			return
		}
		if (typeof onEvent === 'function') onEvent(ev)
	})

	// #ifdef H5
	return new Promise((resolve) => {
		const run = async () => {
			let resp
			try {
				resp = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) })
			} catch (e) {
				return resolve({ ok: false, code: 'AI_UNAVAILABLE', message: '网络异常', statusCode: 0 })
			}
			const ct = String((resp.headers && resp.headers.get('content-type')) || '').toLowerCase()
			if (ct.indexOf('text/event-stream') < 0) {
				let raw = ''
				let d = null
				try { raw = await resp.text() } catch (e) {}
				try { d = raw ? JSON.parse(raw) : null } catch (e) {}
				return resolve(sseErrorResult(resp.status, d, raw))
			}
			const reader = resp.body && resp.body.getReader ? resp.body.getReader() : null
			if (!reader) return resolve({ ok: false, code: 'AI_UNAVAILABLE', message: '网络异常', statusCode: resp.status || 0 })
			const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null
			try {
				while (true) {
					const r = await reader.read()
					if (r.value) {
						const text = decoder ? decoder.decode(r.value, { stream: true }) : ''
						parser.push(text)
						if (finalData || streamError) { try { reader.cancel() } catch (e) {}; break }
					}
					if (r.done) break
				}
				if (!finalData && decoder) {
					const tail = decoder.decode()
					if (tail) parser.push(tail)
				}
				parser.flush()
				if (streamError) return resolve(streamError)
				if (finalData) return resolve(finalData)
				return resolve({ ok: false, code: 'AI_UNAVAILABLE', message: '网络异常', statusCode: resp.status || 0 })
			} catch (e) {
				return resolve({ ok: false, code: 'AI_UNAVAILABLE', message: '网络异常', statusCode: 0 })
			}
		}
		run()
	})
	// #endif

	// #ifdef APP-PLUS
	return new Promise((resolve) => {
		let settled = false
		let rawText = ''
		let gotChunk = false
		let decoder = null
		try { decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8') : null } catch (e) {}
		const finish = (v) => {
			if (settled) return
			settled = true
			resolve(v)
		}
		const decode = (data, stream) => {
			if (typeof data === 'string') return data
			let bytes = null
			try {
				if (data instanceof ArrayBuffer) bytes = new Uint8Array(data)
				else if (data && data.buffer) bytes = new Uint8Array(data.buffer, data.byteOffset || 0, data.byteLength || data.buffer.byteLength || 0)
			} catch (e) {}
			if (!bytes) return ''
			if (decoder) { try { return decoder.decode(bytes, { stream: stream !== false }) } catch (e) {} }
			try {
				let str = ''
				for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i])
				return decodeURIComponent(escape(str))
			} catch (e) { return '' }
		}
		const task = uni.request({
			url,
			method: 'POST',
			header: headers,
			data: JSON.stringify(body),
			enableChunked: true,
			responseType: 'text',
			timeout: 120000,
			success: (r) => {
				if (!gotChunk && r.data) {
					gotChunk = true
					rawText += decode(r.data, false)
					parser.push(decode(r.data, false))
				}
				if (streamError) { finish(streamError); return }
				if (finalData) { finish(finalData); return }
				parser.flush()
				if (streamError) { finish(streamError); return }
				if (finalData) { finish(finalData); return }
				let d = null
				try { d = rawText ? JSON.parse(rawText) : null } catch (e) {}
				finish(sseErrorResult(r.statusCode || 0, d, rawText))
			},
			fail: () => finish({ ok: false, code: 'AI_UNAVAILABLE', message: '网络异常', statusCode: 0 })
		})
		if (task && typeof task.onChunkReceived === 'function') {
			task.onChunkReceived((res) => {
				if (finalData || streamError || settled) return
				gotChunk = true
				const text = decode(res && res.data, true)
				rawText += text
				parser.push(text)
				if (streamError) {
					try { if (task.abort) task.abort() } catch (e) {}
					finish(streamError)
				} else if (finalData) {
					try { if (task.abort) task.abort() } catch (e) {}
					finish(finalData)
				}
			})
		}
	})
	// #endif
}

/**
 * 14. 列车广播 TTS 语音合成 - 百度
 */
export function getBaiduTtsUrl(text, speed = 5) {
	const _t = Date.now()
	return 'https://fanyi.baidu.com/gettts?lan=zh&text=' + encodeURIComponent(text) + '&spd=' + speed + '&source=web&_t=' + _t
}

export default {
	currentSource,
	resolveBase,
	RAILGO_MAP,
	getApiBase,
	getStationCode,
	getTrains,
	getTrainTimeTable,
	getLeftTickets,
	getStationArea,
	getTrainLocate,
	getTrainStatus,
	ticketDecode,
	getTrainDept,
	getTicket,
	getStationBigScreen,
	getExit,
	getMapLine,
	getLineTrains,
	getStationInfo,
	getRailwayIndex,
	getRailwayGeoJSON,
	getAmapStaticMap,
	wgs84ToGcj02,
	getStationRoute,
	getStationRouteAll,
	getStationRouteMulti,
	askTietie,
	askTietieStream,
	getLuckyTrain,
	getUpdateList,
	getTmism,
	getStationEvaluate,
	getRailLogStationReviews,
	putStationEvaluate,
	preselectTrain,
	getStationByTelecode,
	getStationTrains,
	getAllLocate,
	getStationSaleTimeInfo,
	formatSaleTime,
	BUREAU_NAMES,
	BUREAU_CODES,
	BUREAU_SHORT_NAMES,
	BUREAU_NOTES,
	bureauName,
	isRenamedStation,
	bureauShortName,
	getTrainData,
	getTrainInfoByDate,
	compactDate,
	todayStr,
	getTrainSetOfTrain,
	getTrainsOfTrainSet,
	getTrainDetail,
	getPlatformMap,
	getTrainSetInfo,
	carInfoUrl,
	carPicUrl,
	carDiagramUrl,
	carModelOf,
	cateringImageUrl,
	detectFormation,
	carDiagramUrls,
	parseStationCode,
	getTrainBroadcastUrl,
	getTypedBroadcastUrl,
	getBaiduTtsUrl
}
