/**
 * 行程分享海报渲染（H5 原生 canvas / App uni canvas）
 * 只接收分享载荷（已按用户勾选白名单裁剪过的字段），不会接触证件号/票码。
 */
import { shareDisplay, buildLineMapRows } from './travel-share.js'

export const SHARE_POSTER_SIZE = { width: 450, height: 820 }
const W = SHARE_POSTER_SIZE.width

function lineMapRowsOf(payload, stationNames) {
	const list = (stationNames && stationNames.length) ? stationNames : [(payload && payload.start) || '', (payload && payload.end) || ''].filter(Boolean)
	return buildLineMapRows(list)
}
function lineMapBlockHeight(rows) { return 42 + rows.length * 24 + 10 }

/** 按已选择内容计算海报高度（避免只有必选字段时下半张空白） */
export function getSharePosterHeight(payload, stationNames, hasMap) {
	const p = payload || {}
	const d = shareDisplay(p)
	let y = 240
	if (p.route) y += (hasMap ? 233 : lineMapBlockHeight(lineMapRowsOf(p, stationNames))) + 14
	if (d.metaRows.length) y += Math.ceil(d.metaRows.length / 2) * 47 + 8
	if (d.note) {
		const lines = wrapText(d.note, 13, 334).slice(0, 4)
		y += 30 + lines.length * 20 + 8 + 12
	}
	return Math.max(560, Math.min(820, Math.ceil(y + 66)))
}

const SANS = (typeof plus !== 'undefined' && plus.runtime) ? 'sans-serif' : '"PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif'

function hexToRgb(hex) {
	const h = String(hex || '').replace('#', '')
	const s = h.length === 3 ? h.split('').map(c => c + c).join('') : h
	if (!/^[0-9a-fA-F]{6}$/.test(s)) return { r: 59, g: 125, b: 216 }
	return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) }
}
function rgb(c, a = 1) { return a >= 1 ? `rgb(${c.r},${c.g},${c.b})` : `rgba(${c.r},${c.g},${c.b},${a})` }
function mix(hex, targetHex, amount) {
	const a = hexToRgb(hex), b = hexToRgb(targetHex), t = Math.max(0, Math.min(1, amount))
	const r = Math.round(a.r + (b.r - a.r) * t), g = Math.round(a.g + (b.g - a.g) * t), bl = Math.round(a.b + (b.b - a.b) * t)
	return `rgb(${r},${g},${bl})`
}

function setFont(ctx, size, weight = '') {
	ctx.font = (weight ? weight + ' ' : '') + size + 'px ' + SANS
}
function setFill(ctx, c) { ctx.fillStyle = c }
function setStroke(ctx, c, width) { ctx.strokeStyle = c; ctx.lineWidth = width }
function text(ctx, s, x, y, size, color, opts = {}) {
	if (!s) return
	ctx.textAlign = opts.align || 'left'
	ctx.textBaseline = 'alphabetic'
	setFont(ctx, size, opts.weight || '')
	setFill(ctx, color)
	ctx.fillText(String(s), x, y)
}
function roundRectPath(ctx, x, y, w, h, r) {
	const rr = Math.min(r, w / 2, h / 2)
	ctx.beginPath()
	ctx.moveTo(x + rr, y)
	ctx.lineTo(x + w - rr, y)
	ctx.quadraticCurveTo(x + w, y, x + w, y + rr)
	ctx.lineTo(x + w, y + h - rr)
	ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h)
	ctx.lineTo(x + rr, y + h)
	ctx.quadraticCurveTo(x, y + h, x, y + h - rr)
	ctx.lineTo(x, y + rr)
	ctx.quadraticCurveTo(x, y, x + rr, y)
	ctx.closePath()
}
function fillRound(ctx, x, y, w, h, r, color) {
	roundRectPath(ctx, x, y, w, h, r)
	setFill(ctx, color)
	ctx.fill()
}

function estWidth(s, size) {
	let w = 0
	const str = String(s || '')
	for (let i = 0; i < str.length; i++) {
		const c = str.charCodeAt(i)
		if (c === 32) w += 0.3
		else if (c < 0x7f) w += (c >= 65 && c <= 90) ? 0.68 : 0.55
		else w += 1
	}
	return w * size
}
function fitSize(s, maxWidth, size, minSize = 15) {
	let n = size
	while (n > minSize && estWidth(s, n) > maxWidth) n -= 1
	return n
}
function wrapText(s, size, maxWidth) {
	const out = []
	const raw = String(s || '')
	raw.split('\n').forEach(par => {
		let line = ''
		let width = 0
		for (const ch of par) {
			const cw = estWidth(ch, size)
			if (width + cw > maxWidth && line) { out.push(line); line = ''; width = 0 }
			line += ch
			width += cw
		}
		if (line) out.push(line)
	})
	return out
}

