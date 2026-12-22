<template>
	<view class="page" :style="themeStyle">

		<!-- 行程信息 -->
		<view class="card">
			<view class="head">
				<text class="train">{{ item.train || '—' }}</text>
				<text class="date">{{ item.date }}</text>
			</view>
			<view class="route">
				<text class="station">{{ item.start || '—' }}</text>
				<i class="fas fa-arrow-right-long route-arrow"></i>
				<text class="station">{{ item.end || '—' }}</text>
			</view>
			<view class="meta">
				<text class="meta-item" v-if="item.departTime">{{ item.departTime }} 开</text>
				<text class="meta-item" v-if="item.model">{{ item.model }}</text>
			</view>
		</view>

		<!-- 详细信息 -->
		<view class="card">
			<text class="section-title">{{ $t('travelDetail.info') }}</text>
			<view class="kv" v-for="(k, i) in infoRows" :key="i">
				<text class="kv-label">{{ k.label }}</text>
				<text class="kv-value">{{ k.value }}</text>
			</view>
			<!-- 乘车人：票码导入的行程可自动填充姓名 -->
			<view class="kv kv-name">
				<text class="kv-label">{{ $t('travel.passenger') }}</text>
				<view class="kv-name-right">
					<text class="kv-value">{{ item.name || '—' }}</text>
					<view class="fill-name-btn" v-if="hasRawCode" @tap="fillNameFromTicket">
						<i class="fas" :class="fillingName ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'"></i>
						<text>{{ $t('travel.fillName') }}</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 打票元数据：扫码导入的行程才有原始票码 -->
		<view class="card" v-if="hasRawCode">
			<text class="section-title">{{ $t('travelDetail.ticketMeta') }}</text>
			<text class="meta-desc">{{ $t('travelDetail.ticketMetaDesc') }}</text>
			<view class="act-btn" :class="{ disabled: rebuilding }" @tap="rebuildMeta">
				<i class="fas" :class="rebuilding ? 'fa-spinner fa-spin' : 'fa-rotate'"></i>
				<text class="act-text">{{ $t('travelTicket.rebuildMeta') }}</text>
			</view>
		</view>

		<!-- 笔记 -->
		<view class="card" v-if="item.note">
			<text class="section-title">{{ $t('travel.note') }}</text>
			<text class="note-text">{{ item.note }}</text>
		</view>

		<!-- GPS 轨迹地图 -->
		<view class="card" v-if="hasTrack">
			<text class="section-title">GPS 轨迹（{{ trackCount }} 个点）</text>
			<view class="map-wrap">
				<view id="detailMap" class="map-container"></view>
				<view class="map-loading" v-if="!mapReady">
					<text>{{ $t('travelDetail.mapLoading') }}</text>
				</view>
			</view>
			<text class="map-hint" v-if="!mapReady">{{ $t('travelDetail.mapHint') }}</text>
		</view>
		<view class="card" v-else>
			<text class="section-title">{{ $t('travelDetail.track') }}</text>
			<text class="empty-track">{{ $t('travelDetail.trackEmpty') }}</text>
		</view>

		<app-toast ref="toast" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { getTravel, getTicketMeta, setTicketMeta, pickTicketMeta, updateTravel } from '@/common/travel.js'
	import { parseTicketCode } from '@/common/ticket-code.js'
	import { getName } from '@/common/station.js'
	import { wgs84ToGcj02, ticketDecode } from '@/service/api.js'
	import { getKey } from '@/common/keys.js'

	export default {
		data() {
			return {
				travelId: '',
				item: null,
				mapReady: false,
				map: null,
				rebuilding: false,  // 正在重建票面元数据
				fillingName: false  // 正在解析票码取姓名
			}
		},
		computed: {
			/** 元数据里是否留有原始票码（扫码导入的行程才有） */
			hasRawCode() {
				if (!this.item) return false
				const m = getTicketMeta(this.item.id) || {}
				return /^\d{144}$/.test(String(m.raw || ''))
			},
			/** 轨迹点数量 */
			trackCount() {
				const g = (this.item && this.item.gps) || {}
				return Object.keys(g).length
			},
			hasTrack() {
				return this.trackCount > 0
			},
			/** 详细信息行 */
			infoRows() {
				const it = this.item || {}
				const rows = []
				const push = (label, value) => {
					if (value) rows.push({ label, value: String(value) })
				}
				push('车次', it.train)
				push($t('travel.rideDate'), it.date)
				push('出发站', it.start)
				push('到达站', it.end)
				push('发车时间', it.departTime)
				push($t('travel.model'), it.model)
				push('座席', it.seatType)
				push($t('travel.carriage'), it.carNum)
				push($t('travel.seat'), it.seatNum)
				// RailLog 行程额外字段
				push($t('travel.mileage'), it.mileageKm ? it.mileageKm + ' km' : '')
				push($t('travel.price'), it.price ? '¥' + it.price : '')
				push($t('travel.operator'), it.companyName)
				return rows
			}
		},
		onLoad(options) {
			const id = options && options.travelId ? decodeURIComponent(options.travelId) : ''
			if (!id) return
			this.travelId = id
			this.item = getTravel(id)
			if (this.hasTrack) {
				// 等 DOM 就绪再初始化地图
				this.$nextTick(() => setTimeout(() => this.initMap(), 300))
			}
		},
		methods: {
			/**
			 * 用票码解析乘客姓名（psg_name），解析完直接回填
			 */
			async fillNameFromTicket() {
				if (this.fillingName) return
				const m = getTicketMeta(this.travelId) || {}
				const raw = String(m.raw || '')
				if (!/^\d{144}$/.test(raw)) {
					this.toast($t('travel.fillNameNoCode'))
					return
				}
				this.fillingName = true
				try {
					const r = await ticketDecode(raw)
					const psg = (r && r.data && typeof r.data === 'object') ? r.data : {}
					const name = String(psg.psg_name || psg.psgName || (r && (r.psg_name || r.psgName || r.name)) || '').trim()
					if (!name) {
						this.toast($t('travel.fillNameFailed'))
						return
					}
					updateTravel(this.travelId, { name })
					this.item = Object.assign({}, this.item, { name })
					this.toast($t('travel.fillNameOk'))
				} catch (e) {
					this.toast($t('travel.fillNameFailed'))
				} finally {
					this.fillingName = false
				}
			},
			toast(text) {
				const t = this.$refs && this.$refs.toast
				if (t) return t.show(text)
				uni.showToast({ title: String(text || ''), icon: 'none' })
			},

			/**
			 * 重建票面元数据
			 *
			 * 用元数据里保存的原始票码重跑一遍解析，覆盖旧数据。
			 * 解析规则修正后，旧版本导入的行程点一下即可更新，不必重新扫码。
			 */
			async rebuildMeta() {
				if (!this.item || this.rebuilding) return
				const old = getTicketMeta(this.item.id) || {}
				const raw = String(old.raw || '')
				if (!/^\d{144}$/.test(raw)) {
					this.toast($t('travelTicket.noRawCode'))
					return
				}
				this.rebuilding = true
				try {
					const year = new Date().getFullYear()
					const r = parseTicketCode(raw, { year })
					if (!r || r === -1) {
						this.toast($t('travelTicket.rebuildFailed'))
						return
					}
					setTicketMeta(this.item.id, pickTicketMeta(r))
					// 站名从电报码翻译，取不到就保留原值
					let startName = ''
					let endName = ''
					try {
						const [o, d] = await Promise.all([getName(r.originCode), getName(r.destCode)])
						startName = o || ''
						endName = d || ''
					} catch (e) {}
					const pad2 = (n) => String(n).padStart(2, '0')
					const patch = {
						train: r.trainCode || this.item.train,
						start: startName || this.item.start,
						end: endName || this.item.end,
						date: `${r.year}-${pad2(r.travelMonth)}-${pad2(r.travelDay)}`,
						carNum: String(Number(r.carriage) || '') || this.item.carNum,
						// 无座票解析出的座位号为空，此时要清空而不是保留旧值；
						// 只有解析结果压根没有该字段时才沿用原值
						seatNum: r.seatNumber == null ? this.item.seatNum : r.seatNumber,
						seatType: r.seatName || this.item.seatType,
						price: r.fareYuan || this.item.price
					}
					try { updateTravel(this.item.id, patch) } catch (e) {}
					for (const k of Object.keys(patch)) this.$set(this.item, k, patch[k])
					this.toast($t('travelTicket.rebuildDone'))
				} catch (e) {
					this.toast($t('travelTicket.rebuildFailed'))
				} finally {
					this.rebuilding = false
				}
			},

			/** 初始化高德地图并绘制轨迹 */
			async initMap() {
				try {
					const AMap = await this.loadAMap()
					if (!AMap) return

					const gps = (this.item && this.item.gps) || {}
					const keys = Object.keys(gps).sort((a, b) => Number(a) - Number(b))
					if (!keys.length) return

					// .travel 里存的是 WGS-84，地图需要 GCJ-02
					const wgs = keys.map((k) => {
						const p = gps[k] || []
						return { lng: Number(p[0]), lat: Number(p[1]) }
					})
					let path = wgs
					try {
						const conv = await wgs84ToGcj02(wgs)
						if (Array.isArray(conv) && conv.length) path = conv
					} catch (e) {}

					const first = path[0]
					const map = new AMap.Map('detailMap', {
						zoom: 12,
						center: [first.lng, first.lat]
					})
					this.map = map

					const polyline = new AMap.Polyline({
						path: path.map((p) => [p.lng, p.lat]),
						strokeColor: '#1E6FD9',
						strokeWeight: 5,
						lineJoin: 'round',
						showDir: true
					})
					map.add(polyline)

					// 起点/终点标记
					if (path.length) {
						new AMap.Marker({ map, position: [path[0].lng, path[0].lat], title: $t('travel.origin') })
						const last = path[path.length - 1]
						new AMap.Marker({ map, position: [last.lng, last.lat], title: $t('travel.terminus') })
					}

					map.setFitView([polyline])
					this.mapReady = true
				} catch (e) {
					console.log('[行程详情] 地图初始化失败:', e && e.message)
				}
			},

			/** 动态加载高德 JS API（与测速页同一套 key） */
			loadAMap() {
				// #ifdef H5
				return new Promise((resolve) => {
					if (typeof window !== 'undefined' && window.AMap) {
						resolve(window.AMap)
						return
					}
					const key = getKey('amap_js')
					const sec = getKey('amap_sec')
					if (!key) {
						resolve(null)
						return
					}
					try {
						window._AMapSecurityConfig = { securityJsCode: sec }
					} catch (e) {}
					const s = document.createElement('script')
					s.src = 'https://webapi.amap.com/maps?v=2.0&key=' + encodeURIComponent(key)
					s.async = true
					s.onload = () => resolve(window.AMap)
					s.onerror = () => resolve(null)
					document.head.appendChild(s)
				})
				// #endif
				// #ifndef H5
				return Promise.resolve(null)
				// #endif
			}
		}
	}
