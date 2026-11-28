/**
 * 车站代码工具 - 在电报码和中文名之间互相转换
 * 数据来自 /api/v3/stationCode
 */

import { getStationCode, parseStationCode } from '@/service/api.js'
import * as pinyinPro from '@/common/vendor/pinyin-pro.js'

const CACHE_KEY = 'station_table_v1'
const CACHE_TTL = 7 * 24 * 3600 * 1000   // 车站表一周更新一次足够

let cache = null
let nameToTelecode = null
let telecodeToName = null
let nameToPinyin = null
let loadingPromise = null   // 并发去重：避免同时多个请求重复拉取车站表

/** 从本地存储读取车站表缓存 */
function readCache() {
	try {
		const raw = uni.getStorageSync(CACHE_KEY)
		if (!raw) return null
		const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
		if (!obj || !Array.isArray(obj.list) || !obj.list.length) return null
		if (obj.ts && Date.now() - obj.ts > CACHE_TTL) return null
		return obj.list
	} catch (e) {
		return null
	}
}

/** 写入本地缓存（失败无所谓，只是下次仍走网络） */
function writeCache(list) {
	try {
		uni.setStorageSync(CACHE_KEY, JSON.stringify({ ts: Date.now(), list }))
	} catch (e) {}
}

/** 由车站列表构建双向映射 */
function buildMaps(list) {
	nameToTelecode = {}
	telecodeToName = {}
	nameToPinyin = {}
	for (const s of list) {
		if (s.name) nameToTelecode[s.name.trim()] = s.telecode
		if (s.telecode) telecodeToName[s.telecode.trim().toUpperCase()] = s.name
		// 站名 → 全拼（首字母大写，用于票面拼音行）
		const py = String(s.pinyin || '').trim()
		if (s.name && py) {
			nameToPinyin[s.name.trim()] = py.charAt(0).toUpperCase() + py.slice(1)
		}
	}
}

/**
 * 加载并缓存车站数据
 * @returns {Promise<Array<Object>>} 车站列表
 */
async function loadStations() {
  if (cache) return cache

  // 先用本地缓存，避免每次查停台都下载 167KB 车站表
  const cached = readCache()
  if (cached) {
    cache = cached
    buildMaps(cache)
    return cache
  }

  if (loadingPromise) return loadingPromise
  loadingPromise = (async () => {
    const raw = await getStationCode()
    const list = parseStationCode(raw)
    if (list.length) {
      cache = list
      buildMaps(cache)
      writeCache(cache)
    }
    return cache || []
  })()
  try {
    return await loadingPromise
  } catch (e) {
    loadingPromise = null   // 失败后允许重试
    throw e
  } finally {
    if (cache) loadingPromise = null
  }
}

/**
 * 根据中文名获取电报码
 * @param {string} name - 中文站名（如 "北京南"）
 * @returns {Promise<string|null>} 电报码或 null
 */
export async function getTelecode(name) {
  if (!name) return null
  await loadStations()
  return nameToTelecode[name.trim()] || null
}

/**
 * 根据中文站名获取全拼（首字母大写）
 *
 * 两级来源：
 *   1. 铁路车站表 —— 官方拼音，最准（如「珠海」→ Zhuhai）
 *   2. 本地字表   —— 车站表里没有的架空站名/自定义站名，逐字转拼音
 *
 * 第 2 级是纯净 JS 实现，不联网、不依赖服务端，
 * 因此离线与弱网下同样可用。
 *
 * @param {string} name - 中文站名（如 "北京南"）
 * @returns {Promise<string|null>} 如 "Beijingnan"，无法转换时返回 null
 */
export async function getPinyin(name) {
	if (!name) return null
	const key = String(name).trim()
	if (!key) return null

	// 1) 车站表里的官方拼音
	try {
		await loadStations()
		const hit = nameToPinyin && nameToPinyin[key]
		if (hit) return hit
	} catch (e) {
		// 车站表拉取失败不影响下面的本地转换
	}

	// 2) 本地字表兜底（架空站名 / 车站表异常）
	return pinyinFromDict(key)
}

