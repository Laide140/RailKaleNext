<template>
	<view class="page" :style="themeStyle">

		<view class="header">
			<text class="header-title">{{ $t('mine.partners') }}</text>
			<text class="header-sub">{{ $t('partners.subtitle') }}</text>
		</view>

		<!-- 合作伙伴卡片：logo + 名称 + 合作范围 -->
		<view class="list">
			<view
				class="partner-card"
				v-for="p in partners"
				:key="p.key"
				hover-class="card-hover"
				@tap="openSite(p)"
			>
				<image class="partner-logo" :src="p.logo" mode="aspectFill"></image>
				<view class="partner-body">
					<text class="partner-title">{{ p.name }}</text>
					<text class="partner-scope">{{ p.scope }}</text>
				</view>
				<i class="fas fa-chevron-right partner-arrow"></i>
			</view>
		</view>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	export default {
		data() {
			return {
				partners: []
			}
		},
		computed: {
			/** 合作范围跟随语言切换 */
			partnerList() {
				return [
					{
						key: 'railLog',
						name: 'RailLog',
						logo: '/static/partners/raillog.png',
						scope: $t('partners.railLogScope'),
						url: 'https://raillog.top'
					},
					{
						key: 'railTrack',
						name: 'RailTrack',
						logo: '/static/partners/railtrack.jpg',
						scope: $t('partners.railTrackScope'),
						url: 'https://railtrack.top/app'
					},
					{
						key: 'trafarch',
						name: 'TrafArch',
						logo: '/static/partners/trafarch.png',
						scope: $t('partners.trafarchScope'),
						url: 'https://trafarch.top'
					}
				]
			}
		},
		onLoad() {
			this.partners = this.partnerList
		},
		onShow() {
			// 语言切换后刷新合作范围文案
			this.partners = this.partnerList
			uni.setNavigationBarTitle({ title: $t('mine.partners') })
		},
		methods: {
			/** 点击进入官网 */
			openSite(p) {
				if (!p || !p.url) return
				// #ifdef APP-PLUS
				try {
					plus.runtime.openURL(p.url)
					return
				} catch (e) {}
				// #endif
				// #ifdef H5
				window.open(p.url, '_blank')
				// #endif
			}
		}
	}
</script>

<style lang="scss">
	.page {
		font-family: var(--font);
		min-height: 100vh;
		background: var(--bg);
		padding: 16px;
		box-sizing: border-box;
	}

	.header {
		padding: 8px 4px 18px;
	}
	.header-title {
		display: block;
		font-size: 24px;
		font-weight: 700;
		color: var(--label);
		margin-bottom: 6px;
	}
	.header-sub {
		display: block;
		font-size: 13px;
		color: var(--secondary);
		line-height: 1.5;
	}

	.list {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.partner-card {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px;
		background: var(--card);
		border-radius: 16px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
	}
	.card-hover { opacity: 0.7; }

	.partner-logo {
		width: 56px;
		height: 56px;
		border-radius: 14px;
		flex-shrink: 0;
		background: var(--fill);
	}

	.partner-body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.partner-title {
		font-size: 17px;
		font-weight: 700;
		color: var(--label);
	}
	.partner-scope {
		font-size: 13px;
		color: var(--secondary);
		line-height: 1.45;
	}
	.partner-arrow {
		font-size: 13px;
		color: var(--secondary);
		flex-shrink: 0;
	}
</style>
