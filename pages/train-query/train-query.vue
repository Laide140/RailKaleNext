<template>
	<view class="page" :style="themeStyle">

		<!-- 搜索表单 -->
		<view class="search-form">
			<view class="form-row">
				<view class="form-item">
					<text class="form-label">{{ $t('train.departStation') }}</text>
					<input class="form-input" v-model="from" :placeholder="$t('ph.beijingSouth')" @confirm="swapStation" />
				</view>
				<view class="swap-btn" @tap="swapStation">
					<text>⇄</text>
				</view>
				<view class="form-item">
					<text class="form-label">{{ $t('train.arriveStation') }}</text>
					<input class="form-input" v-model="to" :placeholder="$t('ph.shanghaiHongqiao')" @confirm="searchTrains" />
				</view>
			</view>
			<view class="form-row date-row">
				<view class="form-item date-item">
					<text class="form-label">{{ $t('travel.date') }}</text>
					<view class="date-picker" @tap="pickDate">{{ date }}</view>
				</view>
				<app-button class="search-btn" @tap="searchTrains" :loading="loading">{{ $t('train.query') }}</app-button>
			</view>
			<!-- 同城匹配：默认勾选（API 返回同城车次），取消勾选时只保留时刻表含所选两站的车次 -->
			<view class="city-match-row" @tap="toggleCityMatch">
				<view class="city-checkbox" :class="{ checked: cityMatch }">
					<i class="fas fa-check" v-if="cityMatch"></i>
				</view>
				<text class="city-match-label">{{ $t('train.cityMatch') }}</text>
			</view>
		</view>

		<!-- 查询结果 -->
		<view class="result-section" v-if="searched">
			<view class="result-header">
				<text class="result-route">{{ result.from }} → {{ result.to }}</text>
				<text class="result-date">{{ result.date }}</text>
			</view>
			<view class="result-count" v-if="result.total !== undefined">
				{{ $t('train.foundCount') }} <text class="count-num">{{ result.total }}</text> {{ $t('station.trainCount') }}
			</view>
			<view class="train-list" v-if="trains.length > 0">
				<!-- v-for 用 template 包裹，让「车次行 + 时刻表」共享同一个作用域 -->
				<template v-for="(train, index) in trains">
				<view class="train-card" :key="'r' + index"
					@tap="goTrainDetail(train.trainNo)">
					<view class="train-header">
						<text class="train-no">{{ train.trainNo }}</text>
						<text class="train-duration">{{ train.duration }}</text>
					</view>
					<view class="train-stations">
						<view class="station-item">
							<view class="station-badge origin">{{ $t('train.originShort') }}</view>
							<view class="station-dot"></view>
							<text class="station-name">{{ train.fromStation }}</text>
						</view>
						<view class="station-line"></view>
						<view class="station-item">
							<text class="station-name">{{ train.toStation }}</text>
							<view class="station-dot arrival"></view>
							<view class="station-badge terminal">{{ $t('train.terminusShort') }}</view>
						</view>
					</view>
					<view class="train-time">
						<text class="time-value">{{ train.fromTime }}</text>
						<text class="time-sep">→</text>
						<text class="time-value">{{ train.toTime }}</text>
						<!-- 展开/收起该车次时刻表 -->
						<view
							class="train-expand"
							:class="{ open: expandedTrain === train.trainNo }"
							@tap.stop="toggleDetail(train)"
						>
							<i class="fas fa-chevron-down"></i>
						</view>
					</view>
					<!-- 余票信息（仅显示有票的席别） -->
					<view class="ticket-row" v-if="availableSeats(train).length">
						<text class="ticket-label">{{ $t('train.leftTickets') }}</text>
						<view class="ticket-tags">
							<view class="ticket-tag" v-for="(seat, i) in availableSeats(train)" :key="i">
								<text class="ticket-name">{{ seat.name }}</text>
								<text class="ticket-value">{{ seat.value }}</text>
							</view>
						</view>
					</view>
				</view>
				<!-- 展开的时刻表：该车次经停站 -->
				<view class="train-detail" :key="'d' + index" v-if="expandedTrain === train.trainNo">
					<view class="loading-inline" v-if="detailLoading">{{ $t('common.loading') }}</view>
					<view class="empty-inline" v-else-if="!detailStops.length">{{ $t('train.noTimetable') }}</view>
					<template v-else>
						<view class="detail-stop" v-for="(st, si) in detailStops" :key="si">
							<text class="ds-no">{{ st.station_no }}</text>
							<!-- 站名可点：跳车站查询 -->
							<text
								class="ds-name tappable"
								:class="{ now: isCurrentStation(st.station_name) }"
								@tap.stop="goStationQuery(st.station_name)"
							>{{ st.station_name }}</text>
							<!-- 到/开分开写，避免「06:00 / 06:03」被误读成耗时 -->
							<text class="ds-time">
								<text v-if="st.arrive_time" class="ds-arr">{{ st.arrive_time }} 到</text>
								<text v-if="st.depart_time && st.depart_time !== st.arrive_time" class="ds-dep">{{ st.depart_time }} 开</text>
								<text v-if="!st.arrive_time && !st.depart_time">—</text>
							</text>
						</view>
					</template>
				</view>
				</template>
			</view>
			<view class="empty-state" v-if="trains.length === 0 && !loading">
				<text>未查询到车次信息</text>
			</view>
			<view class="elapsed" v-if="result.elapsed">
				查询耗时: {{ result.elapsed }}
			</view>
		</view>
		<app-toast ref="toast" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getTrains, getLeftTickets, getTrainTimeTable } from '@/service/api.js'
	import { getName, resolveTelecode } from '@/common/station.js'

	// 席别 显示顺序 & 中文名
	const SEAT_TYPES = [
		{ key: 'businessSeat', name: $t('seat.business') },
		{ key: 'premiumFirstClass', name: $t('seat.premiumFirst') },
		{ key: 'firstClass', name: $t('seat.first') },
		{ key: 'secondClass', name: $t('seat.second') },
		{ key: 'advancedSleeper', name: '高级软卧' },
		{ key: 'softSleeper', name: $t('seat.softSleeper') },
		{ key: 'hardSleeper', name: $t('seat.hardSleeper') },
		{ key: 'softSeat', name: '软座' },
		{ key: 'hardSeat', name: $t('seat.hardSeat') },
		{ key: 'noSeat', name: $t('seat.noSeat') },
		{ key: 'other', name: $t('idType.qt') }
	]

	/** 按车次号去重（保留第一次出现的） */
	function dedupeByTrainNo(list) {
		const seen = new Set()
		const out = []
		for (const t of list) {
			if (!t || !t.trainNo) continue
			if (seen.has(t.trainNo)) continue
			seen.add(t.trainNo)
			out.push(t)
		}
		return out
	}

	/** 站名比较：忽略「站」后缀与空白 */
	function sameStation(a, b) {
		const norm = (x) => String(x || '').trim().replace(/站$/, '')
		return norm(a) === norm(b)
	}

	export default pageAsComponent({
		data() {
			return {
				from: '',
				to: '',
				date: '',
				loading: false,
				searched: false,
				result: {},
				trains: [],
				seatMap: {},       // key: trainNo|fromTime|toTime → { seatKey: value }
				cityMatch: true,     // 同城匹配（默认勾选）
				_rawTrains: [],      // API 原始结果（未过滤）
				expandedTrain: '',  // 当前展开时刻表的车次号
				detailStops: [],    // 展开车次的经停站
				detailLoading: false,
			}
		},
		onLoad() {
			const d = new Date()
			this.date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
		},
		methods: {
			swapStation() {
				const tmp = this.from
				this.from = this.to
				this.to = tmp
			},
			async pickDate() {
				const v = await this.datePick({ value: this.date, title: $t('travel.rideDate') })
				if (v) this.date = v
			},
			/** 切换同城匹配 */
			toggleCityMatch() {
				this.cityMatch = !this.cityMatch
				if (this.searched && this.trains.length) {
					// 已经在结果页：按新模式重新处理（保留原始结果）
					this.applyCityMatch()
				}
			},

			/**
			 * 按同城匹配开关处理车次列表：
			 *   勾选：直接去重相同车次（API 已返回同城车次）
			 *   不勾选：只保留时刻表里同时含所选出发站与到达站的车次，再去重
			 */
			async applyCityMatch() {
				const raw = this._rawTrains || []
				if (!raw.length) return

				if (this.cityMatch) {
					this.trains = dedupeByTrainNo(raw)
					return
				}

				// 不勾选：逐趟拿时刻表，看是否含所选站
				const fromName = this.from.trim()
				const toName = this.to.trim()
				const filtered = []
				for (const t of raw) {
					try {
						const tt = await getTrainTimeTable(t.trainNo, this.date)
						const stops = (tt && tt.data && tt.data.stops) || []
						const hasFrom = stops.some((st) => sameStation(st.station_name, fromName))
						const hasTo = stops.some((st) => sameStation(st.station_name, toName))
						if (hasFrom && hasTo) filtered.push(t)
					} catch (e) {}
				}
				this.trains = dedupeByTrainNo(filtered)
			},

			async searchTrains() {
				if (!this.from.trim()) {
					this.toast($t('msg.enterDepartStation'))
					return
				}
				if (!this.to.trim()) {
					this.toast($t('msg.enterArriveStation'))
					return
				}
				this.loading = true
				this.searched = true
				try {
					const fromVal = this.from.trim()
					const toVal = this.to.trim()
					const res = await getTrains(fromVal, toVal, this.date)
					if (res.success) {
						this.result = res
						const list = res.trains || []
						const mapped = await Promise.all(list.map(async (train) => ({
							...train,
							fromStation: (await getName(train.fromStation)) || train.fromStation,
							toStation: (await getName(train.toStation)) || train.toStation
						})))
						this._rawTrains = mapped
						await this.applyCityMatch()
						// 并行获取余票信息
						this.fetchLeftTickets(fromVal, toVal)
					} else {
						this.trains = []
						this.seatMap = {}
						this.toast($t('msg.queryFailed'))
					}
				} catch (err) {
					this.trains = []
					this.seatMap = {}
					this.toast($t('msg.networkAbnormal'))
				} finally {
					this.loading = false
				}
			},
			// 解析出发/到达站为电报码并请求余票
			async fetchLeftTickets(fromVal, toVal) {
				try {
					const [fromTc, toTc] = await Promise.all([
						resolveTelecode(fromVal),
						resolveTelecode(toVal)
					])
					const fromCode = fromTc.telecode
					const toCode = toTc.telecode
					if (!fromCode || !toCode) return
					const { success, trains } = await getLeftTickets(fromCode, toCode, this.date)
					if (!success || !Array.isArray(trains)) return
					const map = {}
					for (const t of trains) {
						if (!t.seats) continue
						const key = `${t.trainNo}|${t.fromTime}|${t.toTime}`
						map[key] = t.seats
					}
					this.seatMap = map
				} catch (e) {
					// 余票查询失败不影响车次展示
					console.error($t('msg.ticketQueryFailed'), e)
				}
			},
			// 返回某车次"非--"的席别
			availableSeats(train) {
				const key = `${train.trainNo}|${train.fromTime}|${train.toTime}`
				const seats = this.seatMap[key]
				if (!seats) return []
				const result = []
				for (const st of SEAT_TYPES) {
					const val = seats[st.key]
					if (val != null && val !== '--' && val !== '') {
						result.push({ name: st.name, value: val })
					}
				}
				return result
			},
			/** 点击站名 → 车站查询 */
			goStationQuery(name) {
				const n = String(name || '').trim().replace(/站$/, '')
				if (!n) return
				uni.navigateTo({
					url: `/pages/station-query/station-query?name=${encodeURIComponent(n)}`
				})
			},

			/** 该站是否为本次查询的出发/到达站（时刻表里高亮） */
			isCurrentStation(name) {
				const n = String(name || '').replace(/站$/, '')
				if (!n) return false
				const f = String(this.from || '').replace(/站$/, '')
				const t = String(this.to || '').replace(/站$/, '')
				return n === f || n === t
			},

			/**
			 * 展开 / 收起某车次的时刻表
			 * 已展开则收起；展开另一趟时重新拉取
			 */
			async toggleDetail(train) {
				const no = train && train.trainNo
				if (!no) return
				if (this.expandedTrain === no) {
					this.expandedTrain = ''
					return
				}
				this.expandedTrain = no
				this.detailStops = []
				this.detailLoading = true
				try {
					const res = await getTrainTimeTable(no, this.date)
					// 期间用户可能又点了别的车次，丢弃过期结果
					if (this.expandedTrain !== no) return
					const d = (res && res.code === 0 && res.data) ? res.data : null
					this.detailStops = (d && d.stops) || []
				} catch (e) {
					this.detailStops = []
				} finally {
					if (this.expandedTrain === no) this.detailLoading = false
				}
			},

			/** 点击车次卡 → 车次详情页 */
			goTrainDetail(trainNo) {
				uni.navigateTo({
					url: `/pages/train-detail/train-detail?train=${encodeURIComponent(trainNo)}&date=${this.date}`
				})
			},
			/** 进入完整时刻表页（车次详情里也有入口） */
			goToTimetable(trainNo) {
				uni.navigateTo({
					url: `/pages/timetable/timetable?train=${trainNo}&date=${this.date}`
				})
			}
		}
	})