/**
 * 逐字/逐词转拼音并拼成整串
 *
 * 站名是整体词，交给库处理多音字更准（如「六安」luan 而非 liuan）；
 * 转不出来（含英文数字、生僻字）时返回 null，由调用方留空。
 *
 * @param {string} text
 * @returns {string|null}
 */
export function pinyinFromDict(text) {
	const src = String(text || '').trim()
	if (!src) return null
	// 纯字母/数字（如自定义的英文站名）不再转换
	if (!/[\u4e00-\u9fa5]/.test(src)) return null
	try {
		const lib = pinyinPro && (pinyinPro.pinyin || (pinyinPro.default && pinyinPro.default.pinyin))
		if (!lib) return null
		const arr = lib(src, { toneType: 'none', type: 'array' })
		if (!arr || !arr.length) return null
		// 首字母大写，其余小写，直接连写：「珠海」→ Zhuhai
		const joined = arr.join('')
		if (!joined || /undefined|null/i.test(joined)) return null
		return joined.charAt(0).toUpperCase() + joined.slice(1).toLowerCase()
	} catch (e) {
		return null
	}
}

/**
 * 根据电报码获取中文名
 * @param {string} telecode - 电报码（如 "VNP"）
 * @returns {Promise<string|null>} 中文名或 null
 */
export async function getName(telecode) {
  if (!telecode) return null
  await loadStations()
  return telecodeToName[telecode.trim().toUpperCase()] || null
}

/**
 * 判断输入是中文名还是电报码，返回电报码
 * 中文名 → 查表转电报码；电报码 → 原样返回
 * @param {string} input - 用户输入
 * @returns {Promise<{telecode: string, name: string|null}>}
 */
export async function resolveTelecode(input) {
  if (!input) return { telecode: '', name: null }
  const val = input.trim()

  // 全是字母/数字 → 可能是电报码
  if (/^[A-Za-z0-9]+$/.test(val)) {
    const name = await getName(val.toUpperCase())
    return { telecode: val.toUpperCase(), name }
  }

  // 含中文 → 当作车站名处理
  const telecode = await getTelecode(val)
  if (telecode) {
    return { telecode, name: val }
  }

  // 找不到匹配，原样返回
  return { telecode: val, name: null }
}

/**
 * 按关键词匹配车站（用于搜索候选，模糊匹配）
 * 排序：名称完全相等 > 名称前缀 > 名称包含 > 拼音前缀
 * @param {string} kw 关键词
 * @param {number} [limit] 最多返回条数，0 或不传表示不限
 * @returns {Promise<Array<{name:string, telecode:string, city:string}>>}
 */
export async function matchStations(kw, limit) {
  const q = String(kw || '').trim()
  if (!q) return []
  const list = await getStationList()
  const low = q.toLowerCase()
  const hit = []

  for (const s of list) {
    if (!s.name) continue
    const name = s.name
    const py = String(s.pinyin || '').toLowerCase()
    let score = 0
    if (name === q) score = 4
    else if (name.startsWith(q)) score = 3
    else if (name.includes(q)) score = 2
    else if (py.startsWith(low)) score = 1
    if (score > 0) hit.push({ score, name, telecode: s.telecode || '', city: s.city || '' })
  }

  hit.sort((a, b) => b.score - a.score || a.name.length - b.name.length)
  const out = limit ? hit.slice(0, limit) : hit
  return out.map(x => ({ name: x.name, telecode: x.telecode, city: x.city }))
}

/**
 * 车站页用：只保留站名与关键词完全一致的车站
 * @param {string} kw 关键词
 * @returns {Promise<Array<{name:string, telecode:string, city:string}>>}
 */
export async function findStationExact(kw) {
  const q = String(kw || '').trim()
  if (!q) return []
  const list = await getStationList()
  return list
    .filter(s => s.name === q)
    .map(s => ({ name: s.name, telecode: s.telecode || '', city: s.city || '' }))
}

/**
 * 获取完整车站列表（用于搜索/补全）
 */
export async function getStationList() {
  await loadStations()
  return cache
}

export default {
  getTelecode,
  getName,
  resolveTelecode,
  getStationList,
  matchStations,
  findStationExact
}
