<template>
	<view class="page" :style="themeStyle">

		<view class="search-box">
			<text class="search-label">{{ $t('train.trainNo') }}</text>
			<input class="search-input" v-model="train" :placeholder="$t('train.trainExample2')" @confirm="fetchLocation" />
			<button class="search-btn" @tap="fetchLocation" :loading="loading">{{ $t('train.locate') }}</button>
		</view>
		<!-- 发车日期：跨天车按发车日区分是哪一趟 -->
		<view class="date-row">
			<text class="date-label">{{ $t('train.departDate') }}</text>
			<view class="date-value" @tap="pickDate">{{ shortDate }}</view>
			<text class="date-hint" v-if="showDateHint">{{ $t('train.crossDayHint') }}</text>
		</view>

		<view class="live-badge" v-if="polling">
			<text class="live-dot"></text>
			<text class="live-text">{{ $t('train.trackingLive') }}</text>
		</view>

		<view class="loading-state" v-if="loading && !data">
			<view class="loading-spinner"></view>
			<text>{{ $t('train.queryingLocate') }}</text>
		</view>

		<view class="location-info" v-if="data">
			<view class="status-bar" :class="statusClass">
				<i class="fas status-icon" :class="statusIcon"></i>
				<view class="status-text">
					<text class="status-title">{{ statusText }}</text>
					<text class="status-time">{{ data.time }}</text>
				</view>
			</view>

			<view class="info-card">
				<view class="info-row">
					<text class="info-label">{{ $t('train.trainIcon') }}</text>
					<text class="info-value">{{ data.train }}</text>
				</view>
				<view class="info-row" v-if="data.from_station || data.to_station">
					<text class="info-label">{{ $t('train.runSection') }}</text>
					<text class="info-value">{{ data.from_station || '?' }} → {{ data.to_station || '?' }}</text>
				</view>
				<view class="info-row">
					<text class="info-label">{{ $t('train.progress') }}</text>
					<text class="info-value progress-value">{{ data.progress }}</text>
				</view>
				<view class="info-row">
					<text class="info-label">{{ $t('train.emuNumber') }}</text>
					<text class="info-value">{{ emu || '—' }}</text>
				</view>
				<view class="info-row" v-if="data.segment">
					<text class="info-label">{{ $t('train.thisSection') }}</text>
					<text class="info-value">{{ data.segment.depart_time }} - {{ data.segment.arrive_time }}</text>
				</view>
				<view class="info-row">
					<text class="info-label">{{ $t('common.status') }}</text>
					<text class="info-value">{{ data.station ? (data.station + ' ' + data.progress) : (statusText) }}</text>
				</view>
			</view>

			<view class="coord-card">
				<text class="coord-title">{{ $t('train.currentPos') }}</text>
				<view class="coord-row">
					<text>经度: {{ lngFormatted }}</text>
					<text>纬度: {{ latFormatted }}</text>
				</view>
				<image class="map-image" :src="mapImage" mode="widthFix" v-if="mapImage"></image>
			</view>

			<view class="loading-mini" v-if="polling && !loading">
				<view class="mini-spinner"></view>
				<text>{{ $t('common.updating') }}</text>
			</view>
		</view>

		<view class="empty-state" v-if="!loading && !data && !error">
			<text>{{ $t('train.locatePlaceholder') }}</text>
		</view>

		<view class="error-state" v-if="!loading && error">
			<text>{{ error }}</text>
			<text class="retry-text" @tap="fetchLocation" v-if="error">{{ $t('common.tapRetry') }}</text>
		</view>
		<app-toast ref="toast" />
		<app-modal ref="modal" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { getTrainLocate, getTrainSetOfTrain, todayStr } from '@/service/api.js'
	import { askRelayTrain } from '@/common/train-relay.js'
	import { getKey } from '@/common/keys.js'

	export default {
		data() {
			return {
				train: '',
				date: todayStr(),
				loading: false,
				data: null,
				error: '',
				polling: false,
				_pollTimer: null,
				emu: ''
			}
		},
		computed: {
			// 日期显示：今年省略年份
			shortDate() {
				const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(this.date || '')
				if (!m) return this.date || $t('travel.pickDate')
				return m[1] === String(new Date().getFullYear())
					? $t('date.md', { m: +m[2], d: +m[3] }) : `${m[1]}-${m[2]}-${m[3]}`
			},
			// 当前时刻是凌晨时提示：跨天车可能是昨天发的
			showDateHint() {
				return new Date().getHours() < 6
			},
			statusClass() {
				if (!this.data) return ''
				if (this.data.status === 'running') return 'status-running'
				if (this.data.status === 'arrived') return 'status-arrived'
				return 'status-waiting'
			},
			statusIcon() {
				if (!this.data) return 'fa-train'
				if (this.data.status === 'running') return 'fa-train'
				if (this.data.status === 'arrived') return 'fa-check-circle'
				return 'fa-pause-circle'
			},
			statusText() {
				if (!this.data) return ''
				if (this.data.status === 'running') return $t('msg.running')
				if (this.data.status === 'arrived') return $t('msg.arrived')
				return $t('msg.waiting')
			},
			lngFormatted() {
				if (!this.data || !this.data.position) return ''
				var lng = this.data.position.gcj02_lng || this.data.position.lng
				return lng ? lng.toFixed(4) : ''
			},
			latFormatted() {
				if (!this.data || !this.data.position) return ''
				var lat = this.data.position.gcj02_lat || this.data.position.lat
				return lat ? lat.toFixed(4) : ''
			},
			mapImage() {
				if (!this.data || !this.data.position) return ''
				var pos = this.data.position
				var lng = pos.gcj02_lng || pos.lng
				var lat = pos.gcj02_lat || pos.lat
				if (!lng || !lat) return ''
				var marker = encodeURIComponent('large,0xDD3333,T:' + lng + ',' + lat)
				return 'https://restapi.amap.com/v3/staticmap?location=' + lng + ',' + lat + '&zoom=16&size=600*300&markers=' + marker + '&key=' + getKey('amap')
			}
		},
		onUnload() {
			this.stopPolling()
		},
		methods: {
			async pickDate() {
				const v = await this.datePick({ value: this.date, title: $t('train.departDate') })
				if (!v || v === this.date) return
				this.date = v
				// 日期变了，重新定位
				if (this.train.trim()) this.fetchLocation()
			},
			async fetchLocation() {
				if (!this.train.trim()) {
					this.toast($t('msg.enterTrainNo'))
					return
				}
				// 调图前后车次可能不一致，先确认是否改查
				const fixed = await askRelayTrain(this, this.train.trim(), this.date)
				if (fixed !== this.train.trim()) this.train = fixed
				this.stopPolling()
				this.loading = true
				this.error = ''
				this.emu = ''
				this.data = null
				try {
					await this.query()
					// 查询成功后拉取车组担当号
					await this.fetchEmu(this.train.trim())
				} finally {
					this.loading = false
				}
			},

			async query() {
				var t = this.train.trim()
				try {
					var res = await getTrainLocate(t, this.date)
					if (res.code === 0 && res.data) {
						this.data = res.data
						this.error = ''
						this.startPolling()
					} else if (res.code === 0 && !res.data) {
						this.stopPolling()
						this.error = $t('msg.trainEnded')
						this.data = null
					} else {
						this.stopPolling()
						this.error = res.msg || $t('msg.queryFailed')
					}
				} catch (err) {
					this.stopPolling()
					if (!this.data) this.error = $t('msg.networkRetry')
				}
			},

			// 查询担当车组号（自有数据源）
			async fetchEmu(train) {
				this.emu = await getTrainSetOfTrain(train)
			},

		startPolling() {
				this.stopPolling()
				this.polling = true
				var self = this
				this._pollTimer = setInterval(function() { self.query() }, 2000)
			},

			stopPolling() {
				this.polling = false
				if (this._pollTimer) { clearInterval(this._pollTimer); this._pollTimer = null }
			}
		}
	}