/** Draw the poster onto a canvas 2D-like context, logical coordinates 450×820. */
export function drawSharePoster(ctx, opts) {
	const payload = (opts && opts.payload) || {}
	const hasMap = !!(opts && opts.mapImage)
	const H = getSharePosterHeight(payload, opts && opts.stationNames, hasMap)
	const theme = (opts && opts.themeColor) || '#3B7DD8'
	const d = shareDisplay(payload)

	// background + card
	setFill(ctx, mix(theme, '#FFFFFF', 0.9))
	ctx.fillRect(0, 0, W, H)
	// subtle top band (keeps the poster fresh even for minimal shares)
	fillRound(ctx, 18, 18, W - 36, H - 36, 28, '#FFFFFF')

	// brand pill
	fillRound(ctx, 38, 36, 98, 24, 12, theme)
	text(ctx, 'RAILKALE', 87, 52.5, 9, '#FFFFFF', { align: 'center', weight: 'bold' })
	text(ctx, '行程分享', 412, 52, 11, '#98A2B3', { align: 'right' })

	// train + optional date/time
	const trainSize = fitSize(payload.train || '', 268, 56, 32)
	text(ctx, payload.train || '—', 38, 128, trainSize, '#101828', { weight: 'bold' })
	if (d.when) text(ctx, d.when, 412, 102, 12, '#667085', { align: 'right' })

	// from → to
	const align = payload.start && payload.end ? 'left' : 'left'
	const fromSize = fitSize(payload.start || '', 166, 25, 15)
	const toSize = fitSize(payload.end || '', 166, 25, 15)
	text(ctx, payload.start || '—', 38, 177, fromSize, '#101828', { weight: 'bold' })
	text(ctx, payload.end || '—', 412, 177, toSize, '#101828', { align: 'right', weight: 'bold' })
	// little route arrow in the gap
	try {
		const lx = 38 + Math.min(166, estWidth(payload.start || '', fromSize)) + 14
		const rx = 412 - Math.min(166, estWidth(payload.end || '', toSize)) - 14
		if (rx > lx + 20) {
			setStroke(ctx, mix(theme, '#FFFFFF', 0.25), 3)
			ctx.beginPath(); ctx.moveTo(lx, 168); ctx.lineTo(rx, 168); ctx.stroke()
			ctx.beginPath(); ctx.moveTo(rx - 7, 162); ctx.lineTo(rx, 168); ctx.lineTo(rx - 7, 174); ctx.stroke()
		}
	} catch (e) {}

	// seat pill
	if (d.seatText) {
		const seatSize = fitSize(d.seatText, 280, 12, 10)
		const sw = Math.min(300, Math.max(70, estWidth(d.seatText, seatSize) + 24))
		fillRound(ctx, 38, 197, sw, 27, 13.5, mix(theme, '#FFFFFF', 0.9))
		text(ctx, d.seatText, 50, 214.5, seatSize, theme, { weight: 'bold' })
	}

	let y = 240
	// train route map: mapLine + AMap static map; station-list fallback if map unavailable
	if (payload.route && hasMap) {
		const rh = 233
		fillRound(ctx, 38, y, 374, rh, 18, mix(theme, '#FFFFFF', 0.94))
		text(ctx, '列车线路图', 54, y + 23, 10, theme, { weight: 'bold' })
		const stations = (opts && opts.stationNames) || []
		text(ctx, (stations.length || '') + (stations.length ? ' 站' : ''), 397, y + 23, 9, theme, { align: 'right' })
		try { ctx.drawImage(opts.mapImage, 48, y + 34, 354, 189) } catch (e) {}
		y += rh + 14
	} else if (payload.route) {
		const stations = (opts && opts.stationNames && opts.stationNames.length)
			? opts.stationNames
			: [payload.start, payload.end].filter(Boolean)
		const rows = buildLineMapRows(stations)
		const rh = lineMapBlockHeight(rows)
		fillRound(ctx, 38, y, 374, rh, 18, mix(theme, '#FFFFFF', 0.94))
		text(ctx, '列车线路图', 54, y + 23, 10, theme, { weight: 'bold' })
		text(ctx, (stations.length || rows.length) + ' 站', 397, y + 23, 9, theme, { align: 'right' })
		rows.forEach((row, i) => {
			const cx = 63
			const cy = y + 44 + i * 24
			if (i < rows.length - 1) {
				try {
					setStroke(ctx, mix(theme, '#FFFFFF', 0.55), 2)
					ctx.beginPath(); ctx.moveTo(cx, cy + 4); ctx.lineTo(cx, cy + 20); ctx.stroke()
				} catch (e) {}
			}
			try {
				const rad = row.start ? 5.5 : (row.end ? 5 : (row.ellipsis ? 2.5 : 3.5))
				ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2)
				setFill(ctx, row.end ? '#101828' : theme); ctx.fill()
				if (row.start) {
					ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2)
					setStroke(ctx, mix(theme, '#FFFFFF', 0.72), 2); ctx.stroke()
				}
			} catch (e) {}
			text(ctx, row.name, 80, cy + 4, row.ellipsis ? 10 : 12, row.ellipsis ? '#667085' : '#1D2939', { weight: row.ellipsis ? '' : 'bold' })
			if (row.rank) text(ctx, row.rank, 397, cy + 4, 9, '#98A2B3', { align: 'right' })
		})
		y += rh + 14
	}

	// meta rows, two columns
	if (d.metaRows.length) {
		const colW = 166, gap = 22, rowH = 47
		d.metaRows.forEach((row, i) => {
			const col = i % 2, r = Math.floor(i / 2)
			const x = 38 + col * (colW + gap)
			const yy = y + r * rowH
			text(ctx, row.label, x, yy + 13, 10, '#98A2B3')
			text(ctx, row.value, x, yy + 34, fitSize(row.value, colW, 15, 11), '#1D2939', { weight: 'bold' })
		})
		y += Math.ceil(d.metaRows.length / 2) * rowH + 8
	}

	// note
	if (d.note) {
		const lines = wrapText(d.note, 13, 334)
		const shown = lines.slice(0, 4)
		if (lines.length > 4) shown[3] = shown[3].slice(0, -1) + '…'
		const boxH = 30 + shown.length * 20 + 8
		fillRound(ctx, 38, y, 374, boxH, 16, '#FFF8EC')
		text(ctx, '行程笔记', 54, y + 21, 10, '#B54708', { weight: 'bold' })
		shown.forEach((ln, i) => text(ctx, ln, 54, y + 44 + i * 20, 13, '#5C3D1A'))
		y += boxH + 12
	}

	// footer
	const fy = H - 48
	try {
		setStroke(ctx, '#E7ECF3', 1)
		ctx.beginPath(); ctx.moveTo(38, fy - 20); ctx.lineTo(412, fy - 20); ctx.stroke()
	} catch (e) {}
	text(ctx, 'RailKale · 铁路万花筒', 38, fy + 2, 11, '#667085', { weight: 'bold' })
	text(ctx, '每一段旅程，都值得记住', 412, fy + 2, 10, '#98A2B3', { align: 'right' })
}

