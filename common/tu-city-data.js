/**
 * 轨道交通城市数据（线路 / 站点）
 *
 * 城市列表内置在 tu-cities.js，具体的线路与站点按需从云端下载：
 *   /database/TrafArch_TU/{城市}.json
 * 结构是一个扁平数组，每条是「一条线路上的一个站点」：
 *   { transport_type, line_name, station_name, ... }
 *
 * 这里把它整理成「线路 → 站点」的层级，并做本地缓存，
 * 同一城市第二次查询不再联网。
 */

import { tuCityUrl } from '@/common/tu-cities.js'

const CACHE_PREFIX = 'tu_city_v1_'
const CACHE_TTL = 7 * 24 * 3600 * 1000   // 一周

/**
 * 只处理轨道交通：地铁 + 城际铁路
 *
 * 原始数据里还混有公交（bus）与 BRT，那不是轨道交通，
 * 下载与上传都要过滤掉，否则线路列表里会混进公交线路。
 */
export const RAIL_TYPES = ['metro', 'intercity_rail']

/** 交通方式 → 展示名 */
export const TRANSPORT_LABEL = {
	metro: '地铁',
	intercity_rail: '城际'
}

/** 是否为轨道交通线路 */
export function isRailType(t) {
	return RAIL_TYPES.indexOf(String(t || '')) >= 0
}

/** 内存缓存：城市 → { lines, stationsByLine } */
const memCache = {}

/**
 * 把扁平记录整理成线路 → 站点
 *
 * 过滤掉空线路名与空站名（原始数据里确实存在），
 * 同一线路内的站点去重并保持原顺序。
 *
 * @param {Array<Object>} records
 * @returns {{ lines: Array<{name:string, type:string, label:string, stations:string[]}> }}
 */
export function buildCityIndex(records) {
	const map = new Map()
	for (const r of records || []) {
		const line = String(r.line_name == null ? '' : r.line_name).trim()
		const station = String(r.station_name == null ? '' : r.station_name).trim()
		if (!line || !station) continue
		// 缺少交通方式时按地铁处理（原始数据里 metro 占绝大多数）
		const type = String(r.transport_type || 'metro')
		// 只要轨道交通，公交/BRT 一律跳过
		if (!isRailType(type)) continue
		const key = line
		if (!map.has(key)) {
			map.set(key, {
				name: line,
				type,
				label: TRANSPORT_LABEL[type] || type,
				stations: [],
				_seen: new Set()
			})
		}
		const item = map.get(key)
		if (!item._seen.has(station)) {
			item._seen.add(station)
			item.stations.push(station)
		}
	}
	const lines = Array.from(map.values()).map((l) => {
		const { _seen, ...rest } = l
		return rest
	})
	// 地铁优先，其次城际，同类按线路名自然序
	lines.sort((a, b) => {
		const rank = (t) => (t === 'metro' ? 0 : 1)
		const d = rank(a.type) - rank(b.type)
		if (d) return d
		return a.name.localeCompare(b.name, 'zh-Hans-CN', { numeric: true })
	})
	return { lines }
}

/** 读本地缓存 */
function readCache(city) {
	try {
		const raw = uni.getStorageSync(CACHE_PREFIX + city)
		if (!raw) return null
		const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
		if (!obj || !Array.isArray(obj.lines) || !obj.lines.length) return null
		if (obj.ts && Date.now() - obj.ts > CACHE_TTL) return null
		return obj.lines
	} catch (e) {
		return null
	}
}

/** 写本地缓存 */
function writeCache(city, lines) {
	try {
		uni.setStorageSync(CACHE_PREFIX + city, JSON.stringify({ ts: Date.now(), lines }))
	} catch (e) {}
}

/**
 * 加载某城市的线路与站点
 *
 * @param {string} city 城市中文名
 * @param {boolean} [force] 忽略缓存强制刷新
 * @returns {Promise<{lines:Array}>}
 */
export function loadCityLines(city, force) {
	const c = String(city || '').trim()
	if (!c) return Promise.resolve({ lines: [] })
	if (!force && memCache[c]) return Promise.resolve({ lines: memCache[c] })
	if (!force) {
		const cached = readCache(c)
		if (cached) {
			memCache[c] = cached
			return Promise.resolve({ lines: cached })
		}
	}
	return new Promise((resolve, reject) => {
		uni.request({
			url: tuCityUrl(c),
			method: 'GET',
			timeout: 20000,
			success: (res) => {
				let data = res.data
				try {
					if (typeof data === 'string') data = JSON.parse(data)
				} catch (e) {
					reject(new Error('城市数据格式错误'))
					return
				}
				if (!Array.isArray(data)) {
					reject(new Error('城市数据格式错误'))
					return
				}
				const { lines } = buildCityIndex(data)
				memCache[c] = lines
				writeCache(c, lines)
				resolve({ lines })
			},
			fail: () => reject(new Error('城市数据下载失败'))
		})
	})
}

/**
 * 根据城市 / 线路模糊匹配站点，用于输入时的自动补全
 *
 * @param {string} city
 * @param {string} line 线路名（可空：空则搜全城）
 * @param {string} kw 关键字
 * @returns {Promise<string[]>}
 */
export async function searchStations(city, line, kw) {
	const { lines } = await loadCityLines(city)
	const k = String(kw || '').trim()
	let pool = []
	if (line) {
		const one = lines.find((l) => l.name === line)
		pool = one ? one.stations : []
	} else {
		const set = new Set()
		lines.forEach((l) => l.stations.forEach((s) => set.add(s)))
		pool = Array.from(set)
	}
	if (!k) return pool.slice(0, 30)
	return pool.filter((s) => s.indexOf(k) >= 0).slice(0, 30)
}

/** 清空某城市缓存（调试用） */
export function clearCityCache(city) {
	delete memCache[city]
	try { uni.removeStorageSync(CACHE_PREFIX + city) } catch (e) {}
}
