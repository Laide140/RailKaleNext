<template>
	<!-- Vue2 要求单一根节点；web-view 放最前面，返回键在其后浮起 -->
	<view class="radar-page">
		<web-view v-if="radarUrl" :src="radarUrl" @message="onPageMessage"></web-view>

		<!-- 返回键：写在 web-view 之后才能浮在其上 -->
		<view class="nav-back" :style="{ top: (statusBarHeight + 8) + 'px' }" @tap="goBack">
			<i class="fas fa-chevron-left"></i>
			<text class="nav-back-text">{{ $t('feature.trainRadar') }}</text>
		</view>

	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'
	import { getKey } from '@/common/keys.js'
	import { getApiBase } from '@/service/api.js'

	/** 路网 GeoJSON 省份列表（与 radar.html 内一致） */
	/** 单个省 GeoJSON 下载超时（毫秒）：60s 对 5–9MB 文件太小，会只剩小省份成功 */
	const GEO_TIMEOUT = 240000
	/** 路网并发下载数：33 省拆成 33 个独立请求，10 路并发（App 原生请求支持） */
	const GEO_CONCURRENCY = 10

	const FILE_LIST = [
		'110000','120000','130000','140000','150000','210000','220000','230000',
		'310000','320000','330000','340000','350000','360000','370000',
		'410000','420000','430000','440000','450000','460000','500000',
		'510000','520000','530000','540000','610000','620000','630000',
		'640000','650000','810000','820000'
	]

	/**
	 * 列车雷达（App 端）
	 *
	 * web-view 加载的是本地 radar.html，属于 file:// 协议，
	 * 直接 fetch https 接口会被 CORS 拦截。
	 * 因此这里由原生层（uni.request 无跨域限制）负责：
	 *   ① 下载 33 个省的路网 GeoJSON
	 *   ② 下载全量列车定位
	 *   ③ 通过 webview.evalJS 调用 radarBridge 注入
	 */
	export default pageAsComponent({
		data() {
			return {
				radarUrl: '',
				statusBarHeight: 0,
				_pageReady: false,
			}
		},
		onLoad() {
			try {
				const si = uni.getSystemInfoSync()
				this.statusBarHeight = si.statusBarHeight || 0
			} catch (e) {}

			const key = getKey('amap_js')
			const sec = getKey('amap_sec')
			const qs = 'key=' + encodeURIComponent(key) + '&sec=' + encodeURIComponent(sec)

			// #ifdef APP-PLUS
			// App 端：HTML 不自己 fetch（file:// 会被 CORS 拦），由原生层下载后注入
			this.radarUrl = '/static/radar.html?app=1&' + qs
			this.$nextTick(() => {
				console.warn('[雷达] ' + 'onLoad 完成, url=' + this.radarUrl.slice(0, 60))
				this.startFeed()
			})
			// #endif
			// #ifndef APP-PLUS
			// H5 端：同源部署，HTML 自己 fetch（不带 app=1）
			this.radarUrl = new URL('static/radar.html', document.baseURI).href + '?' + qs
			// #endif
		},
		onUnload() {
			this._alive = false
			this.stopLocatePolling()
		},
		methods: {
			/** 返回上一页；无历史时回首页 */
			goBack() {
				const pages = getCurrentPages()
				if (pages && pages.length > 1) {
					uni.navigateBack({ delta: 1 })
				} else {
					uni.switchTab({ url: '/pages/home/home' })
				}
			},

			/** 拿到 webview 实例（轮询等待就绪） */
			waitWebView() {
				const self = this
				return new Promise(function (resolve) {
					let tries = 0
					function check() {
						tries++
						try {
							const p = getCurrentPages()
							const page = p[p.length - 1]
							const aw = page.$getAppWebview()
							const kids = aw && aw.children ? aw.children() : []
							console.warn('[雷达] ' + '等待 webview 第' + tries + '次, children=' + kids.length)
							// 依次尝试所有子 webview，取第一个可用的
							for (let i = 0; i < kids.length; i++) {
								const wv = kids[i]
								if (wv && wv.evalJS) { console.warn('[雷达] ' + 'webview 就绪 @' + i); resolve(wv); return }
							}
						} catch (e) {
							if (tries <= 3) console.warn('[雷达] ' + '获取 webview 异常: ' + (e && e.message))
						}
						if (tries > 60) { console.warn('[雷达] ' + 'webview 等待超时'); resolve(null) }
						else setTimeout(check, 300)
					}
					check()
				})
			},

			/** 页面发来消息（HTML 里 boot 完成后会发 ready） */
			onPageMessage(e) {
				try {
					const d = e && e.detail ? e.detail.data : null
					const arr = Array.isArray(d) ? d : (d ? [d] : [])
					for (const it of arr) {
						if (it && it.action === 'ready') this._pageReady = true
					}
				} catch (err) {}
			},

			/** 等页面发来 ready（最长 8 秒） */
			waitPageReady() {
				const self = this
				return new Promise(function (resolve) {
					let t = 0
					function tick() {
						if (self._pageReady) { resolve(true); return }
						t += 200
						if (t >= 8000) { resolve(false); return }
						setTimeout(tick, 200)
					}
					tick()
				})
			},

			/** 执行注入脚本 */
			inject(wv, code) {
				if (!wv || !wv.evalJS) { console.warn('[雷达] ' + 'inject: webview 不可用'); return false }
				try {
					wv.evalJS(code)
					return true
				} catch (e) {
					console.warn('[雷达] ' + 'evalJS 失败: ' + (e && e.message))
					return false
				}
			},

			/** 下载路网 + 定位，注入 webview */
			async startFeed() {
				this._alive = true
				const wv = await this.waitWebView()
				if (!wv) { return }
				const ready = await this.waitPageReady()
				if (!ready) { console.warn('[雷达] 页面未发来 ready，仍尝试注入') }

				const geoBase = getApiBase('getTrainTimeTable/railway/index.php') + '/getTrainTimeTable/railway/'

				// ① 路网：先读本地缓存（已下过的省不再重复下载），缺的再下载。
				//    每个省单独落盘：一次中断后下次只补缺失的省（断点续传）。
				let cursor = 0
				let done = 0
				let failed = 0
				const worker = async () => {
					while (cursor < FILE_LIST.length && this._alive) {
						const f = FILE_LIST[cursor++]
						let gj = await this.readGeoCache(f)
						if (!gj) {
							for (let attempt = 1; attempt <= 2 && this._alive; attempt++) {
								try {
									const text = await this.requestText(geoBase + f + '.geojson', GEO_TIMEOUT)
									const parsed = JSON.parse(text)
									if (!parsed || !parsed.features) throw new Error('无 features')
									gj = parsed
									await this.writeGeoCache(f, text)
									break
								} catch (e) {
									console.warn('[雷达] 路网下载失败 ' + f + ' 第' + attempt + '次: ' + (e && e.message))
								}
							}
						}
						done++
						if (gj && gj.features && this._alive) {
							this.inject(wv, 'radarBridge.addRailFeatures('
								+ JSON.stringify(gj.features) + ',' + done + ',' + FILE_LIST.length + ')')
						} else {
							failed++
							if (this._alive) this.inject(wv, 'radarBridge.addRailFeatures([],' + done + ',' + FILE_LIST.length + ')')
						}
					}
				}
				await Promise.all(Array.from({ length: GEO_CONCURRENCY }, () => worker()))
				if (!this._alive) return
				console.warn('[雷达] 路网处理完毕，成功 ' + (done - failed) + '/' + FILE_LIST.length + '，失败 ' + failed)
				this.inject(wv, 'radarBridge.finishRails()')

				// ② 列车定位（路网失败不影响定位）
				try {
					const res = await this.requestJSON(getApiBase('') + '/allLocate', 90000)
					if (res && res.trains && this._alive) {
						this.inject(wv, 'radarBridge.setTrains('
							+ JSON.stringify(res.trains) + ',' + (res.total || 0)
							+ ',' + JSON.stringify(res.time || '') + ')')
					}
				} catch (e) { console.warn('[雷达] 定位失败: ' + (e && e.message)) }
				// ③ 每 10 秒刷新一次定位（等上一次请求结束再计时，避免并发堆积）
				this.startLocatePolling(wv)
			},

			/** 定时刷新全国列车定位：按请求开始时间每 10 秒一次（串行，不叠加并发） */
			startLocatePolling(wv, firstDelay = 10000) {
				this.stopLocatePolling()
				const schedule = (delay) => {
					if (!this._alive) return
					this._radarTimer = setTimeout(async () => {
						if (!this._alive) return
						const startedAt = Date.now()
						try {
							const res = await this.requestJSON(getApiBase('') + '/allLocate', 90000)
							if (res && res.trains && this._alive) {
								this.inject(wv, 'radarBridge.setTrains('
									+ JSON.stringify(res.trains) + ',' + (res.total || 0)
									+ ',' + JSON.stringify(res.time || '') + ')')
							}
						} catch (e) { console.warn('[雷达] 定时定位失败: ' + (e && e.message)) }
						if (this._alive) schedule(Math.max(0, 10000 - (Date.now() - startedAt)))
					}, delay)
				}
				schedule(firstDelay)
			},
			stopLocatePolling() {
				if (this._radarTimer) { clearTimeout(this._radarTimer); this._radarTimer = null }
			},

			/** 路网 GeoJSON 本地缓存（App 端 _doc/radar_geo/{code}.geojson） */
			readGeoCache(code) {
				return new Promise((resolve) => {
					// #ifdef APP-PLUS
					try {
						plus.io.resolveLocalFileSystemURL('_doc/radar_geo/' + code + '.geojson', (entry) => {
							entry.file((file) => {
								const reader = new plus.io.FileReader()
								reader.onloadend = (e) => {
									try {
										const gj = JSON.parse(String((e.target && e.target.result) || ''))
										resolve(gj && gj.features ? gj : null)
									} catch (err) { resolve(null) }
								}
								reader.onerror = () => resolve(null)
								reader.readAsText(file, 'utf-8')
							}, () => resolve(null))
						}, () => resolve(null))
						return
					} catch (e) {}
					// #endif
					resolve(null)
				})
			},

			writeGeoCache(code, text) {
				return new Promise((resolve) => {
					// #ifdef APP-PLUS
					try {
						plus.io.resolveLocalFileSystemURL('_doc/', (root) => {
							root.getDirectory('radar_geo', { create: true }, (dir) => {
								dir.getFile(code + '.geojson', { create: true }, (fe) => {
									fe.createWriter((writer) => {
										writer.onwriteend = () => resolve()
										writer.onerror = () => resolve()
										try { writer.write(text) } catch (e) { resolve() }
									}, () => resolve())
								}, () => resolve())
							}, () => resolve())
						}, () => resolve())
						return
					} catch (e) {}
					// #endif
					resolve()
				})
			},

			/** 取文本（容忍字符串/对象） */
			requestText(url, timeout) {
				return new Promise((resolve, reject) => {
					uni.request({
						url,
						responseType: 'text',
						dataType: 'text',
						timeout: timeout || 60000,
						success: (r) => {
							if (r.statusCode < 200 || r.statusCode >= 300) { reject(new Error('HTTP ' + r.statusCode)); return }
							resolve(typeof r.data === 'string' ? r.data : JSON.stringify(r.data))
						},
						fail: reject
					})
				})
			},

			/** uni.request 封装：无跨域限制 */
			requestJSON(url, timeout) {
				return this.requestText(url, timeout).then((t) => JSON.parse(t))
			}
		}
	})
</script>

<style lang="scss">
	.radar-page { width: 100%; height: 100vh; overflow: hidden; position: relative; }
	web-view { width: 100%; height: 100%; }

	/* 返回键：浮在 web-view 之上 */
	.nav-back {
		position: fixed;
		left: 10px;
		z-index: 9999;
		display: flex;
		align-items: center;
		height: 36px;
		padding: 0 14px 0 10px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.94);
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.16);
		i { font-size: 15px; color: #333; }
	}
	.nav-back-text {
		margin-left: 6px;
		font-size: 13px;
		font-weight: 600;
		color: #333;
	}

</style>
