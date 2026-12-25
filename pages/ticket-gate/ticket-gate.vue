<template>
	<view class="page" :style="themeStyle">

		<view class="form-card">
			<view class="form-group">
				<text class="form-label">{{ $t('train.trainNo') }}</text>
				<input class="form-input" v-model="trainNum" :placeholder="$t('train.trainExample')" />
			</view>
			<view class="form-group">
				<text class="form-label">{{ $t('station.title') }}</text>
				<input class="form-input" v-model="telecode" :placeholder="$t('ph.enterStationExample')" />
			</view>
			<app-button class="submit-btn" @tap="fetchGate" :loading="loading">{{ $t('train.query') }}</app-button>
		</view>

		<!-- 结果 -->
		<view class="result-card" v-if="gateData">
			<view class="result-title">{{ trainNum }} 检票信息</view>
			<view class="gate-info">
				<view class="gate-section">
					<text class="gate-label">{{ $t('feature.ticketGate') }}</text>
					<view class="gate-value-list">
						<text class="gate-tag" v-for="(e, i) in gateData.entrance" :key="'e'+i">{{ e }}</text>
						<text v-if="!gateData.entrance || gateData.entrance.length === 0" class="no-data">{{ $t('common.empty') }}</text>
					</view>
				</view>
				<view class="gate-section">
					<text class="gate-label">{{ $t('station.exit') }}</text>
					<view class="gate-value-list">
						<text class="gate-tag exit-tag" v-for="(e, i) in gateData.exit" :key="'x'+i">{{ e }}</text>
						<text v-if="!gateData.exit || gateData.exit.length === 0" class="no-data">{{ $t('common.empty') }}</text>
					</view>
				</view>
				<view class="gate-section">
					<text class="gate-label">{{ $t('station.platform') }}</text>
					<text class="gate-platform">{{ gateData.platform || $t('common.empty') }}</text>
				</view>
			</view>
		</view>
		<app-toast ref="toast" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getExit } from '@/service/api.js'
	import { getName, resolveTelecode } from '@/common/station.js'

	export default pageAsComponent({
		data() {
			return {
				trainNum: '',
				telecode: '',
				loading: false,
				gateData: null,
			}
		},
		methods: {
			async fetchGate() {
				if (!this.trainNum.trim()) {
					this.toast($t('msg.enterTrainNo'))
					return
				}
				if (!this.telecode.trim()) {
					this.toast($t('msg.enterStation'))
					return
				}
				this.loading = true
				this.gateData = null
				try {
					const { telecode } = await resolveTelecode(this.telecode)
					const res = await getExit(this.trainNum.trim(), telecode)
					if (res.success && res.data) {
						this.gateData = res.data
					} else {
						const msg = String((res && res.msg) || '')
						// 后端查不到车次时返回「未找到电报码为 XXX 的车站」，
						// 但车站其实是存在的，真实原因是该车次不停靠这里，改写提示避免误导
						if (/未找到电报码为/.test(msg)) {
							const nm = (await getName(telecode)) || this.telecode
							this.toast($t('msg.trainNotStopAt', { station: nm.replace(/站$/, '') }))
						} else {
							this.toast(msg || $t('msg.queryFailed'))
						}
					}
				} catch (err) {
					this.toast($t('msg.networkAbnormal'))
				} finally {
					this.loading = false
				}
			},
}
	})
</script>

<style lang="scss">
	.page { font-family: var(--font); -webkit-font-smoothing: antialiased;
		min-height: 100vh;
		background: #f2f2f7;
		padding: 20rpx;
	}

	.form-card {
		background: #fff;
		border-radius: 20rpx;
		padding: 30rpx;
		margin-bottom: 24rpx;
		box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06);
	}

	.form-group {
		margin-bottom: 20rpx;
	}

	.form-label {
		font-size: 26rpx;
		color: #666;
		display: block;
		margin-bottom: 8rpx;
	}

	.form-input {
		font-size: 30rpx;
		color: #333;
		padding: 0 20rpx;
		background: #f5f7fa;
		border-radius: 12rpx;
		/* uni-app 的 input 需显式高度 */
		height: 88rpx;
		line-height: 88rpx;
		box-sizing: border-box;
	}

	.date-input {
		color: #333;
	}

	.submit-btn {
		width: 100%;
		background: #007aff;
		color: #fff;
		font-size: 28rpx;
		height: 80rpx;
		line-height: 80rpx;
		border-radius: 50rpx;
		margin-top: 10rpx;
	}

	.result-card {
		background: #fff;
		border-radius: 20rpx;
		padding: 30rpx;
		margin-bottom: 24rpx;
		box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06);
	}

	.result-title {
		font-size: 30rpx;
		font-weight: bold;
		color: #333;
		margin-bottom: 20rpx;
		padding-bottom: 16rpx;
		border-bottom: 2rpx solid #007aff;
	}

	.gate-section {
		margin-bottom: 20rpx;
	}

	.gate-label {
		font-size: 24rpx;
		color: #999;
		display: block;
		margin-bottom: 8rpx;
	}

	.gate-value-list {
		display: flex;
		flex-wrap: wrap;
		gap: 12rpx;
	}

	.gate-tag {
		padding: 8rpx 20rpx;
		background: #e8f0fe;
		color: #007aff;
		border-radius: 20rpx;
		font-size: 26rpx;
	}

	.gate-tag.exit-tag {
		background: #fef0e8;
		color: #e67e22;
	}

	.no-data {
		font-size: 24rpx;
		color: #ccc;
	}

	.gate-platform {
		font-size: 36rpx;
		color: #ff6b35;
		font-weight: bold;
	}

</style>
