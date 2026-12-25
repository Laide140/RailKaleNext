<template>
	<view class="page" :style="themeStyle">

		<!-- 输入区 -->
		<view class="form-card">
			<!-- 输入模式：两点 / 多途径站 -->
			<view class="route-mode-tabs" v-if="!isRailgo">
				<view class="route-mode-tab" :class="{ active: routeMode === 'two' }" @tap="switchRouteMode('two')">{{ $t('route.modeTwo') }}</view>
				<view class="route-mode-tab" :class="{ active: routeMode === 'multi' }" @tap="switchRouteMode('multi')">{{ $t('route.modeMulti') }}</view>
			</view>
			<view class="form-row" v-if="routeMode === 'two'">
				<view class="form-item">
					<text class="form-label">{{ $t('train.startStation') }}</text>
					<input
						class="form-input"
						v-model="from"
						:placeholder="$t('train.exampleGzn')"
						placeholder-class="ph"
						@confirm="searchRoute"
					/>
				</view>
				<view class="swap-btn" @tap="swapStation">
					<text>⇄</text>
				</view>
				<view class="form-item">
					<text class="form-label">{{ $t('train.endStation') }}</text>
					<input
						class="form-input"
						v-model="to"
						:placeholder="$t('train.exampleBjx')"
						placeholder-class="ph"
						@confirm="searchRoute"
					/>
				</view>
			</view>
			<view class="form-row" v-if="routeMode === 'two'">
				<!-- RailGo 数据源不支持指定里程，直接隐藏输入 -->
				<view class="form-item" v-if="!isRailgo">
					<text class="form-label">{{ $t('train.targetDistance') }}</text>
					<input
						class="form-input"
						v-model="km"
						type="number"
						:placeholder="$t('train.emptyShortest')"
						placeholder-class="ph"
					/>
				</view>
				<app-button class="search-btn" :class="{ 'btn-full': isRailgo }" @tap="searchRoute" :loading="loading">{{ $t('train.calcRoute') }}</app-button>
			</view>
			<!-- 多途径站 -->
			<view class="multi-box" v-if="routeMode === 'multi'">
				<text class="form-label">{{ $t('route.multiLabel') }}</text>
				<textarea
					class="multi-input"
					v-model="multiText"
					:placeholder="$t('route.multiPlaceholder')"
					placeholder-class="ph"
				/>
				<app-button class="search-btn multi-btn" @tap="searchRoute" :loading="loading">{{ $t('train.calcRoute') }}</app-button>
			</view>
			<!-- 路径候选模式 -->
			<view class="candidate-row" v-if="!isRailgo" @tap="allCandidates = !allCandidates">
				<view class="candidate-check" :class="{ on: allCandidates }"><i class="fas fa-check" v-if="allCandidates"></i></view>
				<text class="candidate-label">{{ $t('route.candidates') }}</text>
				<text class="candidate-hint">{{ $t('route.candidatesHint') }}</text>
			</view>
			<!-- 指定里程模式：大概里程（快）/ 精确里程（慢） -->
			<view class="form-row ver-row" v-if="km && !isRailgo">
				<text class="form-label ver-label">{{ $t('train.distancePrecision') }}</text>
				<view class="ver-opts">
					<view
						class="ver-opt"
						:class="{ active: ver === 1 }"
						@tap="ver = 1"
					>
						<text class="ver-name">{{ $t('train.approxDistance') }}</text>
						<text class="ver-desc">{{ $t('train.speedFast') }}</text>
					</view>
					<view
						class="ver-opt"
						:class="{ active: ver === 2 }"
						@tap="ver = 2"
					>
						<text class="ver-name">{{ $t('train.exactDistance') }}</text>
						<text class="ver-desc">{{ $t('train.speedSlow') }}</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 两点算路候选方案 -->
		<view class="scheme-list" v-if="schemes.length && routeMode === 'two'">
			<text class="scheme-title">{{ $t('route.schemeList') }}（{{ schemes.length }}）</text>
			<view
				class="scheme-item"
				v-for="(sc, i) in schemes"
				:key="i"
				:class="{ active: i === schemeIndex }"
				@tap="pickScheme(i)"
			>
				<view class="scheme-main">
					<text class="scheme-label">{{ sc.label || ('方案 ' + (i + 1)) }}</text>
					<text class="scheme-note" v-if="sc.note">{{ sc.note }}</text>
				</view>
				<view class="scheme-side">
					<text class="scheme-km">{{ Number(sc.lengthKm || 0).toFixed(1) }} km</text>
					<text class="scheme-switch">{{ sc.stationCount || 0 }} 站</text>
				</view>
			</view>
		</view>

		<!-- 多站算路候选方案（每段可分别选择） -->
		<view class="scheme-list" v-if="routeMode === 'multi' && allCandidates && multiLegs.length">
			<view class="scheme-leg" v-for="(leg, li) in multiLegs" :key="'leg' + li">
				<text class="scheme-title">{{ legTitle(leg) }}（{{ leg.schemes.length }}）</text>
				<view
					class="scheme-item"
					v-for="(sc, si) in leg.schemes"
					:key="si"
					:class="{ active: multiSelections[li] === si }"
					@tap="pickLegScheme(li, si)"
				>
					<view class="scheme-main">
						<text class="scheme-label">{{ sc.label || ('方案 ' + (si + 1)) }}</text>
						<text class="scheme-note" v-if="sc.note">{{ sc.note }}</text>
					</view>
					<view class="scheme-side">
						<text class="scheme-km">{{ Number(sc.lengthKm || 0).toFixed(1) }} km</text>
						<text class="scheme-switch">{{ sc.stationCount || (sc.stations && sc.stations.length) || 0 }} 站</text>
					</view>
				</view>
			</view>
		</view>

		<!-- 结果摘要 -->
		<view class="summary" v-if="result && result.ok">
			<view class="summary-row">
				<text class="summary-km">{{ result.distance.kilometers.toFixed(1) }}</text>
				<text class="summary-unit">km</text>
			</view>
			<view class="summary-meta">
				<text class="meta-item">途经 {{ result.stationCount }} 站</text>
				<text class="meta-item" v-if="result.nodeCount">{{ result.nodeCount }} 个走行节点</text>
				<text class="meta-item" v-if="result.ferry && result.ferry.hasFerry">
					⛴ 轮渡 {{ result.ferry.km.toFixed(1) }} km
				</text>
			</view>
			<view class="km-plan" v-if="result.kmPlan">
				<text class="km-plan-text">
					目标 {{ result.kmPlan.requestedKm }} km · 实际 {{ result.kmPlan.actualKm.toFixed(1) }} km
					（偏差 {{ result.kmPlan.diffKm > 0 ? '+' : '' }}{{ result.kmPlan.diffKm.toFixed(1) }}）
				</text>
				<text class="km-plan-tag">
					{{ result.kmPlan.mode || (result.kmPlan.ver === 2 ? $t('route.fineTune') : $t('route.wholeSegment')) }}
					· {{ result.kmPlan.reached ? $t('route.reached') : $t('route.notReached') }}
				</text>
			</view>
			<view class="warnings" v-if="result.warnings && result.warnings.length">
				<text class="warn-item" v-for="(w, i) in result.warnings" :key="i">{{ w }}</text>
			</view>
		</view>

		<!-- 线路走向全图 -->
		<view class="card" v-if="result && result.ok && fullMapUrl">
			<view class="card-head">
				<i class="fas fa-route card-icon"></i>
				<text class="card-title">{{ $t('train.fullLine') }}</text>
			</view>
			<image class="route-map" :src="fullMapUrl" mode="widthFix"></image>
		</view>

		<!-- 途经车站 -->
		<view class="card" v-if="result && result.ok && stations.length">
			<view class="card-head">
				<i class="fas fa-train-subway card-icon"></i>
				<text class="card-title">{{ $t('train.viaStations') }}</text>
				<text class="card-live">{{ stations.length }} 站</text>
			</view>
			<view class="station-list">
				<view class="station-row" v-for="(s, i) in stations" :key="s.code + i">
					<view class="station-rail">
						<view class="station-dot" :class="{ edge: i === 0 || i === stations.length - 1 }"></view>
						<view class="station-line" v-if="i < stations.length - 1"></view>
					</view>
					<view class="station-body">
						<view class="station-main">
							<text class="station-name">{{ cleanName(s.name) }}</text>
							<text class="station-code">{{ s.code }}</text>
						</view>
						<text class="station-km">{{ s.km.toFixed(1) }} km</text>
					</view>
				</view>
			</view>
		</view>

		<view class="empty" v-if="errorText && !loading">
			<i class="fas fa-circle-exclamation empty-icon"></i>
			<text class="empty-text">{{ errorText }}</text>
			<text class="empty-hint" v-if="errorHint">{{ errorHint }}</text>
		</view>

		<!-- 加载态：指定里程模式要跑几十秒，给出明确说明 -->
		<view class="empty" v-if="loading">
			<view class="spinner"></view>
			<text class="empty-text">{{ km ? $t('route.planningDistance') : $t('route.calculating') }}</text>
			<text class="empty-hint" v-if="km">{{ ver === 2 ? $t('route.exactHint') : $t('route.approxHint') }}</text>
		</view>

		<view class="empty" v-if="!result && !loading && !errorText">
			<i class="fas fa-route empty-icon"></i>
			<text class="empty-text">{{ $t('train.routePlaceholder') }}</text>
		</view>

		<app-toast ref="toast" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getStationRoute, getStationRouteAll, getStationRouteMulti, resolveTimetable, getAmapStaticMap, currentSource } from '@/service/api.js'

	export default pageAsComponent({
		data() {
			return {
				from: '',
				to: '',
				km: '',
				ver: 1,          // 1=大概里程（默认，快）；2=精确里程（慢）
				routeMode: 'two', // two=两点算路 multi=多途径站
				multiText: '',
				allCandidates: false, // all=1 路径候选模式
				schemes: [],
				schemeIndex: 0,
				candidateStations: [],
				multiResponse: null,
				multiSelections: [],
				loading: false,
				result: null,
				errorText: '',
				errorHint: ''
			}
		},
		computed: {
			// RailGo 数据源不支持指定里程，相关控件隐藏
			isRailgo() { return currentSource() === 'railgo' },
			stations() { return (this.result && this.result.stations) || [] },
			multiLegs() { return (this.multiResponse && this.multiResponse.legs) || [] },
			coords() {
				const g = this.result && this.result.geometry
				return (g && g.coordinates) || []
			},
			/**
			 * 全线走向静态图。
			 *
			 * 高德静态图对路径点数与 URL 长度都有上限，这里沿线路等距抽稀，
			 * 并把坐标保留到 4 位小数（约 10m 精度），足以表现走向。
			 */
			fullMapUrl() {
				const pts = this.simplify(this.coords, 60)
				if (pts.length < 2) return ''
				const path = pts.map(c => `${Number(c[0]).toFixed(4)},${Number(c[1]).toFixed(4)}`).join(';')
				return getAmapStaticMap('750*500', null, '7,0x007AFF,1,,:' + path)
			}
		},
		onLoad(options) {
			if (options && options.from) this.from = decodeURIComponent(options.from)
			if (options && options.to) this.to = decodeURIComponent(options.to)
			if (this.from && this.to) this.searchRoute()
		},
		methods: {
			/** 切换算路输入模式 */
			switchRouteMode(m) {
				if (this.routeMode === m) return
				this.routeMode = m
				this.result = null
				this.schemes = []
				this.schemeIndex = 0
				this.candidateStations = []
				this.multiResponse = null
				this.multiSelections = []
				this.errorText = ''
				this.errorHint = ''
			},
			/** 候选段标题 */
			legTitle(leg) {
				const f = leg && leg.from && leg.from.name ? leg.from.name : ''
				const t = leg && leg.to && leg.to.name ? leg.to.name : ''
				return this.cleanName(f) + ' → ' + this.cleanName(t)
			},
			/** all=1 单个 scheme → 页面结果结构 */
			normalizeScheme(sc, stations) {
				const km = Number(sc && sc.lengthKm || 0)
				return {
					ok: true,
					mode: 'all',
					label: sc && sc.label || '',
					note: sc && sc.note || '',
					geometry: (sc && sc.geometry) || { type: 'LineString', coordinates: [] },
					distance: { kilometers: km, meters: km * 1000 },
					stationCount: (sc && sc.stationCount) || 0,
					nodeCount: (sc && sc.nodeCount) || 0,
					lines: (sc && sc.lines) || [],
					switchCount: (sc && sc.switchCount) || 0,
					ferry: { hasFerry: ((sc && sc.ferryKm) || 0) > 0, km: (sc && sc.ferryKm) || 0 },
					warnings: [],
					kmPlan: null,
					stations: stations || (sc && sc.stations) || []
				}
			},
			/** 多站算路结果 → 页面结果结构（selections 为每段所选方案下标） */
			normalizeMulti(res, selections) {
				const sel = selections || []
				const legs = res.legs || []
				let cumulative = 0
				let coords = []
				const lines = []
				const mergedStations = []
				let ferryKm = 0
				let switchCount = 0
				legs.forEach((leg, li) => {
					const sc = (leg.schemes && leg.schemes[sel[li] || 0]) || (leg.schemes && leg.schemes[0]) || {}
					const c = sc.geometry && sc.geometry.coordinates
					if (Array.isArray(c) && c.length) coords = coords.concat(c)
					if (Array.isArray(sc.lines)) sc.lines.forEach((l) => lines.push(l))
					ferryKm += Number(sc.ferryKm || 0)
					switchCount += Number(sc.switchCount || 0)
					const stList = Array.isArray(sc.stations) && sc.stations.length
						? sc.stations
						: (Array.isArray(leg.stations) ? leg.stations : [])
					stList.forEach((st, si) => {
						const name = st && (st.name || st.station_name) || ''
						if (mergedStations.length && si === 0 && mergedStations[mergedStations.length - 1].name === name) return
						mergedStations.push(Object.assign({}, st, {
							name,
							km: cumulative + Number(st.km || 0)
						}))
					})
					cumulative += Number(sc.lengthKm || leg.lengthKm || 0)
				})
				let stations = mergedStations
				if (!stations.length) {
					stations = (res.stations || []).map((st, i) => Object.assign({}, st, { km: i === 0 ? 0 : 0 }))
				}
				const km = Number(cumulative || res.totalKm || 0)
				return {
					ok: true,
					mode: 'multi',
					legCount: res.legCount || legs.length,
					distance: { kilometers: km, meters: km * 1000 },
					stationCount: stations.length || res.stationCount || 0,
					nodeCount: coords.length,
					geometry: { type: 'LineString', coordinates: coords },
					stations,
					lines,
					switchCount,
					ferry: { hasFerry: ferryKm > 0, km: ferryKm },
					warnings: [],
					kmPlan: null
				}
			},
			pickLegScheme(li, si) {
				if (!this.multiResponse) return
				this.$set(this.multiSelections, li, si)
				this.result = this.normalizeMulti(this.multiResponse, this.multiSelections)
			},
			pickScheme(i) {
				if (!this.schemes[i]) return
				this.schemeIndex = i
				this.result = this.normalizeScheme(this.schemes[i], this.candidateStations)
			},
			swapStation() {
				const t = this.from
				this.from = this.to
				this.to = t
			},
			// 接口返回的站名常带「站」字，界面上去掉更清爽
			cleanName(name) {
				return String(name || '').replace(/站$/, '')
			},
			/**
			 * 等距抽稀：把上万个几何点压到 maxN 个，
			 * 既满足静态图限制，又能保持线路整体形状。
			 */
			simplify(coords, maxN) {
				const n = coords.length
				if (n <= maxN) return coords
				const step = Math.ceil(n / maxN)
				const out = []
				for (let i = 0; i < n; i += step) out.push(coords[i])
				// 末点必留，否则线路会缺一截
				if (out[out.length - 1] !== coords[n - 1]) out.push(coords[n - 1])
				return out
			},
			async searchRoute() {
				const f = String(this.from || '').trim()
				const t = String(this.to || '').trim()
				const multi = this.routeMode === 'multi' && !this.isRailgo
				if (!multi && (!f || !t)) {
					this.toast($t('msg.enterBothStations'))
					return
				}
				const km = String(this.km || '').trim()
				if (!multi && km && !(Number(km) > 0)) {
					this.toast($t('msg.distanceMustBePositive'))
					return
				}
				let names = []
				if (multi) {
					names = String(this.multiText || '').split(/[，,\n]+/).map(x => x.trim()).filter(Boolean)
					if (names.length < 2) {
						this.toast($t('route.multiNeedTwo'))
						return
					}
				}
				this.loading = true
				this.errorText = ''
				this.errorHint = ''
				this.result = null
				this.schemes = []
				this.schemeIndex = 0
				try {
					// RailGo 源：走 resolveTimetable（POST，body 传途经站），不支持指定里程
					const railgo = this.isRailgo
					let res
					if (multi) {
						res = await getStationRouteMulti(names, this.allCandidates)
					} else if (railgo) {
						res = await resolveTimetable(f, t)
					} else if (this.allCandidates) {
						res = await getStationRouteAll(f, t)
					} else {
						res = await getStationRoute(f, t, km ? Number(km) : 0, km ? this.ver : 0)
					}
					if (!res) {
						this.errorText = $t('msg.networkRetry')
						return
					}
					if (res.ok === false) {
						this.errorText = res.error || $t('msg.routeFailed')
						this.errorHint = res.hint || ''
						return
					}
					if (multi) {
						this.multiResponse = this.allCandidates ? res : null
						this.multiSelections = (res.legs || []).map(() => 0)
						this.result = this.normalizeMulti(res, this.multiSelections)
					} else if (this.allCandidates && !railgo) {
						this.schemes = Array.isArray(res.schemes) ? res.schemes : []
						if (!this.schemes.length) {
							this.errorText = $t('msg.routeFailed')
							return
						}
						// 候选方案接口不返回途经站：用同一区间普通算路的站点表补上
						let baseStations = []
						try {
							const base = await getStationRoute(f, t, 0, 0)
							if (base && base.ok !== false && Array.isArray(base.stations)) baseStations = base.stations
						} catch (e) {}
						this.candidateStations = baseStations
						this.result = this.normalizeScheme(this.schemes[0], baseStations)
					} else {
						this.result = res
					}
				} catch (e) {
					this.errorText = $t('msg.networkRetry')
				} finally {
					this.loading = false
				}
			}
		}
	})
