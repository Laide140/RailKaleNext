<template>
	<view class="page" :style="themeStyle">
		<web-view v-if="mapUrl" :src="mapUrl" @message="onWebMessage"></web-view>
		<view class="map-loading" v-if="loading">
			<view class="spinner"></view>
			<text>正在加载行程线路…</text>
		</view>
		<view class="map-loading" v-else-if="loadError">
			<text>{{ loadError }}</text>
		</view>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import { loadAllTravels } from '@/common/travel.js'
	import { getMapLine, getStationRouteAll, getStationRouteMulti, getTrainTimeTable } from '@/service/api.js'

	export default {
		data() {
			return { mapUrl: '', loading: true, loadError: '', routes: [], _ready: false }
		},
		onLoad() { this.load() },
		methods: {
			async load() {
				this.loading = true
				this.loadError = ''
				try {
					const travels = loadAllTravels()
					const trains = []
					travels.forEach((t) => {
						const no = String(t.train || '').trim().toUpperCase()
						if (no && trains.indexOf(no) < 0) trains.push(no)
					})
					const cache = {}
					await Promise.all(trains.map(async (no) => {
						try { cache[no] = await getMapLine(no) } catch (e) { cache[no] = null }
					}))
					const routes = []
					const fallbackTravels = []
					travels.forEach((t) => {
						const no = String(t.train || '').trim().toUpperCase()
						const res = cache[no]
						const data = res && res.success ? res.data : (res && res.data)
						const paths = []
						if (data && data.train && typeof data.train === 'object') {
							Object.keys(data.train).forEach((k) => {
								const seg = data.train[k]
								if (seg && Array.isArray(seg.line) && seg.line.length > 1) paths.push(seg.line)
							})
						}
						if (!paths.length) { fallbackTravels.push(t); return }
						routes.push({ id: t.id, train: no, date: t.date || '', start: t.start || '', end: t.end || '', paths })
					})
					// mapLine 失败/无数据：用算路后端回退（时刻表途径站 → 多站算路；再退化为两点候选）
					await Promise.all(fallbackTravels.map(async (t) => {
						let paths = []
						try { paths = await this.fallbackPaths(t) } catch (e) {}
						if (!paths.length) return
						const no = String(t.train || '').trim().toUpperCase()
						routes.push({ id: t.id, train: no, date: t.date || '', start: t.start || '', end: t.end || '', paths })
					}))
					this.routes = routes
					await this.openMap(routes)
				} catch (e) {
					this.loadError = $t('travel.mapLoadFailed')
				} finally {
					this.loading = false
				}
			},
			/** mapLine 缺失时的算路回退：多途径站算路，失败再用 all=1 候选 */
			async fallbackPaths(t) {
				const no = String(t.train || '').trim().toUpperCase()
				if (!no) return []
				// ① 取该车次时刻表，拿全部途径站，再走多站算路
				try {
					const tt = await getTrainTimeTable(no, t.date || '')
					const data = tt && (tt.data || tt)
					const stops = (data && Array.isArray(data.stops)) ? data.stops : []
					const names = stops.map(x => String(x.station_name || '').trim()).filter(Boolean)
					if (names.length >= 2) {
						const r = await getStationRouteMulti(names)
						if (r && r.ok && Array.isArray(r.legs)) {
							const paths = []
							r.legs.forEach((leg) => {
								const sch = leg && Array.isArray(leg.schemes) ? leg.schemes[0] : null
								const c = sch && sch.geometry && sch.geometry.coordinates
								if (Array.isArray(c) && c.length > 1) paths.push(c)
							})
							if (paths.length) return paths
						}
					}
				} catch (e) {}
				// ② 两点候选模式
				try {
					const r = await getStationRouteAll(t.start, t.end)
					if (r && r.ok && Array.isArray(r.schemes)) {
						for (const sch of r.schemes) {
							const c = sch && sch.geometry && sch.geometry.coordinates
							if (Array.isArray(c) && c.length > 1) return [c]
						}
					}
				} catch (e) {}
				return []
			},
			async openMap(routes) {
				// #ifdef H5
				try { window.localStorage.setItem('trip_map_payload', JSON.stringify(routes)) } catch (e) {}
				this.mapUrl = new URL('static/trip-map.html', document.baseURI).href + '?v=1'
				// 中转给 iframe（避免大行程数据超出 localStorage 配额导致显示「暂无线路」）
				this.$nextTick(() => this.pushRoutesH5(routes))
				// #endif
				// #ifdef APP-PLUS
				this.mapUrl = '/static/trip-map.html?app=1'
				this.$nextTick(async () => {
					const wv = await this.waitWebView()
					for (let i = 0; i < 50 && !this._ready; i++) await new Promise(r => setTimeout(r, 100))
					if (wv && wv.evalJS) {
						try { wv.evalJS('window.tripMapBridge && window.tripMapBridge.setRoutes(' + JSON.stringify(routes) + ')') } catch (e) {}
					}
				})
				// #endif
			},
			/** H5：iframe 内 tripMapBridge 就绪后直接注入 routes（不依赖 localStorage） */
			pushRoutesH5(routes) {
				let tries = 0
				const tick = () => {
					tries++
					try {
						const f = document.querySelector('iframe')
						if (f && f.contentWindow && f.contentWindow.tripMapBridge) {
							f.contentWindow.tripMapBridge.setRoutes(routes)
							return
						}
					} catch (e) {}
					if (tries < 100) setTimeout(tick, 150)
				}
				tick()
			},
			waitWebView() {
				return new Promise((resolve) => {
					let tries = 0
					const check = () => {
						tries++
						try {
							const pages = getCurrentPages()
							const page = pages[pages.length - 1]
							const aw = page.$getAppWebview()
							const kids = aw && aw.children ? aw.children() : []
							for (let i = 0; i < kids.length; i++) {
								if (kids[i] && kids[i].evalJS) { resolve(kids[i]); return }
							}
						} catch (e) {}
						if (tries >= 80) resolve(null)
						else setTimeout(check, 200)
					}
					check()
				})
			},
			onWebMessage(e) {
				try {
					const d = e && e.detail ? e.detail.data : null
					const arr = Array.isArray(d) ? d : (d ? [d] : [])
					for (const it of arr) if (it && it.action === 'tripMapReady') this._ready = true
				} catch (err) {}
			}
		}
	}
</script>

<style lang="scss">
	.page { width: 100%; height: 100vh; overflow: hidden; position: relative; background: #14161a; }
	web-view { width: 100%; height: 100%; }
	.map-loading {
		position: fixed; left: 0; right: 0; top: 0; bottom: 0;
		display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
		color: var(--secondary); font-size: 14px; background: var(--bg);
	}
	.spinner { width: 24px; height: 24px; border: 2px solid var(--theme); border-top-color: transparent; border-radius: 50%; animation: spin .8s linear infinite; }
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
