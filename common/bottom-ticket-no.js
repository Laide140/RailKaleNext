/**
 * 底票号（票面底部机器码）生成
 *
 * 底票号共 21 位，结构：
 *
 *   [0..4]   TMISM 码      5 位数字（车站/货运站的 TMISM）
 *   [5]      售票点类型     0 = 车站售票处，2 = 代售点
 *   [6..9]   出票窗口/机器号 4 位数字
 *   [10..13] 出票日期       4 位，MMDD 格式
 *   [14..20] 票号           7 位，1 个字母 + 6 位数字
 *
 * TMISM 与售票点类型可直接从车票二维码里的「售票号」拆出来：
 *   售票号 7 位 = 前 5 位（出票站 TMISM） + 后 2 位（售票方式）
 *   例：2379500 → TMISM 23795（深圳东）、售票方式 00
 * 售票方式与售票点类型取值一致（0 = 车站售票处，2 = 代售点）。
 *
 * 售票号缺失时，TMISM 仍预留 00000，售票点类型默认 0。
 * 窗口号取自二维码里的「机器号」（机器首位 + 机器后两位），补零到 4 位。
 * 出票日期取二维码里的发售日期（issueMonth / issueDay）。
 */

/** TMISM 长度 */
const TMISM_LEN = 5
/** 售票点类型：车站售票处 */
export const VENUE_STATION = 0
/** 售票点类型：代售点 */
export const VENUE_AGENT = 2
/** 预留的 TMISM 占位 */
export const TMISM_PLACEHOLDER = '00000'

function padNum(value, width) {
	let s = String(value == null ? '' : value).replace(/\D/g, '')
	if (!s) s = '0'
	s = s.replace(/^0+(?=\d)/, '')
	return s.slice(-width).padStart(width, '0')
}

/** 票号规范：1 个字母 + 6 位数字，如 V045547 */
export function normalizeTicketNo(ticketNo) {
	const m = /^([A-Za-z])(\d{1,6})$/.exec(String(ticketNo || '').trim())
	if (!m) return ''
	return m[1].toUpperCase() + m[2].padStart(6, '0')
}

/** 校验票号格式（1 字母 + 6 位数字） */
export function isValidTicketNo(ticketNo) {
	return /^[A-Z]\d{6}$/.test(String(ticketNo || '').trim())
}

/**
 * 从 7 位售票号拆出 TMISM 与售票方式
 *
 * 售票号结构（原版：five for station, two for method）：
 *   [0..4] 出票站 TMISM
 *   [5..6] 售票方式（与售票点类型同义：0=车站，2=代售）
 *
 * @param {string|number} sellingNumber 7 位售票号
 * @returns {{tmism:string, venueType:number}|null} 位数不足时返回 null
 */
export function splitSellingNumber(sellingNumber) {
	const s = String(sellingNumber == null ? '' : sellingNumber).replace(/\D/g, '')
	if (s.length < 7) return null
	const t = s.slice(-7)
	// 售票号 = 5 位出票站 TMISM + 2 位售票方式
	// 底票号的「售票点类型」取这 2 位的十位（实测：方式 30 -> 类型 3，方式 00 -> 类型 0）
	return {
		tmism: t.slice(0, 5),
		venueType: Math.floor(Number(t.slice(5, 7)) / 10),
		venueCode: t.slice(5, 7)
	}
}

/**
 * 生成底票号
 *
 * @param {Object} p
 * @param {string} p.ticketNo      票号（1 字母 + 6 位数字）
 * @param {string} [p.tmism]       TMISM 码，默认 00000（客运站预留）
 * @param {number} [p.venueType]   售票点类型，0=车站售票处，2=代售点，默认 0
 * @param {number|string} [p.windowNo] 出票窗口/机器号，默认 0000
 * @param {number} [p.issueMonth]  出票月份 1–12
 * @param {number} [p.issueDay]    出票日 1–31
 * @returns {string} 21 位底票号；票号非法时返回空串
 */
export function buildBottomTicketNo(p) {
	const o = p || {}
	const no = normalizeTicketNo(o.ticketNo)
	if (!isValidTicketNo(no)) return ''

	const tmism = String(o.tmism == null || o.tmism === '' ? TMISM_PLACEHOLDER : o.tmism)
		.replace(/\D/g, '')
		.slice(-TMISM_LEN)
		.padStart(TMISM_LEN, '0')

	// 售票点类型：0–9 单字符，未提供时默认 0（车站售票处）
	const vRaw = Number(o.venueType)
	const venue = Number.isFinite(vRaw) && vRaw >= 0 && vRaw <= 9 ? Math.trunc(vRaw) : VENUE_STATION
	const win = padNum(o.windowNo, 4)
	const mm = padNum(o.issueMonth, 2)
	const dd = padNum(o.issueDay, 2)

	return tmism + String(venue) + win + mm + dd + no
}

/**
 * 由扫码解析出的打票元数据生成底票号
 *
 * 缺少出票日期时返回空串，让调用方回落到旧默认值。
 *
 * @param {Object} meta getTicketMeta() 的返回值
 * @returns {string}
 */
export function buildBottomTicketNoFromMeta(meta) {
	const m = meta || {}
	if (!m.ticketNo) return ''
	// 底票号用「结算日期」，没有再退回发售日期；两者都缺就生成不出合法底票号
	const mo = m.settlementMonth || m.issueMonth
	const dy = m.settlementDay || m.issueDay
	if (!mo || !dy) return ''

	// 售票号前 5 位是出票站 TMISM、后 2 位是售票方式；
	// 取不到时退回预留值 00000 / 车站售票处
	const parts = splitSellingNumber(m.sellingNumber)
	// 二维码里的机器号：机器首位 + 机器后两位（如 "016"），补到 4 位
	const winRaw = String(m.machineNo || '').replace(/\D/g, '')

	return buildBottomTicketNo({
		ticketNo: m.ticketNo,
		tmism: parts ? parts.tmism : TMISM_PLACEHOLDER,
		venueType: parts ? parts.venueType : VENUE_STATION,
		windowNo: winRaw,
		// 底票号里的日期是「结算日期」，不是发售日期
		issueMonth: mo,
		issueDay: dy
	})
}

export default {
	buildBottomTicketNo,
	buildBottomTicketNoFromMeta,
	splitSellingNumber,
	normalizeTicketNo,
	isValidTicketNo,
	TMISM_PLACEHOLDER,
	VENUE_STATION,
	VENUE_AGENT
}
