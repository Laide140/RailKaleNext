<template>
	<view class="annual-page" :class="{ 'is-splash': stage === 'splash' }">
		<!-- ================= 开屏：CSS 烟花 ================= -->
		<view class="splash" v-if="stage === 'splash'">
			<view class="splash-glow"></view>
			<view class="splash-stars"></view>
			<view class="fireworks">
				<view class="fw" v-for="f in fireworks" :key="f.id" :style="fwStyle(f)">
					<view class="fw-core"></view>
					<view class="fw-spark" v-for="n in f.rays" :key="n" :style="sparkStyle(f, n)"></view>
				</view>
			</view>

			<view class="splash-copy">
				<text class="splash-kicker">RAILKALE · 2026 ANNUAL REPORT</text>
				<text class="splash-year">2026</text>
				<text class="splash-title">查看我的2026年度报告</text>
				<text class="splash-sub">这一年，铁轨替我们记住了远方</text>
				<text class="splash-date">2026.12.31 — 2027.01.01</text>
			</view>

			<view class="splash-arrow" @tap="enterReport">
				<i class="fas fa-arrow-right"></i>
			</view>
			<text class="splash-only">搜索“年度报告”可再次打开</text>
		</view>

		<!-- ================= 走马灯报告 ================= -->
		<view class="report" v-else>
			<view class="report-top" :style="{ paddingTop: (statusBarHeight + 10) + 'px' }">
				<view class="report-back" @tap="exitReport"><i class="fas fa-chevron-left"></i></view>
				<text class="report-top-title">2026 年度报告</text>
				<text class="report-top-count">{{ slide + 1 }} / {{ slides.length }}</text>
			</view>

			<view class="track-wrap" @touchstart="onTouchStart" @touchend="onTouchEnd">
				<view class="track" :style="{ transform: 'translateX(-' + (slide * 100) + '%)' }">
					<view class="slide" v-for="(s, si) in slides" :key="s.key" :class="{ 'slide-export': s.key === 'export' }">
						<!-- 普通数据页 -->
						<template v-if="s.key !== 'export'">
							<text class="slide-kicker">{{ s.kicker }}</text>
							<view class="slide-big-row" v-if="s.big">
								<text class="slide-big" :class="{ small: String(s.big).length > 6 }">{{ s.big }}</text>
								<text class="slide-unit" v-if="s.unit">{{ s.unit }}</text>
							</view>
							<text class="slide-title">{{ s.title }}</text>
							<text class="slide-copy">{{ s.copy }}</text>
							<view class="slide-chips" v-if="s.chips && s.chips.length">
								<view class="s-chip" v-for="(c, ci) in s.chips" :key="ci">
									<view class="s-chip-dot"></view><text>{{ c }}</text>
								</view>
							</view>
							<view class="slide-glow" :style="{ background: s.glow || '' }"></view>
						</template>

						<!-- 导出页 -->
						<template v-else>
							<text class="slide-kicker">最后一步 · 把 2026 带走</text>
							<text class="export-title">生成你的年度报告海报</text>
							<text class="export-sub">填上署名，选一张喜欢的头像，把这一年的铁轨记忆存下来。</text>

							<view class="profile-row">
								<view class="avatar-btn" @tap="pickAvatar">
									<image class="avatar-img" v-if="avatar" :src="avatar" mode="aspectFill" />
									<text class="avatar-initial" v-else>{{ avatarInitial }}</text>
									<view class="avatar-edit"><i class="fas fa-camera"></i></view>
								</view>
								<view class="nickname-box">
									<text class="field-label">署名 / 昵称</text>
									<input
										class="nickname-input"
										v-model="nickname"
										maxlength="12"
										placeholder="铁路旅人"
										placeholder-class="nick-ph"
										@input="onNicknameInput"
										@blur="persistProfile"
										@confirm="persistProfile"
									/>
								</view>
							</view>
							<view class="profile-actions">
								<text class="tiny-action" @tap="pickAvatar"><i class="fas fa-image"></i> 换头像</text>
								<text class="tiny-action" v-if="avatar" @tap="removeAvatar"><i class="fas fa-rotate-left"></i> 用默认头像</text>
							</view>

							<view class="report-preview" v-if="posterSrc" @tap="saveReportImage">
								<view class="report-preview-bg" :style="posterBgStyle"></view>
							</view>
							<view class="report-preview report-preview-empty" v-else>
								<i class="fas fa-spinner fa-spin"></i>
								<text>{{ posterBusy ? '正在生成海报…' : '海报准备中…' }}</text>
							</view>

							<view class="export-actions">
								<app-button class="save-report-btn" :loading="saving || posterBusy" @tap="saveReportImage">
									<i class="fas fa-download"></i><text>下载年度报告图片</text>
								</app-button>
								<view class="copy-report-btn" @tap="copyReportText">
									<i class="fas fa-copy"></i><text>复制年度文案</text>
								</view>
							</view>
							<text class="export-hint"><i class="fas fa-qrcode"></i> 海报右下角可扫码查看 2026 年度报告</text>
						</template>
					</view>
				</view>
			</view>

			<view class="report-bottom" :style="{ paddingBottom: 'calc(10px + env(safe-area-inset-bottom))' }">
				<view class="dots">
					<view class="dot" v-for="(s, i) in slides" :key="s.key" :class="{ on: i === slide }" @tap="goSlide(i)"></view>
				</view>
				<view class="nav-row" v-if="slide < slides.length - 1">
					<view class="nav-btn nav-prev" v-if="slide > 0" @tap="prevSlide"><i class="fas fa-arrow-left"></i></view>
					<view class="nav-next" @tap="nextSlide"><text>下一张</text><i class="fas fa-arrow-right-long"></i></view>
				</view>
				<view class="nav-row" v-else>
					<view class="nav-btn nav-prev" @tap="prevSlide"><i class="fas fa-arrow-left"></i><text>上一张</text></view>
					<text class="nav-last">2026 · 每一段出发都算数</text>
				</view>
			</view>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />

		<!-- #ifndef H5 -->
		<view class="canvas-holder">
			<canvas canvas-id="annualPosterCanvas" id="annualPosterCanvas" class="render-canvas" :style="canvasStyle"></canvas>
		</view>
		<!-- #endif -->
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import { getAuthoritativeNow } from '@/common/authoritative-time.js'
	import {
		ANNUAL_YEAR, annualTravels, computeAnnualStats, enrichAnnualDistance,
		defaultAnnualNickname, loadAnnualProfile, saveAnnualProfile,
		buildAnnualCopy, ANNUAL_QR_URL
	} from '@/common/annual-report.js'
	import { renderAnnualPoster, ANNUAL_POSTER_SIZE } from '@/common/annual-report-poster.js'
	import { saveImageUniversal } from '@/common/image-save.js'

	export default {
		data() {
			return {
				stage: 'splash',
				slide: 0,
				statusBarHeight: 0,
				stats: {},
				slides: [],
				nickname: '',
				avatar: '',
				posterSrc: '',
				posterKey: '',
				posterBusy: false,
				posterSeq: 0,
				saving: false,
				canvasStyle: 'width:' + ANNUAL_POSTER_SIZE.width + 'px;height:' + ANNUAL_POSTER_SIZE.height + 'px;',
				touchStartX: 0,
				autoTimer: null,
				fireworks: [
					{ id: 1, x: 20, y: 25, color: '#F6C85F', delay: 0.1, radius: 78, rays: 16 },
					{ id: 2, x: 78, y: 19, color: '#F472B6', delay: 0.9, radius: 64, rays: 14 },
					{ id: 3, x: 64, y: 45, color: '#5EEAD4', delay: 1.7, radius: 88, rays: 18 },
					{ id: 4, x: 23, y: 60, color: '#A78BFA', delay: 2.5, radius: 70, rays: 14 },
					{ id: 5, x: 82, y: 70, color: '#F6C85F', delay: 3.2, radius: 54, rays: 12 }
				]
			}
		},
		computed: {
			avatarInitial() {
				const n = String(this.nickname || '').trim()
				return n ? n.slice(0, 1) : '旅'
			},
			posterWantedKey() {
				return JSON.stringify(this.stats || {}) + '|' + this.nickname + '|' + (this.avatar ? this.avatar.length + ':' + this.avatar.slice(-40) : '')
			},
			posterBgStyle() {
				return this.posterSrc ? `background-image:url("${this.posterSrc}");` : ''
			}
		},
		watch: {
			posterWantedKey() { this.schedulePoster() }
		},
		onLoad(options) {
			const o = options || {}
			try { this.statusBarHeight = (uni.getSystemInfoSync().statusBarHeight || 0) } catch (e) {}
			this.stage = o.mode === 'report' ? 'report' : 'splash'
			const prof = loadAnnualProfile()
			this.nickname = prof.nickname || ''
			this.avatar = prof.avatar || ''
			this.initData()
		},
		onShow() {
			if (this.stage === 'report' && this.slides.length) this.startAuto()
		},
		onHide() { this.stopAuto() },
		onUnload() {
			this.stopAuto()
			if (this._posterTimer) clearTimeout(this._posterTimer)
			if (this._profileTimer) clearTimeout(this._profileTimer)
			this.posterSeq++
		},
		methods: {
			toast(text, icon) {
				if (this.$refs.toast) this.$refs.toast.show(text, icon || 'none')
			},
			async initData() {
				const travels = annualTravels()
				const base = computeAnnualStats(travels)
				this.stats = base
				if (!this.nickname) this.nickname = defaultAnnualNickname(base)
				this.buildSlides()
				try {
					const enriched = await enrichAnnualDistance(travels, base)
					this.stats = enriched
					this.buildSlides()
				} catch (e) {}
			},
			buildSlides() {
				const s = this.stats || {}
				const n = s.total || 0
				const m = s.topModel || { name: '', count: 0 }
				const st = s.topStart || { name: '', count: 0 }
				const en = s.topEnd || { name: '', count: 0 }
				const seat = s.topSeat || { name: '', count: 0 }
				const dp = s.topDayPart || { name: '', count: 0 }
				const sea = s.favoriteSeason || { name: '', count: 0 }
				const longest = s.longestTrip
				const coverChips = []
				if (s.spanDays) coverChips.push(`跨越 ${s.spanDays} 天`)
				if (s.routeStationCount) coverChips.push(`走过 ${s.routeStationCount} 座车站`)
				if (s.uniqueModels > 1) coverChips.push(`${s.uniqueModels} 种车型`)

				const modelChips = (s.models || []).slice(0, 3).map(x => `${x.name} · ${x.count} 次`)
				const startChips = (s.starts || []).slice(0, 3).map(x => `${x.name} · ${x.count} 次`)
				const endChips = (s.ends || []).slice(0, 3).map(x => `${x.name} · ${x.count} 次`)
				const prefChips = []
				if (s.topTrain && s.topTrain.name) prefChips.push(`最常坐的车次 · ${s.topTrain.name}`)
				if (sea.name) prefChips.push(`最爱的季节 · ${sea.name}天 ${sea.count} 次`)
				if (s.routeStationCount) prefChips.push(`途经 ${s.routeStationCount} 座车站`)

				this.slides = [
					{
						key: 'cover', kicker: '2026 · 年度总览', big: String(n), unit: '次出发',
						title: n ? '每一段出发，都算数' : '2026，下一站见',
						copy: n ? `从 ${s.firstDateText} 到 ${s.lastDateText}，你在铁轨上写下了 ${n} 段旅程。` : '今年还没有乘车记录。2027，我们铁轨上见。',
						chips: coverChips, glow: 'rgba(246,200,95,.18)'
					},
					{
						key: 'model', kicker: '最常坐的车型', big: m.name || '—', unit: m.count ? m.count + ' 次' : '',
						title: n ? '你和它最有默契' : '下一次，认识新的伙伴',
						copy: m.name ? `${m.name}，陪了你 ${m.count} 次。它见过你的清晨，也接过你的抵达。` : '还没有车型数据，下一段旅程再认识新的伙伴。',
						chips: modelChips, glow: 'rgba(94,234,212,.16)'
					},
					{
						key: 'start', kicker: '出发最多的站', big: st.name || '—', unit: st.count ? st.count + ' 次' : '',
						title: '故事总从这里开始',
						copy: st.name ? `${st.name}，${st.count} 次出发。每一次挥手告别，都是一段故事的开始。` : '还没有出发记录，下一站等你启程。',
						chips: startChips, glow: 'rgba(167,139,250,.18)'
					},
					{
						key: 'end', kicker: '到达最多的站', big: en.name || '—', unit: en.count ? en.count + ' 次' : '',
						title: '有些城市，成了习惯',
						copy: en.name ? `${en.name}，${en.count} 次抵达。有些城市，去一次是旅行，去很多次就成了想念。` : '还没有到达记录，愿下一段旅程顺利抵达。',
						chips: endChips, glow: 'rgba(244,114,182,.16)'
					},
					{
						key: 'pref', kicker: '你的乘车小偏好', big: seat.name || '—', unit: seat.count ? seat.count + ' 次' : '',
						title: '座位里的小坚持',
						copy: seat.name ? `${seat.name}，是你最常选的座位。${dp.name || '每一次'}出发，是你和铁路的默契。` : '你的乘车偏好，正在慢慢形成。',
						chips: prefChips, glow: 'rgba(246,200,95,.14)'
					},
					{
						key: 'distance', kicker: '2026 · 在路上', big: s.totalKm ? String(s.totalKm) : '—', unit: 'km',
						title: '把风景装进行囊',
						copy: longest
							? `${s.spanDays} 天，${s.totalKm} 公里。最长的一段，是 ${longest.start} → ${longest.end}（${longest.km} km）。`
							: '每一段距离，都是风景。愿你的下一程，仍有新的远方。',
						chips: n ? [`${s.firstDateText} 出发`, `${s.lastDateText} 抵达`, longest ? `最长旅程 · ${longest.train}` : '每一段都算数'] : [],
						glow: 'rgba(94,234,212,.16)'
					},
					{ key: 'export' }
				]
			},
			/* ===== 开屏 / 走马灯 ===== */
			fwStyle(f) {
				return { left: f.x + '%', top: f.y + '%', '--c': f.color, '--delay': f.delay + 's', '--r': f.radius + 'px' }
			},
			sparkStyle(f, n) {
				return { '--ang': (360 / f.rays * n).toFixed(1) + 'deg' }
			},
			enterReport() {
				this.stage = 'report'
				this.slide = 0
				this.$nextTick(() => { this.startAuto(); this.schedulePoster() })
			},
			exitReport() {
				this.stopAuto()
				const pages = getCurrentPages()
				if (pages && pages.length > 1) uni.navigateBack({ delta: 1 })
				else uni.switchTab({ url: '/pages/home/home' })
			},
			goSlide(i) {
				const idx = Math.max(0, Math.min(this.slides.length - 1, Number(i) || 0))
				this.slide = idx
				this.stopAuto()
				if (idx < this.slides.length - 1) this.startAuto()
				if (idx === this.slides.length - 1) this.schedulePoster()
			},
			nextSlide() { this.goSlide(this.slide + 1) },
			prevSlide() { this.goSlide(this.slide - 1) },
			startAuto() {
				this.stopAuto()
				if (!this.slides.length || this.slide >= this.slides.length - 1) return
				this.autoTimer = setInterval(() => {
					if (this.slide >= this.slides.length - 1) { this.stopAuto(); return }
					this.slide++
					if (this.slide >= this.slides.length - 1) this.stopAuto()
				}, 5200)
			},
			stopAuto() {
				if (this.autoTimer) { clearInterval(this.autoTimer); this.autoTimer = null }
			},
			onTouchStart(e) {
				try { this.touchStartX = e.touches && e.touches[0] ? e.touches[0].clientX : 0 } catch (err) {}
				this.stopAuto()
			},
			onTouchEnd(e) {
				try {
					const x = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : this.touchStartX
					const dx = x - this.touchStartX
					if (dx < -45) this.nextSlide()
					else if (dx > 45) this.prevSlide()
					else if (this.slide < this.slides.length - 1) this.startAuto()
				} catch (err) {
					if (this.slide < this.slides.length - 1) this.startAuto()
				}
			},
			/* ===== 头像 / 昵称 ===== */
			onNicknameInput() {
				if (this._profileTimer) clearTimeout(this._profileTimer)
				this._profileTimer = setTimeout(() => this.persistProfile(), 500)
			},
			persistProfile() {
				if (this._profileTimer) { clearTimeout(this._profileTimer); this._profileTimer = null }
				saveAnnualProfile({ nickname: String(this.nickname || '').trim(), avatar: this.avatar || '' })
			},
			async pickAvatar() {
				try {
					const res = await new Promise((resolve, reject) => {
						uni.chooseImage({
							count: 1, sizeType: ['compressed'], sourceType: ['album', 'camera'],
							success: resolve, fail: reject
						})
					})
					let p = res && res.tempFilePaths && res.tempFilePaths[0]
					if (!p) return
					try { p = await this.imagePathToDataUrl(p) } catch (e) {}
					this.avatar = p
					this.persistProfile()
				} catch (e) {
					const msg = String((e && e.errMsg) || '')
					if (msg.indexOf('cancel') < 0) this.toast('头像选择失败，请重试')
				}
			},
			removeAvatar() {
				this.avatar = ''
				this.persistProfile()
			},
			imagePathToDataUrl(path) {
				return new Promise((resolve, reject) => {
					if (/^data:/.test(path)) return resolve(path)
					// #ifdef H5
					fetch(path).then(r => r.blob()).then(blob => {
						const fr = new FileReader()
						fr.onload = () => resolve(String(fr.result || ''))
						fr.onerror = reject
						fr.readAsDataURL(blob)
					}).catch(reject)
					// #endif
					// #ifndef H5
					try {
						plus.io.resolveLocalFileSystemURL(path, (entry) => {
							entry.file((file) => {
								const reader = new plus.io.FileReader()
								reader.onloadend = (e) => resolve(String((e.target && e.target.result) || ''))
								reader.onerror = reject
								reader.readAsDataURL(file)
							}, reject)
						}, reject)
					} catch (e) { reject(e) }
					// #endif
				})
			},
			/* ===== 海报生成 / 保存 / 文案 ===== */
			schedulePoster() {
				if (this._posterTimer) clearTimeout(this._posterTimer)
				this._posterTimer = setTimeout(() => { this.preparePoster().catch(() => {}) }, 420)
			},
			async preparePoster(force) {
				const key = this.posterWantedKey
				if (!force && this.posterSrc && this.posterKey === key) return this.posterSrc
				const seq = ++this.posterSeq
				this.posterBusy = true
				try {
					const src = await renderAnnualPoster({
						stats: this.stats,
						nickname: String(this.nickname || '').trim() || '铁路旅人',
						avatar: this.avatar || '',
						qrUrl: ANNUAL_QR_URL
					}, this)
					if (seq !== this.posterSeq) return ''
					this.posterSrc = src
					this.posterKey = key
					return src
				} catch (e) {
					return ''
				} finally {
					if (seq === this.posterSeq) this.posterBusy = false
				}
			},
			async saveReportImage() {
				if (this.saving) return
				this.saving = true
				try {
					let src = this.posterSrc
					if (!src || this.posterKey !== this.posterWantedKey || this.posterBusy) {
						clearTimeout(this._posterTimer)
						src = await this.preparePoster(true)
					}
					if (!src) throw new Error('poster not ready')
					await saveImageUniversal({
						vm: this, src,
						filename: 'RailKale-2026-Annual.jpg',
						toast: (text, icon) => this.toast(text, icon || 'none')
					})
				} catch (e) {
					const msg = String((e && (e.errMsg || e.message)) || '')
					if (msg.indexOf('poster not ready') >= 0) this.toast('海报生成失败，请重试')
				} finally {
					this.saving = false
				}
			},
			copyReportText() {
				const text = buildAnnualCopy(this.stats, String(this.nickname || '').trim() || '铁路旅人', ANNUAL_QR_URL)
				uni.setClipboardData({
					data: text,
					showToast: false,
					success: () => this.toast('年度文案已复制')
				})
			}
		}
	}
