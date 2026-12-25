<template>
	<view class="page" :style="themeStyle">

		<view class="search-box">
			<text class="search-label">{{ $t('train.trainNo') }}</text>
			<input class="search-input" v-model="train" :placeholder="$t('train.trainExample2')" @confirm="fetchLocation" />
			<app-button class="search-btn" @tap="fetchLocation" :loading="loading">{{ $t('train.locate') }}</app-button>
		</view>
		<!-- 发车日期：跨天车按发车日区分是哪一趟 -->
		<view class="date-row">
			<text class="date-label">{{ $t('train.departDate') }}</text>
			<view class="date-value" @tap="pickDate">{{ shortDate }}</view>
			<text class="date-hint" v-if="showDateHint">{{ $t('train.crossDayHint') }}</text>
		</view>

		<view class="live-badge" v-if="polling">
			<text class="live-dot"></text>
			<text class="live-text">{{ $t('train.trackingLive') }}</text>
		</view>

		<view class="loading-state" v-if="loading && !data">
			<view class="loading-spinner"></view>
			<text>{{ $t('train.queryingLocate') }}</text>
		</view>

		<view class="location-info" v-if="data">
			<view class="status-bar" :class="statusClass">
				<i class="fas status-icon" :class="statusIcon"></i>
				<view class="status-text">
					<text class="status-title">{{ statusText }}</text>
					<text class="status-time">{{ data.time }}</text>
				</view>
			</view>

			<view class="info-card">
				<view class="info-row">
					<text class="info-label">{{ $t('train.trainIcon') }}</text>
					<text class="info-value">{{ data.train }}</text>
				</view>
				<view class="info-row" v-if="data.from_station || data.to_station">
					<text class="info-label">{{ $t('train.runSection') }}</text>
					<text class="info-value">{{ data.from_station || '?' }} → {{ data.to_station || '?' }}</text>
				</view>
				<view class="info-row">
					<text class="info-label">{{ $t('train.progress') }}</text>
					<text class="info-value progress-value">{{ data.progress }}</text>
				</view>
				<view class="info-row">
					<text class="info-label">{{ $t('train.emuNumber') }}</text>
					<text class="info-value">{{ emu || '—' }}</text>
				</view>
				<view class="info-row" v-if="data.segment">
					<text class="info-label">{{ $t('train.thisSection') }}</text>
					<text class="info-value">{{ data.segment.depart_time }} - {{ data.segment.arrive_time }}</text>
				</view>
				<view class="info-row">
					<text class="info-label">{{ $t('common.status') }}</text>
					<text class="info-value">{{ data.station ? (data.station + ' ' + data.progress) : (statusText) }}</text>
				</view>
			</view>

			<view class="coord-card">
				<text class="coord-title">{{ $t('train.currentPos') }}</text>
				<view class="coord-row">
					<text>经度: {{ lngFormatted }}</text>
					<text>纬度: {{ latFormatted }}</text>
				</view>
				<!-- H5：内嵌高德 JS API（有 DOM，可缩放拖动） -->
				<!-- #ifdef H5 -->
				<view class="map-wrap" v-if="mapLng && mapLat">
					<view id="locateMap" class="map-container"></view>
				</view>
				<!-- #endif -->
				<!-- App：没有 DOM，跑不了高德 JS API。
				     用静态地图图（标注由高德渲染）跟随轮询刷新，点击进全屏页 -->
				<!-- #ifndef H5 -->
				<view class="map-wrap" v-if="staticMapUrl">
					<image class="map-static" :src="staticMapUrl" mode="aspectFill" @tap="openFullMap"></image>
					<view class="map-static-mask" @tap="openFullMap">
						<i class="fas fa-expand"></i>
						<text>{{ $t('station.viewMap') }}</text>
					</view>
				</view>
				<!-- #endif -->
			</view>

			<view class="loading-mini" v-if="polling && !loading">
				<view class="mini-spinner"></view>
				<text>{{ $t('common.updating') }}</text>
			</view>
		</view>

		<view class="empty-state" v-if="!loading && !data && !error">
			<text>{{ $t('train.locatePlaceholder') }}</text>
		</view>

		<view class="error-state" v-if="!loading && error">
			<text>{{ error }}</text>
			<text class="retry-text" @tap="fetchLocation" v-if="error">{{ $t('common.tapRetry') }}</text>
		</view>
		<app-toast ref="toast" />
		<app-modal ref="modal" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getTrainLocate, getTrainSetOfTrain, todayStr } from '@/service/api.js'
	import { askRelayTrain } from '@/common/train-relay.js'
	import { getKey } from '@/common/keys.js'
	import { getAmapStaticMap } from '@/service/api.js'

	export default pageAsComponent({
		data() {
			return {
				train: '',
				date: todayStr(),
				loading: false,
				data: null,
				error: '',
				polling: false,
				_pollTimer: null,
				emu: '',
				// 地图：底图高德 + 自绘 canvas 标注层
				map: null,
				canvasEl: null,
				ctx: null,
				mapReady: false,
				_autoCentered: false,
				mapTick: 0,
				_lastMapLng: null,
				_lastMapLat: null
			}
		},
		computed: {
			/**
			 * App 端静态地图 URL（带列车标注）
			 *
			 * URL 里带上位置与时间戳，位置一变图片就会重新请求，
			 * 从而实现「跟随轮询刷新」的效果。
			 */
			staticMapUrl() {
				if (!this.mapLng || !this.mapLat) return ''
				// 同车站页：尺寸,颜色,标签:坐标（逗号分隔，竖线会导致 20003 错误）
				const marker = 'large,0xE8453C,A:' + this.mapLng + ',' + this.mapLat
				return getAmapStaticMap('750*420', marker, null) +
					'&location=' + this.mapLng + ',' + this.mapLat +
					'&zoom=12&scale=2&_t=' + this.mapTick
			},
			// 日期显示：今年省略年份
			shortDate() {
				const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(this.date || '')
				if (!m) return this.date || $t('travel.pickDate')
				return m[1] === String(new Date().getFullYear())
					? $t('date.md', { m: +m[2], d: +m[3] }) : `${m[1]}-${m[2]}-${m[3]}`
			},
			// 当前时刻是凌晨时提示：跨天车可能是昨天发的
			showDateHint() {
				return new Date().getHours() < 6
			},
			statusClass() {
				if (!this.data) return ''
				if (this.data.status === 'running') return 'status-running'
				if (this.data.status === 'arrived') return 'status-arrived'
				return 'status-waiting'
			},
			statusIcon() {
				if (!this.data) return 'fa-train'
				if (this.data.status === 'running') return 'fa-train'
				if (this.data.status === 'arrived') return 'fa-check-circle'
				return 'fa-pause-circle'
			},
			statusText() {
				if (!this.data) return ''
				if (this.data.status === 'running') return $t('msg.running')
				if (this.data.status === 'arrived') return $t('msg.arrived')
				return $t('msg.waiting')
			},
			lngFormatted() {
				if (!this.data || !this.data.position) return ''
				var lng = this.data.position.gcj02_lng || this.data.position.lng
				return lng ? lng.toFixed(4) : ''
			},
			latFormatted() {
				if (!this.data || !this.data.position) return ''
				var lat = this.data.position.gcj02_lat || this.data.position.lat
				return lat ? lat.toFixed(4) : ''
			},
			/** 列车当前位置：经度 */
			mapLng() {
				if (!this.data || !this.data.position) return 0
				const pos = this.data.position
				return Number(pos.gcj02_lng || pos.lng) || 0
			},
			/** 列车当前位置：纬度 */
			mapLat() {
				if (!this.data || !this.data.position) return 0
				const pos = this.data.position
				return Number(pos.gcj02_lat || pos.lat) || 0
			}
		},
		onUnload() {
			this.stopPolling()
			this.destroyMap()
		},
		methods: {
			/** 打开全屏地图页（App 端 web-view 需要独立页面承载） */
			openFullMap() {
				if (!this.mapLng || !this.mapLat) return
				const q = [
					'name=' + encodeURIComponent(this.train || ''),
					'lng=' + this.mapLng,
					'lat=' + this.mapLat,
					'zoom=12'
				]
				if (this.data && this.data.station) {
					q.push('area=' + encodeURIComponent(this.data.station))
				}
				uni.navigateTo({ url: '/pages/map-full/map-full?' + q.join('&') })
			},

			// ===== 地图：底图用高德，列车标注自绘 =====
			/** 加载高德脚本（只加载一次） */
			loadAmap() {
				return new Promise((resolve, reject) => {
					if (typeof window !== 'undefined' && window.AMap) return resolve()
					try {
						window._AMapSecurityConfig = { securityJsCode: getKey('amap_sec') }
					} catch (e) {}
					const s = document.createElement('script')
					s.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(getKey('amap_js'))
					s.async = true
					s.onload = resolve
					s.onerror = () => reject(new Error('地图加载失败'))
					document.head.appendChild(s)
				})
			},

			/** 初始化地图（容器出现后调用一次） */
			async initMap() {
				// #ifndef H5
				// App 无 DOM，高德 JS API 无法运行，地图走静态图方案
				return
				// #endif
				if (this.map || this.mapReady) return
				const el = document.getElementById('locateMap')
				if (!el) return
				try {
					await this.loadAmap()
				} catch (e) {
					return
				}
				this.$nextTick(() => {
					const box = document.getElementById('locateMap')
					if (!box || !window.AMap) return
					this.map = new window.AMap.Map('locateMap', {
						zoom: 13,
						center: [this.mapLng || 116.39, this.mapLat || 39.91],
						mapStyle: 'amap://styles/fresh',
						resizeEnable: true,
						dragEnable: true,
						scrollWheel: true,
						touchZoom: true,
						doubleClickZoom: true,
						zoomEnable: true
					})
					this.setupCanvas()
					// 拖动/缩放时隐藏标注层，结束后重绘，避免错位
					const hide = () => { if (this.canvasEl) this.canvasEl.style.visibility = 'hidden' }
					const show = () => {
						if (this.canvasEl) this.canvasEl.style.visibility = 'visible'
						this.drawMarker()
					}
					this.map.on('movestart', hide)
					this.map.on('zoomstart', hide)
					this.map.on('moveend', show)
					this.map.on('zoomend', show)
					this.map.on('complete', () => { this.sizeCanvas(); this.drawMarker() })
					this.mapReady = true
					this.sizeCanvas()
					this.drawMarker()
				})
			},

			/** 在容器里挂一层原生 canvas 作标注层 */
			setupCanvas() {
				const el = document.getElementById('locateMap')
				if (!el || this.canvasEl) return
				const cv = document.createElement('canvas')
				cv.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:10'
				el.appendChild(cv)
				this.canvasEl = cv
				this.ctx = cv.getContext('2d')
				if (typeof window !== 'undefined' && window.addEventListener) {
					this.onResize = () => { this.sizeCanvas(); this.drawMarker() }
					window.addEventListener('resize', this.onResize)
				}
			},

			/** canvas 尺寸跟随容器与 DPR */
			sizeCanvas() {
				const el = document.getElementById('locateMap')
				const cv = this.canvasEl
				if (!el || !cv || !this.ctx) return
				const r = el.getBoundingClientRect()
				if (!r.width || !r.height) return
				const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) || 1
				this._rect = { width: r.width, height: r.height }
				cv.width = Math.round(r.width * dpr)
				cv.height = Math.round(r.height * dpr)
				cv.style.width = r.width + 'px'
				cv.style.height = r.height + 'px'
				this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
			},

			/** 把经纬度画成屏幕坐标 */
			toScreen(lng, lat) {
				if (!this.map) return null
				try {
					const px = this.map.lngLatToContainer([lng, lat])
					return { x: px.getX(), y: px.getY() }
				} catch (e) {
					return null
				}
			},

			/** 画列车标记 */
			drawMarker() {
				const ctx = this.ctx
				if (!ctx || !this._rect) return
				ctx.clearRect(0, 0, this._rect.width, this._rect.height)
				if (!this.mapLng || !this.mapLat) return
				const p = this.toScreen(this.mapLng, this.mapLat)
				if (!p) return
				// 外圈光晕
				ctx.beginPath()
				ctx.arc(p.x, p.y, 14, 0, Math.PI * 2)
				ctx.fillStyle = 'rgba(59,125,216,0.18)'
				ctx.fill()
				// 实心点
				ctx.beginPath()
				ctx.arc(p.x, p.y, 7, 0, Math.PI * 2)
				ctx.fillStyle = '#3B7DD8'
				ctx.fill()
				ctx.lineWidth = 2.5
				ctx.strokeStyle = '#fff'
				ctx.stroke()
			},

			/** 位置变化时：首次自动居中，之后只重绘 */
			updateMapPosition() {
				if (!this.map || !this.mapLng || !this.mapLat) return
				if (!this._autoCentered) {
					this._autoCentered = true
					this.map.setZoomAndCenter(13, [this.mapLng, this.mapLat], false, 300)
				}
				this.drawMarker()
			},

			destroyMap() {
				try {
					if (this.onResize && typeof window !== 'undefined') {
						window.removeEventListener('resize', this.onResize)
					}
				} catch (e) {}
				try { if (this.map) this.map.destroy() } catch (e) {}
				this.map = null
				this.canvasEl = null
				this.ctx = null
				this.mapReady = false
			},

			async pickDate() {
				const v = await this.datePick({ value: this.date, title: $t('train.departDate') })
				if (!v || v === this.date) return
				this.date = v
				// 日期变了，重新定位
				if (this.train.trim()) this.fetchLocation()
			},
			async fetchLocation() {
				if (!this.train.trim()) {
					this.toast($t('msg.enterTrainNo'))
					return
				}
				// 调图前后车次可能不一致，先确认是否改查
				const fixed = await askRelayTrain(this, this.train.trim(), this.date)
				if (fixed !== this.train.trim()) this.train = fixed
				this.stopPolling()
				this.loading = true
				this.error = ''
				this.emu = ''
				this.data = null
				try {
					await this.query()
					// 查询成功后拉取车组担当号
					await this.fetchEmu(this.train.trim())
				} finally {
					this.loading = false
				}
			},

			async query() {
				var t = this.train.trim()
				try {
					var res = await getTrainLocate(t, this.date)
					if (res.code === 0 && res.data) {
						this.data = res.data
						this.error = ''
						this.startPolling()
						// 数据到达后再初始化地图（容器此时才渲染）
						// App 端静态图靠 tick 刷新；位置没变就别重拉图，
						// 否则轮询每 2 秒都会打一次静态图接口
						if (Math.abs(this.mapLng - this._lastMapLng) > 1e-5 ||
							Math.abs(this.mapLat - this._lastMapLat) > 1e-5) {
							this._lastMapLng = this.mapLng
							this._lastMapLat = this.mapLat
							this.mapTick++
						}
						this.$nextTick(() => {
							// initMap 在非 H5 端直接 resolve（无 DOM），
							// 用 Promise.resolve 包一层避免 undefined.then
							Promise.resolve(this.initMap()).then(() => this.updateMapPosition())
						})
					} else if (res.code === 0 && !res.data) {
						this.stopPolling()
						this.error = $t('msg.trainEnded')
						this.data = null
					} else {
						this.stopPolling()
						this.error = res.msg || $t('msg.queryFailed')
					}
				} catch (err) {
					this.stopPolling()
					if (!this.data) this.error = $t('msg.networkRetry')
				}
			},

			// 查询担当车组号（自有数据源）
			async fetchEmu(train) {
				this.emu = await getTrainSetOfTrain(train)
			},

		startPolling() {
				this.stopPolling()
				this.polling = true
				var self = this
				this._pollTimer = setInterval(function() { self.query() }, 2000)
			},

			stopPolling() {
				this.polling = false
				if (this._pollTimer) { clearInterval(this._pollTimer); this._pollTimer = null }
			}
		}
	})
