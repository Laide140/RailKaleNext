<template>
	<view class="page" :style="themeStyle">
		<!-- 年度报告入口进入：固定 2026 年 -->
		<view class="annual-fixed-head" v-if="fixedYear">
			<text class="annual-fixed-kicker">RAILKALE · 年度乘车报告</text>
			<text class="annual-fixed-year">{{ fixedYear }}</text>
			<text class="annual-fixed-sub">每一段出发，都算数</text>
		</view>
		<!-- 时间段选择 -->
		<view class="report-filter" v-if="!fixedYear">
			<view class="mode-tabs">
				<view class="mode-tab" :class="{ active: mode === 'year' }" @tap="setMode('year')">{{ $t('travel.reportYear') }}</view>
				<view class="mode-tab" :class="{ active: mode === 'month' }" @tap="setMode('month')">{{ $t('travel.reportMonth') }}</view>
				<view class="mode-tab" :class="{ active: mode === 'day' }" @tap="setMode('day')">{{ $t('travel.reportDay') }}</view>
			</view>
			<view class="range-row">
				<view class="range-box" @tap="pickStart">
					<text class="range-label">{{ $t('travel.reportStart') }}</text>
					<text class="range-val">{{ startVal }}</text>
				</view>
				<text class="range-sep">—</text>
				<view class="range-box" @tap="pickEnd">
					<text class="range-label">{{ $t('travel.reportEnd') }}</text>
					<text class="range-val">{{ endVal }}</text>
				</view>
			</view>
		</view>

		<view class="loading" v-if="loading"><text>{{ $t('travel.reportLoading') }}</text></view>

		<template v-else>
			<!-- 数量 -->
			<view class="stat-card">
				<text class="stat-prefix">{{ $t('travel.reportRidePrefix') }}</text>
				<text class="stat-num">{{ records.length }}</text>
				<text class="stat-suffix">{{ $t('travel.reportRideSuffix') }}</text>
			</view>

			<!-- 途经 TOP10 + 发到 TOP5 -->
			<view class="top-grid">
				<view class="top-card">
					<text class="top-title">{{ $t('travel.reportVia') }}</text>
					<view class="top-row" v-for="(it, i) in viaTop" :key="'v' + it.name">
						<text class="top-rank" :class="{ top3: i < 3 }">{{ i + 1 }}</text>
						<text class="top-name">{{ it.name }}</text>
						<text class="top-count">{{ it.count }} 次</text>
					</view>
					<text class="top-empty" v-if="!viaTop.length">—</text>
				</view>
				<view class="top-card">
					<text class="top-title">{{ $t('travel.reportSendArrive') }}</text>
					<view class="top-row" v-for="(it, i) in sendArriveTop" :key="'s' + it.name">
						<text class="top-rank" :class="{ top3: i < 3 }">{{ i + 1 }}</text>
						<text class="top-name">{{ it.name }}</text>
						<text class="top-count">{{ it.count }} 次</text>
					</view>
					<text class="top-empty" v-if="!sendArriveTop.length">—</text>
				</view>
			</view>

			<!-- 乘车记录 -->
			<text class="section-title">{{ $t('travel.reportRecords') }}（{{ records.length }}）</text>
			<view class="record-list" v-if="records.length">
				<view class="record-item" v-for="t in records" :key="t.id">
					<travel-card :item="t" :hide-actions="true" />
				</view>
			</view>
			<view class="empty" v-else>
				<text>{{ $t('travel.reportNoData') }}</text>
			</view>
		</template>
		<app-date-picker ref="startPick" />
		<app-date-picker ref="endPick" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import { loadAllTravels } from '@/common/travel.js'
	import { getMapLine } from '@/service/api.js'
	import TravelCard from '@/components/travel-card/travel-card.vue'

	function pad(n) { return String(n).padStart(2, '0') }
	function dateStr(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` }
	function todayStr() { return dateStr(new Date()) }
	function lastDayOfMonth(ym) {
		const [y, m] = ym.split('-').map(Number)
		return new Date(y, m, 0).getDate()
	}

	export default {
		components: { TravelCard },
		data() {
			const y = new Date().getFullYear()
			return {
				mode: 'year',
				startDate: `${y}-01-01`,
				endDate: `${y}-12-31`,
				travels: [],
				stationMap: {},
				loading: true,
				fixedYear: ''
			}
		},
		computed: {
			startVal() { return this.mode === 'year' ? this.startDate.slice(0, 4) : (this.mode === 'month' ? this.startDate.slice(0, 7) : this.startDate) },
			endVal() { return this.mode === 'year' ? this.endDate.slice(0, 4) : (this.mode === 'month' ? this.endDate.slice(0, 7) : this.endDate) },
			records() {
				const a = this.startDate, b = this.endDate
				return this.travels.filter((t) => {
					const d = String(t.date || '').slice(0, 10)
					return d && d >= a && d <= b
				}).sort((x, y) => String(y.date || '').localeCompare(String(x.date || '')))
			},
			viaTop() {
				const c = {}
				this.records.forEach((t) => {
					const no = String(t.train || '').trim().toUpperCase()
					const names = this.stationMap[no] || [t.start, t.end].filter(Boolean)
					names.forEach((n) => { if (n) c[n] = (c[n] || 0) + 1 })
				})
				return Object.keys(c).map((name) => ({ name, count: c[name] })).sort((a, b) => b.count - a.count).slice(0, 10)
			},
			sendArriveTop() {
				const c = {}
				this.records.forEach((t) => {
					;[t.start, t.end].forEach((n) => { if (n) c[n] = (c[n] || 0) + 1 })
				})
				return Object.keys(c).map((name) => ({ name, count: c[name] })).sort((a, b) => b.count - a.count).slice(0, 5)
			}
		},
		onLoad(options) {
			const y = options && options.year ? String(options.year) : ''
			if (/^\d{4}$/.test(y)) {
				this.fixedYear = y
				this.mode = 'year'
				this.startDate = y + '-01-01'
				this.endDate = y + '-12-31'
				try { uni.setNavigationBarTitle({ title: y + ' 年度乘车报告' }) } catch (e) {}
			}
			this.load()
		},
		methods: {
			async load() {
				this.loading = true
				try {
					const travels = loadAllTravels()
					this.travels = travels
					const trains = []
					travels.forEach((t) => {
						const no = String(t.train || '').trim().toUpperCase()
						if (no && trains.indexOf(no) < 0) trains.push(no)
					})
					const map = {}
					await Promise.all(trains.map(async (no) => {
						try {
							const r = await getMapLine(no)
							const data = r && r.success ? r.data : (r && r.data)
							const names = []
							if (data && Array.isArray(data.stations)) {
								data.stations.forEach((s) => {
									if (s && typeof s === 'object') Object.keys(s).forEach((k) => { if (k) names.push(k) })
								})
							}
							map[no] = names
						} catch (e) { map[no] = [] }
					}))
					this.stationMap = map
				} finally {
					this.loading = false
				}
			},
			setMode(mode) {
				if (this.mode === mode) return
				this.mode = mode
				// 保留当前日期范围，只换选择器粒度
			},
			async pickStart() {
				const v = await this.$refs.startPick.open({
					value: this.startDate,
					title: $t('travel.reportStart'),
					fields: this.mode
				})
				if (!v) return
				if (this.mode === 'year') this.startDate = v + '-01-01'
				else if (this.mode === 'month') this.startDate = v + '-01'
				else this.startDate = v
				if (this.startDate > this.endDate) this.endDate = this.startDate
			},
			async pickEnd() {
				const v = await this.$refs.endPick.open({
					value: this.endDate,
					title: $t('travel.reportEnd'),
					fields: this.mode
				})
				if (!v) return
				if (this.mode === 'year') this.endDate = v + '-12-31'
				else if (this.mode === 'month') this.endDate = v + '-' + pad(lastDayOfMonth(v))
				else this.endDate = v
				if (this.endDate < this.startDate) this.startDate = this.endDate
			}
		}
	}
</script>

<style lang="scss">
	.page { min-height: 100vh; background: var(--bg); padding: 16px; box-sizing: border-box; }

	.annual-fixed-head {
		position: relative; overflow: hidden; margin-bottom: 14px; padding: 18px 18px 16px;
		border-radius: 18px; color: #fff;
		background: linear-gradient(135deg, #0b1220 0%, #17233d 65%, #2a3b5c 100%);
		box-shadow: 0 10px 26px rgba(11, 18, 32, .22);
	}
	.annual-fixed-head::after {
		content: ''; position: absolute; right: -26px; top: -34px; width: 130px; height: 130px;
		border-radius: 50%; background: radial-gradient(circle, rgba(246,200,95,.34), transparent 68%);
	}
	.annual-fixed-kicker { display: block; font-size: 10px; letter-spacing: 1.6px; color: #f6c85f; font-weight: 600; }
	.annual-fixed-year { display: block; margin-top: 6px; font-size: 46px; line-height: 1; font-weight: 800; color: #f6c85f; letter-spacing: 1px; }
	.annual-fixed-sub { display: block; margin-top: 8px; font-size: 12px; color: rgba(255,255,255,.66); }

	.report-filter { background: var(--card); border-radius: var(--radius); padding: 14px; margin-bottom: 14px; }
	.mode-tabs { display: flex; gap: 8px; margin-bottom: 12px; }
	.mode-tab { flex: 1; text-align: center; padding: 8px 0; font-size: 14px; border-radius: 10px; color: var(--secondary); background: var(--card2); }
	.mode-tab.active { color: #fff; background: var(--theme); font-weight: 600; }
	.range-row { display: flex; align-items: center; gap: 8px; }
	.range-row .range-box { flex: 1; }
	.range-box { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; border-radius: 10px; background: var(--card2); }
	.range-label { font-size: 11px; color: var(--secondary); }
	.range-val { font-size: 15px; color: var(--label); font-weight: 600; }
	.range-sep { color: var(--secondary); }

	.loading { text-align: center; padding: 60px 0; color: var(--secondary); }
	.stat-card { display: flex; align-items: baseline; justify-content: center; gap: 8px; padding: 18px 0; background: var(--card); border-radius: var(--radius); margin-bottom: 14px; }
	.stat-prefix { font-size: 24px; font-weight: 700; color: var(--label); }
	.stat-num { font-size: 40px; font-weight: 700; color: var(--theme-text); line-height: 1; }
	.stat-suffix { font-size: 14px; color: var(--secondary); }

	.top-grid { display: flex; gap: 10px; margin-bottom: 16px; }
	.top-card { flex: 1; background: var(--card); border-radius: var(--radius); padding: 12px; min-width: 0; }
	.top-title { display: block; font-size: 13px; font-weight: 700; color: var(--label); margin-bottom: 8px; }
	.top-row { display: flex; align-items: center; gap: 6px; padding: 4px 0; font-size: 12px; }
	.top-rank { width: 16px; color: var(--secondary); font-variant-numeric: tabular-nums; }
	.top-rank.top3 { color: #d99a00; font-weight: 700; }
	.top-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--label); }
	.top-count { color: var(--secondary); font-variant-numeric: tabular-nums; }
	.top-empty { color: var(--secondary); font-size: 12px; }

	.section-title { display: block; font-size: 16px; font-weight: 700; margin: 8px 0 10px; color: var(--label); }
	.record-list { display: flex; flex-direction: column; gap: 10px; }
	.record-item { pointer-events: none; }
	.empty { text-align: center; padding: 40px 0; color: var(--secondary); }
</style>
