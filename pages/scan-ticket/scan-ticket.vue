<template>
	<view class="page" :style="themeStyle">

		<view class="head">
			<text class="head-title">{{ $t('scan.title') }}</text>
			<text class="head-sub">{{ $t('scan.subtitle') }}</text>
		</view>

		<!-- 扫码入口 -->
		<view class="card">
			<view class="scan-btn" @tap="startScan">
				<i class="fas fa-qrcode"></i>
				<text>{{ $t('scan.startScan') }}</text>
			</view>
			<view class="scan-note" v-if="!isApp">
				<i class="fas fa-circle-info"></i>
				<text>{{ $t('scan.h5Note') }}</text>
			</view>
		</view>

		<!-- 解析结果：行程卡片 -->
		<view class="result-block" v-if="cardItem">
			<text class="block-title">{{ $t('scan.result') }}</text>
			<travel-card
				:item="cardItem"
				:hide-actions="true"
				@open="noop"
				@speed="noop"
				@ticket="noop"
				@share="noop"
				@askRemove="noop"
				@edit="noop"
			/>
			<view class="detail-row" v-if="detailText">
				<text class="detail-label">{{ $t('scan.detail') }}</text>
				<text class="detail-value">{{ detailText }}</text>
			</view>
		</view>

		<!-- 错误 -->
		<view class="card error" v-if="errorText">
			<i class="fas fa-triangle-exclamation"></i>
			<text>{{ errorText }}</text>
		</view>

		<!-- 底部：添加行程 -->
		<view class="bottom" v-if="cardItem">
			<view class="bottom-btn" @tap="toAddForm">
				<i class="fas fa-plus"></i>
				<text>{{ $t('scan.useToAdd') }}</text>
			</view>
		</view>

		<app-toast ref="toast" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import { parseTicketCode, isValidTicketCode } from '@/common/ticket-code.js'
	import { getName } from '@/common/station.js'
	import { getTrainDepartTime } from '@/service/api.js'
	import { addTravel, setTicketMeta, pickTicketMeta } from '@/common/travel.js'
	import TravelCard from '@/components/travel-card/travel-card.vue'

	export default {
		components: { TravelCard },
		data() {
			return {
				result: null,
				originName: '',
				destName: '',
				departTime: '',
				errorText: '',
				isApp: false
			}
		},
		computed: {
			/** 解析结果 → 行程卡片 */
			cardItem() {
				const r = this.result
				if (!r) return null
				return {
					id: 'scan_' + r.ticketNo,
					train: r.trainCode,
					start: this.originName || r.originCode,
					end: this.destName || r.destCode,
					date: `${r.year}-${pad2(r.travelMonth)}-${pad2(r.travelDay)}`,
					departTime: this.departTime,
					seatType: r.seatName || '',
					carNum: String(Number(r.carriage)),
					seatNum: r.seatCode == null ? '' : String(r.seatCode),
					readonly: true
				}
			},
			/** 卡片下方的补充信息 */
			detailText() {
				const r = this.result
				if (!r) return ''
				const parts = []
				parts.push($t('scan.ticketNo') + ' ' + r.ticketNo)
				parts.push($t('scan.carriage') + ' ' + r.carriage)
				parts.push($t('scan.sellingNumber') + ' ' + r.sellingNumber)
				if (r.fare) parts.push($t('scan.fare') + ' ¥' + r.fareYuan)
				return parts.join(' · ')
			}
		},
		onLoad() {
			// #ifdef APP-PLUS
			this.isApp = true
			// #endif
		},
		methods: {
			noop() {},

			/** 调起扫码 */
			startScan() {
				// #ifdef APP-PLUS
				uni.scanCode({
					scanType: ['qrCode'],
					success: (res) => {
						this.handleCode(String((res && res.result) || '').trim())
					},
					fail: (e) => {
						const msg = String((e && e.errMsg) || '')
						if (msg.indexOf('cancel') >= 0) return
						this.errorText = $t('scan.scanFailed')
					}
				})
				return
				// #endif

				// #ifdef H5
				this.h5Scan()
				// #endif
			},

			/** H5：getUserMedia + jsQR */
			async h5Scan() {
				this.errorText = ''
				if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
					this.errorText = $t('scan.noCameraApi')
					return
				}
				const jsQR = await this.loadJsQR()
				if (!jsQR) {
					this.errorText = $t('scan.noDecoder')
					return
				}
				let stream = null
				try {
					stream = await navigator.mediaDevices.getUserMedia({
						video: { facingMode: 'environment' }
					})
				} catch (e) {
					this.errorText = $t('scan.cameraDenied')
					return
				}

				const overlay = document.createElement('div')
				overlay.style.cssText = 'position:fixed;inset:0;background:#000;z-index:99999;display:flex;flex-direction:column;align-items:center;justify-content:center;'
				const video = document.createElement('video')
				video.setAttribute('playsinline', 'true')
				video.style.cssText = 'width:100%;max-width:520px;height:auto;'
				const tip = document.createElement('div')
				tip.textContent = $t('scan.scanTip')
				tip.style.cssText = 'color:#fff;font-size:14px;margin-top:16px;'
				const closeBtn = document.createElement('div')
				closeBtn.textContent = $t('common.cancel')
				closeBtn.style.cssText = 'color:#fff;font-size:15px;margin-top:20px;padding:8px 24px;border:1px solid rgba(255,255,255,.5);border-radius:20px;cursor:pointer;'
				overlay.appendChild(video)
				overlay.appendChild(tip)
				overlay.appendChild(closeBtn)
				document.body.appendChild(overlay)

				let timer = null
				let done = false
				const cleanup = () => {
					try { stream && stream.getTracks().forEach((t) => t.stop()) } catch (e) {}
					try { overlay.remove() } catch (e) {}
					if (timer) clearInterval(timer)
				}
				closeBtn.onclick = cleanup

				video.srcObject = stream
				video.play().catch(() => {})

				const canvas = document.createElement('canvas')
				const ctx = canvas.getContext('2d', { willReadFrequently: true })

				/**
				 * 二维码区域增强
				 *
				 * 蓝票用热敏纸打印：墨点边缘扩散、褪色后模块与底色的亮度差很小。
				 * 红票用碳带打印，墨点边界锐利，所以同一套解码参数下红票几乎瞬时命中。
				 *
				 * 这里对画面做三步处理，专门补救热敏票的低对比度：
				 *   1) 灰度 + 直方图拉伸：把实际亮度范围拉满，恢复褪色造成的动态范围损失
				 *   2) 3×3 反锐化：抵消热敏墨点扩散导致的边缘模糊
				 *   3) 反色兜底：浅底深码与深底浅码互为反色，两种都试
				 */
				const enhance = (img) => {
					const { data, width, height } = img
					const n = width * height
					const gray = new Uint8ClampedArray(n)
					let lo = 255
					let hi = 0
					for (let i = 0, p = 0; i < n; i++, p += 4) {
						// 亮度按 BT.601 加权
						const g = (data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114) / 1000
						gray[i] = g
						if (g < lo) lo = g
						if (g > hi) hi = g
					}
					// 对比度太低时（热敏褪色）直接拉伸到满量程
					const span = Math.max(1, hi - lo)
					const stretched = new Uint8ClampedArray(n)
					for (let i = 0; i < n; i++) {
						stretched[i] = ((gray[i] - lo) * 255) / span
					}
					// 3×3 反锐化：原图 + (原图 - 模糊) × 强度
					const out = new Uint8ClampedArray(n * 4)
					const k = 1.2
					for (let y = 0; y < height; y++) {
						for (let x = 0; x < width; x++) {
							const i = y * width + x
							let sum = 0
							let cnt = 0
							for (let dy = -1; dy <= 1; dy++) {
								const yy = y + dy
								if (yy < 0 || yy >= height) continue
								for (let dx = -1; dx <= 1; dx++) {
									const xx = x + dx
									if (xx < 0 || xx >= width) continue
									sum += stretched[yy * width + xx]
									cnt++
								}
							}
							const blur = sum / cnt
							let v = stretched[i] + (stretched[i] - blur) * k
							if (v < 0) v = 0
							else if (v > 255) v = 255
							const p = i * 4
							out[p] = out[p + 1] = out[p + 2] = v
							out[p + 3] = 255
						}
					}
					return { data: out, width, height }
				}

				timer = setInterval(() => {
					if (done || !video.videoWidth) return
					// 降采样到长边 1280
					//
					// 之前取 640，实测热敏蓝票反而认不出：二维码在画面里只占一小块，
					// 缩到 640 后单个模块不足 2 像素，解码器直接丢失定位图案。
					// 1280 下模块约 4 像素，既够清晰、单次解码也只要 30ms 左右。
					const vw = video.videoWidth
					const vh = video.videoHeight
					const scale = Math.min(1, 1280 / Math.max(vw, vh))
					canvas.width = Math.round(vw * scale)
					canvas.height = Math.round(vh * scale)
					ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
					const raw = ctx.getImageData(0, 0, canvas.width, canvas.height)

					let found = null
					// 先用原始画面快试一次（红票这种高对比度的一次就中）
					try {
						found = jsQR(raw.data, raw.width, raw.height, { inversionAttempts: 'attemptBoth' })
					} catch (e) {}
					// 没中再走增强（热敏蓝票的主路径）
					if (!found) {
						try {
							const en = enhance(raw)
							found = jsQR(en.data, en.width, en.height, { inversionAttempts: 'attemptBoth' })
						} catch (e) {}
					}
					if (found && found.data) {
						done = true
						cleanup()
						this.handleCode(String(found.data).trim())
					}
				}, 120)
			},

			/** 加载 jsQR（H5 专用，CDN，只加载一次） */
			loadJsQR() {
				if (typeof window === 'undefined') return Promise.resolve(null)
				if (window.jsQR) return Promise.resolve(window.jsQR)
				if (window.__jsQRLoading) return window.__jsQRLoading
				window.__jsQRLoading = new Promise((resolve) => {
					const script = document.createElement('script')
					script.src = 'https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js'
					script.async = true
					script.onload = () => resolve(window.jsQR || null)
					script.onerror = () => resolve(null)
					document.head.appendChild(script)
					setTimeout(() => resolve(window.jsQR || null), 10000)
				})
				return window.__jsQRLoading
			},

			/** 统一入口：校验 + 解析 + 换站名 */
			async handleCode(code) {
				this.errorText = ''
				this.result = null
				this.originName = ''
				this.destName = ''
				if (!code) {
					this.errorText = $t('scan.emptyCode')
					return
				}
				if (!isValidTicketCode(code)) {
					this.errorText = $t('scan.badLength')
					return
				}
				let parsed = null
				try {
					parsed = parseTicketCode(code)
				} catch (e) {
					this.errorText = $t('scan.parseError')
					return
				}
				if (!parsed || parsed === -1) {
					this.errorText = $t('scan.parseError')
					return
				}
				this.result = parsed
				this.toast($t('scan.parseOk'))
				// 电报码 → 中文站名（失败就显示代码）
				try {
					const [o, d] = await Promise.all([getName(parsed.originCode), getName(parsed.destCode)])
					this.originName = o || ''
					this.destName = d || ''
				} catch (e) {}
				// 发车时间不在二维码里，查时刻表补全；查不到就留空由用户填
				this.departTime = ''
				try {
					const date = `${parsed.year}-${pad2(parsed.travelMonth)}-${pad2(parsed.travelDay)}`
					this.departTime = (await getTrainDepartTime(parsed.trainCode, date, this.originName)) || ''
				} catch (e) {}
			},

			toast(text) {
				const t = this.$refs && this.$refs.toast
				if (t) return t.show(text)
				uni.showToast({ title: String(text || ''), icon: 'none' })
			},

			/**
			 * 直接生成行程并落库。
			 *
			 * 只写行程必需的字段（车次/发到站/日期/车厢/席别/票价），
			 * 姓名与身份证属隐私不索取；其余「只有打票才用」的字段
			 * 作为元数据单独存，不随行程导出。
			 */
			toAddForm() {
				const r = this.result
				if (!r) return
				const record = addTravel({
					train: r.trainCode,
					start: this.originName || r.originCode,
					end: this.destName || r.destCode,
					date: `${r.year}-${pad2(r.travelMonth)}-${pad2(r.travelDay)}`,
					departTime: this.departTime,
					model: '',
					seatType: r.seatName || '',
					carNum: String(Number(r.carriage) || ''),
					seatNum: r.seatCode == null ? '' : String(r.seatCode),
					name: '',
					price: r.fareYuan || '',
					note: ''
				})
				// 打票元数据单独存，导出时不携带
				setTicketMeta(record.id, pickTicketMeta(r))
				this.toast($t('scan.added'))
				setTimeout(() => {
					uni.redirectTo({ url: '/pages/operation-share/operation-share' })
				}, 600)
			}
		}
	}

	function pad2(n) {
		return String(n).padStart(2, '0')
	}