</script>

<style lang="scss">
	.annual-page {
		height: 100vh;
		overflow: hidden;
		background: #0b1220;
		color: #f8fafc;
		display: flex;
		flex-direction: column;
		box-sizing: border-box;
	}
	.annual-page.is-splash { display: block; }

	/* ================= 开屏 ================= */
	.splash {
		position: fixed;
		inset: 0;
		overflow: hidden;
		background:
			radial-gradient(ellipse at 50% 32%, #18233e 0%, #0b1220 58%, #070b13 100%);
		z-index: 1;
	}
	.splash-glow {
		position: absolute; left: 50%; top: 36%; width: 120vw; height: 120vw; margin-left: -60vw; margin-top: -60vw;
		background: radial-gradient(circle, rgba(246,200,95,.11) 0%, rgba(94,234,212,.05) 35%, transparent 62%);
		pointer-events: none;
	}
	.splash-stars {
		position: absolute; inset: 0; opacity: .9;
		background-image:
			radial-gradient(1.5px 1.5px at 12% 18%, #fff 50%, transparent 51%),
			radial-gradient(1px 1px at 78% 12%, #fff 50%, transparent 51%),
			radial-gradient(1.2px 1.2px at 90% 46%, #fff 50%, transparent 51%),
			radial-gradient(1px 1px at 26% 42%, #fff 50%, transparent 51%),
			radial-gradient(1.5px 1.5px at 64% 62%, #fff 50%, transparent 51%),
			radial-gradient(1px 1px at 8% 74%, #fff 50%, transparent 51%),
			radial-gradient(1.2px 1.2px at 42% 86%, #fff 50%, transparent 51%),
			radial-gradient(1px 1px at 86% 82%, #fff 50%, transparent 51%);
		animation: starTwinkle 4s ease-in-out infinite alternate;
	}
	@keyframes starTwinkle { from { opacity: .35; } to { opacity: .95; } }

	.fireworks { position: absolute; inset: 0; pointer-events: none; z-index: 2; }
	.fw { position: absolute; width: 0; height: 0; animation: fwLife 3.4s ease-out infinite; animation-delay: var(--delay); }
	.fw-core { position: absolute; left: -3px; top: -3px; width: 6px; height: 6px; border-radius: 50%; background: var(--c); box-shadow: 0 0 14px 4px var(--c); opacity: 0; animation: fwCore 3.4s ease-out infinite; animation-delay: var(--delay); }
	.fw-spark {
		position: absolute; left: -1.5px; top: -1.5px; width: 3px; height: 10px; border-radius: 3px;
		background: var(--c); box-shadow: 0 0 7px 1px var(--c); opacity: 0;
		transform-origin: 50% 0;
		transform: rotate(var(--ang)) translateY(2px) scaleY(.25);
		animation: fwSpark 3.4s cubic-bezier(.16,.7,.3,1) infinite;
		animation-delay: var(--delay);
	}
	@keyframes fwLife { 0%, 100% { opacity: .9; } 50% { opacity: 1; } }
	@keyframes fwCore {
		0% { opacity: 0; transform: scale(.2); }
		7% { opacity: 1; transform: scale(1.4); }
		30% { opacity: .55; transform: scale(.8); }
		60%, 100% { opacity: 0; transform: scale(.1); }
	}
	@keyframes fwSpark {
		0% { opacity: 0; transform: rotate(var(--ang)) translateY(2px) scaleY(.25); }
		5% { opacity: 1; }
		42% { opacity: 1; transform: rotate(var(--ang)) translateY(calc(-1 * var(--r))) scaleY(1); }
		68% { opacity: .55; transform: rotate(var(--ang)) translateY(calc(-1 * var(--r) * 1.12)) scaleY(.8); }
		100% { opacity: 0; transform: rotate(var(--ang)) translateY(calc(-1 * var(--r) * 1.4)) scaleY(.2); }
	}

	.splash-copy {
		position: absolute; z-index: 3; left: 0; right: 0; top: 25%; padding: 0 28px;
		display: flex; flex-direction: column; align-items: center; text-align: center;
		animation: splashRise .9s ease-out both;
	}
	@keyframes splashRise { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
	.splash-kicker { font-size: 10px; letter-spacing: 2.4px; color: rgba(248,250,252,.62); font-weight: 600; }
	.splash-year { margin-top: 10px; font-size: 74px; line-height: 1; font-weight: 800; color: #f6c85f; letter-spacing: 2px; text-shadow: 0 0 34px rgba(246,200,95,.35); }
	.splash-title { margin-top: 12px; font-size: 26px; line-height: 1.35; font-weight: 700; color: #fff; letter-spacing: 1px; text-shadow: 0 3px 28px rgba(0,0,0,.5); }
	.splash-sub { margin-top: 14px; font-size: 13px; color: rgba(248,250,252,.74); letter-spacing: 1px; }
	.splash-date { margin-top: 22px; font-size: 10px; letter-spacing: 2px; color: rgba(248,250,252,.34); }
	.splash-arrow {
		position: absolute; z-index: 4; right: 26px; bottom: calc(34px + env(safe-area-inset-bottom));
		width: 64px; height: 64px; border-radius: 50%;
		display: flex; align-items: center; justify-content: center;
		background: #f6c85f; color: #0b1220; font-size: 23px;
		box-shadow: 0 0 0 0 rgba(246,200,95,.5), 0 10px 30px rgba(0,0,0,.35);
		animation: arrowPulse 2.2s ease-out infinite;
	}
	@keyframes arrowPulse {
		0% { box-shadow: 0 0 0 0 rgba(246,200,95,.45), 0 10px 30px rgba(0,0,0,.35); }
		70% { box-shadow: 0 0 0 16px rgba(246,200,95,0), 0 10px 30px rgba(0,0,0,.35); }
		100% { box-shadow: 0 0 0 0 rgba(246,200,95,0), 0 10px 30px rgba(0,0,0,.35); }
	}
	.splash-only { position: absolute; z-index: 3; right: 26px; bottom: calc(108px + env(safe-area-inset-bottom)); font-size: 10px; letter-spacing: .3px; color: rgba(248,250,252,.42); }

	/* ================= 走马灯 ================= */
	.report { width: 100%; max-width: 520px; margin: 0 auto; flex: 1; min-height: 0; display: flex; flex-direction: column; }
	.report-top { display: flex; align-items: center; gap: 10px; padding: 0 18px 10px; flex-shrink: 0; }
	.report-back { width: 32px; height: 32px; border-radius: 50%; background: rgba(255,255,255,.08); display: flex; align-items: center; justify-content: center; font-size: 13px; color: #f8fafc; }
	.report-top-title { font-size: 13px; font-weight: 600; letter-spacing: 1px; color: rgba(248,250,252,.86); flex: 1; }
	.report-top-count { font-size: 11px; color: rgba(248,250,252,.45); letter-spacing: 1px; }

	.track-wrap { flex: 1; min-height: 0; overflow: hidden; }
	.track { display: flex; height: 100%; transition: transform .45s cubic-bezier(.22,.8,.3,1); will-change: transform; }
	.slide {
		flex: 0 0 100%; width: 100%; height: 100%; box-sizing: border-box;
		padding: 18px 24px 10px; display: flex; flex-direction: column; justify-content: center;
		position: relative; overflow-y: auto; overflow-x: hidden;
	}
	.slide-kicker { font-size: 11px; letter-spacing: 2px; color: #f6c85f; font-weight: 600; }
	.slide-big-row { display: flex; align-items: baseline; gap: 10px; margin-top: 14px; flex-wrap: wrap; }
	.slide-big { font-size: 84px; line-height: 1.02; font-weight: 800; color: #f8fafc; letter-spacing: -1px; word-break: break-all; }
	.slide-big.small { font-size: 46px; line-height: 1.15; }
	.slide-unit { font-size: 19px; color: #f6c85f; font-weight: 600; }
	.slide-title { margin-top: 18px; font-size: 23px; line-height: 1.35; font-weight: 700; color: #fff; }
	.slide-copy { margin-top: 12px; font-size: 13.5px; line-height: 1.8; color: rgba(248,250,252,.72); max-width: 380px; white-space: pre-wrap; }
	.slide-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 22px; }
	.s-chip { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px; border-radius: 999px; background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.09); font-size: 11px; color: rgba(248,250,252,.82); }
	.s-chip-dot { width: 4px; height: 4px; border-radius: 50%; background: #5eead4; }
	.slide-glow { position: absolute; right: -70px; top: 18%; width: 200px; height: 200px; border-radius: 50%; filter: blur(34px); opacity: .55; pointer-events: none; z-index: 0; }
	.slide > *:not(.slide-glow) { position: relative; z-index: 1; }

	/* 导出页 */
	.slide-export { justify-content: flex-start; padding-top: 14px; }
	.export-title { margin-top: 10px; font-size: 22px; font-weight: 700; color: #fff; }
	.export-sub { margin-top: 6px; font-size: 12px; line-height: 1.6; color: rgba(248,250,252,.58); }
	.profile-row { display: flex; align-items: center; gap: 14px; margin-top: 14px; }
	.avatar-btn { width: 62px; height: 62px; border-radius: 50%; background: #1e2b44; border: 2px solid #f6c85f; position: relative; display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-sizing: border-box; }
	.avatar-img { width: 100%; height: 100%; border-radius: 50%; }
	.avatar-initial { font-size: 24px; font-weight: 700; color: #f6c85f; }
	.avatar-edit { position: absolute; right: -3px; bottom: -3px; width: 22px; height: 22px; border-radius: 50%; background: #f6c85f; color: #0b1220; display: flex; align-items: center; justify-content: center; font-size: 9px; border: 2px solid #0b1220; }
	.nickname-box { flex: 1; min-width: 0; }
	.field-label { display: block; font-size: 10px; color: rgba(248,250,252,.5); letter-spacing: 1px; }
	.nickname-input { margin-top: 6px; height: 36px; line-height: 36px; padding: 0 12px; border-radius: 10px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.14); color: #fff; font-size: 16px; font-weight: 600; box-sizing: border-box; }
	.nick-ph { color: rgba(248,250,252,.3); font-weight: 400; }
	.profile-actions { display: flex; gap: 16px; margin-top: 7px; padding-left: 76px; }
	.tiny-action { font-size: 10px; color: #f6c85f; display: inline-flex; align-items: center; gap: 4px; }

	.report-preview { position: relative; width: 176px; margin: 12px auto 0; padding-bottom: 305px; border-radius: 14px; overflow: hidden; background: #111c30; box-shadow: 0 12px 30px rgba(0,0,0,.28); }
	.report-preview-bg { position: absolute; inset: 0; background-size: 100% 100%; background-repeat: no-repeat; }
	.report-preview-empty { padding: 0; height: 150px; width: 176px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font-size: 11px; color: rgba(248,250,252,.5); border: 1px dashed rgba(255,255,255,.16); box-sizing: border-box; }
	.export-actions { display: flex; gap: 9px; margin-top: 14px; align-items: stretch; }
	.save-report-btn { flex: 1.4; height: 46px; border-radius: 13px; background: #f6c85f; color: #0b1220; font-size: 13.5px; font-weight: 700; gap: 6px; }
	.copy-report-btn { flex: 1; height: 46px; border-radius: 13px; background: rgba(255,255,255,.08); border: 1px solid rgba(255,255,255,.12); color: #f8fafc; font-size: 12px; font-weight: 600; display: flex; align-items: center; justify-content: center; gap: 5px; }
	.export-hint { display: block; text-align: center; margin-top: 9px; font-size: 10px; color: rgba(248,250,252,.42); }

	.report-bottom { flex-shrink: 0; padding: 8px 24px 0; }
	.dots { display: flex; justify-content: center; gap: 6px; margin-bottom: 9px; }
	.dot { width: 5px; height: 5px; border-radius: 999px; background: rgba(255,255,255,.25); transition: all .2s; }
	.dot.on { width: 18px; background: #f6c85f; }
	.nav-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 34px; }
	.nav-btn { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: rgba(248,250,252,.62); padding: 7px 12px; border-radius: 999px; background: rgba(255,255,255,.06); }
	.nav-prev { margin-right: auto; }
	.nav-next { margin-left: auto; display: inline-flex; align-items: center; gap: 7px; font-size: 12px; font-weight: 600; color: #0b1220; background: #f6c85f; padding: 7px 15px; border-radius: 999px; }
	.nav-last { margin-left: auto; font-size: 10px; color: rgba(248,250,252,.35); letter-spacing: .5px; }

	.canvas-holder { position: fixed; left: 0; top: 0; width: 0; height: 0; overflow: hidden; opacity: 0; pointer-events: none; z-index: -1; }
	.render-canvas { position: absolute; left: 0; top: 0; }

	@media (max-height: 700px) {
		.slide { padding-top: 10px; padding-bottom: 6px; }
		.slide-big { font-size: 68px; }
		.slide-title { font-size: 20px; margin-top: 12px; }
		.slide-copy { font-size: 12.5px; line-height: 1.65; margin-top: 8px; }
		.slide-chips { margin-top: 14px; }
		.report-preview { width: 150px; padding-bottom: 260px; }
	}
</style>
