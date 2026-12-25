<template>
	<view class="page" :style="themeStyle">

		<!-- 查询框 -->
		<view class="search-box">
			<text class="search-label">{{ $t('train.trainNo') }}</text>
			<input
				class="search-input"
				v-model="train"
				:placeholder="$t('train.trainExample2')"
				@confirm="search"
			/>
			<app-button class="search-btn" @tap="search" :loading="loading">{{ $t('train.queryBtn') }}</app-button>
		</view>

		<!-- 查询模式：到达 / 出发 -->
		<view class="mode-row">
			<text class="mode-label">{{ $t('train.statusMode') }}</text>
			<view class="mode-tabs">
				<view class="mode-tab" :class="{ active: cxlx === 0 }" @tap="setMode(0)">{{ $t('train.statusArrive') }}</view>
				<view class="mode-tab" :class="{ active: cxlx === 1 }" @tap="setMode(1)">{{ $t('train.statusDepart') }}</view>
			</view>
		</view>

		<!-- 发车日期 -->
		<view class="date-row">
			<text class="date-label">{{ $t('train.departDate') }}</text>
			<view class="date-value" @tap="pickDate">{{ shortDate }}</view>
		</view>

		<!-- 选中车站的正晚点大字 -->
		<view class="picked-status" v-if="picked">
			<text class="picked-name">{{ picked.station_name }}</text>
			<text class="picked-value" :class="badgeClass(picked)">{{ bigStatusText(picked) }}</text>
		</view>

		<!-- 加载中 -->
		<view class="loading-state" v-if="loading && !stops.length">
			<view class="loading-spinner"></view>
			<text>{{ $t('train.querying') }}</text>
		</view>

		<!-- 结果：G1次正晚点 + 车站卡片列表（100% 还原车站详情页卡片） -->
		<template v-if="!loading && stops.length">
			<view class="head">
				<text class="head-title">{{ trainNo }}{{ $t('train.statusTitle') }}</text>
				<text class="head-tip" v-if="!picked">{{ $t('train.clickCardHint') }}</text>
			</view>

			<view class="card-list">
				<view
					class="station-card"
					v-for="(s, i) in stops"
					:key="i"
					:class="{ picked: picked && picked.station_name === s.station_name }"
					@tap="openStation(s)"
				>
					<!-- 头部：路局 logo + 站名/类型/英文 -->
					<view class="card-head">
						<view class="head-group">
							<image
								class="bureau-logo"
								v-if="bureauLogoSrc(s)"
								:src="bureauLogoSrc(s)"
								mode="aspectFit"
							></image>
							<view class="head-main">
								<view class="name-row">
									<text class="station-name">{{ s.station_name }}</text>
									<text
										class="type-badge"
										v-for="(t, ti) in (s._type || [])"
										:key="ti"
										:style="badgeStyle(t)"
									>{{ typeLabel(t) }}</text>
								</view>
								<text class="station-city">{{ cityLine(s) }}</text>
							</view>
						</view>
					</view>

					<!-- 底部：电报码/拼音简拼 + 所属路局 -->
					<view class="card-foot">
						<text class="foot-code">{{ s._pinyinTriple }}/-{{ s._telecode }}</text>
						<text class="foot-bureau">{{ s._bureauText }}</text>
					</view>
				</view>
			</view>
		</template>

		<view class="empty-state" v-if="!loading && searched && !stops.length">
			<text>{{ $t('train.noTimetable') }}</text>
		</view>

		<app-toast ref="toast" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'
	import { getTrainTimeTable, getTrainStatus, getStationByTelecode, BUREAU_CODES } from '@/service/api.js'
	import { getTelecode } from '@/common/station.js'

	// 省会城市表：用于拼接「省份+城市」的展示文案
	const PROVINCE_CAPITALS = {
		'北京': '北京', '天津': '天津', '上海': '上海', '重庆': '重庆',
		'石家庄': '石家庄', '太原': '太原', '呼和浩特': '呼和浩特',
		'沈阳': '沈阳', '长春': '长春', '哈尔滨': '哈尔滨',
		'南京': '南京', '杭州': '杭州', '合肥': '合肥', '福州': '福州',
		'南昌': '南昌', '济南': '济南', '郑州': '郑州', '武汉': '武汉',
		'长沙': '长沙', '广州': '广州', '南宁': '南宁', '海口': '海口',
		'成都': '成都', '贵阳': '贵阳', '昆明': '昆明', '拉萨': '拉萨',
		'西安': '西安', '兰州': '兰州', '西宁': '西宁', '银川': '银川',
		'乌鲁木齐': '乌鲁木齐', '香港': '香港', '澳门': '澳门',
		'台北': '台北'
	}

	function todayStr() {
		const d = new Date()
		const p = (n) => String(n).padStart(2, '0')
		return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
	}

	export default pageAsComponent({
		data() {
			return {
				train: '',
				date: '',
				cxlx: 0,          // 0=到达时间 1=出发时间
				loading: false,
				searched: false,
				stops: [],
				picked: null
			}
		},
		computed: {
			trainNo() {
				return String(this.train || '').trim().toUpperCase()
			},
			shortDate() {
				const d = this.date || ''
				const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d)
				if (!m) return d || $t('travel.pickDate')
				const nowYear = String(new Date().getFullYear())
				return m[1] === nowYear ? $t('date.md', { m: +m[2], d: +m[3] }) : `${m[1]}-${m[2]}-${m[3]}`
			}
		},
		onLoad() {
			this.date = todayStr()
		},
		methods: {
			async pickDate() {
				const v = await this.datePick({ value: this.date, title: $t('train.departDate') })
				if (!v || v === this.date) return
				this.date = v
				if (this.trainNo) this.search()
			},

			/** 切换到达/出发模式 */
			setMode(v) {
				if (this.cxlx === v) return
				this.cxlx = v
				if (this.stops.length) {
					this.picked = null
					this.loadAllStatus()
				}
			},

			async search() {
				const no = this.trainNo
				if (!no) {
					this.toast($t('msg.enterQuery'))
					return
				}
				this.loading = true
				this.searched = false
				this.picked = null
				try {
					const res = await getTrainTimeTable(no, this.date)
					const list = (res && res.data && res.data.stops) || []
					this.stops = list
					this.searched = true
					await this.loadAllStatus()
				} catch (e) {
					this.stops = []
					this.toast($t('msg.queryFailed'))
				} finally {
					this.loading = false
				}
			},

			/** 给每一站查正晚点 + 车站详情（路局/电报码/英文名） */
			async loadAllStatus() {
				const no = this.trainNo
				await Promise.all(this.stops.map(async (s) => {
					await Promise.all([
						(async () => {
							try {
								const r = await getTrainStatus(s.station_name, no, { cxlx: this.cxlx, date: this.date })
								this.$set(s, 'status', r)
							} catch (e) {
								this.$set(s, 'status', null)
							}
						})(),
						this.loadStationDetail(s)
					])
				}))
			},

			/** 取车站详情（路局/电报码/英文名/省市/类型） */
			async loadStationDetail(s) {
				const name = String(s.station_name || '').trim()
				if (!name) return
				try {
					let tc = ''
					try { tc = await getTelecode(name) } catch (e) {}
					const d = tc ? await getStationByTelecode(tc) : null
					if (d) {
						this.$set(s, '_pinyinTriple', d.pinyinTriple || '')
						this.$set(s, '_telecode', d.telecode || tc || '')
						this.$set(s, '_bureau', d.bureau || '')
						this.$set(s, '_province', d.province || '')
						this.$set(s, '_city', d.city || '')
						this.$set(s, '_pinyin', d.pinyin || '')
						this.$set(s, '_type', d.type || [])
					} else {
						this.$set(s, '_telecode', tc || '')
					}
				} catch (e) {
					this.$set(s, '_telecode', '')
				}
				let bt = ''
				if (s._bureau) bt = $t('station.bureauBelong', { bureau: s._bureau, belong: s._bureau })
				this.$set(s, '_bureauText', bt)
			},

			/** 路局 logo 地址 */
			bureauLogoSrc(s) {
				if (!s || !s._bureau) return ''
				const code = BUREAU_CODES[s._bureau]
				if (!code) return ''
				return `/static/bureaus/${code}.jpg`
			},

			/** 城市行：省份+城市 / 英文名 */
			cityLine(s) {
				const rawProvince = String(s._province || '').trim()
				const rawCity = String(s._city || '').trim()
				const city = (rawCity || rawProvince).replace(/市$/, '')
				const provName = rawProvince.replace(/省|市|自治区|特别行政区|壮族|回族|维吾尔|自治州/g, '')
				let cn
				if (/特别行政区$/.test(rawProvince) || city === '香港' || city === '澳门') {
					cn = city + '特别行政区'
				} else if (PROVINCE_CAPITALS[city]) {
					cn = city + '市'
				} else if (!provName || provName === city) {
					cn = city + '市'
				} else {
					cn = provName + city
				}
				const en = s._pinyin ? (s._pinyin.charAt(0).toUpperCase() + s._pinyin.slice(1)) : ''
				return en ? `${cn} / ${en}` : cn
			},

			typeLabel(t) {
				const map = { '客': $t('station.passenger'), '高': $t('station.highSpeed'), '货': $t('station.freight') }
				return map[t] || t
			},

			badgeStyle(t) {
				const map = { '客': '#1E6FD9', '高': '#D64545', '货': '#E0A100' }
				const c = map[t] || '#7A7A7A'
				return `background:${c};color:#fff;`
			},

			/** 状态文案：正点 / 早点xx分钟 / 晚点xx分钟 */
			badgeText(s) {
				const st = s.status
				if (!st) return ''
				if (st.type === 'late') return '晚点' + st.time + '分钟'
				if (st.type === 'early') return '早点' + st.time + '分钟'
				if (st.time == null) return '—'
				return '正点'
			},

			badgeClass(s) {
				const st = s.status
				if (!st) return ''
				if (st.type === 'late') return 'late'
				if (st.type === 'early') return 'early'
				return 'ok'
			},

			/** 大字状态：正点 / 晚点xx分钟 / 早点xx分钟 */
			bigStatusText(s) {
				const st = s.status
				if (!st || st.time == null) return $t('train.noStatusData')
				if (st.type === 'late') return '晚点' + st.time + '分钟'
				if (st.type === 'early') return '早点' + st.time + '分钟'
				return '正点'
			},

			/** 点车站卡片：选中并显示大字正晚点 */
			openStation(s) {
				this.picked = s
			},

			toast(msg, icon, dur) {
				this.$refs.toast.show(msg, icon, dur)
			}
		}
	})