</script>

<style lang="scss">
.page { background: #f2f2f7; min-height: 100vh; padding: 16px; font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif; -webkit-font-smoothing: antialiased; }

.search-form { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-radius: 14px; padding: 20px; margin-bottom: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); border: 0.5px solid rgba(60,60,67,0.06); }
.form-row { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
.form-row:last-child { margin-bottom: 0; }
.form-item { flex: 1; }
.form-label { font-size: 13px; font-weight: 600; color: #8e8e93; margin-bottom: 4px; display: block; text-transform: uppercase; letter-spacing: 0.5px; }
.form-input { width: 100%; font-size: 17px; color: var(--label); padding: 0 14px; background: #f5f7fa; border-radius: 10px; border: none; outline: none; box-sizing: border-box; height: 52px; line-height: 52px; }

.swap-btn { flex-shrink: 0; width: 38px; height: 38px; border-radius: 50%; background: #f2f2f7; display: flex; align-items: center; justify-content: center; margin-top: 18px; font-size: 18px; color: var(--theme-text); }
.swap-btn:active { background: #e5e5ea; }
.date-row { align-items: flex-end; }
.date-item { flex: 1; }
.date-picker { font-size: 17px; color: var(--label); padding: 0 14px; background: #f5f7fa; border-radius: 10px; height: 52px; display: flex; align-items: center; box-sizing: border-box; }

.search-btn { flex-shrink: 0; background: #007aff; color: #fff; font-size: 16px; font-weight: 600; padding: 0 28px; height: 44px; line-height: 44px; border-radius: 22px; border: none; margin: 0; }
.search-btn:active { opacity: 0.8; }

.section-title { font-size: 13px; font-weight: 600; color: #8e8e93; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 10px; padding-left: 4px; }
.tag:active { background: rgba(255,255,255,0.5); }

/* 同城匹配勾选框 */
.city-match-row { display: flex; align-items: center; gap: 8px; padding: 10px 4px 0; }
.city-checkbox {
	width: 18px; height: 18px;
	border-radius: 5px;
	border: 1.5px solid var(--secondary);
	display: flex; align-items: center; justify-content: center;
	flex-shrink: 0;
}
.city-checkbox.checked { background: var(--theme); border-color: var(--theme); }
.city-checkbox .fa-check { font-size: 11px; color: #fff; }
.city-match-label { font-size: 13px; color: var(--secondary); }
.result-section { margin-top: 8px; }
.result-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; padding: 0 4px; }
.result-route { font-size: 17px; font-weight: 700; color: #1c1c1e; }
.result-date { font-size: 14px; color: #8e8e93; }
.result-count { font-size: 13px; color: #8e8e93; margin-bottom: 12px; padding: 0 4px; }
.count-num { color: #007aff; font-weight: 600; }

.train-list { display: flex; flex-direction: column; gap: 10px; }
.train-card { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); border-radius: 14px; padding: 16px; box-shadow: 0 1px 3px rgba(0,0,0,0.06); border: 0.5px solid rgba(60,60,67,0.06); }
.train-card:active { opacity: 0.7; }
.train-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.train-no { font-size: 20px; font-weight: 700; color: #007aff; }
.train-duration { font-size: 14px; color: #8e8e93; background: #f2f2f7; padding: 2px 10px; border-radius: 10px; }

.train-stations { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.station-item { display: flex; align-items: center; gap: 6px; }
.station-dot { width: 8px; height: 8px; border-radius: 50%; background: #007aff; }
.station-dot.arrival { background: #ff3b30; }
.station-line { flex: 1; height: 1px; border-top: 1px dashed #c6c6c8; }
.station-name { font-size: 14px; color: #3a3a3c; font-weight: 500; }

/* 始发/终到小方格标注 */
.station-badge {
	font-size: 11px;
	font-weight: 700;
	color: #fff;
	width: 18px;
	height: 18px;
	line-height: 18px;
	text-align: center;
	border-radius: 4px;
	flex-shrink: 0;
	user-select: none;
}
.station-badge.origin { background: #f5a623; }   /* 始发站：黄色 */
.station-badge.terminal { background: #34c759; } /* 终到站：绿色 */

.train-time { display: flex; align-items: center; gap: 8px; padding-left: 14px; }
.time-value { font-size: 15px; color: #1c1c1e; font-weight: 600; }
.time-sep { font-size: 12px; color: #c6c6c8; }

/* ===== 余票 ===== */
.ticket-row { display: flex; align-items: flex-start; gap: 10px; margin-top: 10px; padding-top: 10px; border-top: 0.5px solid rgba(60,60,67,0.08); }
.ticket-label { font-size: 12px; color: #8e8e93; font-weight: 600; flex-shrink: 0; padding-top: 2px; }
.ticket-tags { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; }
.ticket-tag { display: flex; align-items: baseline; gap: 5px; padding: 3px 9px; background: rgba(52,199,89,0.12); border-radius: 8px; }
.ticket-name { font-size: 12px; color: #2e7d46; font-weight: 600; }
.ticket-value { font-size: 12px; color: #34c759; font-weight: 700; }

.empty-state { text-align: center; padding: 60px 0; color: #8e8e93; font-size: 15px; }
.elapsed { text-align: center; padding: 12px 0; font-size: 12px; color: #c6c6c8; }

/* 展开时刻表箭头 */
.train-expand {
	margin-left: auto;
	width: 22px;
	height: 22px;
	display: flex;
	align-items: center;
	justify-content: center;
	color: var(--secondary, #8e8e93);
	font-size: 11px;
}
.train-expand i { transition: transform 0.18s ease; }
.train-expand.open i { transform: rotate(180deg); }

/* 展开的时刻表 */
.train-detail {
	margin: -6px 0 10px;
	padding: 8px 12px;
	background: #f5f7fa;
	border-radius: 10px;
}
.detail-stop {
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 5px 0;
	font-size: 12px;
	color: #4B5563;
}
.ds-no {
	width: 28px;
	flex-shrink: 0;
	color: #8e8e93;
	font-variant-numeric: tabular-nums;
}
.ds-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* 出发/到达站高亮 */
.ds-name.now { color: #1E6FD9; font-weight: 600; }
.ds-time {
	flex-shrink: 0;
	font-variant-numeric: tabular-nums;
	color: #6B7280;
}
.loading-inline, .empty-inline {
	padding: 8px 0;
	text-align: center;
	font-size: 12px;
	color: #8e8e93;
}

/* 小时刻表里可点击的站名：淡蓝；出发/到达站深蓝加粗 */
.ds-name.tappable { color: #7EB3E8; }
.ds-name.tappable:active { opacity: 0.6; }
.ds-name.tappable.now { color: #1E6FD9; font-weight: 600; }
</style>