</script>

<style lang="scss">
	.page { font-family: var(--font); -webkit-font-smoothing: antialiased; min-height: 100vh; background: #f2f2f7; padding: 20rpx; }
	/* 发车日期行 */
	.date-row {
		display: flex;
		align-items: center;
		gap: 10px;
		background: var(--card);
		border-radius: 12px;
		padding: 10px 14px;
		margin-bottom: 12px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.05);
	}
	.date-label { font-size: 13px; color: var(--secondary); }
	.date-value {
		font-size: 15px;
		font-weight: 600;
		color: var(--theme-text);
		font-variant-numeric: tabular-nums;
	}
	.date-hint { margin-left: auto; font-size: 11px; color: var(--secondary); }

	.search-box { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); border-radius: 14px; padding: 30rpx; display: flex; align-items: center; box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.06); gap: 20rpx; }
	.search-label { font-size: 28rpx; color: #333; font-weight: bold; flex-shrink: 0; }
	.search-input { flex: 1; font-size: 30rpx; color: #333; padding: 16rpx 20rpx; background: #f5f7fa; border-radius: 12rpx; }
	.search-btn { flex-shrink: 0; background: #007aff; color: #fff; font-size: 26rpx; padding: 0 30rpx; height: 64rpx; line-height: 64rpx; border-radius: 50rpx; }

	.live-badge { display: flex; align-items: center; justify-content: center; gap: 8rpx; margin: 16rpx 0; }
	.live-dot { width: 12rpx; height: 12rpx; background: #50C878; border-radius: 50%; animation: pulse 1.5s infinite; }
	@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
	.live-text { font-size: 22rpx; color: #50C878; }

	.loading-state { display: flex; flex-direction: column; align-items: center; padding: 80rpx 0; color: #999; font-size: 26rpx; gap: 20rpx; }
	.loading-spinner { width: 48rpx; height: 48rpx; border: 4rpx solid #e0e0e0; border-top-color: #007aff; border-radius: 50%; animation: spin 1s linear infinite; }
	@keyframes spin { to { transform: rotate(360deg); } }

	.status-bar { display: flex; align-items: center; padding: 24rpx 30rpx; border-radius: 20rpx; margin-bottom: 20rpx; gap: 16rpx; }
	.status-running { background: linear-gradient(135deg, #50C878, #2ECC71); }
	.status-arrived { background: linear-gradient(135deg, #999, #777); }
	.status-waiting { background: linear-gradient(135deg, #F39C12, #E67E22); }
	.status-icon { font-size: 52rpx; color: #fff; }
	.status-text { flex: 1; }
	.status-title { font-size: 32rpx; font-weight: bold; color: #fff; display: block; }
	.status-time { font-size: 22rpx; color: rgba(255,255,255,0.85); display: block; margin-top: 4rpx; }

	.info-card { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); border-radius: 14px; padding: 24rpx 30rpx; margin-bottom: 20rpx; box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.06); }
	.info-row { display: flex; justify-content: space-between; padding: 16rpx 0; border-bottom: 1rpx solid #f2f2f7; }
	.info-row:last-child { border-bottom: none; }
	.info-label { font-size: 26rpx; color: #999; }
	.info-value { font-size: 28rpx; color: #333; font-weight: bold; }
	.progress-value { color: #ff6b35; }

	.coord-card { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); border-radius: 14px; padding: 24rpx 30rpx; margin-bottom: 20rpx; box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.06); }
	.coord-title { font-size: 26rpx; color: #333; font-weight: bold; display: block; margin-bottom: 12rpx; }
	.coord-row { display: flex; justify-content: space-between; font-size: 24rpx; color: #666; margin-bottom: 16rpx; }
	/* 实时地图容器：底图 + 自绘标注层 */
	.map-wrap { margin-top: 8rpx; }
	.map-container { position: relative; width: 100%; height: 240px; border-radius: 12rpx; overflow: hidden; background: #eef1f5; }
	/* App 端静态地图 + 查看入口 */
	.map-wrap { position: relative; }
	.map-static { width: 100%; height: 240px; border-radius: 12rpx; display: block; background: #eef1f5; }
	.map-static-mask {
		position: absolute; right: 10px; bottom: 10px;
		display: flex; align-items: center; gap: 5px;
		padding: 4px 10px; border-radius: 14px;
		background: rgba(0, 0, 0, .55); color: #fff; font-size: 12px;
		i { font-size: 11px; }
	}

	.loading-mini { display: flex; align-items: center; justify-content: center; gap: 10rpx; padding: 16rpx 0; color: #999; font-size: 24rpx; }
	.mini-spinner { width: 24rpx; height: 24rpx; border: 3rpx solid #e0e0e0; border-top-color: #007aff; border-radius: 50%; animation: spin 1s linear infinite; }

	.empty-state, .error-state { text-align: center; padding: 100rpx 40rpx; color: #999; font-size: 28rpx; }
	.error-state { color: #E74C3C; }
	.retry-text { display: block; margin-top: 20rpx; color: #007aff; font-size: 26rpx; }
</style>
