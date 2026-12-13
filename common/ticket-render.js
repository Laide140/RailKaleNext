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

// 票面字体（只有两处专用字体）：
//  - 票号：数字用号码机（RailNumber.ttf），字母前缀回退宋体
//  - 站名汉字：国铁宋（CRfont.ttf）
//  其余一切——车次、日期、时间、车厢、座位号、票价、证件号、
//  席别、姓名、说明、底部机器码——全部用系统宋体。
// 字体文件由页面在绘制前通过 @font-face 注册并 await 加载完成，
// 否则 canvas 会用回退字体绘制，导致票面字体不对。
export const FONT_UITTI = 'RailUITTI'
export const FONT_NUMBER = 'RailKaleNumber'
export const FONT_TRAINCODE = 'RailTraincode'
/** 上票号字体（Arial）；系统已有时优先用系统，App 端靠这个文件 */
export const FONT_TICKETNO = 'RailTicketNo'

// 字体文件路径（供页面 @font-face 使用）
// 注意用相对路径：H5 可能部署在子路径（线上为 /h5/），
// 以 '/' 开头会指向域名根目录而 404
export const FONT_FILES = {
	[FONT_UITTI]: 'static/font/CRfont.ttf',
	[FONT_NUMBER]: 'static/font/RailNumber.ttf',
	[FONT_TRAINCODE]: 'static/font/traincode.ttf',
	[FONT_TICKETNO]: 'static/font/Arial.ttf'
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

/**
 * 系统黑体：姓名用
 *
 * 各平台按可用性依次取，都没有时退回通用 sans-serif。
 */
const SYSTEM_SANS = [
	'PingFang SC',       // iOS / macOS
	'Heiti SC',
	'Hiragino Sans GB',
	'Microsoft YaHei',   // Windows
	'黑体',
	'Noto Sans CJK SC',
	'sans-serif'
].map((f) => (f.indexOf(' ') >= 0 ? `"${f}"` : f)).join(', ')

/**
 * App / 小程序端 canvas 的 ctx.font 是简化实现：
 * 只接受「单个字体名」，逗号分隔的字体栈会被整体判为无效并回退系统默认字体。
 * 因此这里按平台给出两套值 —— H5 用完整字体栈保证各系统都有合适字形，
 * App 端只给一个名字（安卓上 serif/sans-serif 这两个通用名是可用的）。
 */
const IS_APP = (function () {
	// 用运行时特征判断，避免条件编译在非 vue 文件里不生效
	// H5 有 window 且没有 plus 运行时；App 端有 plus
	if (typeof plus !== 'undefined' && plus.runtime) return true
	return false
})()

/** 站名字体（国铁宋） */
const STATION_FONT = FONT_UITTI
/** 其余文字字体（系统宋体）：App 端用通用 serif */
const SERIF = IS_APP ? 'serif' : SYSTEM_SONG
/** 姓名用系统黑体：App 端用通用 sans-serif */
const SANS = IS_APP ? 'sans-serif' : SYSTEM_SANS

/**
 * 上票号字体：Arial
 *
 * 取不到 Arial 时按 Helvetica / 无衬线顺序回退，避免落到宋体上。
 */
// App 端只能给单个字体名，H5 才用完整栈
const TICKET_NO_FONT = IS_APP
	? FONT_TICKETNO
	: [
		FONT_TICKETNO,      // 随包的 Arial，各端完全一致
		'Arial',
		'Helvetica Neue',
		'Helvetica',
		'sans-serif'
	].map((f) => (f.indexOf(' ') >= 0 || f === FONT_TICKETNO ? `"${f}"` : f)).join(', ')

/**
 * 下票号（底部机器码）字体：宋体拉长版
 *
 * 真票底部机器码是窄高字形，宋体本身偏方正，
 * 用 canvas 纵向拉伸模拟，横向用 scaleX 压窄。
 */
const BOTTOM_NO_FONT = SERIF
// 只做纵向拉伸：横向压缩会让整串变窄、看起来像「变小的字」，
// 而真票的机器码是同样的字宽、只是更高更瘦长
const BOTTOM_NO_STRETCH_Y = 1.10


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

/** 票面上需要加粗的单位汉字（真票这些字是黑体加粗） */
const BOLD_UNITS = ['年', '月', '日', '元', '车', '号']

/**
 * 合成加粗
 *
 * 系统宋体在多数平台没有粗体字形，`bold 24px 宋体` 会被浏览器
 * 解析成普通字重（实测字宽完全相同，等于没加粗）。
 * 这里用「填充 + 同色描边」的方式人为增粗笔画。
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x
 * @param {number} y
 * @param {number} [strength] 描边宽度，默认 0.9
 */
function fillTextBold(ctx, text, x, y, strength) {
	const t = String(text == null ? '' : text)
	if (!t) return
	const prevStroke = ctx.strokeStyle
	const prevWidth = ctx.lineWidth
	const prevJoin = ctx.lineJoin
	// 先填充再用同色细描边。描边以轮廓为基准向外各扩半个线宽，
	// 所以线宽要小（0.6 左右），否则笔画糊成一团、字反而显得偏移
	const w = strength || 0.6
	ctx.fillText(t, x, y)
	try {
		ctx.strokeStyle = ctx.fillStyle
		ctx.lineWidth = w
		ctx.lineJoin = 'round'
		ctx.miterLimit = 2
		// 部分基座没有 strokeText，缺失时退化为普通填充（不加粗）
		if (typeof ctx.strokeText === 'function') ctx.strokeText(t, x, y)
	} catch (e) {}
	ctx.strokeStyle = prevStroke
	ctx.lineWidth = prevWidth
	ctx.lineJoin = prevJoin
	ctx.miterLimit = 10
}

/** 判断字符是否应由号码机字体绘制 */
function useNumberFont(ch) {
	return NUMBER_FONT_SUPPORTED.test(ch)
}

/**
 * 号码机字体的字号补偿系数
 *
 * RailNumber.ttf 的字面比常规字体小一圈：同为 40px 时，
 * 它的数字墨高只有 20px，而系统宋体是 27px（实测于 Songti SC），
 * 即对齐墨高需要约 1.35 倍。
 *
 * 但完全对齐墨高反而显得数字过重（预览对比 ×1.0/1.1/1.15/1.2/1.35 后确定）。
 * 取 1.2：数字比同行汉字略高一线，最接近真票的观感，
 * 又不会把「年/月/日」压得过小。
 */
const NUMBER_FONT_SCALE = 1.2

/**
 * 逐字混排绘制
 *
 * 票面的字体分工：
 *   号码机 —— 票号、日期时间、车厢号、座位号、票价、证件号里的数字
 *   宋体   —— 其余全部（车次、汉字、符号、说明、底部机器码等）
 *
 * 数字会自动按 NUMBER_FONT_SCALE 放大字号以补偿号码机字面偏小，
 * 汉字仍走 fallbackSize（字面更满，用更小字号与数字视觉齐平）。
 *
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} text
 * @param {number} x 起始 x
 * @param {number} y 基线
 * @param {number} size 数字的「宋体基准字号」（内部会再乘补偿系数）
 * @param {number} spacing 字间距
 * @param {number} [fallbackSize] 汉字/符号字号，默认与 size 相同
 * @param {boolean} [numberFont] 是否启用号码机字体；false 则整段走宋体
 * @param {string}  [forceFamily] 整段强制字体族（票号用）
 * @param {string[]} [boldSet] 需要加粗的字符
 */
function fillNumberFontText(ctx, text, x, y, size, spacing, fallbackSize, numberFont, forceFamily, boldSet) {
	const s = String(text == null ? '' : text)
	if (!s) return
	const fbSize = fallbackSize || size
	// 号码机字面偏小，按补偿系数放大，才能与宋体数字视觉齐平
	const numSize = Math.round(size * NUMBER_FONT_SCALE)
	let cx = x
	// 同行内数字与汉字的字号不同，textBaseline='middle' 是按各自字号居中，
	// 直接用同一个 y 会让大号数字在视觉上偏高。这里按字号差做垂直补偿，
	// 让所有字符的墨迹中心对齐同一条水平线。
	let refSize = fbSize
	if (forceFamily) refSize = size
	else if (numberFont) refSize = numSize
	const baseY = y
	for (const ch of s) {
		let family = SERIF
		let fs = fbSize
		if (forceFamily) {
			// 整段强制某个字体族（票号用 Arial / 宋体）
			family = forceFamily
			fs = size
		} else if (numberFont && useNumberFont(ch)) {
			// 数字走号码机（已按系数放大）；字母、符号回退宋体
			family = FONT_NUMBER
			fs = numSize
		}
		ctx.font = `${fs}px ${family}`
		// 小字号相对基准字号略微下移，抵消「字越大视觉重心越靠上」的错觉
		const w = measure(ctx, ch)
		const cy = baseY + (refSize - fs) * 0.12
		if (boldSet && boldSet.indexOf(ch) >= 0) {
			// 「年月日元车号」等汉字加粗：系统宋体多无粗体字形，用描边增粗
			fillTextBold(ctx, ch, cx, cy, Math.max(0.5, fs * 0.022))
		} else {
			ctx.fillText(ch, cx, cy)
		}
		cx += w + spacing
	}
}

/** 文字宽度：能用 measureText 就用，否则按字符类型估算（App 端 canvas 无此方法） */
function measure(ctx, text) {
	const s = String(text == null ? '' : text)
	if (!s) return 0
	// App 端不要用 measureText：uni.createCanvasContext 的实现在自定义字体下
	// 返回的是回退字体的度量，甚至对单字符返回整串宽度，导致逐字推进量算错，
	// 票面表现为「每个字之间都被拉开」。这里直接用字号估算，
	// 结果稳定且与 fillText 的实际推进基本一致。
	if (!IS_APP && typeof ctx.measureText === 'function') {
		try {
			const m = ctx.measureText(s)
			if (m && typeof m.width === 'number' && !isNaN(m.width) && m.width > 0) return m.width
		} catch (e) {}
	}
	return estimateWidth(ctx, s)
}

/** 按 font 里声明的字号估算宽度（Times New Roman：中文 1、数字 0.5、大写 0.722） */
function estimateWidth(ctx, s) {
	const fontStr = String(ctx.font || '30px')
	const m = /(\d+(?:\.\d+)?)px/.exec(fontStr)
	const size = m ? parseFloat(m[1]) : 30
	// 号码机字体的数字比常规字体窄得多（实测约 0.29em），
	// 按常规的 0.5em 会把宽度高估一大截，逐字绘制时字间距就被撑开。
	const isNumberFont = fontStr.indexOf(FONT_NUMBER) >= 0
	let w = 0
	for (let i = 0; i < s.length; i++) {
		const c = s.charCodeAt(i)
		if (isNumberFont && c >= 48 && c <= 57) {
			w += 0.30
		} else if (c === 32) {
			w += 0.25
		} else if (c < 0x7f) {
			w += (c >= 65 && c <= 90) ? 0.68 : 0.5
		} else {
			w += 1
		}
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

	// 后续所有绘制沿用 800×535 的坐标，需要按倍率缩放。
	//
	// App 端（uni.createCanvasContext）绝对不能调 setTransform：
	// 它虽然存在，但会把绘制队列重置掉 —— 之后所有 fillRect/fillText
	// 都不生效，draw 的回调也不再触发，最终导出一张白票。
	// 画布每次都是新建的，状态本来就是干净的，无需复位；
	// 倍率用 scale 表达即可（App 端恒为 1，等于不变换）。
	if (k !== 1 && typeof ctx.scale === 'function') {
		ctx.scale(k, k)
	}

	// ── 画布底：白底 + 底纹（底纹四周留出 BG_INSET 白边）──
	ctx.clearRect(0, 0, W, H)
	ctx.fillStyle = 'white'
	ctx.fillRect(0, 0, W, H)
	if (bgImage) {
		// 四边各留 BG_INSET：底纹铺满白边以内的区域，留白醒目且不会被裁
		// H5 传 <img>，App 传本地文件路径，两种 drawImage 都认
		try {
			ctx.drawImage(bgImage, BG_INSET, BG_INSET, BG_W, BG_H)
		} catch (e) {
			// 底纹绘制失败不应让整张票出不来，退化成白底
		}
	}

	ctx.textBaseline = 'middle'
	let y = 50
	let b = 45

	// ── 票号（红色，字号 55，小字间距）──
	ctx.fillStyle = 'red'
	ctx.textAlign = 'left'
	// 号码机字体只有数字字形，字母前缀（如 A）自动回退国铁宋
	// 字母前缀用更小字号（国铁宋字面更满，同字号会比号码机数字大一圈）
	// 上票号：Arial（真票票号是无衬线体，不是号码机）
	// 字号 46：真票票号与站名同高，原来的 55 明显压过站名
	fillNumberFontText(ctx, f.ticketNo, b + a, y + d, 46, 2, 46, false, TICKET_NO_FONT)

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
	ctx.textAlign = 'center'
	// 车次整串一次绘制。
	// 不能用 fillNumberFontText 逐字画：它按字符逐个累加 x，
	// 配合 textAlign='center' 时每个字符都各自居中，整串会整体偏移。
	// 车次不含号码机数字，直接整串 fillText 即可，位置才准确。
	// 不用 bold 前缀：App 端 canvas 的 ctx.font 解析不了粗体写法，
	// 整条 font 会失效并回退默认字体。改用与其它字段一致的描边加粗。
	ctx.font = `50px ${SERIF}`
	fillTextBold(ctx, String(f.trainNo || ''), b + a, y + d, 0.8)
	// 箭头：横线 + 回勾
	ctx.lineWidth = 2
	if (typeof ctx.setLineDash === 'function') ctx.setLineDash([])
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
	fillTextBold(ctx, '车', b + a, y + d, 0.6)
	b += measure(ctx, '车') + 3
	{
		// 座位号：数字走号码机，字母 A–F 用宋体并加粗（真票的席别字母是粗体）
		const v = String(f.seatNo || '')
		fillNumberFontText(ctx, v, b + a, y + d, 40, 0, 24, true, null, ['A','B','C','D','E','F','a','b','c','d','e','f'])
		b += measureMixed(ctx, v, 40, 24, true) + 3
	}
	ctx.font = `24px ${SERIF}`
	fillTextBold(ctx, '号', b + a, y + d, 0.6)
	b += measure(ctx, '号')
	ctx.fillText(String(f.seatPosition || ''), b + a, y + d)

	// ── 票价 + 元 + 票种圈标 + 坐席 ──
	y += 45
	b = 40
	ctx.font = `36px ${SERIF}`
	ctx.textAlign = 'left'
	const priceNum = Number(f.price)
	const priceText = `￥${(isNaN(priceNum) ? 0 : priceNum).toFixed(1)}`
	// 票价：数字走号码机，￥ 与小数点回退宋体
	fillNumberFontText(ctx, priceText, b + a, y + d, 36, 0, 24, true)
	const priceW = measureMixed(ctx, priceText, 36, 24, true)
	ctx.font = `24px ${SERIF}`
	fillTextBold(ctx, '元', b + priceW + 15, y + d, 0.6)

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
	// 证件号：数字走号码机，X / 星号回退宋体
	fillNumberFontText(ctx, String(f.identity || ''), b + a, y + d, 35, 0, 24, true)
	// 姓名：系统黑体（真票姓名为无衬线黑体）
	ctx.font = `32px ${SANS}`
	ctx.fillText(String(f.name || ''), 400 + a, y + d)

	// ── 二维码（固定坐标，不叠加 dx/dy）──
	drawQr(ctx, f.qrcodeString || QR_TARGET, 600, 360, 136)

	// ── 虚线框 + 两行说明 ──
	y += 20
	if (typeof ctx.setLineDash === 'function') ctx.setLineDash([10, 5])
	ctx.strokeRect(b + 40 + a, y + d, 460, 70)
	if (typeof ctx.setLineDash === 'function') ctx.setLineDash([])

	y += 20
	ctx.font = `24px ${SERIF}`
	ctx.textAlign = 'center'
	const l3 = lines.line3 || { title: '纪念车票 仅供纪念', sub: '感谢使用 RailKale（next.laide.net.cn）' }
	ctx.fillText(l3.title, 300 + a, y + d)
	y += 30
	ctx.fillText(l3.sub, 300 + a, y + d)

	// ── 底部机器码（下票号）：宋体拉长版 ──
	y += 50
	ctx.textAlign = 'left'
	let code = String(f.ticketMachineId || '').trim()
	const idType = String(f.idType || '').trim()
	if (!code) {
		const serial = String(f.ticketSerial || '').trim()
		code = serial || ''
	}
	// 真票底票号末尾带证件类型码（JM 居民身份证 / HZ 护照 / NG 港澳通行证），
	// 它属于底票号的一部分，必须跟着整串一起拉伸加粗，不能漏掉
	if (code && idType && code.indexOf(idType) < 0) {
		code = code + '  ' + idType
	} else if (!code && idType) {
		code = idType
	}
	{
		// 真票底部机器码是窄高字形：以基线为锚点向上纵向拉伸
		// 整串（含尾部的证件类型码 JM/HZ/NG）一起拉伸并加粗，
		// 否则类型码会显得又细又矮、和前半段不是一类字
		const bx = b + a
		ctx.save()
		ctx.translate(bx, y + d)
		ctx.scale(1, BOTTOM_NO_STRETCH_Y)
		ctx.font = `25px ${BOTTOM_NO_FONT}`
		fillTextBold(ctx, code, 0, 0, 0.55)
		ctx.restore()
		ctx.font = `27px ${SERIF}`
	}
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
	// 日期/时间的数字走号码机，年/月/日加粗宋体。
	// 号码机字形的左右留白比宋体窄，字间距必须放大，否则「2025年」
	// 会糊成一团、看起来像整体偏移。
	const GAP = 2
	// 号码机字形右侧留白很窄，下一个数字组紧贴前面的「年」时几乎是贴着的。
	// 在每个数字组/时间组前面再多留一点，让「年」「开」不会被压住。
	const LEAD = 1
	const putNum = (txt, size, lead) => {
		cx += lead || 0
		fillNumberFontText(ctx, txt, cx, y, size, GAP, 24, true, null, BOLD_UNITS)
		cx += measureMixed(ctx, txt, size, 24, true, GAP)
	}
	putNum(Y, 38)
	putNum('年', 24)
	putNum(M, 38, LEAD)
	putNum('月', 24)
	putNum(D, 38, LEAD)
	putNum('日', 24)
	// 日期与时间之间原本只有 10px，「日」与「17」几乎连在一起
	cx += 6
	const t = String(timeStr || '')
	putNum(t, 38, LEAD)
	putNum('开', 24)
}

/**
 * 混排文本的宽度：数字按号码机字号、其余按回退字号分别量后再相加
 */
/**
 * 混排文本宽度
 *
 * 必须和 fillNumberFontText 用完全一致的字体与字号，
 * 否则排版会错位（号码机放大后宽度更宽）。
 *
 * @param {boolean} [numberFont] 数字是否走号码机
 */
function measureMixed(ctx, text, size, fallbackSize, numberFont, spacing) {
	const s = String(text == null ? '' : text)
	const fbSize = fallbackSize || size
	const numSize = Math.round(size * NUMBER_FONT_SCALE)
	const gap = spacing || 0
	let w = 0
	for (const ch of s) {
		if (numberFont && useNumberFont(ch)) {
			ctx.font = `${numSize}px ${FONT_NUMBER}`
		} else {
			ctx.font = `${fbSize}px ${SERIF}`
		}
		// 必须与 fillNumberFontText 的累加方式完全一致：
		// 每字符宽度 + 字间距；漏算 spacing 会让后续内容逐字漂移
		w += measure(ctx, ch) + gap
	}
	return w
}

/** 票种圈标（半径 15，中心相对文字偏移 +12 / -2） */
function drawMarkCircle(ctx, x, y) {
	if (typeof ctx.setLineDash === 'function') ctx.setLineDash([])
	ctx.lineWidth = 2
	ctx.beginPath()
	ctx.arc(x + 12, y - 2, 15, 0, Math.PI * 2)
	ctx.closePath()
	ctx.stroke()
}

/** 车厢号占位辅助：保持与原版一致的绘制顺序 */
function putUnit(ctx, val, size, getB, y, setB) {
	// 车厢号：数字走号码机
	const v = String(val || '')
	fillNumberFontText(ctx, v, getB() + 0, y, size, 0, 24, true)
	setB(getB() + measureMixed(ctx, v, size, 24, true) + 3)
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
