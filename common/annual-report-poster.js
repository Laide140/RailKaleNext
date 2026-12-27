/**
 * 2026 年度报告海报（深蓝 + 金色；右下角扫码查看）
 * 逻辑尺寸 450×780；H5 2 倍输出，App 按逻辑尺寸导出（参考纪念车票）。
 */
import { createQrMatrix } from './qrcode.js'
import { ANNUAL_QR_URL } from './annual-report.js'

export const ANNUAL_POSTER_SIZE = { width: 450, height: 780 }
const W = ANNUAL_POSTER_SIZE.width
const H = ANNUAL_POSTER_SIZE.height
const GOLD = '#F6C85F'
const INK = '#F8FAFC'
const MUTED = '#94A3B8'
const TEAL = '#5EEAD4'
const SANS = (typeof plus !== 'undefined' && plus.runtime) ? 'sans-serif' : '"PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif'

function setFont(ctx, size, weight) { ctx.font = (weight ? weight + ' ' : '') + size + 'px ' + SANS }
function text(ctx, s, x, y, size, color, o) {
	o = o || {}
	if (s === undefined || s === null || s === '') return
	ctx.textAlign = o.align || 'left'
	ctx.textBaseline = 'alphabetic'
	setFont(ctx, size, o.weight || '')
	ctx.fillStyle = color
	ctx.fillText(String(s), x, y)
}
function roundPath(ctx, x, y, w, h, r) {
	const rr = Math.min(r, w / 2, h / 2)
	ctx.beginPath()
	ctx.moveTo(x + rr, y); ctx.lineTo(x + w - rr, y)
	ctx.quadraticCurveTo(x + w, y, x + w, y + rr); ctx.lineTo(x + w, y + h - rr)
	ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h); ctx.lineTo(x + rr, y + h)
	ctx.quadraticCurveTo(x, y + h, x, y + h - rr); ctx.lineTo(x, y + rr)
	ctx.quadraticCurveTo(x, y, x + rr, y); ctx.closePath()
}
function fillRound(ctx, x, y, w, h, r, color) { roundPath(ctx, x, y, w, h, r); ctx.fillStyle = color; ctx.fill() }
function strokeRound(ctx, x, y, w, h, r, color, lw) { roundPath(ctx, x, y, w, h, r); ctx.strokeStyle = color; ctx.lineWidth = lw || 1; ctx.stroke() }

function estWidth(s, size) {
	let w = 0
	const str = String(s || '')
	for (let i = 0; i < str.length; i++) {
		const c = str.charCodeAt(i)
		w += c === 32 ? 0.3 : (c < 0x7f ? 0.57 : 1)
	}
	return w * size
}
function fitSize(s, maxW, size, minSize) {
	let n = size
	const min = minSize || 12
	while (n > min && estWidth(s, n) > maxW) n--
	return n
}
function wrap(s, size, maxW) {
	const out = []
	let line = ''
	let w = 0
	for (const ch of String(s || '')) {
		if (ch === '\n') { if (line) out.push(line); line = ''; w = 0; continue }
		const cw = estWidth(ch, size)
		if (w + cw > maxW && line) { out.push(line); line = ''; w = 0 }
		line += ch; w += cw
	}
	if (line) out.push(line)
	return out
}

function statCells(stats) {
	const s = stats || {}
	const cell = (label, name, count, unit) => {
		const v = name ? (unit === 'km' ? name : name) : '—'
		const sub = count ? (unit === 'km' ? '' : String(count) + ' 次') : ''
		return { label, value: v, sub }
	}
	return [
		cell('最常坐的车型', s.topModel && s.topModel.name, s.topModel && s.topModel.count),
		cell('出发最多的站', s.topStart && s.topStart.name, s.topStart && s.topStart.count),
		cell('到达最多的站', s.topEnd && s.topEnd.name, s.topEnd && s.topEnd.count),
		cell('偏爱的席别', s.topSeat && s.topSeat.name, s.topSeat && s.topSeat.count),
		cell('偏爱的出发时段', s.topDayPart && s.topDayPart.name, s.topDayPart && s.topDayPart.count),
		{ label: '2026 总里程', value: s.totalKm ? String(s.totalKm) : '—', sub: s.totalKm ? 'km' : '' }
	]
}

