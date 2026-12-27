<template>
	<view class="share-page" :style="themeStyle">
		<view v-if="!item" class="empty">
			<i class="fas fa-share-nodes empty-icon"></i>
			<text class="empty-title">行程不存在或分享链接已失效</text>
			<view class="empty-btn" @tap="goHome">回首页</view>
		</view>

		<template v-else>
			<view class="shared-banner" v-if="sharedMode">
				<i class="fas fa-share-nodes"></i>
				<text>好友分享的行程 · 仅展示对方选择的内容</text>
			</view>

			<!-- 海报预览（与导出图片同版式） -->
			<view class="poster">
				<view class="poster-top">
					<view class="poster-brand">RAILKALE</view>
					<text class="poster-tag">行程分享</text>
				</view>

				<view class="poster-hero">
					<text class="poster-train">{{ item.train || '—' }}</text>
					<text class="poster-when" v-if="display.when">{{ display.when }}</text>
				</view>

				<view class="poster-route">
					<text class="poster-station from">{{ item.start || '—' }}</text>
					<view class="poster-route-arrow"><i class="fas fa-arrow-right-long"></i></view>
					<text class="poster-station to">{{ item.end || '—' }}</text>
				</view>

				<view class="poster-seat" v-if="display.seatText">
					<text>{{ display.seatText }}</text>
				</view>

				<view class="poster-map" v-if="payload.route">
					<view class="line-map-head">
						<text class="line-map-title">列车线路图</text>
						<text class="line-map-count" v-if="routeStations.length">{{ routeStations.length }} 站</text>
					</view>
					<view class="poster-map-img-wrap" v-if="mapUrl">
						<image class="poster-map-img" :src="mapUrl" mode="widthFix" />
					</view>
					<view class="poster-map-empty" v-else>
						<text>{{ routeLoaded ? '线路图暂不可用' : '线路图加载中…' }}</text>
					</view>
				</view>

				<view class="poster-meta" v-if="display.metaRows.length">
					<view class="poster-meta-cell" v-for="row in display.metaRows" :key="row.key">
						<text class="poster-meta-label">{{ row.label }}</text>
						<text class="poster-meta-value">{{ row.value }}</text>
					</view>
				</view>

				<view class="poster-note" v-if="display.note">
					<text class="poster-note-label">行程笔记</text>
					<text class="poster-note-text">{{ display.note }}</text>
				</view>

				<view class="poster-foot">
					<text class="poster-foot-brand">RailKale · 铁路万花筒</text>
					<text class="poster-foot-slogan">每一段旅程，都值得记住</text>
				</view>
			</view>

			<!-- 分享内容选择（本人模式） -->
			<view class="select-card" v-if="!sharedMode">
				<view class="select-head">
					<view class="select-head-left">
						<text class="select-title">分享内容</text>
						<text class="select-sub">勾选后实时预览</text>
					</view>
					<view class="safe-note"><i class="fas fa-lock"></i><text>证件号不会分享</text></view>
				</view>

				<view class="required-row">
					<view class="req-chip" v-for="r in requiredFields" :key="r.key">
						<i class="fas fa-lock"></i><text>{{ r.label }}</text>
					</view>
				</view>
				<text class="required-hint">车次、出发站、到达站为必选内容</text>

				<view class="optional-title">可选内容</view>
				<view class="optional-grid" v-if="options.length">
					<view
						class="option-chip"
						v-for="o in options"
						:key="o.key"
						:class="{ on: !!selected[o.key] }"
						@tap="toggleOption(o.key)"
					>
						<view class="option-check"><i class="fas fa-check" v-if="selected[o.key]"></i></view>
						<text>{{ o.label }}</text>
					</view>
				</view>
				<view class="select-actions">
					<text class="select-action" @tap="selectAll">全选</text>
					<text class="select-action" @tap="selectNone">只留必选</text>
				</view>
			</view>

			<!-- 好友打开分享链接 -->
			<view class="shared-actions" v-if="sharedMode">
				<app-button class="accept-btn" @tap="acceptShare"><i class="fas fa-download"></i><text>收下这份行程</text></app-button>
				<view class="shared-copy" @tap="copyText"><i class="fas fa-copy"></i><text>复制行程文案</text></view>
			</view>
		</template>

		<!-- 底部操作栏 -->
		<view class="action-bar" v-if="item && !sharedMode">
			<app-button class="save-btn" :loading="saving" @tap="savePoster">
				<i class="fas fa-image"></i><text>保存图片</text>
			</app-button>
			<view class="copy-btn" @tap="copyLink"><i class="fas fa-link"></i><text>复制链接</text></view>
			<view class="copy-btn" @tap="copyText"><i class="fas fa-copy"></i><text>复制文案</text></view>
		</view>

		<!-- #ifndef H5 -->
		<view class="canvas-holder">
			<canvas canvas-id="sharePosterCanvas" id="sharePosterCanvas" class="render-canvas" :style="canvasStyle"></canvas>
		</view>
		<!-- #endif -->

		<app-toast ref="toast" />
		<app-modal ref="modal" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import {
		SHARE_REQUIRED, availableOptions, defaultSelection, buildSharePayload,
		buildShareText, buildShareLink, decodeSharePayload, payloadToItem,
		selectionFromPayload, shareDisplay, extractMapLineStations
	} from '@/common/travel-share.js'
	import { renderSharePoster, SHARE_POSTER_SIZE } from '@/common/travel-share-poster.js'
	import { saveImageUniversal } from '@/common/image-save.js'
	import { getTravel, addTravel } from '@/common/travel.js'
	import { getMapLine, getAmapStaticMap } from '@/service/api.js'

	export default {
		data() {
			return {
				item: null,
				sharedMode: false,
				selected: {},
				routeStations: [],
				mapUrl: '',
				routeLoaded: false,
				requiredFields: SHARE_REQUIRED,
				saving: false,
				posterSrc: '',
				posterKey: '',
				posterBusy: false,
				posterSeq: 0,
				canvasStyle: 'width:' + SHARE_POSTER_SIZE.width + 'px;height:' + SHARE_POSTER_SIZE.height + 'px;'
			}
		},
		computed: {
			options() { return availableOptions(this.item) },
			payload() { return buildSharePayload(this.item, this.selected) },
			display() { return shareDisplay(this.payload) },
			shareLink() { return buildShareLink(this.payload) },
			posterWantedKey() { return this.shareLink + '|' + (this.payload.route ? this.mapUrl : '') + '|' + this.themeColor },
		},
		watch: {
			posterWantedKey() { this.schedulePoster() }
		},
		onLoad(options) {
			const o = options || {}
			if (o.id) {
				const item = getTravel(decodeURIComponent(o.id))
				if (item) {
					this.item = item
					this.sharedMode = false
					this.selected = defaultSelection(item)
				}
			} else if (o.d) {
				let token = String(o.d || '')
				try { token = decodeURIComponent(token) } catch (e) {}
				const p = decodeSharePayload(token)
				if (p) {
					this.item = payloadToItem(p)
					this.sharedMode = true
					this.selected = selectionFromPayload(p)
				}
			}
			if (this.item) this.loadRoute()
		},
		onUnload() {
			if (this._posterTimer) clearTimeout(this._posterTimer)
			this._posterSeq++
		},
		methods: {
			toast(text, icon) {
				if (this.$refs.toast) this.$refs.toast.show(text, icon || 'none')
				else uni.showToast({ title: text, icon: icon || 'none' })
			},
			goHome() {
				const p = getCurrentPages()
				if (p && p.length > 1) uni.navigateBack({ delta: 1 })
				else uni.switchTab({ url: '/pages/home/home' })
			},
			async loadRoute() {
				const item = this.item
				if (!item) return
				let stations = []
				let mapUrl = ''
				if (item.train) {
					try {
						const res = await getMapLine(String(item.train).trim().toUpperCase())
						stations = extractMapLineStations(res)
						const data = res && res.success ? res.data : ((res && res.data) || res)
						mapUrl = this.buildRouteMapUrl(data)
					} catch (e) {}
				}
				if (stations.length < 2) stations = [item.start, item.end].filter(Boolean)
				this.routeStations = stations
				this.mapUrl = mapUrl
				this.routeLoaded = true
			},
			/** mapLine 轨迹 + 高德静态地图（与线路图页「运行线路」一致） */
			buildRouteMapUrl(data) {
				if (!data || !Array.isArray(data.stations) || !data.train) return ''
				const markers = data.stations.map(st => {
					const c = st && Object.values(st)[0]
					return Array.isArray(c) && c.length >= 2 ? c.join(',') : ''
				}).filter(Boolean).join(';')
				const segs = Object.entries(data.train).sort((a, b) => (a[1].index || 0) - (b[1].index || 0))
				const pts = []
				segs.forEach(([, seg]) => {
					if (seg && Array.isArray(seg.line)) seg.line.forEach(p => {
						if (Array.isArray(p) && p.length >= 2) pts.push(p.join(','))
					})
				})
				if (!markers || pts.length < 2) return ''
				let hex = String(this.themeColor || '#3377FF').replace('#', '')
				if (hex.length === 3) hex = hex.split('').map(c => c + c).join('')
				if (!/^[0-9a-fA-F]{6}$/.test(hex)) hex = '3377FF'
				const markerStyle = 'mid,0xDD3333,0:' + markers
				const pathStyle = '3,0x' + hex.toUpperCase() + ',0.85,,:' + pts.join(';')
				return getAmapStaticMap('600*320', markerStyle, pathStyle)
			},
			toggleOption(key) {
				if (this.sharedMode) return
				this.$set(this.selected, key, !this.selected[key])
			},
			selectAll() {
				this.options.forEach(o => this.$set(this.selected, o.key, true))
			},
			selectNone() {
				this.options.forEach(o => this.$set(this.selected, o.key, false))
			},
			schedulePoster() {
				if (this._posterTimer) clearTimeout(this._posterTimer)
				// 提前生成，点「保存图片」时可直接同步触发下载/存相册
				this._posterTimer = setTimeout(() => { this.preparePoster().catch(() => {}) }, 320)
			},
			/** 生成（或复用）当前勾选内容对应的海报。H5 返回 dataURL，App 返回临时路径 */
			async preparePoster(force) {
				const key = this.posterWantedKey
				if (!force && this.posterSrc && this.posterKey === key) return this.posterSrc
				const seq = ++this.posterSeq
				this.posterBusy = true
				try {
					const src = await renderSharePoster({
						payload: this.payload,
						stationNames: this.routeStations,
						mapUrl: this.payload.route ? this.mapUrl : '',
						themeColor: this.themeColor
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
			async savePoster() {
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
						vm: this,
						src,
						filename: 'RailKale-Trip-' + (this.item.train || 'share') + '.jpg',
						toast: (text, icon) => this.toast(text, icon || 'none')
					})
				} catch (e) {
					const msg = String((e && (e.errMsg || e.message)) || '')
					if (msg.indexOf('poster not ready') >= 0) this.toast('海报生成失败，请重试')
				} finally {
					this.saving = false
				}
			},
			copyLink() {
				uni.setClipboardData({
					data: this.shareLink,
					showToast: false,
					success: () => this.toast('分享链接已复制')
				})
			},
			copyText() {
				const text = buildShareText(this.payload) + '\n' + this.shareLink
				uni.setClipboardData({
					data: text,
					showToast: false,
					success: () => this.toast('分享文案已复制')
				})
			},
			acceptShare() {
				const p = this.payload || {}
				const saved = addTravel({
					train: p.train || '', start: p.start || '', end: p.end || '',
					date: p.date || '', departTime: p.departTime || '', model: p.model || '',
					seatType: p.seatType || '', carNum: p.carNum || '', seatNum: p.seatNum || '',
					name: p.name || '', note: p.note || '', price: p.price || '',
					mileageKm: p.mileageKm || '', companyName: p.operator || ''
				})
				if (!saved) { this.toast('保存失败，请重试'); return }
				this.toast('已收进我的运转分享', 'success')
				setTimeout(() => {
					uni.redirectTo({ url: '/pages/operation-share/operation-share' })
				}, 500)
			}
		}
	}
</script>

<style lang="scss">
	.share-page {
		min-height: 100vh;
		background: var(--bg);
		padding: 14px 14px 112px;
		box-sizing: border-box;
	}
	.empty { display: flex; flex-direction: column; align-items: center; justify-content: center; padding-top: 120px; gap: 12px; }
	.empty-icon { font-size: 46px; color: var(--secondary); opacity: .45; }
	.empty-title { font-size: 15px; color: var(--label); }
	.empty-btn { margin-top: 10px; padding: 10px 26px; border-radius: 14px; background: var(--theme); color: #fff; font-size: 14px; font-weight: 600; }

	.shared-banner {
		display: flex; align-items: center; gap: 7px; max-width: 460px; margin: 0 auto 10px;
		padding: 9px 13px; border-radius: 12px; background: var(--theme-fill); color: var(--theme-strong);
		font-size: 12px; line-height: 1.4;
	}

	/* ===== 海报预览（与 canvas 同版式） ===== */
	.poster {
		max-width: 460px; margin: 0 auto; background: #fff; border-radius: 26px;
		padding: 18px 17px 14px; box-sizing: border-box;
		box-shadow: 0 12px 36px rgba(20, 40, 80, .09);
	}
	.poster-top { display: flex; align-items: center; justify-content: space-between; }
	.poster-brand {
		padding: 5px 12px; border-radius: 999px; background: var(--theme); color: #fff;
		font-size: 9px; font-weight: 800; letter-spacing: 1.2px;
	}
	.poster-tag { font-size: 11px; color: #98a2b3; letter-spacing: 1px; }
	.poster-hero { display: flex; align-items: flex-end; justify-content: space-between; gap: 10px; margin-top: 22px; }
	.poster-train { font-size: 42px; line-height: 1; font-weight: 800; color: #101828; letter-spacing: -.5px; }
	.poster-when { font-size: 11px; color: #667085; padding-bottom: 4px; white-space: nowrap; }
	.poster-route { display: flex; align-items: center; gap: 8px; margin-top: 10px; }
	.poster-station { font-size: 20px; line-height: 1.2; font-weight: 700; color: #101828; max-width: 44%; }
	.poster-route-arrow { flex: 1; display: flex; align-items: center; justify-content: center; color: var(--theme); font-size: 17px; min-width: 22px; }
	.poster-seat { display: inline-flex; margin-top: 9px; padding: 5px 11px; border-radius: 999px; background: var(--theme-fill); }
	.poster-seat text { font-size: 11px; font-weight: 600; color: var(--theme-strong); }
	.poster-map { margin-top: 14px; padding: 11px 12px 8px; border-radius: 16px; background: var(--theme-fill); }
	.line-map-head { display: flex; align-items: center; justify-content: space-between; padding: 0 3px 3px; }
	.line-map-title { font-size: 10px; font-weight: 700; color: var(--theme-text); }
	.line-map-count { font-size: 9px; color: var(--theme-text); opacity: .65; }
	.poster-map-img-wrap { margin-top: 4px; border-radius: 11px; overflow: hidden; background: #eef3fb; line-height: 0; }
	.poster-map-img { display: block; width: 100%; }
	.poster-map-empty { height: 96px; display: flex; align-items: center; justify-content: center; font-size: 11px; color: var(--secondary); }
	.line-map { display: flex; flex-direction: column; }
	.line-row { display: flex; min-height: 25px; }
	.line-rail { width: 18px; display: flex; flex-direction: column; align-items: center; flex-shrink: 0; }
	.line-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--theme); margin-top: 8px; box-sizing: border-box; flex-shrink: 0; position: relative; z-index: 1; }
	.line-dot.start { width: 11px; height: 11px; margin-top: 7px; box-shadow: 0 0 0 3px var(--theme-fill), 0 0 0 4px var(--theme-border); }
	.line-dot.end { background: #101828; }
	.line-dot.ellipsis { width: 5px; height: 5px; margin-top: 10px; opacity: .45; }
	.line-seg { flex: 1; width: 2px; min-height: 16px; margin-top: -1px; background: var(--theme); opacity: .35; }
	.line-body { flex: 1; min-width: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 0 3px 5px; }
	.line-name { font-size: 12px; font-weight: 600; color: #1d2939; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.line-name.ellipsis { font-size: 10px; font-weight: 400; color: var(--secondary); }
	.line-rank { flex-shrink: 0; font-size: 9px; color: var(--secondary); }
	.poster-meta { display: flex; flex-wrap: wrap; row-gap: 13px; column-gap: 0; margin-top: 15px; }
	.poster-meta-cell { width: 50%; box-sizing: border-box; padding-right: 8px; display: flex; flex-direction: column; gap: 4px; }
	.poster-meta-label { font-size: 10px; color: #98a2b3; }
	.poster-meta-value { font-size: 14px; line-height: 1.35; font-weight: 600; color: #1d2939; word-break: break-all; }
	.poster-note { margin-top: 14px; padding: 9px 12px; border-radius: 13px; background: #fff8ec; display: flex; flex-direction: column; gap: 4px; }
	.poster-note-label { font-size: 10px; font-weight: 600; color: #b54708; }
	.poster-note-text { font-size: 12px; line-height: 1.55; color: #5c3d1a; white-space: pre-wrap; word-break: break-word; }
	.poster-foot { display: flex; align-items: center; justify-content: space-between; margin-top: 16px; padding-top: 11px; border-top: 1px solid #e7ecf3; }
	.poster-foot-brand { font-size: 10px; font-weight: 600; color: #667085; }
	.poster-foot-slogan { font-size: 9px; color: #98a2b3; }

	/* ===== 分享内容选择 ===== */
	.select-card {
		max-width: 460px; margin: 12px auto 0; background: #fff; border-radius: 20px;
		padding: 15px 15px 12px; box-sizing: border-box; box-shadow: 0 4px 18px rgba(20, 40, 80, .05);
	}
	.select-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
	.select-head-left { display: flex; align-items: baseline; gap: 7px; }
	.select-title { font-size: 15px; font-weight: 700; color: var(--label); }
	.select-sub { font-size: 10px; color: var(--secondary); }
	.safe-note { display: inline-flex; align-items: center; gap: 4px; padding: 4px 8px; border-radius: 999px; background: rgba(52, 199, 89, .1); color: #248a3d; font-size: 10px; }
	.safe-note i { font-size: 8px; }
	.required-row { display: flex; gap: 7px; margin-top: 12px; }
	.req-chip { display: inline-flex; align-items: center; gap: 5px; padding: 6px 11px; border-radius: 9px; border: 1px solid var(--theme-border); background: var(--theme-fill); color: var(--theme-strong); font-size: 12px; font-weight: 600; }
	.req-chip i { font-size: 8px; opacity: .7; }
	.required-hint { display: block; margin-top: 6px; font-size: 10px; color: var(--secondary); }
	.optional-title { margin-top: 14px; font-size: 11px; font-weight: 600; color: var(--secondary); }
	.optional-grid { display: flex; flex-wrap: wrap; gap: 7px; margin-top: 8px; }
	.option-chip { display: inline-flex; align-items: center; gap: 6px; padding: 7px 11px 7px 8px; border-radius: 10px; border: 1px solid #e6eaf1; background: #f8fafd; color: #667085; font-size: 12px; transition: all .15s; }
	.option-check { width: 15px; height: 15px; border-radius: 5px; border: 1.5px solid #c6cedb; background: #fff; display: flex; align-items: center; justify-content: center; box-sizing: border-box; }
	.option-check i { font-size: 8px; color: #fff; }
	.option-chip.on { border-color: var(--theme); background: var(--theme-fill); color: var(--theme-strong); font-weight: 600; }
	.option-chip.on .option-check { border-color: var(--theme); background: var(--theme); }
	.select-actions { display: flex; justify-content: flex-end; gap: 16px; margin-top: 12px; padding-top: 10px; border-top: 1px solid #f0f2f6; }
	.select-action { font-size: 12px; color: var(--theme-text); }

	/* ===== 底部按钮 ===== */
	.action-bar {
		position: fixed; left: 0; right: 0; bottom: 0; z-index: 20;
		display: flex; align-items: center; gap: 8px;
		padding: 9px 14px calc(9px + env(safe-area-inset-bottom));
		background: rgba(255, 255, 255, .94); border-top: 1px solid rgba(60, 60, 67, .07);
		backdrop-filter: blur(12px);
	}
	.save-btn { flex: 1.35; height: 44px; border-radius: 13px; background: var(--theme); color: #fff; font-size: 14px; font-weight: 700; gap: 6px; }
	.save-btn i { font-size: 13px; }
	.copy-btn { flex: 1; height: 44px; border-radius: 13px; display: flex; align-items: center; justify-content: center; gap: 5px; background: #f2f5fa; color: var(--label); font-size: 12px; font-weight: 600; }
	.copy-btn i { font-size: 11px; color: var(--theme-text); }
	.shared-actions { max-width: 460px; margin: 12px auto 0; display: flex; align-items: center; gap: 10px; }
	.accept-btn { flex: 1.2; height: 44px; border-radius: 13px; background: var(--theme); color: #fff; font-size: 14px; font-weight: 700; gap: 6px; }
	.shared-copy { flex: 1; height: 44px; border-radius: 13px; display: flex; align-items: center; justify-content: center; gap: 5px; background: #fff; color: var(--label); font-size: 12px; }

	/* 离屏画布（App 端导出用） */
	.canvas-holder { position: fixed; left: 0; top: 0; width: 0; height: 0; overflow: hidden; opacity: 0; pointer-events: none; z-index: -1; }
	.render-canvas { position: absolute; left: 0; top: 0; }
</style>