/** Render to dataURL (H5) or temp file path (App). */
export async function renderSharePoster(opts, vm) {
	// #ifdef H5
	let mapImage = null
	if (opts && opts.payload && opts.payload.route && opts.mapUrl) {
		try {
			mapImage = await new Promise((resolve, reject) => {
				const img = new Image()
				img.crossOrigin = 'anonymous'
				img.onload = () => resolve(img)
				img.onerror = () => reject(new Error('map load failed'))
				img.src = opts.mapUrl
			})
		} catch (e) { mapImage = null }
	}
	const scale = 2
	const H = getSharePosterHeight(opts && opts.payload, opts && opts.stationNames, !!mapImage)
	const canvas = document.createElement('canvas')
	canvas.width = W * scale
	canvas.height = H * scale
	const ctx = canvas.getContext('2d')
	ctx.scale(scale, scale)
	drawSharePoster(ctx, mapImage ? Object.assign({}, opts, { mapImage }) : opts)
	return canvas.toDataURL('image/jpeg', 0.9)
	// #endif

	// #ifndef H5
	let mapImage = null
	if (opts && opts.payload && opts.payload.route && opts.mapUrl) {
		try {
			mapImage = await new Promise((resolve, reject) => {
				uni.downloadFile({
					url: opts.mapUrl,
					success: (r) => { if (r.statusCode === 200 && r.tempFilePath) resolve(r.tempFilePath); else reject(new Error('map download failed')) },
					fail: reject
				})
			})
		} catch (e) { mapImage = null }
	}
	const useVm = vm || (() => { try { const p = getCurrentPages(); const g = p[p.length - 1]; return g && (g.$vm || g) } catch (e) { return null } })()
	const H = getSharePosterHeight(opts && opts.payload, opts && opts.stationNames, !!mapImage)
	const ctx = uni.createCanvasContext('sharePosterCanvas', useVm)
	drawSharePoster(ctx, mapImage ? Object.assign({}, opts, { mapImage }) : opts)
	await new Promise((resolve) => {
		let done = false
		const finish = () => { if (done) return; done = true; clearTimeout(timer); resolve() }
		const timer = setTimeout(finish, 8000)
		try { ctx.draw(true, finish) } catch (e) { finish() }
	})
	return await new Promise((resolve, reject) => {
		// 与纪念车票一致：App 端导出按逻辑尺寸，不能把 dest 放大到画布之外
		uni.canvasToTempFilePath({
			canvasId: 'sharePosterCanvas', fileType: 'jpg', quality: 0.92,
			x: 0, y: 0, width: W, height: H, destWidth: W, destHeight: H,
			success: (r) => resolve(r.tempFilePath),
			fail: (err) => reject(new Error(err.errMsg || '导出图片失败'))
		}, useVm)
	})
	// #endif
}
