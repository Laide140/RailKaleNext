/**
 * TrafArch 记录解析
 *
 * 交易卡档案里「进站」「出站」是两条独立记录，需要按卡 + 时间配对成一段行程：
 *   进站（entry_time, entry_station, entry_line）
 *   + 出站（exit_time, exit_station, exit_line）
 *   → { city, line, start, end, startTime, endTime }
 *
 * 实际档案里有几类脏数据，解析时必须过滤：
 *   · 同一时刻重复刷入的相同记录（去重）
 *   · 站名尚未解码，形如 "0000000000000051" / "0000"
 *   · 只有进站没有出站（或反之），无法构成完整行程
 */

/** 站名是否为未解码占位串（纯数字、或全 0） */
export function isUndecodedStation(name) {
	const s = String(name == null ? '' : name).trim()
	if (!s) return true
	// 纯数字且长度 ≥ 4：基本是未还原的站点编号
	if (/^\d{4,}$/.test(s)) return true
	if (/^0+$/.test(s)) return true
	return false
}

/** 线路名是否为未解码占位（纯数字短码，如 "6"、"0050"、"5811"） */
export function isUndecodedLine(line) {
	const s = String(line == null ? '' : line).trim()
	if (!s) return true
	return /^\d+$/.test(s)
}

/**
 * 行程的绝对时间戳（毫秒）
 *
 * 只有日期的未解码行程没有发车时间，退回用出站时间；
 * 两者都缺时排在最后。
 *
 * @param {Object} t
 * @returns {number}
 */
export function tripTimeMs(t) {
	if (!t) return 0
	const d = String(t.date || '')
	if (!d) return 0
	const hm = t.startTime || t.endTime || '00:00'
	const ms = Date.parse(d + 'T' + hm + ':00')
	return Number.isFinite(ms) ? ms : 0
}

/** 取 ISO 时间里的 HH:mm */
export function timeOf(iso) {
	const m = /T(\d{2}):(\d{2})/.exec(String(iso || ''))
	return m ? m[1] + ':' + m[2] : ''
}

/** ISO → 可读日期 YYYY-MM-DD */
export function dateOf(iso) {
	const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''))
	return m ? m[1] + '-' + m[2] + '-' + m[3] : ''
}

/**
 * 解析 TrafArch 档案
 *
 * @param {Object} archive 形如 { format:'trafarch.records', records:[...] }
 * @returns {{
 *   trips: Array<Object>,    配对成功的行程
 *   stats: Object,           解析统计（用于界面上说明数据质量）
 * }}
 */
export function parseTrafArch(archive) {
	const records = (archive && Array.isArray(archive.records)) ? archive.records : []
	const stats = {
		total: records.length,
		inStations: 0,
		outStations: 0,
		paired: 0,
		undecoded: 0,
		unmatched: 0,
		duplicated: 0
	}

	// ① 去重：同类型 + 同时间 + 同站名 视为同一条（档案里确实存在重复刷入）
	//
	// 只有「进站」「出站」能提供起讫点，配对成行程。
	// 消费类记录（单次消费/复合消费等）虽然也是一次乘车，但档案里
	// 绝大多数没有站点字段，少数有站点的也是未解码值，无法用于统计。
	const seen = {}
	const uniq = []
	for (const r of records) {
		const type = String(r.record_type || '')
		if (type !== '进站' && type !== '出站') continue
		const key = [type, r.time, r.entry_station || r.exit_station || r.station,
			r.entry_line || r.exit_line || r.line].join('|')
		if (seen[key]) { stats.duplicated++; continue }
		seen[key] = 1
		uniq.push(r)
	}

	// ② 拆成进站 / 出站两个队列
	const entries = []
	const exits = []
	for (const r of uniq) {
		if (r.record_type === '进站') {
			entries.push({
				city: r.city,
				station: String(r.entry_station || r.station || '').trim(),
				line: String(r.entry_line || r.line || '').trim(),
				time: r.entry_time || r.time,
				card: r.card_name
			})
			stats.inStations++
		} else {
			exits.push({
				city: r.city,
				station: String(r.exit_station || r.station || '').trim(),
				line: String(r.exit_line || r.line || '').trim(),
				time: r.exit_time || r.time,
				card: r.card_name,
				amount: r.amount
			})
			stats.outStations++
		}
	}

	// ③ 配对：同一张卡，出站时间晚于进站时间，取最近的一次
	const usedExit = new Set()
	const trips = []
	entries.sort((a, b) => String(a.time).localeCompare(String(b.time)))

	for (const en of entries) {
		const enMs = Date.parse(en.time)
		let best = -1
		let bestGap = Infinity
		for (let i = 0; i < exits.length; i++) {
			if (usedExit.has(i)) continue
			const ex = exits[i]
			if (ex.card !== en.card) continue
			const exMs = Date.parse(ex.time)
			if (!(exMs > enMs)) continue
			const gap = exMs - enMs
			// 单程超过 4 小时视为不相关
			if (gap > 4 * 3600 * 1000) continue
			if (gap < bestGap) { bestGap = gap; best = i }
		}
		if (best < 0) { stats.unmatched++; continue }
		usedExit.add(best)
		const ex = exits[best]

		// 站点/线路尚未解码也照样保留：
		// 后台拿到这些原始编号后可以再还原，丢掉就永远补不回来了。
		// 这里只做标记，界面上会提示「待解码」。
		const pending = isUndecodedStation(en.station) || isUndecodedStation(ex.station) ||
			isUndecodedLine(en.line)
		if (pending) stats.undecoded++
		else stats.paired++

		trips.push({
			city: en.city || ex.city || '',
			line: en.line,
			start: en.station,
			end: ex.station,
			// 原始站点/线路编号：未解码时后台靠它还原
			rawStart: en.station,
			rawEnd: ex.station,
			rawLine: en.line,
			pending,
			date: dateOf(en.time),
			startTime: timeOf(en.time),
			endTime: timeOf(ex.time),
			durationMin: Math.max(0, Math.round(bestGap / 60000)),
			amount: ex.amount,
			card: en.card
		})
	}

	// 按「离现在最近」排序：用完整时间戳，缺发车时间时退回出站时间
	trips.sort((a, b) => {
		const ta = tripTimeMs(a)
		const tb = tripTimeMs(b)
		return tb - ta
	})
	return { trips, stats }
}

/**
 * 从行程列表里汇总「城市 → 线路 → 站点」
 *
 * @param {Array<Object>} trips
 * @returns {Object} { city: { line: Set<station> } }
 */
export function groupByCityLine(trips) {
	const out = {}
	for (const t of trips || []) {
		const c = t.city || '未知城市'
		if (!out[c]) out[c] = {}
		const l = t.line || '未知线路'
		if (!out[c][l]) out[c][l] = new Set()
		if (t.start) out[c][l].add(t.start)
		if (t.end) out[c][l].add(t.end)
	}
	return out
}

/** 汇总统计：总行程数、城市数、线路数、站点数、总里程时长 */
export function summarize(trips) {
	const list = trips || []
	const cities = new Set()
	const lines = new Set()
	const stations = new Set()
	let minutes = 0
	for (const t of list) {
		cities.add(t.city || '')
		lines.add((t.city || '') + '/' + (t.line || ''))
		if (t.start) stations.add(t.start)
		if (t.end) stations.add(t.end)
		minutes += t.durationMin || 0
	}
	return {
		trips: list.length,
		cities: cities.size,
		lines: lines.size,
		stations: stations.size,
		totalMinutes: minutes
	}
}
