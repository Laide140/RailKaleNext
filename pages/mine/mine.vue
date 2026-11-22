<template>
	<view class="page" :style="themeStyle">

		<!-- Profile -->
		<view class="profile-card">
			<view class="avatar"><image class="avatar-img" :src="appIconImg" mode="aspectFill"></image></view>
			<view class="profile-info">
				<text class="profile-name">{{ $t('app.name') }}</text>
				<text class="profile-en">RailKale: Next</text>
				<text class="profile-version">v{{version}}</text>
			</view>
		</view>

		<!-- Section 1: Settings -->
		<view class="group">
			<view class="row" @tap="goToPage('settings')">
				<view class="row-left"><i class="fas fa-sliders-h row-icon" :style="{color: themeColor}"></i><text class="row-label">{{ $t('settings.title') }}</text></view>
				<text class="row-value">{{ layoutName }}</text>
				<text class="row-arrow">›</text>
			</view>
		</view>

		<!-- Section 2: Tools -->
		<view class="group">
			<view class="row" @tap="goToPage('station-code')">
				<view class="row-left"><i class="fas fa-search row-icon" :style="{color: themeColor}"></i><text class="row-label">{{ $t('mine.stationCode') }}</text></view>
				<text class="row-arrow">›</text>
			</view>
			<view class="row" @tap="goToPage('souvenir-ticket')">
				<view class="row-left"><i class="fas fa-ticket-alt row-icon" style="color:#ff9500"></i><text class="row-label">{{ $t('mine.souvenirTicket') }}</text></view>
				<text class="row-arrow">›</text>
			</view>
		</view>

		<!-- Section 3: Info -->
		<view class="group">
			<view class="row">
				<view class="row-left"><i class="fas fa-database row-icon" style="color:#8e8e93"></i><text class="row-label">{{ $t('mine.dataSource') }}</text></view>
				<text class="row-value">{{ $t('mine.ownData') }}</text>
			</view>
			<!-- 合作伙伴：进入独立页面查看 -->
			<view class="row" @tap="openPartners">
				<view class="row-left">
					<i class="fas fa-handshake row-icon" style="color:#8e8e93"></i>
					<text class="row-label">{{ $t('mine.partners') }}</text>
				</view>
				<view class="partner-preview">
					<image class="partner-mini" src="/static/partners/raillog.png" mode="aspectFill"></image>
					<image class="partner-mini" src="/static/partners/railtrack.jpg" mode="aspectFill"></image>
					<text class="row-arrow">›</text>
				</view>
			</view>

			<view class="row" @tap="showAbout">
				<view class="row-left"><i class="fas fa-info-circle row-icon" :style="{color: themeColor}"></i><text class="row-label">{{ $t('mine.about') }}</text></view>
				<text class="row-arrow">›</text>
			</view>
		</view>
		<app-modal ref="modal" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { version } from '@/package.json'
	import { APP_ICONS, getCurrentIconId, ICON_CHANGED_EVENT, syncCurrentIcon } from '@/common/app-icon.js'
	export default {
		data() { return { version, iconId: getCurrentIconId() } },
		onShow() {
			// 先显示本地记录，再从系统回读真实启用的图标，避免记录与实际不一致
			this.iconId = getCurrentIconId()
			syncCurrentIcon().then(id => { if (id) this.iconId = id })
			// 图标切换后立即刷新头像，无需重新进页面。
			// onShow 可能被反复触发（切图标会让系统重建桌面快捷方式、App 被重启重建），
			// 先 off 再 on，避免回调越挂越多
			this.bindIconEvent()
		},
		onUnload() {
			this.unbindIconEvent()
		},
		mounted() {
			this.bindIconEvent()
		},
		beforeDestroy() {
			this.unbindIconEvent()
		},
		computed: {
			// 头像跟随当前应用图标
			appIconImg() {
				const ic = APP_ICONS.find(x => x.id === this.iconId) || APP_ICONS[0]
				return ic.img
			},
			layoutName() {
				const map = { card: '分区卡片', grid: '宫格', custom: '自定义' }
				return map[this.homeLayout] || '分区卡片'
			}
		},
		methods: {
			bindIconEvent() {
				this.unbindIconEvent()
				this.onIconChanged = (id) => { this.iconId = id || getCurrentIconId() }
				uni.$on(ICON_CHANGED_EVENT, this.onIconChanged)
			},
			unbindIconEvent() {
				if (!this.onIconChanged) return
				uni.$off(ICON_CHANGED_EVENT, this.onIconChanged)
				this.onIconChanged = null
			},
			goToPage(path) { uni.navigateTo({ url: `/pages/${path}/${path}` }) },
			/** 打开合作伙伴页面 */
			openPartners() {
				uni.navigateTo({ url: '/pages/partners/partners' })
			},

			showAbout() {
				this.dialog({
					title: $t('about.title'),
					content: $t('about.content', { version }),
					showCancel: false,
					confirmText: $t('common.ok')
				})
			}
		}
	}
</script>

<style lang="scss">
	.page {
		background: var(--bg); min-height: 100vh; padding: 0 0 24px; }

	/* Profile card */
	.profile-card {
		display: flex; align-items: center; gap: 16px;
		padding: 32px 20px 28px;
		background: var(--card);
		margin-bottom: 2px;
	}
	.avatar {
		width: 56px; height: 56px; border-radius: 14px;
		background: #007aff;
		display: flex; align-items: center; justify-content: center;
		box-shadow: 0 4px 12px rgba(0,122,255,0.3);
	}
	.avatar-img { width: 56px; height: 56px; border-radius: 14px; }
	.profile-info { display: flex; flex-direction: column; gap: 2px; }
	.profile-name { font-size: 20px; font-weight: 700; color: var(--label); }
	.profile-en { font-size: 13px; color: var(--secondary); font-weight: 500; }
	.profile-version { font-size: 14px; color: var(--secondary); }

	/* Grouped table */
	.group {
		background: var(--card);
		border-radius: 14px;
		margin: 0 16px 20px;
		overflow: hidden;
		box-shadow: 0 1px 3px rgba(0,0,0,0.04);
	}
	.row {
		display: flex; align-items: center; justify-content: space-between;
		padding: 14px 16px;
		border-bottom: 0.5px solid var(--separator);
		cursor: pointer;
	}
	.row:last-child { border-bottom: none; }
	.row-left { display: flex; align-items: center; gap: 12px; }
	.row-icon { font-size: 18px; width: 24px; text-align: center; }
	.row-label { font-size: 17px; color: var(--label); }
	.row-value { font-size: 15px; color: var(--secondary); }
	.row-arrow { font-size: 20px; color: var(--secondary); font-weight: 300; line-height: 1; }

	/* ===== 合作伙伴 ===== */
	.partner-row {
		align-items: center;
	}
	.partner-preview {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.partner-mini {
		width: 22px;
		height: 22px;
		border-radius: 6px;
		background: var(--fill);
		flex-shrink: 0;
	}
</style>
