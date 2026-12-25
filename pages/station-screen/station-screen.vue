<template>
	<view class="page" :style="themeStyle">

		<!-- 车站选择 -->
		<view class="search-box">
			<text class="search-label">{{ $t('station.name') }}</text>
			<input class="search-input" v-model="stationCode" :placeholder="$t('ph.beijingSouth')" @confirm="fetchScreen" />
			<app-button class="search-btn" @tap="fetchScreen" :loading="loading">{{ $t('train.queryBtn') }}</app-button>
		</view>

		<!-- 状态说明 -->
		<view class="legend">
			<view class="legend-item"><view class="legend-dot on-time"></view>{{ $t('screen.onTime') }}</view>
			<view class="legend-item"><view class="legend-dot delay"></view>{{ $t('screen.delayed') }}</view>
			<view class="legend-item"><view class="legend-dot early"></view>{{ $t('screen.early') }}</view>
			<view class="legend-item"><view class="legend-dot checking"></view>{{ $t('screen.checking') }}</view>
			<view class="legend-item"><view class="legend-dot stopped"></view>{{ $t('screen.stopped') }}</view>
			<view class="legend-item"><view class="legend-dot canceled"></view>{{ $t('common.cancel') }}</view>
		</view>

		<!-- 大屏列表 -->
		<view class="screen-list" v-if="list.length > 0">
			<view class="screen-header">
				<text class="header-time">{{ $t('common.time') }}</text>
				<text class="header-train">{{ $t('travel.train') }}</text>
				<text class="header-route">{{ $t('train.section') }}</text>
				<text class="header-status">{{ $t('common.status') }}</text>
			</view>
			<view class="screen-item" v-for="(item, index) in list" :key="index">
				<text class="cell-time">{{ item.time }}</text>
				<text class="cell-train">{{ item.trainNum }}</text>
				<text class="cell-route">{{ item.trainStartStation }} ›› {{ item.trainEndStation || '—' }}</text>
				<view class="cell-status">
					<text class="status-tag" :class="statusClass(item.bigScreenStatusCode)">{{ item.bigScreenStatus }}</text>
				</view>
			</view>
		</view>

		<!-- 检票时间提示：来自接口 leadMinutes / stopLeadMinutes -->
		<view class="lead-tip" v-if="list.length > 0 && leadMinutes != null && stopLeadMinutes != null">
			<text class="lead-item">提前{{ fmtLead(leadMinutes) }}分钟开始检票</text>
			<text class="lead-item">发车前{{ fmtLead(stopLeadMinutes) }}分钟停止检票</text>
		</view>

		<view class="empty-state" v-if="list.length === 0 && !loading">
			<text>{{ $t('station.screenPlaceholder') }}</text>
		</view>
		<app-toast ref="toast" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getStationBigScreen } from '@/service/api.js'
	import { resolveTelecode } from '@/common/station.js'

	export default pageAsComponent({
		data() {
			return {
				stationCode: '',
				loading: false,
				list: [],
				leadMinutes: null,
				stopLeadMinutes: null
			}
		},
		methods: {
			/** 分钟数格式化：整数去掉小数位（6.5 → 6.5，6.0 → 6） */
			fmtLead(v) {
				const n = Number(v)
				if (!isFinite(n)) return String(v)
				return Math.round(n * 10) / 10 % 1 === 0 ? String(Math.round(n)) : String(Math.round(n * 10) / 10)
			},
			statusClass(code) {
				const map = {
					'ON_TIME': 'on-time',
					'DELAY': 'delay',
					'CHECK_BEGIN': 'checking',
					'CHECK_STOP': 'stopped',
					'CANCELED': 'canceled',
					'WAITING': 'waiting',
					'EARLY': 'early'
				}
				return map[code] || ''
			},
			async fetchScreen() {
				if (!this.stationCode.trim()) {
					this.toast($t('msg.enterStation'))
					return
				}
				this.loading = true
				try {
					const { telecode, name } = await resolveTelecode(this.stationCode)
					const res = await getStationBigScreen(telecode)
					if (res.success && res.data) {
						this.list = res.data
						this.leadMinutes = res.leadMinutes
						this.stopLeadMinutes = res.stopLeadMinutes
					} else {
						this.list = []
						this.toast(res.msg || $t('msg.queryFailed'))
					}
				} catch (err) {
					this.list = []
					this.toast($t('msg.networkAbnormal'))
				} finally {
					this.loading = false
				}
			}
		}
	})
