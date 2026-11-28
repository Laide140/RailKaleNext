/**
 * 火车票二维码（144 位数字）解析模块
 *
 * 已用多张真实车票逐字段核对通过（含城际、高铁、普速三类票样）。
 *
 * 流程：
 *   1. 取码面 [8..62] 的 55 位十进制数 → 转成 180 位（高位在前）
 *   2. 用码面 [2..7] 的 6 位序列号构造 32 位模板，复制 4 份左旋 0/7/13/19 → 128 位 braid
 *   3. braid XOR 第一密钥表（按票号字母选行）→ 轮密钥素材
 *   4. 16 个 walker 各用固定步长取 90 位 → 16 个轮密钥
 *   5. 180 位密文做 16 轮 Feistel 解密 → 明文位流
 *   6. 按混合进制切分字段
 *
 * 说明：姓名与身份证号在票码内用铁路 SAM 密钥二次加密，客户端无法解出，
 * 这两项需用户手动填写或由服务端提供。
 */

// ===== 固定表 =====

/** 小 S 盒 [64] */
const S_SMALL = [
	33, 22, 7, 42, 40, 32, 56, 31, 43, 2, 4, 48, 10, 3, 26, 17,
	49, 23, 27, 52, 61, 19, 35, 53, 57, 24, 60, 25, 63, 41, 37, 51,
	1, 6, 13, 39, 9, 55, 54, 29, 15, 47, 46, 62, 45, 36, 18, 16,
	21, 50, 38, 59, 58, 44, 20, 34, 12, 11, 0, 14, 5, 8, 28, 30
]

/** 第一密钥表：26 行（A–Z）× 16 字节 */
const KEY_TABLE_1 = [
	[71, 70, 208, 90, 76, 44, 42, 216, 0, 152, 20, 78, 40, 23, 199, 254],
	[151, 189, 195, 112, 33, 133, 149, 121, 193, 205, 163, 66, 103, 56, 162, 209],
	[71, 47, 126, 25, 91, 45, 159, 174, 79, 49, 6, 245, 65, 117, 212, 130],
	[7, 35, 65, 170, 94, 249, 53, 54, 254, 117, 56, 228, 118, 185, 25, 151],
	[225, 182, 140, 4, 130, 183, 105, 159, 84, 254, 4, 97, 200, 232, 252, 247],
	[13, 51, 104, 136, 42, 109, 76, 148, 93, 123, 8, 224, 191, 202, 107, 131],
	[40, 185, 152, 81, 113, 95, 152, 143, 33, 216, 31, 46, 42, 224, 145, 118],
	[0, 8, 176, 198, 75, 162, 0, 60, 105, 155, 116, 241, 115, 147, 118, 104],
	[78, 209, 21, 165, 210, 254, 27, 243, 91, 179, 53, 200, 110, 55, 63, 233],
	[180, 214, 184, 247, 129, 24, 22, 153, 35, 182, 18, 2, 136, 147, 50, 255],
	[101, 139, 136, 85, 23, 150, 253, 201, 238, 241, 181, 55, 70, 209, 244, 89],
	[165, 168, 128, 235, 225, 188, 200, 235, 64, 225, 244, 19, 20, 251, 189, 147],
	[31, 180, 132, 117, 140, 135, 114, 152, 211, 125, 42, 153, 116, 9, 252, 246],
	[24, 99, 220, 89, 249, 248, 101, 199, 130, 53, 141, 77, 185, 131, 153, 235],
	[40, 160, 66, 164, 127, 219, 15, 55, 121, 242, 23, 30, 223, 138, 31, 114],
	[225, 180, 74, 96, 150, 161, 42, 149, 133, 181, 125, 119, 169, 176, 121, 129],
	[9, 99, 72, 157, 36, 155, 74, 164, 158, 12, 2, 237, 225, 124, 147, 186],
	[45, 39, 104, 56, 161, 96, 151, 124, 173, 37, 164, 247, 124, 119, 115, 175],
	[68, 179, 155, 125, 84, 218, 104, 46, 217, 108, 76, 227, 90, 252, 163, 13],
	[31, 12, 86, 217, 137, 212, 106, 120, 194, 158, 110, 91, 68, 50, 236, 241],
	[98, 37, 37, 133, 216, 219, 164, 22, 191, 176, 143, 25, 212, 102, 48, 124],
	[53, 211, 111, 142, 232, 7, 51, 222, 47, 106, 120, 119, 46, 33, 67, 150],
	[150, 146, 232, 88, 147, 39, 187, 175, 103, 201, 235, 34, 188, 203, 162, 61],
	[129, 109, 212, 200, 5, 214, 145, 15, 113, 133, 156, 24, 182, 241, 223, 207],
	[151, 221, 112, 229, 51, 29, 230, 136, 108, 135, 116, 245, 178, 182, 9, 196],
	[151, 221, 112, 229, 51, 29, 230, 136, 108, 135, 116, 245, 178, 182, 9, 196]
]

