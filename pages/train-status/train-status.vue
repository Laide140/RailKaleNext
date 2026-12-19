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
			<button class="search-btn" @tap="search" :loading="loading">{{ $t('common.query') }}</button>
		</view>

		<!-- 日期（时刻表日期，默认今天） -->
		<view class="date-row">
			<text class="date-label">{{ $t('train.departDate') }}</text>
			<view class="date-value" @tap="pickDate">{{ shortDate }}</view>
		</view>

		<!-- 加载中 -->
		<view class="loading-state" v-if="loading && !stops.length">
			<view class="loading-spinner"></view>
			<text>{{ $t('train.querying') }}</text>
		</view>

		<!-- 结果：G1次正晚点 + 每站卡片 -->
		<template v-if="!loading && stops.length">
			<view class="head">
				<text class="head-title">{{ trainNo }} {{ $t('train.statusTitle') }}</text>
				<text class="head-refresh" v-if="refreshingTime">{{ refreshingTime }}</text>
			</view>

			<view class="stop-list">
				<view
					class="stop-card"
					v-for="(s, i) in stops"
					:key="i"
					:hover-class="'stop-card-hover'"
					@tap="openStation(s)"
				>
					<view class="stop-main">
						<text class="stop-name">{{ s.station_name }}</text>
						<text class="stop-times">{{ s.arrive_time || '—' }} / {{ s.depart_time || '—' }}</text>
					</view>
					<view class="stop-right">
						<text class="stop-badge" :class="badgeClass(s)">{{ badgeText(s) }}</text>
						<i class="fas fa-chevron-right stop-arrow"></i>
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
	import { getTrainTimeTable } from '@/service/api.js'
	import { getTrainStatus } from '@/service/api.js'

	export default pageAsComponent({
		data() {
			return {
				train: '',
				date: '',
				loading: false,
				searched: false,
				stops: [],
				refreshingTime: ''
			}
		},
		computed: {
			trainNo() {
				return String(this.train || '').trim().toUpperCase()
			},
			shortDate() {
				return this.date || ''
			}
		},
		onLoad() {
			this.date = todayStr()
		},
		methods: {
			async search() {
				const no = this.trainNo
				if (!no) {
					this.toast($t('msg.enterQuery'))
					return
				}
				this.loading = true
				this.searched = false
				try {
					const res = await getTrainTimeTable(no, this.date)
					const list = (res && res.data && res.data.stops) || []
					this.stops = list
					this.searched = true
					// 并行查每站的晚点状态
					await this.loadAllStatus()
				} catch (e) {
					this.stops = []
					this.toast($t('msg.queryFailed'))
				} finally {
					this.loading = false
				}
			},

			/** 给每一站查正晚点 */
			async loadAllStatus() {
				const no = this.trainNo
				const tasks = this.stops.map((s) => {
					return getTrainStatus(s.station_name, no, { date: this.date })
						.then((r) => {
							this.$set(s, 'status', r)
						})
						.catch(() => {
							this.$set(s, 'status', null)
						})
				})
				await Promise.all(tasks)
				this.refreshingTime = new Date().toTimeString().slice(0, 8)
			},

			/** 状态文案 */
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

			/** 点站卡片：进车站查询 */
			openStation(s) {
				uni.navigateTo({
					url: `/pages/station-query/station-query?name=${encodeURIComponent(s.station_name)}`
				})
			},

			pickDate() {
				this.$refs.datePick.open(this.date, (d) => {
					this.date = d
				})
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

	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 10px;
	}
	.head-title { font-size: 17px; font-weight: 700; color: var(--text); }
	.head-refresh { font-size: 11px; color: var(--secondary); }

	.stop-list { display: flex; flex-direction: column; gap: 8px; }
	.stop-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 14px 16px;
		background: var(--card);
		border-radius: 14px;
	}
	.stop-card-hover { opacity: 0.75; }
	.stop-main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
	.stop-name { font-size: 15px; font-weight: 600; color: var(--text); }
	.stop-times { font-size: 12px; color: var(--secondary); }

	.stop-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
	.stop-badge {
		font-size: 12px;
		font-weight: 600;
		padding: 3px 8px;
		border-radius: 6px;
		background: transparent;
		&.ok { color: #34c759; background: rgba(52,199,89,0.12); }
		&.early { color: #34c759; background: rgba(52,199,89,0.12); }
		&.late { color: #ff3b30; background: rgba(255,59,48,0.12); }
	}
	.stop-arrow { font-size: 12px; color: var(--secondary); }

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
