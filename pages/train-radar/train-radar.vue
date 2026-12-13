<template>
	<!-- #ifdef APP-PLUS -->
	<!-- App 端没有 DOM，跑不了高德 JS API 与 canvas 自绘，
	     所以直接内嵌 H5 版雷达页（同一份实现，缩放拖动都完整） -->
	<web-view v-if="h5Url" :src="h5Url" @message="onWebMessage"></web-view>
	<view class="page page-fallback" v-else>
		<text class="fb-text">雷达加载中…</text>
	</view>
	<!-- #endif -->

	<!-- #ifndef APP-PLUS -->
	<view class="page" :style="themeStyle">

		<!-- 加载动画：先下载路网，再拉取全量定位 -->
		<view class="loading-overlay" v-if="initialLoading">
			<view class="loading-box">
				<view class="spinner"></view>
				<template v-if="railLoading">
					<text class="loading-text">正在下载路网（{{ railDoneCount }}/{{ railTotalCount }}）</text>
					<view class="progress-track">
						<view class="progress-fill" :style="{ width: railProgressPercent + '%' }"></view>
					</view>
				</template>
				<template v-else>
					<text class="loading-text">{{ $t('train.locating') }}</text>
					<text class="loading-sec">{{ $t('msg.waitedSeconds', { n: waitedSec }) }}</text>
				</template>
			</view>
		</view>

		<!-- 地图 -->
		<view class="map-wrap">
			<view id="radarContainer" class="map-container"></view>
		</view>

		<!-- 选中列车的详情卡 -->
		<view class="info-card" v-if="pickedTrain">
			<view class="info-head">
				<text class="info-train">{{ pickedTrain.train }}</text>
				<text class="info-status" :class="'st-' + pickedTrain.status">{{ statusLabel(pickedTrain.status) }}</text>
			</view>
			<view class="info-route" v-if="routeText(pickedTrain)">
				<text class="info-route-text">{{ routeText(pickedTrain) }}</text>
			</view>
			<view class="info-meta">
				<text class="info-meta-item" v-if="pickedTrain.speed_kmh != null">{{ pickedTrain.speed_kmh }} km/h</text>
				<text class="info-meta-item" v-if="pickedTrain.progress">{{ pickedTrain.progress }}</text>
				<text class="info-meta-item" v-if="pickedTrain.updateText">{{ pickedTrain.updateText }}</text>
			</view>
			<view class="info-close" @tap="closePicked"><i class="fas fa-xmark"></i></view>
		</view>

		<!-- 线路信息卡 -->
		<view class="info-card" v-if="pickedRail">
			<view class="info-head">
				<i class="fas fa-route rail-icon"></i>
				<text class="info-train rail-name">{{ pickedRail.name }}</text>
			</view>
			<view class="info-meta">
				<text class="info-meta-item">{{ $t('train.lineLength', { km: pickedRail.km.toFixed(1) }) }}</text>
			</view>
			<view class="info-close" @tap="closeRail"><i class="fas fa-xmark"></i></view>
		</view>

		<app-toast ref="toast" />
	</view>
	<!-- #endif -->
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getKey } from '@/common/keys.js'
	import { getAllLocate } from '@/service/api.js'

	// 画布外扩容差（px）：略超视野的点也画，避免边缘闪烁
	const PAD = 40

	/**
	 * 线路连通阈值（米）
	 *
	 * 同一条轨的相邻分段端点几乎完全重合（实测 < 0.3m）；
	 * 而复线（上下行）同名线路的平行间距实测 4.83m
	 * （中山北附近四个端点：P1/P3 属一块、P2/P4 属另一块，块间 4.83m）。
	 * 取 2m 既能接上同轨的微小断裂，又不会把复线两条轨并成一条导致里程翻倍。
	 */
	const RAIL_REACH_M = 2.0

	/**
	 * 线路名归一化：把同一条线的不同写法统一，避免连通搜索在命名交界处断开。
	 *
	 * 全国 30 万条 rail 里实测出 81 组同义变体，四类规则即可覆盖：
	 *   XX高速线  → XX高速铁路   沪昆(4486+238)、京广(3549+9)、日兰、济青…
	 *   XX高铁    → XX高速铁路   京沪(1176+59)、郑万(297+17)、大西、成渝…
	 *   XX城际线  → XX城际铁路   沪宁(591+9)、长珲、青荣…
	 *   XX线      → XX铁路       大秦(1181+204)、京广(3488+2)、青藏、成昆…
	 *
	 * 京广实测：不合并时 3549 段叫「京广高速线」、9 段叫「京广高速铁路」，
	 * 连通搜索在交界断开，整条线碎成 6 块（最大 1339km）；
	 * 合并后得到两条完整平行轨（2098km / 2096km），纬度贯通 22.99~39.86。
	 *
	 * 排除联络线/支线/环线/专用线/货线等：这些是独立线路，不能并入主线
	 * （全国此类名称 75 个，如「重庆东环线」199 段）。
	 */
	const RAIL_KEEP_SUFFIX = /(联络线|支线|环线|专用线|走行线|疏解线|外包线|过渡线|货线)$/
	function normalizeRailName(name) {
		let s = String(name || '').trim()
		if (!s) return ''
		if (s.endsWith($t('train.highSpeedLine'))) return s.slice(0, -3) + $t('train.highSpeedRail')
		if (s.endsWith('高铁')) return s.slice(0, -2) + $t('train.highSpeedRail')
		if (s.endsWith($t('train.intercityLine'))) return s.slice(0, -3) + $t('train.intercityRail')
		// 「XX线」→「XX铁路」，但保留联络线/支线/环线等
		if (s.endsWith('线') && !RAIL_KEEP_SUFFIX.test(s)) return s.slice(0, -1) + '铁路'
		return s
	}

	// 两点球面距离（米）
	function haversine(lng1, lat1, lng2, lat2) {
		const R = 6371000
		const rad = d => d * Math.PI / 180
		const dLat = rad(lat2 - lat1)
		const dLng = rad(lng2 - lng1)
		const a = Math.sin(dLat / 2) ** 2 +
			Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2
		return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
	}

	// ===== WGS-84 → GCJ-02（同步纯数学，与 railway-map.html 同算法）=====
	// 线路数据有几万个点，不能走网络接口批量转换，这里本地算。
	const PI = 3.141592653589793
	const AA = 6378245.0
	const EE = 0.00669342162296594323
	function tLat(x, y) {
		let r = -100 + 2 * x + 3 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x))
		r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3
		r += (20 * Math.sin(y * PI) + 40 * Math.sin(y / 3 * PI)) * 2 / 3
		r += (160 * Math.sin(y / 12 * PI) + 320 * Math.sin(y * PI / 30)) * 2 / 3
		return r
	}
	function tLng(x, y) {
		let r = 300 + x + 2 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x))
		r += (20 * Math.sin(6 * x * PI) + 20 * Math.sin(2 * x * PI)) * 2 / 3
		r += (20 * Math.sin(x * PI) + 40 * Math.sin(x / 3 * PI)) * 2 / 3
		r += (150 * Math.sin(x / 12 * PI) + 300 * Math.sin(x / 30 * PI)) * 2 / 3
		return r
	}
	function wgs2gcj(lng, lat) {
		const dl = tLat(lng - 105, lat - 35)
		const dg = tLng(lng - 105, lat - 35)
		const rd = lat / 180 * PI
		let m = Math.sin(rd)
		m = 1 - EE * m * m
		const s = Math.sqrt(m)
		const dLat = (dl * 180) / ((AA * (1 - EE)) / (m * s) * PI)
		const dLng = (dg * 180) / (AA / s * Math.cos(rd) * PI)
		return [lng + dLng, lat + dLat]
	}

	export default pageAsComponent({
		data() {
			return {
				map: null,
				mapReady: false,
				h5Url: '',
				initialLoading: true,
				railLoading: false,
				railDoneCount: 0,
				railTotalCount: 33,
				waitedSec: 0,
				totalCount: 0,
				visibleCount: 0,
				refreshTime: '',
				pickedNo: '',
				pickedRail: null,
				// 全部列车（按车次索引）
				trains: {},
				// 视图参数
				proj: null,
				rect: null,
				// 内部
				polling: false,
				waitedTimer: null,
				canvasEl: null,
				ctx: null,
				railCanvas: null,
				railCtx: null,
				rails: null,
				redrawTimer: null,
				hotspots: [],
				tempXY: { x: 0, y: 0 }
			}
		},
		computed: {
			// 路网下载进度百分比
			railProgressPercent() {
				if (!this.railTotalCount) return 0
				const pct = Math.round((this.railDoneCount / this.railTotalCount) * 100)
				return Math.max(0, Math.min(100, pct))
			},
			// 当前选中列车的实时数据（始终从 trains 里取，位置随刷新更新）
			pickedTrain() {
				if (!this.pickedNo) return null
				const t = this.trains[this.pickedNo]
				if (!t) return null
				const m = /(\d{2}):(\d{2}):(\d{2})/.exec(String(t.time || ''))
				return Object.assign({}, t, { updateText: m ? `${m[1]}:${m[2]}:${m[3]}` : '' })
			}
		},
		onReady() {
			// #ifdef APP-PLUS
			// App 走内嵌 H5 页，不初始化本地地图
			this.h5Url = 'https://next.laide.net.cn/h5/#/pages/train-radar/train-radar'
			return
			// #endif
			// #ifndef APP-PLUS
			this.initMap()
			// #endif
		},
		onUnload() { this.cleanup() },
		onHide() { this.stopTimer() },
		onShow() { if (this.mapReady && !this.railLoading) this.startTimer() },
		methods: {
			// ===== 地图初始化 =====
			initMap() {
				// #ifndef H5
				// 非 H5 端没有 DOM，高德 JS API 不可用
				return
				// #endif
				const loadAmap = () => new Promise((resolve, reject) => {
					if (typeof window !== 'undefined' && window.AMap) { resolve(); return }
					try {
						window._AMapSecurityConfig = { securityJsCode: getKey('amap_sec') }
					} catch (e) {}
					const s = document.createElement('script')
					s.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(getKey('amap_js'))
					s.async = true
					s.onload = resolve
					s.onerror = () => reject(new Error($t('msg.amapLoadFailed')))
					document.head.appendChild(s)
				})

				loadAmap().then(() => {
					this.$nextTick(() => {
						const el = document.getElementById('radarContainer')
						if (!el) {
							this.initialLoading = false
							return
						}
						this.map = new window.AMap.Map('radarContainer', {
							zoom: 5,
							center: [116.39, 39.91],
							mapStyle: 'amap://styles/fresh',
							resizeEnable: true,
							dragEnable: true,
							scrollWheel: true,
							touchZoom: true,
							doubleClickZoom: true,
							zoomEnable: true
						})
						this.setupCanvas()

						// 地图移动/缩放结束后重绘；过程中先隐藏，避免错位画面
						const hide = () => { if (this.canvasEl) this.canvasEl.style.visibility = 'hidden' }
						const show = () => {
							if (this.canvasEl) this.canvasEl.style.visibility = 'visible'
							this.scheduleRedraw()
						}
						this.map.on('movestart', hide)
						this.map.on('zoomstart', hide)
						this.map.on('moveend', show)
						this.map.on('zoomend', show)
						// 点击地图选中最近列车
						this.map.on('click', (e) => this.onMapTap(e))

						if (this.map.on) {
							this.map.on('complete', () => {
								this.sizeCanvas()
								this.redraw()
							})
						}
						this.mapReady = true
						this.startRadarFlow()
					})
				}).catch(() => {
					this.initialLoading = false
				})
			},

			/** 内嵌 H5 页发来的消息（目前只做透传，便于以后联动） */
			onWebMessage(e) {
				this.$emit('message', e)
			},

			/**
			 * 启动主流程：先下载并解析路网（带进度条），完成后再发起列车定位请求并计时
			 */
			async startRadarFlow() {
				// 路网与列车定位并行：
				// 定位数据本身要 20–40 秒，没必要等路网画完才开始拉，
				// 谁先回来谁先上屏，整体等待时间减半。
				const railTask = this.loadRails().then(() => {
					if (!this.map) return
					this.drawRails()
				}).catch(() => {})
				this.startTimer()
				await railTask
			},

			/**
			 * 叠加层用原生 canvas。
			 * uni-app 的 <canvas> 会被包成 <uni-canvas>，内层 canvas 由组件管理，
			 * 直接 getContext 绘制会被丢弃，所以这里自己创建 canvas 挂到容器上。
			 */
			setupCanvas() {
				const el = document.getElementById('radarContainer')
				if (!el) return
				// 线路层（底层）
				const railCv = document.createElement('canvas')
				railCv.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:9'
				el.appendChild(railCv)
				this.railCanvas = railCv
				this.railCtx = railCv.getContext('2d')
				// 列车层（上层）
				const cv = document.createElement('canvas')
				cv.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none;z-index:10'
				el.appendChild(cv)
				this.canvasEl = cv
				this.ctx = cv.getContext('2d')
				this.sizeCanvas()
				if (typeof window !== 'undefined' && window.addEventListener) {
					this.onResize = () => { this.sizeCanvas(); this.redraw() }
					window.addEventListener('resize', this.onResize)
				}
			},

			// 让 canvas 与容器同尺寸并按 DPR 适配
			sizeCanvas() {
				const el = document.getElementById('radarContainer')
				const cv = this.canvasEl
				if (!el || !cv || !this.ctx) return
				const r = el.getBoundingClientRect()
				if (!r.width || !r.height) return
				const dpr = window.devicePixelRatio || 1
				this.rect = { width: r.width, height: r.height }
				const dw = Math.round(r.width * dpr)
				const dh = Math.round(r.height * dpr)
				;[this.canvasEl, this.railCanvas].forEach(c => {
					if (!c) return
					c.style.width = r.width + 'px'
					c.style.height = r.height + 'px'
					if (c.width !== dw || c.height !== dh) { c.width = dw; c.height = dh }
					c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0)
				})
			},

			/**
			 * 双路并发加载全国铁路线路（各省 GeoJSON，WGS-84 → GCJ-02）
			 */
			async loadRails() {
				const files = ['110000','120000','130000','140000','150000','210000','220000','230000',
					'310000','320000','330000','340000','350000','360000','370000',
					'410000','420000','430000','440000','450000','460000','500000',
					'510000','520000','530000','540000','610000','620000','630000',
					'640000','650000','810000','820000']
				this.railTotalCount = files.length
				this.railDoneCount = 0
				this.railLoading = true

				const base = 'https://next.laide.net.cn/api/getTrainTimeTable/railway/'
				const lines = []
				let cursor = 0
				// 33 个省文件，2 路并发要等一分多钟；提到 6 路能压到十几秒
				const CONCURRENCY = 6

				const worker = async () => {
					while (cursor < files.length) {
						if (!this.map) return
						const f = files[cursor++]
						let feats = null
						try {
							const r = await fetch(base + f + '.geojson')
							if (r.ok) {
								const gj = await r.json()
								feats = (gj && gj.features) || null
							}
						} catch (e) {}

						if (feats && this.map) {
							await this.parseRailFeatures(feats, lines)
						}
						this.railDoneCount++
						await new Promise(r => setTimeout(r, 0))
					}
				}

				try {
					await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()))
					this.rails = lines
				} finally {
					this.railLoading = false
				}
			},

			/** 解析一省铁路要素（内部分批让出主线程），把折线追加到 lines */
			async parseRailFeatures(feats, lines) {
				for (let fi = 0; fi < feats.length; fi++) {
					const ft = feats[fi]
					// 每 400 个要素让出一次主线程：单省可达数万要素，
					// 一次性同步转换会让 UI 明显卡顿
					if (fi && fi % 400 === 0) await new Promise(r => setTimeout(r, 0))
					if (!ft.geometry || !ft.geometry.coordinates) continue
					const p = ft.properties || {}
					// 只要国铁，跳过地铁/轻轨等
					if (p.fclass !== 'rail') continue
					for (const pts of ft.geometry.coordinates) {
						if (!pts || pts.length < 2) continue
						// 抽稀：全国路网原始顶点上百万，逐个做 WGS→GCJ 转换
						// 是首屏卡住的主因。雷达最多看省级尺度，隔点取样
						// 肉眼几乎无差别，解析量却能降一个数量级。
						const step = pts.length > 400 ? Math.ceil(pts.length / 400) : 1
						const flat = []
						for (let i = 0; i < pts.length; i += step) {
							const pt = pts[i]
							const lng = pt[0]
							const lat = pt[1]
							// 只处理中国范围内的点，境外点不做偏移
							if (lng > 73 && lng < 135 && lat > 3 && lat < 54) {
								const g = wgs2gcj(lng, lat)
								flat.push(g[0], g[1])
							} else {
								flat.push(lng, lat)
							}
						}
						// 抽稀后别把终点丢了，否则线路末端会缺一截
						const lastPt = pts[pts.length - 1]
						if (step > 1 && lastPt) {
							const g = wgs2gcj(lastPt[0], lastPt[1])
							flat.push(g[0], g[1])
						}
						if (flat.length < 4) continue
						lines.push({ name: normalizeRailName(p.name), rawName: p.name || '', flat })
					}
				}
			},

			/** 绘制线路层：视野外线段快速裁剪跳过 */
			drawRails() {
				const g = this.railCtx
				if (!g || !this.rect || !this.rails || !this.rails.length) return
				this.refreshProjection()
				if (!this.proj) return
				const W = this.rect.width, H = this.rect.height
				g.clearRect(0, 0, W + 1, H + 1)
				g.beginPath()
				for (const line of this.rails) {
					const flat = line.flat
					let pen = false
					for (let i = 0; i < flat.length; i += 2) {
						const xy = this.projectTo(flat[i], flat[i + 1])
						if (!xy) continue
						const x = xy.x, y = xy.y
						if (x < -PAD || x > W + PAD || y < -PAD || y > H + PAD) { pen = false; continue }
						if (pen) g.lineTo(x, y)
						else { g.moveTo(x, y); pen = true }
					}
				}
				g.strokeStyle = 'rgba(60,120,200,0.55)'
				g.lineWidth = 1
				g.stroke()
			},

			// ===== 数据 =====
			async loadLocate() {
				// 首次加载时启动秒表
				if (this.initialLoading) this.startWaited()
				try {
					const res = await getAllLocate()
					if (!res || !res.trains) {
						return
					}
					// 先断开旧引用再赋值，避免新旧两份 3.7MB 数据同时驻留
					const total = res.total || Object.keys(res.trains).length
					this.trains = res.trains
					this.totalCount = total
					this.refreshTime = res.time || ''
					this.redraw()
				} catch (e) {
				} finally {
					this.initialLoading = false
					this.stopWaited()
				}
			},

			startWaited() {
				if (this.waitedTimer) return
				this.waitedSec = 0
				this.waitedTimer = setInterval(() => { this.waitedSec++ }, 1000)
			},
			stopWaited() {
				if (this.waitedTimer) { clearInterval(this.waitedTimer); this.waitedTimer = null }
			},

			/**
			 * 串行刷新：一个请求返回后立刻发下一个，不设固定间隔。
			 * 相比 setInterval，不会因为请求比间隔慢而堆积并发，
			 * 也不会在请求很快时白等。
			 */
			startTimer() {
				this.stopTimer()
				this.polling = true
				this.pollLoop()
			},
			async pollLoop() {
				// 请求返回即立刻发下一个，不设任何间隔
				while (this.polling) {
					await this.loadLocate()
				}
			},
			stopTimer() {
				this.polling = false
			},
			cleanup() {
				this.stopTimer()
				this.stopWaited()
				if (this.redrawTimer) { clearTimeout(this.redrawTimer); this.redrawTimer = null }
				if (this.onResize && typeof window !== 'undefined' && window.removeEventListener) {
					window.removeEventListener('resize', this.onResize)
				}
				if (this.map) {
					try { this.map.destroy() } catch (e) {}
					this.map = null
				}
			},

			// ===== 投影 =====
			/**
			 * 纯数学 Web Mercator 投影。
			 * 1.5 万个点若走 AMap.LngLat / Pixel 会创建等量对象，重绘必卡，
			 * 这里只做数值运算。
			 */
			refreshProjection() {
				if (!this.map || !this.rect) { this.proj = null; return }
				try {
					const c = this.map.getCenter()
					const z = this.map.getZoom()
					const scale = 256 * Math.pow(2, z)
					let sinLat = Math.sin(c.getLat() * Math.PI / 180)
					if (sinLat > 0.9999) sinLat = 0.9999
					if (sinLat < -0.9999) sinLat = -0.9999
					const cX = (c.getLng() + 180) / 360 * scale
					const cY = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale
					this.proj = {
						scale, cX, cY,
						ox: this.rect.width / 2,
						oy: this.rect.height / 2
					}
				} catch (e) {
					this.proj = null
				}
			},

			// 经纬度 → 画布坐标（结果写入复用对象，避免创建大量临时对象）
			projectTo(lng, lat) {
				const p = this.proj
				if (!p) return null
				let sinLat = Math.sin(lat * Math.PI / 180)
				if (sinLat > 0.9999) sinLat = 0.9999
				if (sinLat < -0.9999) sinLat = -0.9999
				const x = p.ox + ((lng + 180) / 360 * p.scale - p.cX)
				const y = p.oy + ((0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * p.scale - p.cY)
				if (!isFinite(x) || !isFinite(y)) return null
				this.tempXY.x = x
				this.tempXY.y = y
				return this.tempXY
			},

			/**
			 * 列车位置统一转成 GCJ-02。
			 *
			 * 接口的坐标系按状态不同：
			 *   running / stopping  → WGS-84（线路插值点）
			 *   not_departed / arrived → GCJ-02（直接在车站的坐标）
			 * 统一在这里转换，绘制与命中判定都走这个函数。
			 */
			posToGcj(t) {
				const p = t.position
				const lng = Number(p.lng)
				const lat = Number(p.lat)
				// 已在站（未发车 / 停站 / 已到达）的坐标直接取车站坐标，已是 GCJ-02
				if (t.status === 'not_departed' || t.status === 'stopping' || t.status === 'arrived') {
					return [lng, lat]
				}
				// 行车中的线路插值点是 WGS-84
				if (lng > 73 && lng < 135 && lat > 3 && lat < 54) return wgs2gcj(lng, lat)
				return [lng, lat]
			},

			scheduleRedraw() {
				if (this.redrawTimer) return
				this.redrawTimer = setTimeout(() => {
					this.redrawTimer = null
					this.redraw()
				}, 16)
			},

			/**
			 * 绘制全部列车点：视野外（含 PAD 外扩）直接跳过，不参与绘制。
			 * 三种状态分色，先分组再批量 arc，减少状态切换。
			 */
			redraw() {
				const g = this.ctx
				if (!g || !this.map || !this.rect) return
				this.refreshProjection()
				if (!this.proj) return
				g.clearRect(0, 0, this.rect.width + 1, this.rect.height + 1)

				const W = this.rect.width
				const H = this.rect.height
				const list = this.trains || {}
				let visible = 0
				const running = []
				const stopping = []
				const other = []
				const spots = []

				for (const k in list) {
					const t = list[k]
					const pos = t && t.position
					if (!pos) continue
					const ll = this.posToGcj(t)
					const xy = this.projectTo(ll[0], ll[1])
					if (!xy) continue
					const x = xy.x
					const y = xy.y
					if (x < -PAD || x > W + PAD || y < -PAD || y > H + PAD) continue
					visible++
					spots.push({ x, y, n: t.train })
					const st = t.status
					if (st === 'running') running.push({ x, y })
					else if (st === 'stopping') stopping.push({ x, y })
					else other.push({ x, y })
				}
				this.visibleCount = visible
				this.drawRails()
				// 供点击命中使用（只保留视野内的，数量可控）
				this.hotspots = spots

				const paint = (arr, color, radius) => {
					if (!arr.length) return
					g.beginPath()
					for (let i = 0; i < arr.length; i++) {
						const p = arr[i]
						g.moveTo(p.x + radius, p.y)
						g.arc(p.x, p.y, radius, 0, Math.PI * 2)
					}
					g.fillStyle = color
					g.fill()
				}

				// 未发车 / 已到达：小灰点
				paint(other, 'rgba(142,142,147,0.7)', 2)
				// 停站中：橙色
				paint(stopping, 'rgba(255,149,0,0.9)', 2.6)
				// 运行中：主题蓝
				paint(running, '#007AFF', 3)

				// 选中列车高亮
				const sel = this.trains[this.pickedNo]
				if (sel && sel.position) {
					const sll = this.posToGcj(sel)
					const xy = this.projectTo(sll[0], sll[1])
					if (xy && xy.x > -PAD && xy.x < W + PAD && xy.y > -PAD && xy.y < H + PAD) {
						g.beginPath()
						g.arc(xy.x, xy.y, 9, 0, Math.PI * 2)
						g.fillStyle = 'rgba(0,122,255,0.16)'
						g.fill()
						g.beginPath()
						g.arc(xy.x, xy.y, 4.5, 0, Math.PI * 2)
						g.fillStyle = '#007AFF'
						g.fill()
						g.lineWidth = 2
						g.strokeStyle = '#fff'
						g.stroke()
					}
				}
			},

			// ===== 交互 =====
			/**
			 * 点击线路：先找命中的线路（点到线段距离 < 8px），
			 * 优先于列车（列车点更小、更精确）。
			 * @returns {Object|null} 命中的线路
			 */
			hitRail(tx, ty) {
				if (!this.rails || !this.proj) return null
				const W = this.rect.width, H = this.rect.height
				let best = null
				let bestD = 8 * 8
				for (const line of this.rails) {
					const flat = line.flat
					let px = 0, py = 0, has = false
					for (let i = 0; i < flat.length; i += 2) {
						const xy = this.projectTo(flat[i], flat[i + 1])
						if (!xy) continue
						const x = xy.x, y = xy.y
						if (!has) { px = x; py = y; has = true; continue }
						// 线段快速剔除
						if (Math.max(px, x) < -8 || Math.min(px, x) > W + 8) { px = x; py = y; continue }
						if (Math.max(py, y) < -8 || Math.min(py, y) > H + 8) { px = x; py = y; continue }
						// 点到线段距离的平方
						const dx = x - px, dy = y - py
						const len2 = dx * dx + dy * dy
						let t2 = len2 > 0 ? ((tx - px) * dx + (ty - py) * dy) / len2 : 0
						t2 = t2 < 0 ? 0 : (t2 > 1 ? 1 : t2)
						const qx = px + t2 * dx, qy = py + t2 * dy
						const d = (tx - qx) * (tx - qx) + (ty - qy) * (ty - qy)
						if (d < bestD) { bestD = d; best = line }
						px = x; py = y
					}
				}
				return best
			},

			/**
			 * 从点中的那条线段出发，沿端点连通性做 BFS，累加联通部分的长度。
			 *
			 * 规则：只走「名字相同」的线段。未命名段的名字为空串，
			 * 因此点中未命名段时，就求空名这一类里与它连通的总长，与命名线路互不干扰。
			 *
			 * 不按名字全图累加的原因：复线（上下行）同名，全图会把两条轨都算进去。
			 * 实测京广高速铁路两条完整轨各 2098km，全图累加 4196km。
			 */
			railLengthKm(startLine) {
				if (!startLine || !this.rails) return 0
				const name = startLine.name
				// 同名线段（未命名段 name 为 ''，归为一类）
				const pool = this.rails.filter(l => l.name === name)
				if (!pool.length) return 0

				// 端点量化到 1e5（约 1m）建索引，3×3 邻域消除格边界效应
				const Q = 1e5
				const endMap = new Map()
				for (const line of pool) {
					for (const e of this._railEnds(line.flat)) {
						const k = Math.round(e[0] * Q) + ',' + Math.round(e[1] * Q)
						if (!endMap.has(k)) endMap.set(k, [])
						endMap.get(k).push(line)
					}
				}

				const visited = new Set()
				const queue = [startLine]
				let total = 0

				while (queue.length) {
					const line = queue.shift()
					if (visited.has(line)) continue
					visited.add(line)
					total += this._railSegLen(line.flat)

					for (const e of this._railEnds(line.flat)) {
						const cx = Math.round(e[0] * Q)
						const cy = Math.round(e[1] * Q)
						for (let dx = -1; dx <= 1; dx++) {
							for (let dy = -1; dy <= 1; dy++) {
								const arr = endMap.get((cx + dx) + ',' + (cy + dy))
								if (!arr) continue
								for (const ln of arr) {
									if (visited.has(ln)) continue
									// 精确校验：1e5 取整最远可容 ~2.2m，复线间距 4.83m 必须排除
									let ok = false
									for (const ej of this._railEnds(ln.flat)) {
										if (haversine(e[0], e[1], ej[0], ej[1]) <= RAIL_REACH_M) { ok = true; break }
									}
									if (ok) queue.push(ln)
								}
							}
						}
					}
				}
				return total / 1000
			},

			/** 线段两个端点 */
			_railEnds(flat) {
				const n = flat.length
				return [
					[flat[0], flat[1]],
					[flat[n - 2], flat[n - 1]]
				]
			},

			/** 线段长度（米） */
			_railSegLen(flat) {
				let m = 0
				for (let i = 0; i + 3 < flat.length; i += 2) {
					m += haversine(flat[i], flat[i + 1], flat[i + 2], flat[i + 3])
				}
				return m
			},

			// 点地图选中最近的列车（30px 内）
			onMapTap(e) {
				if (!e) return
				const ll = e.lnglat
				if (!ll) return
				const lng = ll.getLng ? ll.getLng() : ll.lng
				const lat = ll.getLat ? ll.getLat() : ll.lat
				this.refreshProjection()
				const target = this.projectTo(lng, lat)
				if (!target) return
				const tx = target.x
				const ty = target.y

				// 先判断是否点在线路上（线路比列车点细，优先判定）
				const rail = this.hitRail(tx, ty)
				if (rail) {
					this.pickedRail = {
						name: rail.name || '未命名铁路',
						km: this.railLengthKm(rail)
					}
					this.pickedNo = ''
					this.redraw()
					return
				}
				this.pickedRail = null

				let best = null
				let bestD = 30 * 30
				const spots = this.hotspots || []
				for (let i = 0; i < spots.length; i++) {
					const s = spots[i]
					const d = (s.x - tx) * (s.x - tx) + (s.y - ty) * (s.y - ty)
					if (d < bestD) { bestD = d; best = s }
				}
				if (best) {
					this.pickedNo = best.n
					this.redraw()
				}
			},
			closeRail() {
				this.pickedRail = null
				this.redraw()
			},
			closePicked() {
				this.pickedNo = ''
				this.redraw()
			},

			// ===== 格式化 =====
			hhmm(s) {
				const m = /(\d{2}):(\d{2})/.exec(String(s || ''))
				return m ? `${m[1]}:${m[2]}` : '—'
			},
			hhmmss(s) {
				const m = /(\d{2}):(\d{2}):(\d{2})/.exec(String(s || ''))
				return m ? `${m[1]}:${m[2]}:${m[3]}` : ''
			},
			statusLabel(s) {
				if (s === 'running') return $t('msg.running')
				if (s === 'stopping') return $t('msg.stopping')
				if (s === 'arrived') return $t('msg.arrived')
				if (s === 'not_departed') return $t('msg.notDeparted')
				return s || $t('msg.unknown')
			},
			routeText(t) {
				if (!t) return ''
				if (t.from_station && t.to_station) return `${t.from_station} → ${t.to_station}`
				if (t.station) return $t('train.locatedAt', { station: t.station })
				return ''
			}
		}
	})