/** walker 步长（第 r 个 walker 固定用 WALKER_STEPS[r]） */
const WALKER_STEPS = [3, 2, 5, 4, 7, 6, 11, 10, 13, 12, 17, 16, 19, 18, 23, 22]

/** 小分组 16 个轮密钥的起始位置 */
const SMALL_ROUND_START = [28, 31, 30, 37, 36, 41, 40, 43, 42, 47, 46, 53, 52, 57, 56, 0]

/** 轮函数输出旋转量 */
const ROTATE = 43

/** 基准年：票面年份以 7 年一轮，2009 为第 0 轮 */
const YEAR_BASE = 2009

// ===== 工具 =====

/** 0–25 → A–Z */
function letterOf(code) {
	return String.fromCharCode(65 + ((code % 26) + 26) % 26)
}

/** 0–17575 → 3 位字母（base-26，26³） */
function letters3Of(code) {
	let v = ((Math.trunc(code) % 17576) + 17576) % 17576
	const c1 = Math.floor(v / 676)
	v %= 676
	const c2 = Math.floor(v / 26)
	const c3 = v % 26
	return String.fromCharCode(65 + c1, 65 + c2, 65 + c3)
}

/** base27：0=A … 25=Z，26=空格 */
function base27Of(code) {
	const c = ((code % 27) + 27) % 27
	return c === 26 ? ' ' : String.fromCharCode(65 + c)
}

/** 席别代码：0–25 → A–Z，26–35 → 0–9 */
function classCodeOf(code) {
	const c = ((code % 36) + 36) % 36
	return c < 26 ? String.fromCharCode(65 + c) : String.fromCharCode(48 + (c - 26))
}

/**
 * 席别码 → 中文名
 *
 * 铁路官方席别编码表（一位字符，10 以上用 A-Z）。
 * 数据来源：Moerail 车票识别页 ticket.js
 */
const SEAT_NAMES = {
	'0': '棚车', '1': '硬座', '2': '软座', '3': '硬卧', '4': '软卧',
	'5': '包厢硬卧', '6': '高级软卧', '7': '一等软座', '8': '二等软座', '9': '商务座',
	'A': '鸳鸯软卧', 'B': '混编硬座', 'C': '混编硬卧', 'D': '包厢软座', 'E': '特等软座',
	'F': '动卧', 'G': '二人软包', 'H': '一人软包', 'I': '一等卧', 'J': '二等卧',
	'K': '混编软座', 'L': '混编软卧', 'M': '一等座', 'O': '二等座', 'P': '特等座',
	'Q': '多功能座', 'R': '一等包座', 'S': '二等包座', 'W': '无座'
}

/**
 * 票种码 → 票面标记
 *
 * 铁路票种编码表（索引 = 票种码 - 1）：
 *  1 空 / 2 孩 / 3 学 / 4 军 / 5 空 / 6 探 / 7 半 / 8 孩 / 9 团
 *  10 兵 / 11 红 / 12 返 / 13 卧 / 14 团 / 15 农 / 16 助 / 17 令
 */
const TICKET_TYPE_NAMES = ' 孩学军 探半孩团兵红返卧团农助令'

/** 票种码 → 票面标记字（无对应项返回空串） */
function ticketMarkOf(code) {
	const n = Number(code)
	if (!n || n < 1 || n > TICKET_TYPE_NAMES.length) return ''
	return (TICKET_TYPE_NAMES[n - 1] || '').trim()
}

/**
 * 票种码 → 票面勾选项（孩/学/网/惠）
 *
 * 票面上这四个标记是独立的小方框，铁路编码里：
 *   2、8 → 孩；3 → 学；其余不在这四项之列
 */
function ticketMarksOf(code) {
	const n = Number(code)
	return {
		child: n === 2 || n === 8,
		student: n === 3,
		online: false,
		discount: false
	}
}

/** 卧铺类席别：座位码末位表示铺位，不做座席换算 */
const SLEEPER_CLASSES = ['3', '4', '5', '6', 'F', 'G', 'H', 'I', 'J', 'C', 'L']