</script>

<style lang="scss">
	.page {
		background: var(--bg);
		min-height: 100vh;
		padding: 0 16px calc(96px + env(safe-area-inset-bottom));
	}
	.head {
		padding: 16px 4px 12px;
		.head-title { display: block; font-size: 22px; font-weight: 700; color: var(--text); }
		.head-sub { display: block; margin-top: 4px; font-size: 13px; color: var(--secondary); }
	}
	.card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 12px;
	}
	.scan-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		height: 52px;
		border-radius: 12px;
		background: var(--theme);
		color: #fff;
		font-size: 16px;
		font-weight: 600;
		i { font-size: 18px; }
		&:active { opacity: .85; }
	}
	.scan-note {
		display: flex;
		gap: 6px;
		align-items: flex-start;
		margin-top: 10px;
		font-size: 12px;
		color: var(--secondary);
		line-height: 1.5;
		i { margin-top: 2px; }
	}
	.result-block {
		margin-bottom: 12px;
		.block-title {
			display: block;
			font-size: 13px;
			font-weight: 600;
			color: var(--secondary);
			margin: 4px 4px 10px;
			text-transform: uppercase;
			letter-spacing: .3px;
		}
	}
	.detail-row {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		padding: 10px 6px 0;
		font-size: 12px;
		line-height: 1.6;
	}
	.detail-label { color: var(--secondary); }
	.detail-value { color: var(--text); opacity: .75; }
	.error {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		color: #D92B2B;
		font-size: 13px;
		line-height: 1.5;
		i { margin-top: 2px; }
	}
	.bottom {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 0;
		padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
		background: var(--bg);
	}
	.bottom-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		height: 50px;
		border-radius: 12px;
		background: var(--theme);
		color: #fff;
		font-size: 16px;
		font-weight: 600;
		&:active { opacity: .85; }
	}
</style>
