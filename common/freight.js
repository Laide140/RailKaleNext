/**
 * 货运站查询（95306 数据）
 *
 * 与客运站（common/station.js）分属两套体系，不要混用：
 *   - 客运：/api/v3/stationCode，按电台码查
 *   - 货运：本模块，优先用 tmism，电报码会与客运撞车
 *
 * 电报码冲突实测：7270 个货运电报码中 2177 个与客运重复，
 * 其中 34 个是同码不同站（UUH 客运=徐州东 / 货运=雅周）。
 */

// 货运站表放在 static/data 下按需加载：7 千多条，直接 import 会给主包塞 700KB
//
// 注意：不能写死成 '/static/...'。H5 按子路径部署（如 /h5/）时，
// 绝对路径会指向站点根导致 404；这里按当前文档基址解析。
const DATA_PATH = 'static/data/freight-stations.json'
function dataUrl() {
	try {
		// #ifdef H5
		return new URL(DATA_PATH, document.baseURI).href
		// #endif
		// #ifndef H5
		return '/' + DATA_PATH
		// #endif
	} catch (e) {
		return '/' + DATA_PATH
	}
}
const DATA_URL = dataUrl()

// 列定义（紧凑数组，顺序与 JSON 内一致）
export const FREIGHT_COL = {
	TMISM: 0, DBM: 1, NAME: 2, PYM: 3, PROV: 4,
	BUREAU: 5, BUREAU_SHORT: 6, DEPOT: 7, YARD: 8, CITY: 9
}
const C = FREIGHT_COL

// 数据与索引（首次查询时才加载）
let FREIGHT_STATIONS = null
let loadPromise = null

// 惰性建索引，避免首次进入页面就全量遍历
let idxDbm = null
let idxPym = null
let idxTmism = null

/**
 * 加载货运站数据（只加载一次，结果常驻内存）
 * @returns {Promise<Array>}
 */
function loadFreight() {
	if (FREIGHT_STATIONS) return Promise.resolve(FREIGHT_STATIONS)
	if (loadPromise) return loadPromise
	loadPromise = new Promise((resolve, reject) => {
		uni.request({
			url: DATA_URL,
			method: 'GET',
			dataType: 'json',
			responseType: 'text',
			timeout: 20000,
			success: (res) => {
				let data = res.data
				if (typeof data === 'string') {
					try { data = JSON.parse(data) } catch (e) { data = null }
				}
				if (!Array.isArray(data)) {
					loadPromise = null
					reject(new Error('货运站数据格式异常'))
					return
				}
				FREIGHT_STATIONS = data
				resolve(FREIGHT_STATIONS)
			},
			fail: (err) => {
				loadPromise = null
				reject(err)
			}
		})
	})
	return loadPromise
}

function buildIndexes() {
	idxDbm = new Map()
	idxPym = new Map()
	idxTmism = new Map()
	for (const row of FREIGHT_STATIONS) {
		const dbm = row[C.DBM]
		const pym = row[C.PYM]
		const tm = row[C.TMISM]
		if (dbm && !idxDbm.has(dbm)) idxDbm.set(dbm, row)
		if (pym) {
			if (!idxPym.has(pym)) idxPym.set(pym, [])
			idxPym.get(pym).push(row)
		}
		if (tm) idxTmism.set(tm, row)
	}
}

/** 统一成候选对象，UI 直接用 */
function toCandidate(row) {
	if (!row) return null
	return {
		tmism: row[C.TMISM],
		telecode: row[C.DBM],
		name: row[C.NAME],
		pinyin: row[C.PYM],
		province: row[C.PROV],
		bureau: row[C.BUREAU],
		bureauShort: row[C.BUREAU_SHORT],
		depot: row[C.DEPOT],
		yard: row[C.YARD],
		city: row[C.CITY],
		kind: 'freight'
	}
}

/** 货运站总数（0 表示尚未加载） */
export async function freightCount() {
	try {
		const list = await loadFreight()
		return list.length
	} catch (e) {
		return 0
	}
}

/**
 * 按 tmism 精确查
 * @param {string|number} tmism
 * @returns {Object|null} 候选对象
 */
export async function getFreightByTmism(tmism) {
	const v = String(tmism || '').trim()
	if (!v) return null
	try { await loadFreight() } catch (e) { return null }
	if (!idxTmism) buildIndexes()
	return toCandidate(idxTmism.get(v) || null)
}

/**
 * 按电报码查（可能与其他货运站无关，但会与客运撞码 —— 调用方需自知场景）
 * @param {string} telecode
 * @returns {Object|null}
 */
export async function getFreightByTelecode(telecode) {
	const v = String(telecode || '').trim().toUpperCase()
	if (!v) return null
	try { await loadFreight() } catch (e) { return null }
	if (!idxDbm) buildIndexes()
	return toCandidate(idxDbm.get(v) || null)
}

/**
 * 按站名精确查
 * @param {string} name
 * @returns {Object|null}
 */
export async function getFreightByName(name) {
	const v = String(name || '').replace(/站$/, '').trim()
	if (!v) return null
	try { await loadFreight() } catch (e) { return null }
	for (const row of FREIGHT_STATIONS) {
		if (row[C.NAME] === v) return toCandidate(row)
	}
	return null
}

/**
 * 模糊搜货运站，供候选列表用
 *
 * 匹配顺序：站名精确 > 站名前缀 > 站名包含 > 拼音前缀 > 电报码前缀 > tmism 前缀
 *
 * @param {string} keyword
 * @param {number} [limit=30]
 * @returns {Array<Object>} 候选对象数组
 */
export async function matchFreightStations(keyword, limit = 30) {
	const kw = String(keyword || '').trim()
	if (!kw) return []
	try { await loadFreight() } catch (e) { return [] }
	const upper = kw.toUpperCase()
	if (!idxPym) buildIndexes()

	const scored = []
	for (const row of FREIGHT_STATIONS) {
		const name = row[C.NAME]
		const pym = row[C.PYM]
		const dbm = row[C.DBM]
		const tm = row[C.TMISM]
		let score = 0
		if (name === kw) score = 100
		else if (name.startsWith(kw)) score = 80
		else if (name.includes(kw)) score = 60
		else if (pym && pym.startsWith(upper)) score = 40
		else if (dbm && dbm.startsWith(upper)) score = 20
		else if (tm && tm.startsWith(kw)) score = 10
		if (score > 0) scored.push({ score, row })
	}
	scored.sort((a, b) => b.score - a.score || a.row[C.NAME].localeCompare(b.row[C.NAME]))
	return scored.slice(0, limit).map(x => toCandidate(x.row))
}

/**
 * 把货运站转成与客运候选同构的对象，便于共用候选列表 UI
 * 额外带 kind 字段区分来源，选中后按 kind 走不同接口
 */
export function asCandidate(row) {
	return toCandidate(row)
}
