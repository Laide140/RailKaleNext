<template>
	<view class="page" :style="themeStyle">

		<!-- 板块切换：铁路 / 轨道交通 -->
		<view class="seg">
			<view
				class="seg-item"
				v-for="t in tabs"
				:key="t.key"
				:class="{ on: tab === t.key }"
				@tap="switchTab(t.key)"
			>
				<text>{{ t.label }}</text>
			</view>
		</view>

		<!-- ================= 铁路板块 ================= -->
		<view v-if="tab === 'rail'">
			<view class="card rail-card">
				<!-- 保留原来的 svg 小动画占位 -->
				<bike-scene></bike-scene>

				<view class="rail-state" v-if="railLoading">
					<view class="mini-spinner dark"></view>
					<text class="state-text">{{ $t('common.loading') }}</text>
				</view>
				<view class="rail-state" v-else>
					<text class="state-text">{{ railMsg || $t('bigData.notReady') }}</text>
					<text class="state-code" v-if="railCode">{{ $t('bigData.codeLabel', { code: railCode }) }}</text>
				</view>

				<view class="btn-row">
					<view class="btn btn-ghost" @tap="retryRail">
						<i class="fas fa-rotate-right"></i>
						<text>{{ $t('bigData.queryRail') }}</text>
					</view>
				</view>
			</view>
		</view>

		<!-- ================= 轨道交通板块 ================= -->
		<view v-if="tab === 'subway'">

			<!-- 统计查询 -->
			<view class="card">
				<view class="card-head">
					<i class="fas fa-clock card-icon"></i>
					<text class="card-title">{{ $t('bigData.statTitle') }}</text>
				</view>
				<text class="card-desc">{{ $t('bigData.statDesc') }}</text>

				<view class="field-row">
					<view class="field field-half">
						<text class="field-label">{{ $t('bigData.city') }}</text>
						<view class="field-input pick" @tap="pickCity('q')">
							<text class="pick-text" :class="{ ph2: !q.city }">{{ q.city || $t('bigData.selectCity') }}</text>
							<i class="fas fa-chevron-down pick-arrow"></i>
						</view>
					</view>
					<view class="field field-half">
						<text class="field-label">{{ $t('bigData.line') }}</text>
						<view class="field-input pick" @tap="pickLine('q')">
							<text class="pick-text" :class="{ ph2: !q.line }">{{ q.line || (q.city ? $t('bigData.selectLine') : '—') }}</text>
							<i class="fas fa-chevron-down pick-arrow"></i>
						</view>
					</view>
				</view>
				<view class="field">
					<text class="field-label">{{ $t('bigData.queryTime') }}</text>
					<view class="field-input pick" @tap="pickQueryTime">
						<text class="pick-text" :class="{ ph2: !q.time }">{{ q.timeDisplay || $t('bigData.now') }}</text>
						<i class="fas fa-clock pick-arrow"></i>
					</view>
				</view>
				<view class="field-row">
					<view class="field field-half">
						<text class="field-label">{{ $t('bigData.startStation') }}</text>
						<view class="field-input pick" @tap="pickStation('q','start')">
							<text class="pick-text" :class="{ ph2: !q.start }">{{ q.start || $t('bigData.optional') }}</text>
							<i class="fas fa-chevron-down pick-arrow"></i>
						</view>
					</view>
					<view class="field field-half">
						<text class="field-label">{{ $t('bigData.endStation') }}</text>
						<view class="field-input pick" @tap="pickStation('q','end')">
							<text class="pick-text" :class="{ ph2: !q.end }">{{ q.end || (q.start ? $t('bigData.endPh') : $t('bigData.optional')) }}</text>
							<i class="fas fa-chevron-down pick-arrow"></i>
						</view>
					</view>
				</view>
				<view class="loading-line" v-if="cityLoading">
					<view class="mini-spinner dark"></view>
					<text class="loading-text">{{ $t('bigData.loadingLines') }}</text>
				</view>

				<view class="btn-row">
					<view class="btn btn-primary" :class="{ disabled: statLoading }" @tap="doStatistic">
						<view class="mini-spinner" v-if="statLoading"></view>
						<i class="fas fa-magnifying-glass" v-else></i>
						<text>{{ $t('bigData.queryStat') }}</text>
					</view>
				</view>

				<view class="stat-result" v-if="statResult">
					<view class="sr-row">
						<text class="sr-k">{{ $t('bigData.city') }}</text>
						<text class="sr-v">{{ statResult.city }} · {{ statResult.line }}</text>
					</view>
					<view class="sr-row" v-if="statResult.start || statResult.end">
						<text class="sr-k">{{ $t('bigData.od') }}</text>
						<text class="sr-v">{{ statResult.start || '—' }} → {{ statResult.end || '—' }}</text>
					</view>
					<view class="sr-time">
						<view class="sr-t">
							<text class="sr-t-label">{{ $t('bigData.depart') }}</text>
							<text class="sr-t-val">{{ statResult.yujiStart || '—' }}</text>
						</view>
						<i class="fas fa-arrow-right-long sr-arrow"></i>
						<view class="sr-t">
							<text class="sr-t-label">{{ $t('bigData.arrive') }}</text>
							<text class="sr-t-val">{{ statResult.yujiEnd || '—' }}</text>
						</view>
					</view>
				</view>
				<view class="stat-error" v-else-if="statMsg">
					<text>{{ statMsg }}</text>
				</view>
			</view>

			<!-- 上传行程：二选一 -->
			<view class="card">
				<view class="card-head">
					<i class="fas fa-cloud-arrow-up card-icon"></i>
					<text class="card-title">{{ $t('bigData.uploadTitle') }}</text>
				</view>
				<text class="card-desc">{{ $t('bigData.uploadDesc') }}</text>

				<!-- 方式选择 -->
				<view class="mode-row">
					<view class="mode" :class="{ on: mode === 'file' }" @tap="setMode('file')">
						<i class="fas fa-file-import"></i>
						<text class="mode-text">{{ $t('bigData.modeFile') }}</text>
					</view>
					<view class="mode" :class="{ on: mode === 'manual' }" @tap="setMode('manual')">
						<i class="fas fa-pen-to-square"></i>
						<text class="mode-text">{{ $t('bigData.modeManual') }}</text>
					</view>
				</view>

				<!-- 方式一：上传 TrafArch 文件 -->
				<view v-if="mode === 'file'">
					<view class="file-pick" @tap="importArchive">
						<i class="fas fa-file-arrow-up"></i>
						<text class="file-pick-text">{{ $t('bigData.pickFile') }}</text>
					</view>

					<view v-if="archive" class="archive-done">
						<view class="stat-grid">
							<view class="sg-item">
								<text class="sg-num">{{ summary.trips }}</text>
								<text class="sg-label">{{ $t('bigData.tripCount') }}</text>
							</view>
							<view class="sg-item">
								<text class="sg-num">{{ summary.cities }}</text>
								<text class="sg-label">{{ $t('bigData.cityCount') }}</text>
							</view>
							<view class="sg-item">
								<text class="sg-num">{{ summary.lines }}</text>
								<text class="sg-label">{{ $t('bigData.lineCount') }}</text>
							</view>
							<view class="sg-item">
								<text class="sg-num">{{ summary.stations }}</text>
								<text class="sg-label">{{ $t('bigData.stationCount') }}</text>
							</view>
						</view>
						<view class="pending-hint" v-if="pendingCount">
							<i class="fas fa-circle-info"></i>
							<text class="pending-text">{{ $t('bigData.pendingHint', { n: pendingCount }) }}</text>
						</view>

						<!-- 行程列表标题：可点击折叠 -->
						<view class="trip-head" @tap="tripsOpen = !tripsOpen">
							<text class="trip-head-title">{{ $t('bigData.tripList', { n: archive.trips.length }) }}</text>
							<i class="fas trip-head-arrow" :class="tripsOpen ? 'fa-chevron-up' : 'fa-chevron-down'"></i>
						</view>

						<view v-if="tripsOpen">
							<view class="trip" v-for="(t, i) in archive.trips" :key="i" :class="{ pending: t.pending }">
								<view class="trip-od">
									<text class="trip-start">{{ t.start || '—' }}</text>
									<i class="fas fa-arrow-right trip-arrow"></i>
									<text class="trip-end">{{ t.end || '—' }}</text>
									<text class="trip-tag" v-if="t.pending">{{ $t('bigData.pending') }}</text>
								</view>
								<view class="trip-meta">
									<text class="trip-line">{{ t.city || '—' }} · {{ t.line || '—' }}</text>
									<text class="trip-time">{{ t.date }} {{ t.startTime || '--:--' }}–{{ t.endTime || '--:--' }}</text>
								</view>
							</view>
						</view>
						<view v-else class="trip-collapsed" @tap="tripsOpen = true">
							<text class="trip-collapsed-text">{{ $t('bigData.tripCollapsed', { d: tripsOpen ? '' : nearestText }) }}</text>
						</view>

						<view class="quality">
							<text class="quality-text">{{ qualityText }}</text>
						</view>

						<view class="btn-row">
							<view class="btn btn-primary" :class="{ disabled: uploading }" @tap="uploadArchive">
								<view class="mini-spinner" v-if="uploading"></view>
								<i class="fas fa-cloud-arrow-up" v-else></i>
								<text>{{ $t('bigData.uploadAll', { n: archive.trips.length }) }}</text>
							</view>
							<view class="btn btn-ghost btn-clear" @tap="clearArchive">
								<i class="fas fa-xmark"></i>
								<text>{{ $t('bigData.clearList') }}</text>
							</view>
						</view>
					</view>
					<text class="upload-hint" v-if="uploadMsg">{{ uploadMsg }}</text>
				</view>

				<!-- 方式二：编辑器（照搬行程记录，字段按轨交需要调整） -->
				<view v-else>
					<view class="field-row">
						<view class="field field-half">
							<text class="field-label">{{ $t('bigData.city') }}</text>
							<view class="field-input pick" @tap="pickCity('m')">
								<text class="pick-text" :class="{ ph2: !m.city }">{{ m.city || $t('bigData.selectCity') }}</text>
								<i class="fas fa-chevron-down pick-arrow"></i>
							</view>
						</view>
						<view class="field field-half">
							<text class="field-label">{{ $t('bigData.line') }}</text>
							<view class="field-input pick" @tap="pickLine('m')">
								<text class="pick-text" :class="{ ph2: !m.line }">{{ m.line || (m.city ? $t('bigData.selectLine') : '—') }}</text>
								<i class="fas fa-chevron-down pick-arrow"></i>
							</view>
						</view>
					</view>
					<view class="field-row">
						<view class="field field-half">
							<text class="field-label">{{ $t('bigData.startStation') }}</text>
							<view class="field-input pick" @tap="pickStation('m','start')">
								<text class="pick-text" :class="{ ph2: !m.start }">{{ m.start || $t('bigData.startPh') }}</text>
								<i class="fas fa-chevron-down pick-arrow"></i>
							</view>
						</view>
						<view class="field field-half">
							<text class="field-label">{{ $t('bigData.endStation') }}</text>
							<view class="field-input pick" @tap="pickStation('m','end')">
								<text class="pick-text" :class="{ ph2: !m.end }">{{ m.end || $t('bigData.endPh2') }}</text>
								<i class="fas fa-chevron-down pick-arrow"></i>
							</view>
						</view>
					</view>
					<view class="field-row">
						<view class="field field-half">
							<text class="field-label">{{ $t('bigData.startTime') }}</text>
							<input class="field-input" v-model="m.startTime" placeholder="11:00" placeholder-class="ph" />
						</view>
						<view class="field field-half">
							<text class="field-label">{{ $t('bigData.endTime') }}</text>
							<input class="field-input" v-model="m.endTime" placeholder="11:15" placeholder-class="ph" />
						</view>
					</view>

					<view class="btn-row">
						<view class="btn btn-primary" :class="{ disabled: manualUploading }" @tap="uploadManual">
							<view class="mini-spinner" v-if="manualUploading"></view>
							<i class="fas fa-cloud-arrow-up" v-else></i>
							<text>{{ $t('bigData.submit') }}</text>
						</view>
					</view>
					<text class="upload-hint" v-if="manualMsg">{{ manualMsg }}</text>
				</view>
			</view>
		</view>

		<app-toast ref="toast" />
		<app-action-sheet ref="sheet" />
		<app-time-picker ref="timePick" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'
	// 直接从来源模块导入：经 service/api.js 转出一层时，
	// 页面分包里会拿到 undefined（模块初始化顺序问题）
	import { getRailBigData, getSubwayStatistic, uploadSubwayRecord, uploadSubwayRecords, normalizeTimeParam } from '@/common/big-data.js'
	import { parseTrafArch, summarize } from '@/common/trafarch.js'
	import BikeScene from '@/components/bike-scene/bike-scene.vue'
	import { TU_CITIES } from '@/common/tu-cities.js'
	import { loadCityLines } from '@/common/tu-city-data.js'
	import AppTimePicker from '@/components/app-time-picker/app-time-picker.vue'

	const ARCHIVE_KEY = 'trafarch_archive_v1'

	export default pageAsComponent({
		components: { BikeScene, AppTimePicker },
		data() {
			return {
				tab: 'rail',
				mode: 'file',

				railLoading: false,
				railMsg: '',
				railCode: 0,

				q: { city: '', line: '', start: '', end: '', time: '', timeDisplay: '' },
				statLoading: false,
				statResult: null,
				statMsg: '',

				archive: null,
				tripsOpen: true,   // 行程列表是否展开
				summary: { trips: 0, cities: 0, lines: 0, stations: 0, totalMinutes: 0 },
				uploading: false,
				uploadMsg: '',

				// 城市线路缓存：city → lines[]（按需下载）
				lineCache: {},
				cityLoading: false,

				m: { city: '', line: '', start: '', end: '', startTime: '', endTime: '' },
				manualUploading: false,
				manualMsg: ''
			}
		},
		computed: {
			tabs() {
				return [
					{ key: 'rail', label: $t('bigData.tabRail') },
					{ key: 'subway', label: $t('bigData.tabSubway') }
				]
			},
			/** 折叠时展示最近一条行程，让人知道列表里有什么 */
			nearestText() {
				const list = (this.archive && this.archive.trips) || []
				if (!list.length) return ''
				const t = list[0]
				return `${t.date} ${t.start || '—'} → ${t.end || '—'}`
			},
			/** 待解码的行程数 */
			pendingCount() {
				const list = (this.archive && this.archive.trips) || []
				return list.filter((t) => t.pending).length
			},
			qualityText() {
				const s = this.archive && this.archive.stats
				if (!s) return ''
				const parts = [$t('bigData.qTotal', { n: s.total })]
				if (s.duplicated) parts.push($t('bigData.qDup', { n: s.duplicated }))
				if (s.undecoded) parts.push($t('bigData.qPending', { n: s.undecoded }))
				if (s.unmatched) parts.push($t('bigData.qUnmatched', { n: s.unmatched }))
				return parts.join('，')
			}
		},
		onLoad() {
			this.loadArchive()
			// 先探测铁路板块是否可用：可用就停在铁路，不可用直接落到轨交
			this.initTab()
		},
		methods: {
			switchTab(k) { this.tab = k },
			setMode(k) { this.mode = k },

			/** 清空已导入的行程列表（同时清掉本地缓存） */
			clearArchive() {
				this.archive = null
				this.summary = { trips: 0, cities: 0, lines: 0, stations: 0, totalMinutes: 0 }
				this.uploadMsg = ''
				try { uni.removeStorageSync(ARCHIVE_KEY) } catch (e) {}
			},

			/** 读取上次导入的档案，刷新后仍能看到 */
			loadArchive() {
				try {
					const raw = uni.getStorageSync(ARCHIVE_KEY)
					if (!raw) return
					const obj = typeof raw === 'string' ? JSON.parse(raw) : raw
					if (!obj || !Array.isArray(obj.trips)) return
					this.archive = obj
					this.summary = summarize(obj.trips)
				} catch (e) {}
			},

			/** 「重新查询」：只刷新状态，不自动跳走 */
			async retryRail() {
				const ok = await this.loadRail()
				if (ok) this.toast($t('bigData.railOk'))
			},

			/** 铁路板块：接口未上线时把服务端 msg 原样展示 */
			/**
			 * 决定默认停在哪个板块
			 *
			 * 铁路接口目前还没上线，每次进来都停在空白页得不偿失；
			 * 探测到不可用就直接切到轨道交通。
			 */
			async initTab() {
				const ok = await this.loadRail()
				if (!ok) this.tab = 'subway'
			},

			/**
			 * 查询铁路板块
			 * @returns {Promise<boolean>} 是否可用
			 */
			async loadRail() {
				this.railLoading = true
				this.railMsg = ''
				this.railCode = 0
				try {
					const r = await getRailBigData()
					this.railCode = r.code
					this.railMsg = r.code === 200 ? $t('bigData.railOk') : (r.msg || '')
					return r.code === 200
				} catch (e) {
					return false
				} finally {
					this.railLoading = false
				}
			},

			// ===== 三级联动选择 =====

			/** 取某个表单对象（q 或 m） */
			target(which) {
				return which === 'm' ? this.m : this.q
			},

			/** 选择城市 */
			async pickCity(which) {
				const idx = await this.sheet({
					title: $t('bigData.selectCity'),
					itemList: TU_CITIES
				})
				if (idx < 0) return
				const city = TU_CITIES[idx]
				const t = this.target(which)
				t.city = city
				// 换城市后，线路与站点都要重选
				t.line = ''
				if (t.start !== undefined) t.start = ''
				if (t.end !== undefined) t.end = ''
				// 顺手预取该城市的线路
				this.ensureCity(which)
			},

			/** 载入城市线路（带缓存与并发去重） */
			async ensureCity(which) {
				const t = this.target(which)
				const city = t.city
				if (!city) return []
				if (this.lineCache[city]) return this.lineCache[city]
				this.cityLoading = true
				try {
					const { lines } = await loadCityLines(city)
					this.lineCache[city] = lines
					return lines
				} catch (e) {
					this.toast($t('bigData.cityLoadFail'))
					return []
				} finally {
					this.cityLoading = false
				}
			},

			/**
			 * 选择查询时间
			 *
			 * 用自己实现的滚轮组件（uni 的 picker-view 各端表现不一），
			 * 选完统一转成后端要的 HHmm。
			 */
			async pickQueryTime() {
				const ref = this.$refs.timePick
				if (!ref) return
				const v = await ref.open({
					title: $t('bigData.queryTime'),
					value: this.q.timeDisplay
				})
				if (!v) return
				this.q.timeDisplay = v
				this.q.time = normalizeTimeParam(v)
			},

			/** 选择线路 */
			async pickLine(which) {
				const t = this.target(which)
				if (!t.city) { this.toast($t('bigData.pickCityFirst')); return }
				const lines = await this.ensureCity(which)
				if (!lines.length) return
				// 城际与地铁分开标注，避免混淆
				const labels = lines.map((l) => l.type === 'intercity_rail' ? `${l.name}（${l.label}）` : l.name)
				const idx = await this.sheet({ title: $t('bigData.selectLine'), itemList: labels })
				if (idx < 0) return
				t.line = lines[idx].name
				// 换线路后站点重选
				if (t.start !== undefined) t.start = ''
				if (t.end !== undefined) t.end = ''
			},

			/** 选择站点 */
			async pickStation(which, key) {
				const t = this.target(which)
				if (!t.city) { this.toast($t('bigData.pickCityFirst')); return }
				if (!t.line) { this.toast($t('bigData.pickLineFirst')); return }
				const lines = await this.ensureCity(which)
				const one = lines.find((l) => l.name === t.line)
				if (!one || !one.stations.length) { this.toast($t('bigData.noStations')); return }
				const idx = await this.sheet({ title: $t('bigData.selectStation'), itemList: one.stations })
				if (idx < 0) return
				t[key] = one.stations[idx]
			},

			async doStatistic() {
				const city = this.q.city.trim()
				const line = this.q.line.trim()
				if (!city || !line) { this.toast($t('bigData.needCityLine')); return }
				if (this.q.start.trim() && !this.q.end.trim()) { this.toast($t('bigData.needEnd')); return }
				this.statLoading = true
				this.statResult = null
				this.statMsg = ''
				try {
					const r = await getSubwayStatistic({
						city, line,
						start: this.q.start.trim(),
						end: this.q.end.trim(),
						time: this.q.time
					})
					if (r.code === 200) {
						this.statResult = {
							city: r.data.city || city,
							line: r.data.line || line,
							start: r.data.start || this.q.start.trim(),
							end: r.data.end || this.q.end.trim(),
							yujiStart: r.data.yujiStart || '',
							yujiEnd: r.data.yujiEnd || ''
						}
					} else {
						this.statMsg = r.msg || $t('bigData.statFail')
					}
				} finally {
					this.statLoading = false
				}
			},

			importArchive() {
				// #ifdef H5
				const input = document.createElement('input')
				input.type = 'file'
				input.accept = '.json,application/json'
				input.onchange = () => {
					const f = input.files && input.files[0]
					if (!f) return
					const reader = new FileReader()
					reader.onload = () => this.applyArchive(String(reader.result || ''))
					reader.onerror = () => this.toast($t('bigData.importFail'))
					reader.readAsText(f)
				}
				input.click()
				return
				// #endif

				// #ifndef H5
				try {
					plus.io.chooseFile(
						{ title: $t('bigData.importArchive'), filetypes: ['.json'] },
						(files) => {
							const path = files && files[0]
							if (!path) return
							plus.io.resolveLocalFileSystemURL(path, (entry) => {
								entry.file((file) => {
									const reader = new plus.io.FileReader()
									reader.onloadend = (e) => this.applyArchive(String((e.target && e.target.result) || ''))
									reader.readAsText(file, 'utf-8')
								}, () => this.toast($t('bigData.importFail')))
							}, () => this.toast($t('bigData.importFail')))
						},
						() => {}
					)
				} catch (e) {
					this.toast($t('bigData.importFail'))
				}
				// #endif
			},

			applyArchive(text) {
				let obj = null
				try {
					obj = JSON.parse(text)
				} catch (e) {
					this.toast($t('bigData.importBadJson'))
					return
				}
				if (Array.isArray(obj)) obj = { records: obj }
				if (!obj || !Array.isArray(obj.records)) {
					this.toast($t('bigData.importBadFormat'))
					return
				}
				const { trips, stats } = parseTrafArch(obj)
				this.archive = { trips, stats, exportedAt: obj.exportedAt || '' }
				this.summary = summarize(trips)
				this.tripsOpen = true
				try { uni.setStorageSync(ARCHIVE_KEY, JSON.stringify(this.archive)) } catch (e) {}
				this.toast($t('bigData.importOk', { n: trips.length }))
			},

			async uploadArchive() {
				if (!this.archive || !this.archive.trips.length) return
				this.uploading = true
				this.uploadMsg = ''
				try {
					// 待解码的行程也要上传：带上原始编号，后端还原后即可补全
					const payload = this.archive.trips.map((t) => {
						const one = {
							city: t.city, line: t.line,
							start: t.start, end: t.end,
							startTime: t.startTime, endTime: t.endTime
						}
						if (t.pending) {
							one.pending = true
							one.rawStart = t.rawStart
							one.rawEnd = t.rawEnd
							one.rawLine = t.rawLine
						}
						return one
					})
					const r = await uploadSubwayRecords(payload)
					this.uploadMsg = r.code === 200
						? $t('bigData.uploadOk', { n: payload.length })
						: (r.msg || $t('bigData.uploadFail', { code: r.code }))
				} finally {
					this.uploading = false
				}
			},

			async uploadManual() {
				const m = this.m
				for (const k of ['city', 'line', 'start', 'end', 'startTime', 'endTime']) {
					if (!String(m[k] || '').trim()) { this.toast($t('bigData.fillAll')); return }
				}
				if (!/^\d{1,2}:\d{2}$/.test(m.startTime.trim()) || !/^\d{1,2}:\d{2}$/.test(m.endTime.trim())) {
					this.toast($t('bigData.timeFormat'))
					return
				}
				this.manualUploading = true
				this.manualMsg = ''
				try {
					const r = await uploadSubwayRecord({
						city: m.city.trim(),
						line: m.line.trim(),
						start: m.start.trim(),
						end: m.end.trim(),
						startTime: m.startTime.trim(),
						endTime: m.endTime.trim()
					})
					this.manualMsg = r.code === 200
						? $t('bigData.manualOk')
						: (r.msg || $t('bigData.uploadFail', { code: r.code }))
					if (r.code === 200) {
						this.m = { city: '', line: '', start: '', end: '', startTime: '', endTime: '' }
					}
				} finally {
					this.manualUploading = false
				}
			},

			toast(msg) {
				const t = this.$refs.toast
				if (t && t.show) t.show(msg)
				else uni.showToast({ title: msg, icon: 'none' })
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

	.seg {
		display: flex;
		background: var(--card);
		border-radius: 11px;
		padding: 3px;
		margin-bottom: 14px;
	}
	.seg-item {
		flex: 1;
		text-align: center;
		padding: 9px 0;
		border-radius: 9px;
		font-size: 14px;
		color: var(--secondary);
		&.on { background: var(--theme); color: #fff; font-weight: 600; }
	}

	.card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 14px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
	}
	.card-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	.card-icon { font-size: 14px; color: var(--theme-text); }
	.card-title { font-size: 15px; font-weight: 600; color: var(--label); flex: 1; }
	.card-desc {
		display: block;
		font-size: 12.5px;
		line-height: 1.6;
		color: var(--secondary);
		margin-bottom: 12px;
	}

	.rail-card { display: flex; flex-direction: column; align-items: center; }
	.rail-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 6px 0 14px;
		width: 100%;
	}
	.state-text { font-size: 13.5px; color: var(--label); text-align: center; line-height: 1.5; }
	.state-code { font-size: 11.5px; color: var(--secondary); }

	.field { margin-bottom: 11px; }
	.field-half { flex: 1; min-width: 0; }
	.field-row { display: flex; gap: 10px; }
	.field-label {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		margin-bottom: 5px;
	}
	.field-input {
		width: 100%;
		box-sizing: border-box;
		height: 40px;
		border-radius: 9px;
		background: var(--bg);
		padding: 0 12px;
		font-size: 14px;
		color: var(--text);
	}
	.ph { color: var(--secondary); }

	/* 选择器样式 */
	.pick {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}
	.pick-text {
		font-size: 14px;
		color: var(--text);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		&.ph2 { color: var(--secondary); }
	}
	.pick-arrow { font-size: 10px; color: var(--secondary); flex: 0 0 auto; margin-left: 6px; }

	.loading-line {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		padding: 4px 0 2px;
	}
	.loading-text { font-size: 12px; color: var(--secondary); }

	.btn-row { display: flex; gap: 10px; margin-top: 6px; width: 100%; }
	.btn {
		flex: 1;
		height: 42px;
		border-radius: 10px;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 7px;
		font-size: 14px;
		font-weight: 600;
		i { font-size: 13px; }
		&.disabled { opacity: .55; }
	}
	.btn-primary { background: var(--theme); color: #fff; }
	.btn-clear { flex: 0 0 96px; }
	.btn-ghost {
		background: var(--bg);
		color: var(--theme-text);
		border: 1px solid var(--theme-border);
	}

	.mini-spinner {
		width: 13px;
		height: 13px;
		border: 2px solid rgba(255, 255, 255, .4);
		border-top-color: #fff;
		border-radius: 50%;
		animation: bd-spin .8s linear infinite;
		&.dark {
			border-color: rgba(128,128,128,.3);
			border-top-color: var(--theme);
		}
	}
	@keyframes bd-spin { to { transform: rotate(360deg); } }

	.mode-row { display: flex; gap: 10px; margin-bottom: 14px; }
	.mode {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 13px 6px;
		border-radius: 11px;
		background: var(--bg);
		border: 1.5px solid transparent;
		i { font-size: 17px; color: var(--secondary); }
		&.on {
			background: var(--theme-soft);
			border-color: var(--theme);
			i { color: var(--theme-text); }
			.mode-text { color: var(--theme-text); font-weight: 600; }
		}
	}
	.mode-text { font-size: 12.5px; color: var(--secondary); }

	.file-pick {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		padding: 24px 0;
		border-radius: 11px;
		border: 1.5px dashed var(--theme-border);
		background: var(--bg);
		i { font-size: 22px; color: var(--theme-text); }
	}
	.file-pick-text { font-size: 13px; color: var(--theme-text); }

	.stat-result {
		margin-top: 14px;
		padding: 14px;
		border-radius: 11px;
		background: var(--theme-softer);
	}
	.sr-row { display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 7px; }
	.sr-k { color: var(--secondary); }
	.sr-v { color: var(--label); font-weight: 500; }
	.sr-time {
		display: flex;
		align-items: center;
		justify-content: space-around;
		margin-top: 10px;
		padding-top: 11px;
		border-top: 1px dashed var(--theme-border);
	}
	.sr-t { display: flex; flex-direction: column; align-items: center; gap: 3px; }
	.sr-t-label { font-size: 11.5px; color: var(--secondary); }
	.sr-t-val { font-size: 22px; font-weight: 700; color: var(--theme-text); }
	.sr-arrow { font-size: 13px; color: var(--secondary); }

	.stat-error {
		margin-top: 12px;
		padding: 11px 13px;
		border-radius: 10px;
		background: var(--bg);
		font-size: 13px;
		color: var(--secondary);
		line-height: 1.5;
	}

	.archive-done { margin-top: 14px; }
	.stat-grid { display: flex; gap: 8px; margin-bottom: 12px; }
	.sg-item {
		flex: 1;
		background: var(--bg);
		border-radius: 10px;
		padding: 11px 4px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 2px;
	}
	.sg-num { font-size: 19px; font-weight: 700; color: var(--theme-text); }
	.sg-label { font-size: 11px; color: var(--secondary); }

	.trip-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 0 8px;
		border-top: 1px solid var(--separator);
		margin-top: 10px;
	}
	.trip-head-title { font-size: 13px; color: var(--label); font-weight: 500; }
	.trip-head-arrow { font-size: 11px; color: var(--secondary); }
	.trip-collapsed {
		padding: 10px 12px;
		border-radius: 9px;
		background: var(--bg);
		text-align: center;
	}
	.trip-collapsed-text { font-size: 12px; color: var(--secondary); }

	.trip { padding: 11px 0; border-top: 1px solid var(--separator); }
	.trip.pending .trip-start, .trip.pending .trip-end { color: var(--secondary); }
	.trip-tag {
		font-size: 10.5px;
		color: #B8860B;
		background: rgba(224, 161, 0, .12);
		padding: 1px 6px;
		border-radius: 5px;
		margin-left: auto;
	}
	.pending-hint {
		display: flex;
		align-items: flex-start;
		gap: 7px;
		padding: 9px 11px;
		margin-bottom: 4px;
		border-radius: 9px;
		background: rgba(224, 161, 0, .1);
		i { font-size: 12px; color: #C99A00; margin-top: 2px; flex: 0 0 12px; }
	}
	.pending-text { font-size: 11.5px; line-height: 1.6; color: #8A6300; flex: 1; }
	.trip-od {
		display: flex;
		align-items: center;
		gap: 7px;
		font-size: 14.5px;
		color: var(--label);
		font-weight: 500;
	}
	.trip-arrow { font-size: 10px; color: var(--secondary); }
	.trip-meta {
		display: flex;
		justify-content: space-between;
		margin-top: 4px;
		font-size: 11.5px;
		color: var(--secondary);
	}

	.quality {
		margin-top: 10px;
		padding: 9px 11px;
		border-radius: 9px;
		background: var(--bg);
	}
	.quality-text { font-size: 11.5px; line-height: 1.6; color: var(--secondary); }

	.upload-hint {
		display: block;
		margin-top: 10px;
		font-size: 12.5px;
		color: var(--secondary);
		text-align: center;
		line-height: 1.5;
	}
</style>
