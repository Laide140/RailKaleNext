/**
 * 精简 QR 码编码器（纯 JS，无外部依赖）
 *
 * 只做纪念车票需要的场景：UTF-8 文本 → 布尔矩阵。
 * 固定纠错级别 L，版本 1~10 自适应（最多约 270 字节，足够放 URL / 票号串）。
 *
 * 用法：
 *   const m = createQrMatrix('https://example.com')
 *   m.size        // 边长（模块数）
 *   m.get(x, y)   // true = 黑块
 */

// ── 版本容量表（纠错级别 L）────────────────────────────────
// 每块纠错码字数
const EC_PER_BLOCK_L = [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18]
// 纠错块数
const EC_BLOCKS_L = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4]
// 总码字数（数据 + 纠错）
const TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346]
// 对齐图案中心坐标
const ALIGN_POS = [
	[], [],
	[6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
	[6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
]
// 纠错级别 L 的格式信息位
const EC_LEVEL_BITS_L = 0b01

const MAX_VERSION = 10

// ── GF(256) 伽罗华域运算 ──────────────────────────────
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
;(function initGf() {
	let x = 1
	for (let i = 0; i < 255; i++) {
		GF_EXP[i] = x
		GF_LOG[x] = i
		x <<= 1
		if (x & 0x100) x ^= 0x11d
	}
	for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
})()

function gfMul(a, b) {
	if (a === 0 || b === 0) return 0
	return GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

/** 生成多项式 g(x) = (x-α^0)(x-α^1)...(x-α^(n-1)) */
function rsGeneratorPoly(degree) {
	let poly = [1]
	for (let i = 0; i < degree; i++) {
		const next = new Array(poly.length + 1).fill(0)
		for (let j = 0; j < poly.length; j++) {
			next[j] ^= poly[j]
			next[j + 1] ^= gfMul(poly[j], GF_EXP[i])
		}
		poly = next
	}
	return poly
}

/** 计算 RS 纠错码字 */
function rsEncode(data, ecLen) {
	const gen = rsGeneratorPoly(ecLen)
	const res = new Array(data.length + ecLen).fill(0)
	for (let i = 0; i < data.length; i++) res[i] = data[i]
	for (let i = 0; i < data.length; i++) {
		const factor = res[i]
		if (factor === 0) continue
		for (let j = 0; j < gen.length; j++) {
			res[i + j] ^= gfMul(gen[j], factor)
		}
	}
	return res.slice(data.length)
}

// ── 数据编码 ─────────────────────────────────────────
function utf8Bytes(str) {
	const out = []
	for (let i = 0; i < str.length; i++) {
		let c = str.charCodeAt(i)
		if (c < 0x80) out.push(c)
		else if (c < 0x800) {
			out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
		} else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
			const c2 = str.charCodeAt(i + 1)
			const cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00)
			out.push(
				0xf0 | (cp >> 18),
				0x80 | ((cp >> 12) & 0x3f),
				0x80 | ((cp >> 6) & 0x3f),
				0x80 | (cp & 0x3f)
			)
			i++
		} else {
			out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
		}
	}
	return out
}

/** 选择能放下该长度字节的最小版本 */
function pickVersion(byteLen) {
	for (let v = 1; v <= MAX_VERSION; v++) {
		const dataCodewords = TOTAL_CODEWORDS[v] - EC_PER_BLOCK_L[v] * EC_BLOCKS_L[v]
		// 模式指示 4bit + 长度 8bit(v1-9) / 16bit(v10) + 数据
		const lenBits = v < 10 ? 8 : 16
		const needBits = 4 + lenBits + byteLen * 8
		if (needBits <= dataCodewords * 8) return v
	}
	return -1
}

/** 生成最终码字序列（含填充、分块、纠错、交错） */
function buildCodewords(bytes, version) {
	const dataCodewords = TOTAL_CODEWORDS[version] - EC_PER_BLOCK_L[version] * EC_BLOCKS_L[version]
	const bits = []
	const push = (val, len) => {
		for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1)
	}

	push(0b0100, 4)                              // Byte 模式
	push(bytes.length, version < 10 ? 8 : 16)     // 字符数
	for (const b of bytes) push(b, 8)

	// 终止符 + 补齐到字节
	const capBits = dataCodewords * 8
	if (bits.length + 4 <= capBits) push(0, 4)
	while (bits.length % 8 !== 0) bits.push(0)

	const dataBytes = []
	for (let i = 0; i < bits.length; i += 8) {
		let v = 0
		for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j]
		dataBytes.push(v)
	}
	// 交替填充 0xEC / 0x11
	const padBytes = [0xec, 0x11]
	let pi = 0
	while (dataBytes.length < dataCodewords) dataBytes.push(padBytes[pi++ % 2])

	// 分块 + 纠错
	const numBlocks = EC_BLOCKS_L[version]
	const ecPerBlock = EC_PER_BLOCK_L[version]
	const rawPerBlock = Math.floor(dataCodewords / numBlocks)
	const numLong = dataCodewords % numBlocks
	const dataBlocks = []
	const ecBlocks = []
	let offset = 0
	for (let i = 0; i < numBlocks; i++) {
		const len = rawPerBlock + (i >= numBlocks - numLong ? 1 : 0)
		const blk = dataBytes.slice(offset, offset + len)
		offset += len
		dataBlocks.push(blk)
		ecBlocks.push(rsEncode(blk, ecPerBlock))
	}

	// 交错
	const result = []
	const maxData = rawPerBlock + (numLong > 0 ? 1 : 0)
	for (let i = 0; i < maxData; i++) {
		for (const blk of dataBlocks) {
			if (i < blk.length) result.push(blk[i])
		}
	}
	for (let i = 0; i < ecPerBlock; i++) {
		for (const blk of ecBlocks) result.push(blk[i])
	}
	return result
}