/**
 * 座位号换算
 *
 * 票码里保存的座位码，低三位才是座位序号（高位是车厢相关编码），
 * 取模 1000 后按每排 6 个座位（A–F）换算成「行号 + 字母」：
 *   4047 → 47  → 第 8 排 F 列  → "08F"
 *   101  → 101 → 第 17 排 F 列 → "17F"
 *   102  → 102 → 第 18 排 A 列 → "18A"
 *
 * 无座票不参与换算，直接返回空座位号。
 *
 * @param {number} seatCode 解密出的座位码
 * @param {string} classCode 席别码（W 为无座）
 * @returns {{seatNumber: string, seatNote: string}} 座位号与附注（如「无座」「下铺」）
 */
function seatNumberOf(seatCode, classCode) {
	const cc = String(classCode || '').toUpperCase()
	// 无座票没有座位号
	if (cc === 'W') return { seatNumber: '', seatNote: '无座' }
	const n = Number(seatCode)
	if (!Number.isFinite(n) || n < 0) return { seatNumber: '', seatNote: '' }

	// 卧铺：末位是铺位（1 下 / 2 中 / 3 上），其余是铺号
	if (SLEEPER_CLASSES.indexOf(cc) >= 0) {
		const raw = String(n)
		const last = raw.slice(-1)
		const berth = { '1': '下铺', '2': '中铺', '3': '上铺' }[last] || ''
		return {
			seatNumber: '0' + raw.slice(0, -1),
			seatNote: berth
		}
	}

	// 座席：座位码的低三位是座位序号，高位是车厢相关的编码，需先模 1000 去掉
	//   4047 → 47  → 47/6 = 7（第 8 排），47%6 = 5（F 列）→  "08F"
	//   101  → 101 → 第 17 排 F 列 → "17F"
	//   102  → 102 → 第 18 排 A 列 → "18A"
	const idx = n % 1000
	const row = Math.floor(idx / 6) + 1
	const col = String.fromCharCode(65 + (idx % 6))
	return {
		seatNumber: String(row).padStart(2, '0') + col,
		seatNote: ''
	}
}

/** 席别码 → 中文名（无对应项返回空串） */
function seatNameOf(code) {
	const c = String(code || '').toUpperCase()
	return SEAT_NAMES[c] || ''
}

/** 10 进制定宽补零 */
function decPad(value, width) {
	let n = Number(value)
	if (!isFinite(n)) n = 0
	n = Math.abs(Math.trunc(n)) % Math.pow(10, width)
	return String(n).padStart(width, '0')
}

// ===== 密钥 =====

/**
 * 构造 128 位 braid
 *
 * "Begin thirty-two bits, every one lit like stars." → 32 位全 1
 * "Six digits dim some." → 6 位序列号各占 4 bit 覆盖
 * "The fifth bit stays a bright divider." → 每组第 5 位保持 1
 * "Copy this pattern four times, but turn it left by zero, seven, then thirteen, nineteen."
 */
function buildBraid(serial) {
	const tpl = new Array(32).fill(1)
	for (let d = 0; d < 6; d++) {
		const v = serial.charCodeAt(d) - 48
		const base = 2 + 5 * d
		for (let b = 0; b < 4; b++) {
			tpl[base + b] = (v >> (3 - b)) & 1
		}
	}
	const braid = []
	for (const rot of [0, 7, 13, 19]) {
		for (let i = 0; i < 32; i++) {
			braid.push(tpl[(i + rot) % 32])
		}
	}
	return braid
}

/** braid 与密钥表行逐位异或 */
function xorWithRow(braid, row) {
	const out = new Array(128)
	for (let i = 0; i < 128; i++) {
		const keyBit = (row[(i / 8) | 0] >> (7 - (i % 8))) & 1
		out[i] = (braid[i] ? 1 : 0) ^ keyBit
	}
	return out
}

/** walker 取位：取一位后前进固定步长（模 128） */
function walkBits(ring, start, len, step) {
	const out = new Array(len)
	let pos = ((start % 128) + 128) % 128
	for (let i = 0; i < len; i++) {
		out[i] = ring[pos]
		pos = (pos + step) % 128
	}
	return out
}

// ===== 轮函数 =====

/**
 * 小分组轮函数：90 位输入 → 90 位输出
 * 每 6 位与密钥异或 → 查 S 盒 → 取低 6 位 → 整体循环移位 43
 */
