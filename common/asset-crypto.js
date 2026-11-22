/**
 * 底纹素材解密器（自研算法，零外部依赖）
 *
 * 底纹以二进制加密包（.rbk）随应用分发，运行期在内存中还原为 SVG 文本，
 * 再栅格化绘制。不做任何持久化落盘，避免被直接提取为独立素材。
 *
 * 容器格式见 tools 侧 bgpack.py，全部小端：
 *   magic 4 | ver 1 | method 1 | rawlen 4 | datalen 4 | crc 4
 *   nblocks 1 | idxlen 4 | index(nblocks*4) | payload | trail(8)
 *
 * 还原流程：
 *   1. 校验魔数与尾部累积和
 *   2. 按索引切分负载，逐块做逆置换 → 逆流变换 → zlib 解压
 *   3. 拼接后校验 CRC32
 *   4. 注入高分辨率 width/height（源 SVG 只有 viewBox，缺省会按默认
 *      尺寸栅格化，放大到画布后发糊）
 */

// ── 内置密钥常量（与 bgpack.py 保持一致）──────────────
const KEY_SEED = 0x5a17c3e9
const KEY_MUL = 1103515245
const KEY_ADD = 12345
const PERM_SEED = 0x2f6b8451

/** 生成 256 字节置换表（Fisher-Yates，与工具侧同种子同结果） */
function makePerm() {
	const perm = new Uint8Array(256)
	for (let i = 0; i < 256; i++) perm[i] = i
	let state = PERM_SEED
	for (let i = 255; i > 0; i--) {
		state = (Math.imul(state, KEY_MUL) + KEY_ADD) >>> 0
		const j = state % (i + 1)
		const t = perm[i]
		perm[i] = perm[j]
		perm[j] = t
	}
	return perm
}

/** 逆置换表 */
function makeInvPerm(perm) {
	const inv = new Uint8Array(256)
	for (let i = 0; i < 256; i++) inv[perm[i]] = i
	return inv
}

/** 流变换：LCG 生成密钥流逐字节异或（自反，加解密同一操作） */
function streamXor(data, seed) {
	const out = new Uint8Array(data.length)
	let state = seed >>> 0
	for (let i = 0; i < data.length; i++) {
		state = (Math.imul(state, KEY_MUL) + KEY_ADD) >>> 0
		out[i] = data[i] ^ ((state >>> 16) & 0xff)
	}
	return out
}

// ── CRC32 ────────────────────────────────────────────
let CRC_TABLE = null
function crc32(bytes) {
	if (!CRC_TABLE) {
		CRC_TABLE = new Uint32Array(256)
		for (let n = 0; n < 256; n++) {
			let c = n
			for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
			CRC_TABLE[n] = c >>> 0
		}
	}
	let crc = 0xffffffff
	for (let i = 0; i < bytes.length; i++) {
		crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8)
	}
	return (crc ^ 0xffffffff) >>> 0
}