export function drawAnnualPoster(ctx, opts, avatarDrawable) {
	const stats = (opts && opts.stats) || {}
	const nickname = (opts && opts.nickname) || '铁路旅人'
	const total = stats.total || 0

	// night sky
	ctx.fillStyle = '#0B1220'
	ctx.fillRect(0, 0, W, H)
	// stars
	const stars = [[34, 96, 1.2], [402, 128, 1.5], [70, 250, 1], [380, 310, 1.4], [24, 420, 1.2], [420, 500, 1], [58, 590, 1.2], [386, 636, 1.5], [110, 70, 1], [300, 62, 1.2]]
	stars.forEach(([x, y, r]) => { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fill() })
	// top glow circle (subtle)
	try {
		ctx.beginPath(); ctx.arc(390, 74, 110, 0, Math.PI * 2); ctx.fillStyle = 'rgba(246,200,95,.08)'; ctx.fill()
		ctx.beginPath(); ctx.arc(34, 700, 100, 0, Math.PI * 2); ctx.fillStyle = 'rgba(94,234,212,.06)'; ctx.fill()
	} catch (e) {}

	// brand
	fillRound(ctx, 34, 34, 90, 24, 12, GOLD)
	text(ctx, 'RAILKALE', 79, 50.5, 9, '#0B1220', { align: 'center', weight: 'bold' })
	text(ctx, '2026 年度乘车报告', 416, 50, 11, MUTED, { align: 'right' })

	// year hero
	text(ctx, '2026', 34, 154, 72, GOLD, { weight: 'bold' })
	text(ctx, '我的铁路年度报告', 34, 190, 22, INK, { weight: 'bold' })
	text(ctx, total ? `这一年，你在铁轨上写下了 ${total} 段旅程。` : '2026，下一站见。', 34, 216, 12, MUTED)

	// avatar + nickname
	const avX = 34, avY = 244, avR = 27
	if (avatarDrawable) {
		try {
			ctx.save()
			ctx.beginPath(); ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2); ctx.clip()
			ctx.drawImage(avatarDrawable, avX, avY, avR * 2, avR * 2)
			ctx.restore()
		} catch (e) {
			try { ctx.drawImage(avatarDrawable, avX, avY, avR * 2, avR * 2) } catch (e2) {}
		}
		try { ctx.beginPath(); ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2); ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke() } catch (e) {}
	} else {
		try {
			ctx.beginPath(); ctx.arc(avX + avR, avY + avR, avR, 0, Math.PI * 2); ctx.fillStyle = '#1E2B44'; ctx.fill()
			ctx.strokeStyle = GOLD; ctx.lineWidth = 2; ctx.stroke()
		} catch (e) {}
		text(ctx, String(nickname || '旅').slice(0, 1), avX + avR, avY + avR + 9, 24, GOLD, { align: 'center', weight: 'bold' })
	}
	text(ctx, nickname, avX + avR * 2 + 14, avY + 20, 20, INK, { weight: 'bold' })
	text(ctx, `${total} 段出发 · ${stats.totalKm ? stats.totalKm + ' km' : '每一段都算数'}`, avX + avR * 2 + 14, avY + 42, 11, MUTED)

	// stat grid 2 cols × 3 rows
	const cells = statCells(stats)
	const gx = 34, gy = 320, cw = 183, ch = 72, gapX = 16, gapY = 10
	cells.forEach((c, i) => {
		const x = gx + (i % 2) * (cw + gapX)
		const y = gy + Math.floor(i / 2) * (ch + gapY)
		fillRound(ctx, x, y, cw, ch, 13, 'rgba(255,255,255,.055)')
		strokeRound(ctx, x, y, cw, ch, 13, 'rgba(255,255,255,.09)', 1)
		text(ctx, c.label, x + 13, y + 20, 9.5, MUTED)
		const vSize = fitSize(c.value, cw - 44, 18, 12)
		text(ctx, c.value, x + 13, y + 47, vSize, i === 0 ? GOLD : INK, { weight: 'bold' })
		if (c.sub) text(ctx, c.sub, x + cw - 13, y + 48, 10, TEAL, { align: 'right' })
	})

	// quote
	const quote = total
		? `${stats.firstDateText} — ${stats.lastDateText}，${stats.spanDays || 1} 天的故事，藏在 ${stats.totalKm || '—'} 公里的风景里。`
		: '没有出发的日子，也在认真生活。下一段旅程，我们铁轨上见。'
	const qlines = wrap(quote, 12, 372).slice(0, 2)
	qlines.forEach((ln, i) => text(ctx, ln, 34, 592 + i * 20, 12, '#CBD5E1'))

	// divider + QR footer
	try { ctx.strokeStyle = 'rgba(255,255,255,.13)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(34, 650); ctx.lineTo(416, 650); ctx.stroke() } catch (e) {}
	text(ctx, 'RailKale · 铁路万花筒', 34, 676, 11, INK, { weight: 'bold' })
	text(ctx, '每一段出发，都算数。', 34, 696, 10, MUTED)
	text(ctx, '扫码查看我的 2026 年度报告', 34, 730, 10, GOLD)

	// QR bottom-right
	let matrix = null
	try { matrix = createQrMatrix((opts && opts.qrUrl) || ANNUAL_QR_URL) } catch (e) {}
	if (matrix) {
		const box = 84, bx = 416 - box, by = 660
		fillRound(ctx, bx - 7, by - 7, box + 14, box + 14, 10, '#FFFFFF')
		const n = matrix.size
		const cell = Math.floor(box / n)
		const pad = Math.floor((box - cell * n) / 2)
		ctx.fillStyle = '#0B1220'
		for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
			if (matrix.get(c, r)) ctx.fillRect(bx + pad + c * cell, by + pad + r * cell, cell, cell)
		}
	}
}