function smallRound(inputBits, keyBits) {
	const stream = new Array(90)
	for (let g = 0; g < 15; g++) {
		let v = 0
		for (let b = 0; b < 6; b++) {
			const x = (inputBits[g * 6 + b] ? 1 : 0) ^ (keyBits[g * 6 + b] ? 1 : 0)
			v = (v << 1) | x
		}
		const s = S_SMALL[v & 0x3F]
		for (let b = 0; b < 6; b++) {
			stream[g * 6 + b] = (s >> (5 - b)) & 1
		}
	}
	const out = new Array(90)
	for (let i = 0; i < 90; i++) {
		out[i] = stream[(i + ROTATE) % 90]
	}
	return out
}

/** 逐位异或 */
function xorBits(a, b, len) {
	const out = new Array(len)
	for (let i = 0; i < len; i++) {
		out[i] = (a[i] ? 1 : 0) ^ (b[i] ? 1 : 0)
	}
	return out
}

/**
 * 小分组解密：左右各 90 位，共 180 位
 * 第 15 轮只异或不交换；14→0 轮异或后左右交换
 */
function smallDecrypt(cipher, keys) {
	const HALF = 90
	let L = cipher.slice(0, HALF)
	let R = cipher.slice(HALF, HALF * 2)

	L = xorBits(L, smallRound(R, keys[15]), HALF)
	for (let r = 14; r >= 0; r--) {
		const next = xorBits(R, smallRound(L, keys[r]), HALF)
		const oldL = L
		L = next
		R = oldL
	}
	return L.concat(R)
}

/** 位数组 → 无符号整数 */
function bitsToInt(bits, start, len) {
	let v = 0
	for (let i = 0; i < len; i++) {
		v = v * 2 + (bits[start + i] ? 1 : 0)
	}
	return v
}

/** 55 位十进制 → 180 位数组（高位在前），用 BigInt 避免超出双精度 */
function decTo180Bits(str) {
	let v = 0n
	for (const ch of str) v = v * 10n + BigInt(ch.charCodeAt(0) - 48)
	const out = new Array(180)
	for (let i = 0; i < 180; i++) {
		out[i] = Number((v >> BigInt(179 - i)) & 1n)
	}
	return out
}

/**
 * 由 7 年余数 + 当前年份推算票面年份：
 * 取不超过当前年、且与余数同余（模 7）的最大年份
 */
export function resolveYear(yearRemainder, currentYear) {
	const cy = Number(currentYear) || new Date().getFullYear()
	let y = cy
	for (let i = 0; i <= 7; i++) {
		if ((((y - YEAR_BASE) % 7) + 7) % 7 === yearRemainder) return y
		y--
	}
	return YEAR_BASE + yearRemainder
}

/**
 * 解析 144 位票码
 * @param {string} raw 二维码解码后的字符串
 * @param {Object} [opts]
 * @param {number} [opts.year] 当前年份（决定票面年份落在哪个 7 年周期），默认系统当前年
 * @returns {Object|number} 成功返回字段对象，失败返回 -1
 */
