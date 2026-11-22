/**
 * 纪念车票票面渲染
 *
 * 坐标、字号、绘制顺序全部还原自原「火车票编辑器」的生成逻辑
 * （ticket.bundle.js 中 b() 函数），保证输出与原版一致。
 *
 * 逻辑画布 800 × 535（内容整体偏移 dx=10 / dy=20），输出时按 SCALE 倍
 * 超采样渲染，得到高清票面（默认 2 倍 → 1600 × 1070）。
 *
 * 底纹绘制区域左右各内缩 20px 留白（BG_INSET），而不是靠外层容器加 padding，
 * 这样票面底纹本身就有干净的白边，缩放/裁剪都不会影响留白效果。
 * 底图 SVG 为透明淡纹，因此先铺白底再叠纹样。
 */

import { createQrMatrix } from './qrcode.js'

// 逻辑画布尺寸（固定，不随底图尺寸变化）
const W = 800
const H = 535
const DX = 10
const DY = 20

// 高清倍率：所有绘制按 SCALE 倍超采样，输出图片为 1600 × 1070
const SCALE = 2

// 底纹四周留白（逻辑像素）：上下左右各 20px
const BG_INSET = 20

// 底图绘制尺寸：铺满白边以内的整个区域（四边各留 BG_INSET）
const BG_W = W - BG_INSET * 2
const BG_H = H - BG_INSET * 2

// 票面字体：
//  - 国铁宋：除票号外的全部文字（站名、车次、日期、票价、席别等）
//  - 号码机：票号（对应 static/font/RailNumber.ttf）
// 字体文件由页面在绘制前通过 @font-face 注册并 await 加载完成，
// 否则 canvas 会用回退字体绘制，导致票面字体不对。
export const FONT_UITTI = 'RailUITTI'
export const FONT_NUMBER = 'RailKaleNumber'
export const FONT_TRAINCODE = 'RailTraincode'

// 字体文件路径（供页面 @font-face 使用）
export const FONT_FILES = {
	[FONT_UITTI]: '/static/font/CRfont.ttf',
	[FONT_NUMBER]: '/static/font/RailNumber.ttf',
	[FONT_TRAINCODE]: '/static/font/traincode.ttf'
}

/**
 * 系统宋体：票面上除站名与数字外的全部文字都用它
 *
 * 各平台按可用性依次取第一个匹配到的字体，都没有时退回通用 serif。
 */
const SYSTEM_SONG = [
	'Songti SC',        // iOS / macOS
	'STSong',
	'SimSun',           // Windows
	'宋体',
	'Source Han Serif SC',
	'Noto Serif CJK SC',
	'serif'
].map((f) => (f.indexOf(' ') >= 0 ? `"${f}"` : f)).join(', ')

/** 站名字体（国铁宋） */
const STATION_FONT = FONT_UITTI
/** 其余文字字体（系统宋体） */
const SERIF = SYSTEM_SONG


/**
 * 逐字绘制并追加固定字间距（原版 fillTextWithSpacing）
 */
function fillTextWithSpacing(ctx, text, x, y, spacing) {
	const s = String(text == null ? '' : text)
	if (!s) return
	if (!spacing) { ctx.fillText(s, x, y); return }
	let cx = x
	for (const ch of s) {
		ctx.fillText(ch, cx, y)
		cx += measure(ctx, ch) + spacing
	}
}

/**
 * 在给定宽度内均布文字（原版 fillTextWithWidth）
 * 文字本身宽度超过给定宽度、或只有 1 个字时，按普通绘制处理。
 */
function fillTextWithWidth(ctx, text, x, y, width) {
	const s = String(text == null ? '' : text)
	if (!s) return
	const total = measure(ctx, s)
	if (total > width || s.length <= 1) { ctx.fillText(s, x, y); return }
	let cx = x
	const gap = (width - total) / (s.length - 1)
	for (const ch of s) {
		ctx.fillText(ch, cx, y)
		cx += measure(ctx, ch) + gap
	}
}