// ── inflate（zlib 解压，纯 JS）────────────────────────
function inflate(zb) {
	let pos = 0
	if ((zb[0] & 0x0f) === 8) pos = 2   // 跳过 zlib 头

	let bitBuf = 0
	let bitCnt = 0
	const get = (n) => {
		while (bitCnt < n) {
			bitBuf |= zb[pos++] << bitCnt
			bitCnt += 8
		}
		const v = bitBuf & ((1 << n) - 1)
		bitBuf >>>= n
		bitCnt -= n
		return v
	}

	const buildTable = (lengths) => {
		let maxBits = 0
		for (let i = 0; i < lengths.length; i++) if (lengths[i] > maxBits) maxBits = lengths[i]
		const blCount = new Array(maxBits + 1).fill(0)
		for (let i = 0; i < lengths.length; i++) if (lengths[i]) blCount[lengths[i]]++
		const nextCode = new Array(maxBits + 1).fill(0)
		let code = 0
		for (let b = 1; b <= maxBits; b++) {
			code = (code + (blCount[b - 1] || 0)) << 1
			nextCode[b] = code
		}
		const map = new Map()
		for (let i = 0; i < lengths.length; i++) {
			const l = lengths[i]
			if (!l) continue
			map.set(l + ':' + nextCode[l], i)
			nextCode[l]++
		}
		return { map, maxBits }
	}

	const decode = (table) => {
		let code = 0
		for (let l = 1; l <= table.maxBits; l++) {
			code = (code << 1) | get(1)
			const r = table.map.get(l + ':' + code)
			if (r !== undefined) return r
		}
		throw new Error('底纹解压失败：无效编码')
	}

	const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258]
	const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0]
	const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577]
	const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13]

	const out = []

	const inflateCodes = (lit, dist) => {
		while (true) {
			const sym = decode(lit)
			if (sym < 256) out.push(sym)
			else if (sym === 256) return
			else {
				const li = sym - 257
				const length = LEN_BASE[li] + get(LEN_EXTRA[li])
				const di = decode(dist)
				const dd = DIST_BASE[di] + get(DIST_EXTRA[di])
				const from = out.length - dd
				for (let i = 0; i < length; i++) out.push(out[from + i])
			}
		}
	}

	let final = false
	while (!final) {
		final = get(1) === 1
		const type = get(2)
		if (type === 0) {
			bitBuf = 0
			bitCnt = 0
			const len = zb[pos] | (zb[pos + 1] << 8)
			pos += 4
			for (let i = 0; i < len; i++) out.push(zb[pos++])
		} else if (type === 1) {
			const litLens = new Array(288)
			for (let i = 0; i < 288; i++) litLens[i] = i < 144 ? 8 : i < 256 ? 9 : i < 280 ? 7 : 8
			inflateCodes(buildTable(litLens), buildTable(new Array(30).fill(5)))
		} else if (type === 2) {
			const hlit = get(5) + 257
			const hdist = get(5) + 1
			const hclen = get(4) + 4
			const ORD = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15]
			const clLens = new Array(19).fill(0)
			for (let i = 0; i < hclen; i++) clLens[ORD[i]] = get(3)
			const clTable = buildTable(clLens)
			const lens = []
			while (lens.length < hlit + hdist) {
				const sym = decode(clTable)
				if (sym < 16) lens.push(sym)
				else if (sym === 16) {
					const prev = lens[lens.length - 1]
					const n = 3 + get(2)
					for (let i = 0; i < n; i++) lens.push(prev)
				} else if (sym === 17) {
					const n = 3 + get(3)
					for (let i = 0; i < n; i++) lens.push(0)
				} else {
					const n = 11 + get(7)
					for (let i = 0; i < n; i++) lens.push(0)
				}
			}
			inflateCodes(buildTable(lens.slice(0, hlit)), buildTable(lens.slice(hlit)))
		} else {
			throw new Error('底纹解压失败：非法块')
		}
	}
	return new Uint8Array(out)
}

// ── UTF-8 转换 ───────────────────────────────────────
function bytesToUtf8(buf) {
	let out = ''
	for (let i = 0; i < buf.length; i++) {
		const c = buf[i]
		if (c < 0x80) out += String.fromCharCode(c)
		else if (c >= 0xc0 && c < 0xe0) out += String.fromCharCode(((c & 0x1f) << 6) | (buf[++i] & 0x3f))
		else if (c >= 0xe0 && c < 0xf0) {
			const c2 = buf[++i], c3 = buf[++i]
			out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f))
		} else {
			const c2 = buf[++i], c3 = buf[++i], c4 = buf[++i]
			const cp = ((c & 0x07) << 18) | ((c2 & 0x3f) << 12) | ((c3 & 0x3f) << 6) | (c4 & 0x3f)
			out += String.fromCharCode(0xd800 + ((cp - 0x10000) >> 10), 0xdc00 + ((cp - 0x10000) & 0x3ff))
		}
	}
	return out
}

/**
 * 为 SVG 设置栅格化分辨率
 *
 * 关键：不能直接改根节点的 width/height。
 * 源 SVG 只有 viewBox（232.44 × 146.58），内部大量元素用的是
 * stroke-width: .09px 这类绝对描边宽度，外加一个按 viewBox
 * 尺寸定义的 clipPath。一旦把根节点放大到 1600，描边与裁剪区不会
 * 跟着换算，图案会散架/出现大片空白。
 *
 * 正确做法：根节点保持 viewBox 尺寸，仅提高输出的像素密度——
 * 即给根节点设置 width/height 为「所需的物理像素」，同时用
 * preserveAspectRatio 保证内容按比例铺满。SVG 的 1 个单位会
 * 按 width/viewBox.width 的比例自动换算，描边宽度也随之等比放大，
 * 图案保持不变而分辨率提高。
 *
 * @param {string} svg SVG 文本
 * @param {number} width 目标像素宽
 * @returns {string}
 */