export function dataUrlToImageH5(src) {
	return new Promise((resolve) => {
		if (!src) return resolve(null)
		try {
			const img = new Image()
			img.onload = () => resolve(img)
			img.onerror = () => resolve(null)
			img.src = src
		} catch (e) { resolve(null) }
	})
}

export async function renderAnnualPoster(opts, vm) {
	// #ifdef H5
	const img = opts && opts.avatar ? await dataUrlToImageH5(opts.avatar) : null
	const scale = 2
	const canvas = document.createElement('canvas')
	canvas.width = W * scale
	canvas.height = H * scale
	const ctx = canvas.getContext('2d')
	ctx.scale(scale, scale)
	drawAnnualPoster(ctx, opts || {}, img)
	return canvas.toDataURL('image/jpeg', 0.92)
	// #endif

	// #ifndef H5
	const useVm = vm || (() => { try { const p = getCurrentPages(); const g = p[p.length - 1]; return g && (g.$vm || g) } catch (e) { return null } })()
	const ctx = uni.createCanvasContext('annualPosterCanvas', useVm)
	drawAnnualPoster(ctx, opts || {}, (opts && opts.avatar) || null)
	await new Promise((resolve) => {
		let done = false
		const finish = () => { if (done) return; done = true; clearTimeout(timer); resolve() }
		const timer = setTimeout(finish, 8000)
		try { ctx.draw(true, finish) } catch (e) { finish() }
	})
	return await new Promise((resolve, reject) => {
		uni.canvasToTempFilePath({
			canvasId: 'annualPosterCanvas', fileType: 'jpg', quality: 0.92,
			x: 0, y: 0, width: W, height: H, destWidth: W, destHeight: H,
			success: (r) => resolve(r.tempFilePath),
			fail: (err) => reject(new Error(err.errMsg || '导出图片失败'))
		}, useVm)
	})
	// #endif
}