</script>

<style lang="scss">
	.page {
		min-height: 100vh;
		background: var(--bg);
		padding: 16px 16px 40px;
		box-sizing: border-box;
	}

	/* 输入区 */
	.form-card {
		background: var(--card);
		border-radius: 14px;
		padding: 14px;
		margin-bottom: 14px;
		border: 1px solid var(--theme-border);
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
	}
	.form-row { display: flex; align-items: flex-end; gap: 10px; }
	.form-row + .form-row { margin-top: 12px; }
	.form-item { flex: 1; min-width: 0; }
	.form-label {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		margin-bottom: 6px;
	}
	.form-input {
		width: 100%;
		height: 44px;
		padding: 0 12px;
		background: var(--fill);
		border-radius: 10px;
		font-size: 16px;
		color: var(--label);
		box-sizing: border-box;
	}
	.ph { color: var(--secondary); }
	.swap-btn {
		width: 34px;
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--theme-text);
		font-size: 18px;
	}
	.search-btn {
		flex-shrink: 0;
		height: 44px;
		line-height: 44px;
		padding: 0 22px;
		background: var(--theme);
		color: #fff;
		font-size: 16px;
		font-weight: 600;
		border-radius: 10px;
		border: none;
	}

	/* 里程精度选择 */
	.ver-row { align-items: center; }
	.ver-label { margin-bottom: 0; }
	.ver-opts { flex: 1; display: flex; gap: 8px; }
	.ver-opt {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px 10px;
		border-radius: 10px;
		border: 1px solid var(--theme-border);
		background: var(--fill);
	}
	.ver-opt.active {
		border-color: var(--theme);
		background: var(--theme-soft);
	}
	.ver-name { font-size: 14px; font-weight: 600; color: var(--label); }
	.ver-desc { font-size: 11px; color: var(--secondary); }

	/* 结果摘要 */
	/* 输入模式 */
	.route-mode-tabs { display: flex; gap: 8px; margin-bottom: 14px; }
	.route-mode-tab { flex: 1; text-align: center; padding: 8px 0; border-radius: 10px; background: var(--card2); color: var(--secondary); font-size: 14px; }
	.route-mode-tab.active { background: var(--theme); color: #fff; font-weight: 600; }
	.multi-box { margin-top: 12px; }
	.multi-input { width: 100%; height: 92px; padding: 10px 12px; border-radius: 10px; background: var(--fill); font-size: 15px; line-height: 1.5; color: var(--label); box-sizing: border-box; }
	.multi-btn { margin-top: 10px; width: 100%; }
	.candidate-row { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
	.candidate-check { width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid var(--secondary); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
	.candidate-check.on { background: var(--theme); border-color: var(--theme); }
	.candidate-check i { font-size: 11px; color: #fff; }
	.candidate-label { font-size: 13px; font-weight: 600; color: var(--label); }
	.candidate-hint { font-size: 11px; color: var(--secondary); }

	/* 候选方案 */
	.scheme-list { background: var(--card); border-radius: 14px; padding: 12px; margin-bottom: 14px; }
	.scheme-title { display: block; font-size: 13px; font-weight: 700; margin-bottom: 8px; color: var(--label); }
	.scheme-item { display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 10px; background: var(--card2); border: 2px solid transparent; margin-bottom: 8px; }
	.scheme-item.active { border-color: var(--theme); background: var(--theme-soft); }
	.scheme-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.scheme-label { font-size: 13px; font-weight: 600; color: var(--label); }
	.scheme-note { font-size: 11px; color: var(--secondary); }
	.scheme-side { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; flex-shrink: 0; }
	.scheme-km { font-size: 13px; font-weight: 600; color: var(--theme-text); }
	.scheme-switch { font-size: 11px; color: var(--secondary); }

	.summary {
		background: var(--theme);
		border-radius: 14px;
		padding: 18px 16px;
		margin-bottom: 14px;
		color: #fff;
	}
	.summary-row { display: flex; align-items: baseline; gap: 4px; }
	.summary-km { font-size: 34px; font-weight: 800; font-variant-numeric: tabular-nums; }
	.summary-unit { font-size: 15px; opacity: 0.9; }
	.summary-meta { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 8px; }
	.meta-item { font-size: 13px; opacity: 0.92; }
	.km-plan {
		margin-top: 12px;
		padding-top: 12px;
		border-top: 1px solid rgba(255, 255, 255, 0.24);
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.km-plan-text { font-size: 13px; }
	.km-plan-tag { font-size: 12px; opacity: 0.85; }
	.warnings { margin-top: 10px; display: flex; flex-direction: column; gap: 4px; }
	.warn-item { font-size: 12px; opacity: 0.85; }

	/* 卡片 */
	.card {
		background: var(--card);
		border-radius: 14px;
		padding: 14px;
		margin-bottom: 14px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
	}
	.card-head { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
	.card-icon { font-size: 15px; color: var(--theme-text); }
	.card-title { font-size: 15px; font-weight: 600; color: var(--label); }
	.card-live { margin-left: auto; font-size: 12px; color: var(--secondary); }

	.route-map { width: 100%; border-radius: 10px; display: block; }

	/* 途经车站列表 */
	.station-list { display: flex; flex-direction: column; }
	.station-row { display: flex; gap: 12px; }
	.station-rail {
		width: 12px;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding-top: 6px;
	}
	.station-dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--theme);
		flex-shrink: 0;
	}
	.station-dot.edge { width: 10px; height: 10px; }
	.station-line {
		flex: 1;
		width: 2px;
		background: var(--theme-border);
		margin: 2px 0;
	}
	.station-body {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		padding: 4px 0 14px;
	}
	.station-main { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
	.station-name { font-size: 15px; font-weight: 600; color: var(--label); }
	.station-code { font-size: 11px; color: var(--secondary); }
	.station-km { font-size: 12px; color: var(--secondary); font-variant-numeric: tabular-nums; flex-shrink: 0; }

	/* 空态 / 错误 */
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: 50px 0;
	}
	.empty-icon { font-size: 30px; color: var(--secondary); }
	.empty-text { font-size: 14px; color: var(--secondary); text-align: center; }
	.empty-hint { font-size: 12px; color: var(--secondary); opacity: 0.8; text-align: center; }

	.spinner {
		width: 26px;
		height: 26px;
		border: 3px solid var(--theme-border);
		border-top-color: var(--theme);
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }
</style>