</script>

<style lang="scss">
	.page { font-family: var(--font); -webkit-font-smoothing: antialiased; min-height: 100vh; background: #f2f2f7; padding: 20rpx; }
	/* 发车日期行 */
	.date-row {
		display: flex;
		align-items: center;
		gap: 10px;
		background: var(--card);
		border-radius: 12px;
		padding: 10px 14px;
		margin-bottom: 12px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.05);
	}
	.date-label { font-size: 13px; color: var(--secondary); }
	.date-value {
		font-size: 15px;
		font-weight: 600;
		color: var(--theme-text);
		font-variant-numeric: tabular-nums;
	}
	.date-hint { margin-left: auto; font-size: 11px; color: var(--secondary); }

	.search-box { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); border-radius: 14px; padding: 30rpx; display: flex; align-items: center; box-shadow: 0 2rpx 12rpx rgba(0,0,0,0.06); gap: 20rpx; }
	.search-label { font-size: 28rpx; color: #333; font-weight: bold; flex-shrink: 0; }
	.search-input { flex: 1; font-size: 30rpx; color: #333; padding: 16rpx 20rpx; background: #f5f7fa; border-radius: 12rpx; }
	.search-btn { flex-shrink: 0; background: #007aff; color: #fff; font-size: 26rpx; padding: 0 30rpx; height: 64rpx; line-height: 64rpx; border-radius: 50rpx; }

	.live-badge { display: flex; align-items: center; justify-content: center; gap: 8rpx; margin: 16rpx 0; }
	.live-dot { width: 12rpx; height: 12rpx; background: #50C878; border-radius: 50%; animation: pulse 1.5s infinite; }
	@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.3} }
	.live-text { font-size: 22rpx; color: #50C878; }

	.loading-state { display: flex; flex-direction: column; align-items: center; padding: 80rpx 0; color: #999; font-size: 26rpx; gap: 20rpx; }
	.loading-spinner { width: 48rpx; height: 48rpx; border: 4rpx solid #e0e0e0; border-top-color: #007aff; border-radius: 50%; animation: spin 1s linear infinite; }
	@keyframes spin { to { transform: rotate(360deg); } }

	.status-bar { display: flex; align-items: center; padding: 24rpx 30rpx; border-radius: 20rpx; margin-bottom: 20rpx; gap: 16rpx; }
	.status-running { background: linear-gradient(135deg, #50C878, #2ECC71); }
	.status-arrived { background: linear-gradient(135deg, #999, #777); }
	.status-waiting { background: linear-gradient(135deg, #F39C12, #E67E22); }
	.status-icon { font-size: 52rpx; color: #fff; }
	.status-text { flex: 1; }
	.status-title { font-size: 32rpx; font-weight: bold; color: #fff; display: block; }
	.status-time { font-size: 22rpx; color: rgba(255,255,255,0.85); display: block; margin-top: 4rpx; }

	.info-card { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); border-radius: 14px; padding: 24rpx 30rpx; margin-bottom: 20rpx; box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.06); }
	.info-row { display: flex; justify-content: space-between; padding: 16rpx 0; border-bottom: 1rpx solid #f2f2f7; }
	.info-row:last-child { border-bottom: none; }
	.info-label { font-size: 26rpx; color: #999; }
	.info-value { font-size: 28rpx; color: #333; font-weight: bold; }
	.progress-value { color: #ff6b35; }

	.coord-card { background: rgba(255,255,255,0.8); backdrop-filter: blur(20px); border-radius: 14px; padding: 24rpx 30rpx; margin-bottom: 20rpx; box-shadow: 0 2rpx 8rpx rgba(0,0,0,0.06); }
	.coord-title { font-size: 26rpx; color: #333; font-weight: bold; display: block; margin-bottom: 12rpx; }
	.coord-row { display: flex; justify-content: space-between; font-size: 24rpx; color: #666; margin-bottom: 16rpx; }
	.map-image { width: 100%; border-radius: 12rpx; }

	.loading-mini { display: flex; align-items: center; justify-content: center; gap: 10rpx; padding: 16rpx 0; color: #999; font-size: 24rpx; }
	.mini-spinner { width: 24rpx; height: 24rpx; border: 3rpx solid #e0e0e0; border-top-color: #007aff; border-radius: 50%; animation: spin 1s linear infinite; }

	.empty-state, .error-state { text-align: center; padding: 100rpx 40rpx; color: #999; font-size: 28rpx; }
	.error-state { color: #E74C3C; }
	.retry-text { display: block; margin-top: 20rpx; color: #007aff; font-size: 26rpx; }
</style>