/**
 * 号码机字体支持哪些字符（实测结论）
 *
 * static/font/RailNumber.ttf 只制作了数字字形：A-Z 虽有码位映射，
 * 但字形轮廓为空（glyf 长度为 0），绘制后不显示。
 * measureText 的 actualBoundingBox 取的是字体度量而非真实轮廓，
 * 对空字形也会返回非零值，不能用来判断，故改用白名单。
 */
const NUMBER_FONT_SUPPORTED = /[0-9]/

/** 判断字符是否应由号码机字体绘制 */
function useNumberFont(ch) {
	return NUMBER_FONT_SUPPORTED.test(ch)
}

/**
 * 混排绘制：数字用号码机字体，其余（字母/符号/汉字）回退系统宋体
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x 起始 x
 * @param {number} y 基线
 * @param {number} size 字号（两个字体保持一致字号）
 * @param {number} spacing 字间距
 * @param {number} [fallbackSize] 回退字体（国铁宋）的字号，默认与 size 相同
 */
function fillNumberFontText(ctx, text, x, y, size, spacing, fallbackSize) {
	const s = String(text == null ? '' : text)
	if (!s) return
	// 回退字体（国铁宋）的字面比号码机大，用更小的字号与数字视觉齐平
	const fbSize = fallbackSize || size
	let cx = x
	for (const ch of s) {
		const num = useNumberFont(ch)
		ctx.font = num ? `${size}px ${FONT_NUMBER}` : `${fbSize}px ${SERIF}`
		ctx.fillText(ch, cx, y)
		cx += measure(ctx, ch) + spacing
	}
}

/** 文字宽度：能用 measureText 就用，否则按字符类型估算（App 端 canvas 无此方法） */
function measure(ctx, text) {
	const s = String(text == null ? '' : text)
	if (!s) return 0
	if (typeof ctx.measureText === 'function') {
		try {
			const m = ctx.measureText(s)
			if (m && typeof m.width === 'number' && !isNaN(m.width) && m.width > 0) return m.width
		} catch (e) {}
	}
	return estimateWidth(ctx, s)
}

/** 按 font 里声明的字号估算宽度（Times New Roman：中文 1、数字 0.5、大写 0.722） */
function estimateWidth(ctx, s) {
	const m = /(\d+(?:\.\d+)?)px/.exec(String(ctx.font || '30px'))
	const size = m ? parseFloat(m[1]) : 30
	let w = 0
	for (let i = 0; i < s.length; i++) {
		const c = s.charCodeAt(i)
		if (c === 32) w += 0.25
		else if (c < 0x7f) w += (c >= 65 && c <= 90) ? 0.722 : 0.5
		else w += 1
	}
	return w * size
}

/**
 * 绘制整张车票
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {HTMLImageElement|string} bgImage 已加载的底图
 * @param {Object} f 票面数据
 * @returns {void}
 */