// ── 矩阵构建 ─────────────────────────────────────────
function makeMatrix(version) {
	const size = version * 4 + 17
	const mod = []
	const fn = []
	for (let i = 0; i < size; i++) {
		mod.push(new Array(size).fill(false))
		fn.push(new Array(size).fill(false))
	}
	// set：功能图案（同时标记，掩码会跳过这些位置）
	const set = (x, y, dark) => {
		mod[y][x] = dark
		fn[y][x] = true
	}
	// put：只写值、不标记 —— 数据区专用
	const put = (x, y, dark) => {
		mod[y][x] = dark
	}

	// 定位图案（三个角）
	const drawFinder = (cx, cy) => {
		for (let dy = -4; dy <= 4; dy++) {
			for (let dx = -4; dx <= 4; dx++) {
				const x = cx + dx, y = cy + dy
				if (x < 0 || y < 0 || x >= size || y >= size) continue
				const d = Math.max(Math.abs(dx), Math.abs(dy))
				set(x, y, d !== 2 && d !== 4)
			}
		}
	}
	drawFinder(3, 3)
	drawFinder(size - 4, 3)
	drawFinder(3, size - 4)

	// 定时图案
	for (let i = 8; i < size - 8; i++) {
		set(i, 6, i % 2 === 0)
		set(6, i, i % 2 === 0)
	}

	// 对齐图案
	const ap = ALIGN_POS[version]
	for (let a = 0; a < ap.length; a++) {
		for (let b = 0; b < ap.length; b++) {
			const cx = ap[a], cy = ap[b]
			if ((cx === 6 && cy === 6) || (cx === 6 && cy === size - 7) || (cx === size - 7 && cy === 6)) continue
			for (let dy = -2; dy <= 2; dy++) {
				for (let dx = -2; dx <= 2; dx++) {
					const d = Math.max(Math.abs(dx), Math.abs(dy))
					set(cx + dx, cy + dy, d !== 1)
				}
			}
		}
	}

	// 预留格式信息区
	for (let i = 0; i < 9; i++) {
		if (!fn[8][i]) set(i, 8, false)
		if (!fn[i][8]) set(8, i, false)
	}
	for (let i = 0; i < 8; i++) {
		set(size - 1 - i, 8, false)
		set(8, size - 1 - i, false)
	}
	// 固定的暗模块
	set(8, size - 8, true)

	// 版本信息（版本 >= 7 才有）：18 位 BCH，放在右上与左下两个 3×6 区域
	if (version >= 7) {
		const vbits = versionBits(version)
		for (let i = 0; i < 18; i++) {
			const bit = ((vbits >> i) & 1) === 1
			const row = Math.floor(i / 3)
			const col = size - 11 + (i % 3)
			set(col, row, bit)
			set(row, col, bit)
		}
	}

	return { size, mod, fn, set, put }
}

/** 版本信息 18 位（6 位版本 + 12 位 BCH） */
function versionBits(version) {
	let rem = version
	for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25)
	return (version << 12) | rem
}