</script>

<style lang="scss">
	/* App 端 web-view 兜底占位 */
	.page-fallback { display:flex; align-items:center; justify-content:center; height:100%; background:var(--bg); }
	.fb-text { font-size:13px; color:var(--secondary); }
	/* 嵌入组件里父容器已是固定高度，这里用 100% 而不是 100vh，
	   否则会撑出容器、盖住底部切换栏 */
	.page {
		position: relative;
		width: 100%;
		height: 100%;
		background: #f2f2f7;
	}

	/* 加载遮罩：首次定位计算中 */
	/* 绝对定位：只覆盖本功能区域，不遮挡全局返回键与切换栏 */
	.loading-overlay {
		position: absolute;
		left: 0; top: 0; right: 0; bottom: 0;
		background: rgba(255, 255, 255, 0.92);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 90;
	}
	.loading-box {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		width: 240px;
	}
	.progress-track {
		width: 100%;
		height: 6px;
		border-radius: 999px;
		background: rgba(0, 122, 255, 0.14);
		overflow: hidden;
	}
	.progress-fill {
		height: 100%;
		border-radius: 999px;
		background: var(--theme, #007AFF);
		transition: width 0.2s ease;
	}
	.spinner {
		width: 34px;
		height: 34px;
		border: 3px solid var(--theme-border);
		border-top-color: var(--theme);
		border-radius: 50%;
		animation: radar-spin 0.8s linear infinite;
	}
	@keyframes radar-spin { to { transform: rotate(360deg); } }
	.loading-text { font-size: 15px; font-weight: 600; color: var(--theme-text); }
	.loading-sec { font-size: 13px; color: var(--secondary); font-variant-numeric: tabular-nums; }

	/* 地图 */
	.map-wrap {
		position: absolute;
		left: 0; top: 0; right: 0; bottom: 0;
	}
	.map-container {
		width: 100%;
		height: 100%;
		position: relative;
	}


	/* 选中列车详情卡 */
	.info-card {
		position: fixed;
		left: 12px; right: 12px; bottom: 16px;
		background: var(--card);
		border-radius: 14px;
		padding: 14px 16px;
		box-shadow: 0 4px 20px rgba(0, 0, 0, 0.16);
		z-index: 520;
	}
	.info-head { display: flex; align-items: baseline; gap: 10px; margin-bottom: 6px; }
	.info-train { font-size: 19px; font-weight: 700; color: var(--label); }
	.info-status {
		font-size: 11px; font-weight: 600;
		padding: 2px 8px; border-radius: 10px;
		background: var(--fill); color: var(--secondary);
	}
	.info-status.st-running { background: rgba(0, 122, 255, 0.12); color: #007AFF; }
	.info-status.st-stopping { background: rgba(255, 149, 0, 0.14); color: #FF9500; }
	.info-route { margin-bottom: 6px; }
	.info-route-text { font-size: 13px; color: var(--secondary); }
	.info-meta { display: flex; flex-wrap: wrap; gap: 12px; }
	.info-meta-item { font-size: 12px; color: var(--secondary); font-variant-numeric: tabular-nums; }
	.rail-icon { font-size: 15px; color: #3C78C8; }
	.rail-name { font-size: 17px; }
	.info-close {
		position: absolute;
		right: 12px; top: 12px;
		width: 26px; height: 26px;
		display: flex; align-items: center; justify-content: center;
		border-radius: 50%;
		background: var(--fill);
		i { font-size: 12px; color: var(--secondary); }
	}
</style>