</script>

<style lang="scss">
	.page {
		font-family: var(--font);
		min-height: 100vh;
		background: var(--bg);
		padding: 16px;
		box-sizing: border-box;
	}
	.meta-desc {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		line-height: 1.6;
		margin-bottom: 12px;
	}
	.act-btn {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		height: 40px;
		border-radius: 10px;
		background: var(--theme-soft);
		i { font-size: 14px; color: var(--theme-text); }
		&.disabled { opacity: .5; }
	}
	.act-text { font-size: 14px; color: var(--theme-text); font-weight: 500; }
	.card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 14px;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 12px;
	}
	.train { font-size: 24px; font-weight: 700; color: var(--label); }
	.date { font-size: 13px; color: var(--secondary); }
	.route {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 10px;
	}
	.station { font-size: 20px; font-weight: 600; color: var(--label); }
	.route-arrow { font-size: 14px; color: var(--theme); }
	.meta { display: flex; gap: 14px; flex-wrap: wrap; }
	.meta-item { font-size: 13px; color: var(--secondary); }

	.section-title {
		display: block;
		font-size: 13px;
		color: var(--secondary);
		margin-bottom: 10px;
	}
	.kv {
		display: flex;
		justify-content: space-between;
		gap: 12px;
		padding: 7px 0;
		border-bottom: 1px solid var(--separator);
	}
	.kv:last-child { border-bottom: none; }
	/* 乘车人行：值 + 自动填充按钮 */
	.kv-name { align-items: center; }
	.kv-name-right { display: flex; align-items: center; gap: 8px; }
	.fill-name-btn {
		display: flex;
		align-items: center;
		gap: 4px;
		flex-shrink: 0;
		font-size: 11px;
		font-weight: 600;
		color: var(--theme);
		background: var(--theme-soft, rgba(59,125,216,0.12));
		padding: 3px 8px;
		border-radius: 999px;
		i { font-size: 10px; }
	}
		.kv-label { font-size: 13px; color: var(--secondary); flex-shrink: 0; }
	.kv-value {
		font-size: 13px;
		color: var(--label);
		text-align: right;
		word-break: break-all;
	}

	.note-text {
		display: block;
		font-size: 14px;
		line-height: 1.7;
		color: #4B5563;
		white-space: pre-wrap;
	}

	.map-wrap {
		position: relative;
		width: 100%;
		height: 320px;
		border-radius: 10px;
		overflow: hidden;
		background: var(--fill);
	}
	.map-container { width: 100%; height: 100%; }
	.map-loading {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 13px;
		color: var(--secondary);
	}
	.map-hint {
		display: block;
		margin-top: 8px;
		font-size: 11px;
		color: var(--secondary);
	}
	.empty-track {
		display: block;
		font-size: 13px;
		line-height: 1.6;
		color: var(--secondary);
	}
</style>