export function parseTicketCode(raw, opts) {
	const opt = opts || {}
	const digits = String(raw == null ? '' : raw).trim()
	if (!/^\d{144}$/.test(digits)) return -1

	// ===== 1. 票号 =====
	const headValue = parseInt(digits.slice(0, 2), 10)
	const letterIndex = headValue % 26
	const ticketLetter = String.fromCharCode(65 + letterIndex)
	const serial = digits.slice(2, 8)

	// ===== 2. 密文：码面 [8..62] 的 55 位十进制 → 180 位 =====
	const cipher = decTo180Bits(digits.slice(8, 63))

	// ===== 3. braid =====
	const braidRaw = buildBraid(serial)
	const row = KEY_TABLE_1[letterIndex] || KEY_TABLE_1[0]
	const ring = xorWithRow(braidRaw, row)

	// ===== 4. 16 个轮密钥 =====
	const keys = []
	for (let r = 0; r < 16; r++) {
		keys.push(walkBits(ring, SMALL_ROUND_START[r], 90, WALKER_STEPS[r]))
	}

	// ===== 5. 解密 =====
	const plain = smallDecrypt(cipher, keys)

	// ===== 6. 字段（混合进制，从低位依次剥离）=====

	// 6.1 偏移 0，32 位：月 / 到站 / 发站
	let A = bitsToInt(plain, 0, 32)
	const settlementMonth = (A % 12) + 1
	A = Math.floor(A / 12)
	const destValue = A % 17576
	A = Math.floor(A / 17576)
	const originValue = A % 17576
	const firstValue = Math.floor(A / 17576)

	// 6.2 偏移 32，32 位：发售月 / 车次前缀(base27) / 终到站
	let B = bitsToInt(plain, 32, 32)
	const issueMonth = (B % 12) + 1
	B = Math.floor(B / 12)
	const trainPrefixCode = B % 27
	B = Math.floor(B / 27)
	const finalStation = B

	// 6.3 偏移 64，31 位：票价 / 结算日 / 标志 / 换乘 / 票种 / 车厢
	let C = bitsToInt(plain, 64, 31)
	const fare = C % 8192
	C = Math.floor(C / 8192)
	const settlementDay = (C % 31) + 1
	C = Math.floor(C / 31)
	const flag = C % 2
	C = Math.floor(C / 2)
	const transferFlag = C % 2
	C = Math.floor(C / 2)
	// 票种码：直接取余数，不加 1
	// 经实测校准（儿童票票种码为 2，C%32 恰好等于 2）
	const ticketType = C % 32
	C = Math.floor(C / 32)
	const carriage = C

	// 6.4 偏移 95，1 位：半价单位
	const fareHalf = bitsToInt(plain, 95, 1) ? 5 : 0

	// 6.5 偏移 96，32 位：发售日 / 机器首位 / 售票号
	let D = bitsToInt(plain, 96, 32)
	const issueDay = (D % 31) + 1
	D = Math.floor(D / 31)
	const machineFirstDigit = D % 10
	D = Math.floor(D / 10)
	const sellingNumber = D

	// 6.6 偏移 128，32 位：年余 / 座位代码 / 车次号
	let E = bitsToInt(plain, 128, 32)
	const yearRemainder = E % 7
	E = Math.floor(E / 7)
	const seatCode = E % 6001
	E = Math.floor(E / 6001)
	const trainNumber = E

	// 6.7 偏移 160，20 位：机器后两位 / 席别 / 地区两字母
	let F = bitsToInt(plain, 160, 20)
	const machineLastTwo = F % 100
	F = Math.floor(F / 100)
	const classCode = F % 36
	F = Math.floor(F / 36)
	const regionLetterCode = F % 26
	F = Math.floor(F / 26)
	const regionOtherCode = F

	// 座位号：席别码确定后再算（无座票不换算）
	const seatInfo = seatNumberOf(seatCode, classCodeOf(classCode))

	// 年份：需当前年才能确定落在哪个 7 年周期
	const currentYear = opt.year || new Date().getFullYear()
	const year = resolveYear(yearRemainder, currentYear)

	return {
		// 票号
		ticketLetter,
		ticketDigits: serial,
		ticketNo: ticketLetter + serial,

		// 车站
		originValue,
		destValue,
		originCode: letters3Of(originValue),
		destCode: letters3Of(destValue),
		firstValue,
		finalStation,

		// 车次
		trainPrefixCode,
		trainPrefix: base27Of(trainPrefixCode),
		trainNumber: decPad(trainNumber, 5),
		trainCode: base27Of(trainPrefixCode).trim() + String(trainNumber),

		// 日期
		// 车票上「乘车日期」= issueMonth/issueDay（经 12306 tDate 核对）
		// settlementMonth/Day 是结算日期，通常晚于乘车日
		travelMonth: issueMonth,
		travelDay: issueDay,
		settlementMonth,
		settlementDay,
		issueMonth,
		issueDay,
		yearRemainder,
		year,
		yearText: decPad(year, 4),

		// 席别 / 票种
		carriage: decPad(carriage, 2),
		classCode,
		classText: classCodeOf(classCode),
		seatName: seatNameOf(classCodeOf(classCode)),
		ticketType,
		ticketMark: ticketMarkOf(ticketType),
		ticketMarks: ticketMarksOf(ticketType),
		flag,
		transferFlag,
		seatCode,
		seatNumber: seatInfo.seatNumber,
		seatNote: seatInfo.seatNote,

		// 票价（原始值；最小刻度 0.5 元）
		fare,
		fareHalf,
		fareYuan: (fare + (fareHalf ? 0.5 : 0)).toFixed(2),

		// 售票
		sellingNumber: decPad(sellingNumber, 7),
		machineFirstDigit,
		machineLastTwo: decPad(machineLastTwo, 2),
		machineNo: String(machineFirstDigit) + decPad(machineLastTwo, 2),

		// 地区
		regionLetter: letterOf(regionLetterCode),
		regionOther: letterOf(regionOtherCode),

		// 明文位流（调试用）
		__plain: plain,
		raw: digits
	}
}

/** 校验是否为合法的 144 位票码 */
export function isValidTicketCode(raw) {
	return /^\d{144}$/.test(String(raw == null ? '' : raw).trim())
}

export default { parseTicketCode, isValidTicketCode, resolveYear }
