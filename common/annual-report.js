/**
 * 2026 年度报告：数据统计、昵称/头像存储、开屏只展示一次标记
 */
import { loadAllTravels } from './travel.js'
import { getMapLine } from '@/service/api.js'

export const ANNUAL_YEAR = 2026
export const ANNUAL_SPLASH_KEY = 'annual_report_2026_splash_seen_v1'
export const ANNUAL_PROFILE_KEY = 'annual_report_2026_profile_v1'
export const ANNUAL_QR_URL = 'https://next.laide.net.cn/h5/#/pages/trip-report/trip-report?year=2026'

export function isAnnualSplashSeen() {
	try { return !!uni.getStorageSync(ANNUAL_SPLASH_KEY) } catch (e) { return false }
}
export function markAnnualSplashSeen() {
	try { uni.setStorageSync(ANNUAL_SPLASH_KEY, 1) } catch (e) {}
}
export function loadAnnualProfile() {
	try {
		const v = uni.getStorageSync(ANNUAL_PROFILE_KEY)
		if (v && typeof v === 'object') return { nickname: String(v.nickname || ''), avatar: String(v.avatar || '') }
	} catch (e) {}
	return { nickname: '', avatar: '' }
}
export function saveAnnualProfile(profile) {
	try {
		uni.setStorageSync(ANNUAL_PROFILE_KEY, {
			nickname: String((profile && profile.nickname) || ''),
			avatar: String((profile && profile.avatar) || '')
		})
	} catch (e) {}
}

export function annualTravels() {
	const all = loadAllTravels() || []
	return all.filter(t => String(t.date || '').slice(0, 4) === String(ANNUAL_YEAR))
}

function topOf(counts) {
	const list = Object.keys(counts || {}).map(name => ({ name, count: counts[name] }))
		.filter(x => x.name && x.count > 0)
		.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
	return { top: list[0] || { name: '', count: 0 }, list }
}
function add(c, k) { if (k) c[k] = (c[k] || 0) + 1 }

function niceDate(d) {
	const s = String(d || '').slice(0, 10)
	const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
	if (!m) return s || '—'
	return `${Number(m[2])} 月 ${Number(m[3])} 日`
}
function shortDate(d) {
	const s = String(d || '').slice(0, 10)
	const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
	if (!m) return s || '—'
	return `${Number(m[2])}/${Number(m[3])}`
}

/** 计算年度报告基础统计（不依赖网络） */
export function computeAnnualStats(travels) {
	const list = (travels || []).slice().sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
	const models = {}, starts = {}, ends = {}, seats = {}, trains = {}, names = {}
	const seasons = { 春: 0, 夏: 0, 秋: 0, 冬: 0 }
	const dayParts = { 清晨: 0, 上午: 0, 下午: 0, 夜晚: 0 }
	const months = {}
	list.forEach(t => {
		add(models, String(t.model || '').trim())
		add(starts, String(t.start || '').trim())
		add(ends, String(t.end || '').trim())
		add(seats, String(t.seatType || '').trim())
		add(trains, String(t.train || '').trim().toUpperCase())
		add(names, String(t.name || '').trim())
		const ds = String(t.date || '').slice(0, 10)
		const m = Number(ds.slice(5, 7)) || 0
		if (m) months[m] = 1
		if (m >= 3 && m <= 5) seasons['春']++
		else if (m >= 6 && m <= 8) seasons['夏']++
		else if (m >= 9 && m <= 11) seasons['秋']++
		else if (m) seasons['冬']++
		const hh = Number(String(t.departTime || '00:00').slice(0, 2)) || 0
		if (hh < 7) dayParts['清晨']++
		else if (hh < 12) dayParts['上午']++
		else if (hh < 18) dayParts['下午']++
		else dayParts['夜晚']++
	})
	const first = list[0] || null
	const last = list[list.length - 1] || null
	let spanDays = 0
	if (first && last && first.date && last.date) {
		const a = Date.parse(first.date + 'T00:00:00+08:00')
		const b = Date.parse(last.date + 'T00:00:00+08:00')
		if (isFinite(a) && isFinite(b)) spanDays = Math.max(1, Math.round((b - a) / 86400000) + 1)
	}
	const modelTop = topOf(models)
	const startTop = topOf(starts)
	const endTop = topOf(ends)
	const seatTop = topOf(seats)
	const trainTop = topOf(trains)
	const nameTop = topOf(names)
	const dayPartTop = topOf(dayParts)
	let favoriteSeason = { name: '', count: 0 }
	Object.keys(seasons).forEach(k => { if (seasons[k] > favoriteSeason.count) favoriteSeason = { name: k, count: seasons[k] } })
	return {
		total: list.length,
		first: first ? { date: first.date, train: first.train, start: first.start, end: first.end } : null,
		last: last ? { date: last.date, train: last.train, start: last.start, end: last.end } : null,
		firstDateText: first ? niceDate(first.date) : '—',
		lastDateText: last ? niceDate(last.date) : '—',
		spanDays,
		monthsCount: Object.keys(months).length,
		uniqueModels: Object.keys(models).length,
		uniqueStarts: Object.keys(starts).length,
		uniqueEnds: Object.keys(ends).length,
		uniqueTrains: Object.keys(trains).length,
		topModel: modelTop.top,
		topStart: startTop.top,
		topEnd: endTop.top,
		topSeat: seatTop.top,
		topTrain: trainTop.top,
		topName: nameTop.top,
		topDayPart: dayPartTop.top,
		seasons,
		favoriteSeason,
		dayParts,
		models: modelTop.list,
		starts: startTop.list,
		ends: endTop.list
	}
}