</script>

<style lang="scss">
	.page { font-family: var(--font); -webkit-font-smoothing: antialiased; padding: 16px; }

	.search-box {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 12px 14px;
		background: var(--card);
		border-radius: 12px;
		margin-bottom: 10px;
	}
	.search-label { font-size: 13px; color: var(--secondary); white-space: nowrap; }
	.search-input { flex: 1; font-size: 15px; color: var(--text); }
	.search-btn {
		font-size: 13px;
		color: #fff;
		background: var(--theme);
		border-radius: 8px;
		padding: 6px 14px;
		line-height: 1.2;
	}

	/* 查询模式：到达 / 出发 */
	.mode-row {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 14px;
		background: var(--card);
		border-radius: 12px;
		margin-bottom: 10px;
	}
	.mode-label { font-size: 13px; color: var(--secondary); white-space: nowrap; }
	.mode-tabs { display: flex; gap: 8px; flex: 1; }
	.mode-tab {
		flex: 1;
		text-align: center;
		font-size: 13px;
		padding: 6px 0;
		border-radius: 8px;
		color: var(--secondary);
		background: var(--card2);
		&.active {
			color: #fff;
			background: var(--theme);
			font-weight: 600;
		}
	}

	.date-row {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 10px 14px;
		background: var(--card);
		border-radius: 12px;
		margin-bottom: 12px;
	}
	.date-label { font-size: 13px; color: var(--secondary); }
	.date-value { font-size: 14px; color: var(--text); font-weight: 600; }

	/* 选中站的正晚点大字 */
	.picked-status {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		padding: 16px 14px;
		margin-bottom: 12px;
		background: var(--card);
		border-radius: 12px;
	}
	.picked-name { font-size: 14px; color: var(--secondary); }
	.picked-value {
		font-size: 26px;
		font-weight: 700;
		&.ok { color: #34c759; }
		&.early { color: #34c759; }
		&.late { color: #ff3b30; }
	}

	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 10px;
	}
	.head-title { font-size: 17px; font-weight: 700; color: var(--text); }
	.head-tip { font-size: 11px; color: var(--secondary); }

	/* 车站卡片：与车站详情页 station-card 100% 一致 */
	.card-list { display: flex; flex-direction: column; gap: 12px; }
	.station-card {
		background: #fff;
		border-radius: 14px;
		overflow: hidden;
		box-shadow: 0 2px 10px rgba(17, 69, 152, 0.05);
	}
	.station-card.picked {
		box-shadow: 0 0 0 2px var(--theme), 0 2px 10px rgba(17, 69, 152, 0.05);
	}
	.card-head {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 18px 16px 12px;
	}
	.head-group { display: flex; align-items: center; }
	.bureau-logo {
		width: 46px;
		height: 46px;
		margin-right: 12px;
		flex-shrink: 0;
	}
	.name-row { display: flex; align-items: center; gap: 6px; }
	.type-badge {
		display: inline-block;
		padding: 2px 6px;
		border-radius: 4px;
		font-size: 11px;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;
	}
	.head-main { display: flex; flex-direction: column; align-items: flex-start; }
	.station-name { font-size: 22px; font-weight: 700; color: #1A1A1A; line-height: 1.4; }
	.station-city { font-size: 12.5px; color: #6B7280; line-height: 1.55; }
	.station-en { font-size: 12.5px; color: #6B7280; line-height: 1.5; }

	.card-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0 12px 12px;
		padding: 9px 13px;
		background: var(--theme-soft);
		border-radius: 10px;
	}
	.foot-code {
		font-size: 12.5px;
		color: var(--theme-text);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.foot-bureau { font-size: 12px; color: var(--theme-text); opacity: 0.75; }

	.loading-state {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 10px;
		padding: 40px 0;
		color: var(--secondary);
	}
	.loading-spinner {
		width: 20px; height: 20px;
		border: 2px solid var(--theme);
		border-top-color: transparent;
		border-radius: 50%;
		animation: spin 0.8s linear infinite;
	}
	@keyframes spin { to { transform: rotate(360deg); } }

	.empty-state { text-align: center; padding: 40px 0; color: var(--secondary); font-size: 14px; }
</style>