function injectSize(svg, width) {
	const m = /viewBox\s*=\s*"([^"]+)"/.exec(svg)
	if (!m) return svg
	const parts = m[1].trim().split(/[\s,]+/).map(Number)
	if (parts.length !== 4 || !parts[2] || !parts[3]) return svg
	const w = Math.round(width)
	const h = Math.round(width * parts[3] / parts[2])
	let out = svg.replace(/(<svg\b[^>]*?)\s+width\s*=\s*"[^"]*"/i, '$1')
	out = out.replace(/(<svg\b[^>]*?)\s+height\s*=\s*"[^"]*"/i, '$1')
	// 同时声明 preserveAspectRatio，确保按比例铺满不发生裁剪
	out = out.replace(/<svg\b/i, `<svg width="${w}" height="${h}" preserveAspectRatio="xMidYMid meet"`)
	return out
}

/**
 * 解密底纹包
 *
 * @param {ArrayBuffer|Uint8Array} buffer .rbk 内容
 * @param {Object} [opt]
 *   width  栅格化目标宽度（默认 1600），用于注入 SVG 尺寸避免发糊
 *   binary true 时返回原始字节（Uint8Array），用于 PNG/JPEG 等二进制素材，
 *          这类数据不能走 UTF-8 文本解码，否则字节会被破坏
 * @returns {Promise<string|Uint8Array>} SVG 文本，或 binary 模式下的字节
 */
/**
 * 把各端读到的文件数据统一成 Uint8Array
 *
 * plus.io.FileReader / getFileSystemManager / uni.request 在不同 ROM 上
 * 可能给出 ArrayBuffer、Uint8Array、{data:...} 包装甚至字符串。
 * 直接 new Uint8Array(x) 对不认识的类型会静默得到长度 0 的数组，
 * 报出来却是「底纹数据不完整」，很难定位，所以这里逐类型显式处理。
 */
function toBytes(input) {
	if (!input) return new Uint8Array(0)
	if (input instanceof Uint8Array) return input
	if (input instanceof ArrayBuffer) return new Uint8Array(input)
	if (ArrayBuffer.isView(input)) return new Uint8Array(input.buffer, input.byteOffset, input.byteLength)
	// 某些实现把 ArrayBuffer 放在 .data 里
	if (input.data && (input.data instanceof ArrayBuffer || ArrayBuffer.isView(input.data))) return toBytes(input.data)
	// 退化成字符串（按 latin1 逐字节）
	if (typeof input === 'string') {
		const out = new Uint8Array(input.length)
		for (let i = 0; i < input.length; i++) out[i] = input.charCodeAt(i) & 0xff
		return out
	}
	return new Uint8Array(0)
}

export async function decryptAsset(buffer, opt) {
	const bytes = toBytes(buffer)
	const o = opt || {}
	const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

	if (bytes.length < 30) throw new Error('底纹数据不完整')
	if (String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]) !== 'RBK1') {
		throw new Error('底纹格式无效')
	}
	const ver = bytes[4]
	const method = bytes[5]
	if (ver !== 1 || method !== 1) throw new Error('底纹格式版本不支持')

	const rawlen = dv.getUint32(6, true)
	const datalen = dv.getUint32(10, true)
	const crc = dv.getUint32(14, true)
	const nblocks = bytes[18]
	const idxlen = dv.getUint32(19, true)

	// 尾部累积校验
	const bodyLen = 23 + idxlen + datalen
	if (bytes.length < bodyLen + 8) throw new Error('底纹数据被截断')
	let tail = 0
	for (let i = 0; i < bodyLen; i++) tail = (Math.imul(tail, 31) + bytes[i]) >>> 0
	const tailExpect = dv.getUint32(bodyLen, true)
	if (tail !== tailExpect) throw new Error('底纹完整性校验失败')

	// 分块还原
	const perm = makePerm()
	const inv = makeInvPerm(perm)
	const chunks = []
	let pos = 23 + idxlen
	for (let i = 0; i < nblocks; i++) {
		const clen = dv.getUint32(23 + i * 4, true)
		const enc = bytes.subarray(pos, pos + clen)
		pos += clen
		// 逆置换
		const unshuffled = new Uint8Array(clen)
		for (let k = 0; k < clen; k++) unshuffled[k] = inv[enc[k]]
		// 逆流变换
		const dec = streamXor(unshuffled, (KEY_SEED ^ i) >>> 0)
		chunks.push(inflate(dec))
	}

	// 拼接
	let total = 0
	for (const c of chunks) total += c.length
	const raw = new Uint8Array(total)
	let off = 0
	for (const c of chunks) {
		raw.set(c, off)
		off += c.length
	}

	if (raw.length !== rawlen) throw new Error('底纹长度不符')
	if (crc32(raw) !== crc) throw new Error('底纹校验失败')

	// 二进制素材（如预渲染的底纹位图）：直接返回字节，不做文本解码
	if (o.binary) return raw

	let svg = bytesToUtf8(raw)
	if (o.width) svg = injectSize(svg, o.width)
	return svg
}