</script>

<style lang="scss">
	.page { font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif; -webkit-font-smoothing: antialiased;
		min-height: 100vh;
		background: #0a1628;
		padding: 20rpx;
		display: flex;
		flex-direction: column;
	}

	.search-box {
		background: rgba(255, 255, 255, 0.08);
		border-radius: 20rpx;
		padding: 24rpx;
		display: flex;
		align-items: center;
		gap: 16rpx;
	}

	.search-label {
		font-size: 26rpx;
		color: #8ab4f8;
		font-weight: bold;
		flex-shrink: 0;
	}

	.search-input {
		flex: 1;
		font-size: 28rpx;
		color: #fff;
		padding: 0 20rpx;
		background: rgba(255, 255, 255, 0.1);
		border-radius: 12rpx;
		/* uni-app 的 input 需显式高度 */
		height: 84rpx;
		line-height: 84rpx;
		box-sizing: border-box;
	}

	.search-btn {
		flex-shrink: 0;
		background: #007aff;
		color: #fff;
		font-size: 26rpx;
		padding: 0 28rpx;
		height: 60rpx;
		line-height: 60rpx;
		border-radius: 50rpx;
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 12rpx;
		margin: 20rpx 0;
		padding: 16rpx;
		background: rgba(255, 255, 255, 0.05);
		border-radius: 12rpx;
	}

	.legend-item {
		display: flex;
		align-items: center;
		gap: 6rpx;
		font-size: 20rpx;
		color: #aaa;
	}

	.legend-dot {
		width: 12rpx;
		height: 12rpx;
		border-radius: 50%;
	}

	.legend-dot.on-time { background: #50C878; }
	.legend-dot.delay { background: #FF6B35; }
	.legend-dot.early { background: #3498DB; }
	.legend-dot.checking { background: #F1C40F; }
	.legend-dot.stopped { background: #999; }
	.legend-dot.canceled { background: #E74C3C; }
	.legend-dot.waiting { background: #8E44AD; }

	.screen-list {
		margin-top: 10rpx;
		flex: 1;
	}

	.screen-header {
		display: flex;
		padding: 16rpx 20rpx;
		font-size: 22rpx;
		color: #668;
		border-bottom: 1rpx solid rgba(255, 255, 255, 0.05);
	}

	.header-time { width: 18%; }
	.header-train { width: 20%; }
	.header-route { width: 37%; }
	.header-status { width: 25%; text-align: right; }

	.screen-item {
		display: flex;
		align-items: center;
		padding: 20rpx 20rpx;
		border-bottom: 1rpx solid rgba(255, 255, 255, 0.03);
		font-size: 26rpx;
	}

	.cell-time {
		width: 18%;
		color: #8ab4f8;
		font-family: monospace;
	}

	.cell-train {
		width: 20%;
		color: #fff;
		font-weight: bold;
	}

	.cell-route {
		width: 37%;
		color: #ccc;
		font-size: 24rpx;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.cell-status {
		width: 25%;
		text-align: right;
	}

	.status-tag {
		display: inline-block;
		padding: 4rpx 16rpx;
		border-radius: 20rpx;
		font-size: 22rpx;
	}

	.status-tag.on-time { background: rgba(80, 200, 120, 0.2); color: #50C878; }
	.status-tag.delay { background: rgba(255, 107, 53, 0.2); color: #FF6B35; }
	.status-tag.checking { background: rgba(241, 196, 15, 0.2); color: #F1C40F; }
	.status-tag.stopped { background: rgba(153, 153, 153, 0.2); color: #999; }
	.status-tag.canceled { background: rgba(231, 76, 60, 0.2); color: #E74C3C; }
	.status-tag.waiting { background: rgba(142, 68, 173, 0.2); color: #BB86FC; }
	.status-tag.early { background: rgba(52, 152, 219, 0.2); color: #3498DB; }

	/* 检票时间提示：贴在大屏最底部 */
	.lead-tip {
		flex-shrink: 0;
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 48rpx;
		padding: 24rpx 10rpx calc(24rpx + env(safe-area-inset-bottom));
		border-top: 1rpx solid rgba(255, 255, 255, 0.08);
	}
	.lead-item {
		font-size: 24rpx;
		color: #8ab4f8;
	}

	.empty-state {
		text-align: center;
		padding: 100rpx 0;
		color: #668;
		font-size: 28rpx;
	}
</style>