export function defaultAnnualNickname(stats) {
	return (stats && stats.topName && stats.topName.name) || '铁路旅人'
}

function haversineKm(a, b) {
	const toRad = d => d * Math.PI / 180
	const lat1 = toRad(a[1]), lat2 = toRad(b[1])
	const dLat = lat2 - lat1
	const dLon = toRad(b[0] - a[0])
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
	return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function lineKmOf(data) {
	let km = 0
	if (!data || !data.train) return 0
	Object.keys(data.train).forEach(k => {
		const seg = data.train[k]
		const line = seg && Array.isArray(seg.line) ? seg.line : []
		for (let i = 1; i < line.length; i++) km += haversineKm(line[i - 1], line[i])
	})
	return km
}

/**
 * 尽量用 mapLine 轨迹估算每趟的里程；有 mileageKm 时优先用真实值。
 */
export async function enrichAnnualDistance(travels, stats) {
	const list = travels || []
	const uniqTrains = Array.from(new Set(list.map(t => String(t.train || '').trim().toUpperCase()).filter(Boolean)))
	const byTrain = {}
	const stationSet = {}
	// 最多查 12 个车次，避免年度报告打开时压力过大
	await Promise.all(uniqTrains.slice(0, 12).map(async (no) => {
		try {
			const r = await getMapLine(no)
			const data = r && r.success ? r.data : (r && r.data)
			byTrain[no] = Math.round(lineKmOf(data))
			if (data && Array.isArray(data.stations)) {
				data.stations.forEach(s => { if (s && typeof s === 'object') Object.keys(s).forEach(n => { if (n) stationSet[n] = 1 }) })
			}
		} catch (e) { byTrain[no] = 0 }
	}))
	let totalKm = 0
	let longest = null
	list.forEach(t => {
		const no = String(t.train || '').trim().toUpperCase()
		let km = Number(t.mileageKm)
		if (!isFinite(km) || km <= 0) km = byTrain[no] || 0
		km = Math.round(km)
		t._annualKm = km
		totalKm += km
		if (km > 0 && (!longest || km > longest.km)) longest = { km, train: no, start: t.start, end: t.end, date: t.date }
	})
	return Object.assign({}, stats, {
		totalKm,
		longestTrip: longest,
		routeStationCount: Object.keys(stationSet).length
	})
}

/** 根据年度统计生成可复制的分享文案 */
export function buildAnnualCopy(stats, nickname, link) {
	const s = stats || {}
	const who = nickname || '铁路旅人'
	const lines = []
	lines.push(`2026，${who} 的铁路年度报告`)
	lines.push(`今年坐了 ${s.total || 0} 次火车，在路上走了 ${s.totalKm || 0} km。`)
	if (s.topModel && s.topModel.name) lines.push(`最常坐的车型：${s.topModel.name}（${s.topModel.count} 次）`)
	if (s.topStart && s.topStart.name) lines.push(`出发最多的站：${s.topStart.name}（${s.topStart.count} 次）`)
	if (s.topEnd && s.topEnd.name) lines.push(`到达最多的站：${s.topEnd.name}（${s.topEnd.count} 次）`)
	if (s.topSeat && s.topSeat.name) lines.push(`偏爱的席别：${s.topSeat.name}（${s.topSeat.count} 次）`)
	if (s.favoriteSeason && s.favoriteSeason.name) lines.push(`最常在${s.favoriteSeason.name}天出发`)
	lines.push('每一段出发，都算数。')
	lines.push('—— 来自 RailKale 铁路万花筒')
	lines.push(link || ANNUAL_QR_URL)
	return lines.join('\n')
}

export { niceDate, shortDate }