export function renderTicket(ctx, bgImage, f, scale) {
	const a = DX
	const d = DY
	// 倍率由调用方决定：H5 走超采样输出高清；App / 小程序画布尺寸固定，
	// 必须传 1，否则内容会被放大后画到画布之外。
	const k = scale > 0 ? scale : 1

	// 后续所有绘制沿用 800×535 的坐标，由 transform 统一缩放
	ctx.setTransform(1, 0, 0, 1, 0, 0)
	ctx.scale(k, k)

	// ── 画布底：白底 + 底纹（底纹四周留出 BG_INSET 白边）──
	ctx.clearRect(0, 0, W, H)
	ctx.fillStyle = 'white'
	ctx.fillRect(0, 0, W, H)
	if (bgImage) {
		// 四边各留 BG_INSET：底纹铺满白边以内的区域，留白醒目且不会被裁
		ctx.drawImage(bgImage, BG_INSET, BG_INSET, BG_W, BG_H)
	}

	ctx.textBaseline = 'middle'
	let y = 50
	let b = 45

	// ── 票号（红色，字号 55，小字间距）──
	ctx.fillStyle = 'red'
	ctx.textAlign = 'left'
	// 号码机字体只有数字字形，字母前缀（如 A）自动回退国铁宋
	// 字母前缀用更小字号（国铁宋字面更满，同字号会比号码机数字大一圈）
	fillNumberFontText(ctx, f.ticketNo, b + a, y + d, 55, 2, 44)

	// ── 检票信息（右上，右对齐）──
	ctx.fillStyle = 'black'
	ctx.font = `30px ${SERIF}`
	ctx.textAlign = 'right'
	ctx.fillText(String(f.checkinRoom || ''), 760 + a, y + d - 10)

	// ── 始发站 ──
	y += 55
	b = 60
	drawStation(ctx, {
		name: f.startStation,
		pinyin: f.startStationPY,
		x: b + a,
		y: y + d,
		tailGap: 33,     // 站名 ≥4 字时「站」字的额外间距系数
		padLeft: 15,
		clampPinyin: true
	})

	// ── 终到站 ──
	b = 550
	drawStation(ctx, {
		name: f.endStation,
		pinyin: f.endStationPY,
		x: b + a,
		y: y + d,
		tailGap: 25,
		padLeft: 20,
		clampPinyin: false
	})

	// ── 车次 + 下方箭头 ──
	b = 400
	// 车次号使用 traincode 字体（铁路车次专用字形）
	ctx.font = `46px ${FONT_TRAINCODE}`
	ctx.textAlign = 'center'
	// 车次：字母前缀回退宋体，数字走号码机字体
	fillNumberFontText(ctx, String(f.trainNo || ''), b + a, y + d, 46, 0, 32)
	// 箭头：横线 + 回勾
	ctx.lineWidth = 2
	ctx.setLineDash([])
	ctx.beginPath()
	ctx.moveTo(b + a - 55, y + d + 30)
	ctx.lineTo(b + a - 55 + 120, y + d + 30)
	ctx.lineTo(b + a - 55 + 105, y + d + 25)
	ctx.stroke()

	// ── 日期 + 时间 + 开 ──
	b = 40
	y += 85
	ctx.textAlign = 'left'
	drawDateTime(ctx, f.date, f.time, b + a, y + d)

	// ── 车厢 / 座位号 / 铺位 ──
	b = 510
	ctx.textAlign = 'left'
	putUnit(ctx, f.carriageNo, 40, () => (b + a), y + d, (nb) => { b = nb })
	ctx.font = `24px ${SERIF}`
	ctx.fillText('车', b + a, y + d)
	b += measure(ctx, '车') + 3
	{
		// 座位号：数字走号码机字体
		const v = String(f.seatNo || '')
		fillNumberFontText(ctx, v, b + a, y + d, 40, 0, 24)
		b += measureMixed(ctx, v, 40, 24) + 3
	}
	ctx.font = `24px ${SERIF}`
	ctx.fillText('号', b + a, y + d)
	b += measure(ctx, '号')
	ctx.fillText(String(f.seatPosition || ''), b + a, y + d)

	// ── 票价 + 元 + 票种圈标 + 坐席 ──
	y += 45
	b = 40
	ctx.font = `36px ${SERIF}`
	ctx.textAlign = 'left'
	const priceNum = Number(f.price)
	const priceText = `￥${(isNaN(priceNum) ? 0 : priceNum).toFixed(1)}`
	// 票价：数字走号码机字体，￥ 与小数点回退宋体
	fillNumberFontText(ctx, priceText, b + a, y + d, 36, 0, 24)
	const priceW = measureMixed(ctx, priceText, 36, 24)
	ctx.font = `24px ${SERIF}`
	ctx.fillText('元', b + priceW + 15, y + d)

	const marks = f.marks || {}
	const ordered = [
		['child', '孩'],
		['student', '学'],
		['online', '网'],
		['discount', '惠']
	]
	const activeCount = ordered.filter(([k]) => marks[k]).length
	// 圈标起始位置随勾选数量左移，保持整体居中
	b = 360 - 20 * activeCount
	ctx.font = `24px ${SERIF}`
	for (const [k, ch] of ordered) {
		if (!marks[k]) continue
		b += 40
		ctx.fillText(ch, b + a, y + d)
		drawMarkCircle(ctx, b + a, y + d)
	}

	ctx.font = `30px ${SERIF}`
	ctx.textAlign = 'center'
	ctx.fillText(String(f.seatClass || ''), 620 + a, y + d)

	// ── 附加信息两行 ──
	b = 40
	y += 35
	ctx.font = `24px ${SERIF}`
	ctx.textAlign = 'left'
	const lines = f.lines || {}
	if (lines.line1) ctx.fillText(lines.line1, b + a, y + d)
	y += 35
	if (lines.line2) ctx.fillText(lines.line2, b + a, y + d)

	// ── 证件号 + 姓名 ──
	y += 40
	ctx.textAlign = 'left'
	// 证件号：数字与 X 走号码机字体
	fillNumberFontText(ctx, String(f.identity || ''), b + a, y + d, 35, 0, 24)
	ctx.font = `32px ${SERIF}`
	ctx.fillText(String(f.name || ''), 400 + a, y + d)

	// ── 二维码（固定坐标，不叠加 dx/dy）──
	drawQr(ctx, f.qrcodeString || QR_TARGET, 600, 360, 136)

	// ── 虚线框 + 两行说明 ──
	y += 20
	ctx.setLineDash([10, 5])
	ctx.strokeRect(b + 40 + a, y + d, 460, 70)
	ctx.setLineDash([])

	y += 20
	ctx.font = `24px ${SERIF}`
	ctx.textAlign = 'center'
	const l3 = lines.line3 || { title: '纪念车票 仅供纪念', sub: '感谢使用铁路万花筒（next.laide.net.cn）' }
	ctx.fillText(l3.title, 300 + a, y + d)
	y += 30
	ctx.fillText(l3.sub, 300 + a, y + d)

	// ── 底部机器码 ──
	y += 50
	ctx.font = `27px ${SERIF}`
	ctx.textAlign = 'left'
	let code = String(f.ticketMachineId || '').trim()
	if (!code) {
		const serial = String(f.ticketSerial || '').trim()
		const idType = String(f.idType || '').trim()
		code = serial && idType ? `${serial}  ${idType}` : (serial || idType)
	}
	ctx.fillText(code, b + a, y + d)
}