/** 放置数据位 */
function placeData(m, codewords, version) {
	const { size, put } = m
	const bits = []
	for (const cw of codewords) {
		for (let i = 7; i >= 0; i--) bits.push((cw >> i) & 1)
	}
	// 剩余位用 0 填充
	const totalBits = bits.length
	let bi = 0
	let upward = true
	for (let right = size - 1; right >= 1; right -= 2) {
		if (right === 6) right = 5
		for (let vert = 0; vert < size; vert++) {
			const y = upward ? size - 1 - vert : vert
			for (let k = 0; k < 2; k++) {
				const x = right - k
				if (m.fn[y][x]) continue
				const bit = bi < totalBits ? bits[bi] : 0
				bi++
				put(x, y, bit === 1)
			}
		}
		upward = !upward
	}
}

/** 应用掩码（返回评分最低的掩码编号） */
function applyMask(m, codewords, version) {
	const { size, mod, fn } = m
	const clone = mod.map(row => row.slice())
	const maskFn = [
		(x, y) => (x + y) % 2 === 0,
		(x, y) => y % 2 === 0,
		(x, y) => x % 3 === 0,
		(x, y) => (x + y) % 3 === 0,
		(x, y) => (Math.floor(y / 2) + Math.floor(x / 3)) % 2 === 0,
		(x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
		(x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
		(x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0
	]

	const buildWith = (maskId) => {
		const grid = clone.map(row => row.slice())
		for (let y = 0; y < size; y++) {
			for (let x = 0; x < size; x++) {
				if (!fn[y][x] && maskFn[maskId](x, y)) grid[y][x] = !grid[y][x]
			}
		}
		drawFormatBits(grid, size, maskId)
		return grid
	}

	let best = null
	let bestScore = Infinity
	for (let id = 0; id < 8; id++) {
		const grid = buildWith(id)
		const score = penalty(grid, size)
		if (score < bestScore) { bestScore = score; best = grid }
	}
	return best
}

/** 写入格式信息 */
function drawFormatBits(grid, size, maskId) {
	const data = (EC_LEVEL_BITS_L << 3) | maskId
	let rem = data
	for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537)
	const bits = ((data << 10) | rem) ^ 0x5412
	const get = i => ((bits >> i) & 1) === 1

	// 左上
	for (let i = 0; i <= 5; i++) grid[8][i] = get(i)
	grid[8][7] = get(6)
	grid[8][8] = get(7)
	grid[7][8] = get(8)
	for (let i = 9; i < 15; i++) grid[14 - i][8] = get(i)

	// 右上：row=8，col 从 size-1 往前 8 位
	for (let i = 0; i < 8; i++) grid[8][size - 1 - i] = get(i)
	// 左下：col=8，row 从 size-7 往下 7 位
	for (let i = 8; i < 15; i++) grid[size - 15 + i][8] = get(i)
	grid[size - 8][8] = true
}

/** 掩码惩罚评分（简化版：只算规则 1/3，够区分掩码优劣） */
function penalty(grid, size) {
	let score = 0
	// 连续同色
	for (let y = 0; y < size; y++) {
		let run = 1
		for (let x = 1; x < size; x++) {
			if (grid[y][x] === grid[y][x - 1]) run++
			else { if (run >= 5) score += run - 2; run = 1 }
		}
		if (run >= 5) score += run - 2
	}
	for (let x = 0; x < size; x++) {
		let run = 1
		for (let y = 1; y < size; y++) {
			if (grid[y][x] === grid[y - 1][x]) run++
			else { if (run >= 5) score += run - 2; run = 1 }
		}
		if (run >= 5) score += run - 2
	}
	// 2x2 同色块
	for (let y = 0; y < size - 1; y++) {
		for (let x = 0; x < size - 1; x++) {
			const c = grid[y][x]
			if (c === grid[y][x + 1] && c === grid[y + 1][x] && c === grid[y + 1][x + 1]) score += 3
		}
	}
	return score
}

/**
 * 生成 QR 矩阵
 * @param {string} text 要编码的文本
 * @returns {{size:number, get:(x:number,y:number)=>boolean}}
 */
export function createQrMatrix(text) {
	const bytes = utf8Bytes(String(text || ''))
	const version = pickVersion(bytes.length)
	if (version < 0) throw new Error('内容过长，超出 QR 支持范围')

	const codewords = buildCodewords(bytes, version)
	const m = makeMatrix(version)
	placeData(m, codewords, version)
	const grid = applyMask(m, codewords, version)

	return {
		size: m.size,
		version,
		get: (x, y) => grid[y][x] === true
	}
}