/** 站名区：站名(均布) + 「站」+ 拼音 */
function drawStation(ctx, opt) {
	const { name, pinyin, x, y, tailGap, padLeft, clampPinyin } = opt
	const s = String(name || '')

	// 站名汉字：国铁宋
	ctx.font = `50px ${STATION_FONT}`
	ctx.textAlign = 'left'
	if (s.length < 4) {
		fillTextWithWidth(ctx, s, x, y, 160)
	} else {
		const extra = s.length - 3
		fillTextWithWidth(ctx, s, x - padLeft * extra, y, 170 + 20 * extra)
	}

	// 「站」字：系统宋体
	let sx = x + 165
	if (s.length >= 4) sx += tailGap * (s.length - 3)
	ctx.font = `32px ${SERIF}`
	ctx.fillText('站', sx, y)

	// 拼音
	ctx.font = `30px ${SERIF}`
	ctx.textAlign = 'center'
	const py = String(pinyin || '')
	if (clampPinyin) {
		// 始发站拼音：避免与站名重叠，取较大者
		const px = Math.max(x + 90, measure(ctx, py) / 2 + 100)
		ctx.fillText(py, px, y + 40)
	} else {
		ctx.fillText(py, x + 90, y + 40)
	}
}

/** 日期时间行：YYYY年MM月DD日 HH:MM开 */
function drawDateTime(ctx, dateStr, timeStr, x, y) {
	ctx.textAlign = 'left'
	const dt = new Date(String(dateStr || '').replace(/-/g, '/'))
	const ok = !isNaN(dt.getTime())
	let Y = ok ? String(dt.getFullYear()) : ''
	let M = ok ? String(dt.getMonth() + 1) : ''
	let D = ok ? String(dt.getDate()) : ''
	if (M.length === 1) M = '0' + M
	if (D.length === 1) D = '0' + D

	let cx = x
	// 数字（年月日、时刻）走号码机字体，汉字走宋体，字面高度不一致，
	// 统一用 fillNumberFontText 混排，汉字字号比数字小一档与票面一致
	const putNum = (txt, size) => {
		fillNumberFontText(ctx, txt, cx, y, size, 3, 24)
		cx += measureMixed(ctx, txt, size, 24) + 3
	}
	putNum(Y, 38)
	putNum('年', 24)
	putNum(M, 38)
	putNum('月', 24)
	putNum(D, 38)
	putNum('日', 24)
	cx += 10
	const t = String(timeStr || '')
	putNum(t, 38)
	putNum('开', 24)
}

/**
 * 混排文本的宽度：数字按号码机字号、其余按回退字号分别量后再相加
 */
function measureMixed(ctx, text, size, fallbackSize) {
	const s = String(text == null ? '' : text)
	let w = 0
	for (const ch of s) {
		ctx.font = useNumberFont(ch) ? `${size}px ${FONT_NUMBER}` : `${fallbackSize}px ${SERIF}`
		w += measure(ctx, ch)
	}
	return w
}

/** 票种圈标（半径 15，中心相对文字偏移 +12 / -2） */
function drawMarkCircle(ctx, x, y) {
	ctx.setLineDash([])
	ctx.lineWidth = 2
	ctx.beginPath()
	ctx.arc(x + 12, y - 2, 15, 0, Math.PI * 2)
	ctx.closePath()
	ctx.stroke()
}

/** 车厢号占位辅助：保持与原版一致的绘制顺序 */
function putUnit(ctx, val, size, getB, y, setB) {
	// 车厢号等数字走号码机字体
	const v = String(val || '')
	fillNumberFontText(ctx, v, getB() + 0, y, size, 0, 24)
	setB(getB() + measureMixed(ctx, v, size, 24) + 3)
}

/** 二维码指向的固定地址 */
export const QR_TARGET = 'https://next.laide.net.cn/h5'

/** 在画布指定位置绘制二维码（透明底，只画黑块） */
function drawQr(ctx, content, x, y, size) {
	let matrix
	try {
		matrix = createQrMatrix(content || ' ')
	} catch (e) {
		return
	}
	const n = matrix.size
	const cell = Math.floor(size / n)
	const offset = Math.floor((size - cell * n) / 2)
	ctx.fillStyle = '#000000'
	for (let row = 0; row < n; row++) {
		for (let col = 0; col < n; col++) {
			if (matrix.get(col, row)) {
				ctx.fillRect(x + offset + col * cell, y + offset + row * cell, cell, cell)
			}
		}
	}
}

/**
 * 输出画布尺寸（像素）
 * 页面据此设置 canvas.width/height，也据此算出预览宽高比
 */
export function ticketCanvasSize() {
	return { width: W * SCALE, height: H * SCALE }
}

/** 逻辑画布尺寸（绘制坐标基准，未乘倍率） */
export const TICKET_LOGICAL_SIZE = { width: W, height: H }

/** 高清倍率 */
export const TICKET_SCALE = SCALE

/** 底纹绘制尺寸（已扣除四周白边） */
export const TICKET_BG_SIZE = { width: BG_W, height: BG_H, inset: BG_INSET }
