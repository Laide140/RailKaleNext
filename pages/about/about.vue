<template>
	<view class="about" :style="themeStyle">

		<!-- 头部：图标 + 名称 + 版本 -->
		<view class="hero">
			<image class="hero-icon" src="/static/icon_next.png" mode="aspectFit"></image>
			<text class="hero-name">{{ appName }}</text>
			<text class="hero-version">v{{ appVersion }}</text>
		</view>

		<!-- 软件介绍 -->
		<view class="card">
			<text class="card-title">{{ $t('about.introTitle') }}</text>
			<view class="intro">
				<text class="intro-p" v-for="(p, i) in introParagraphs" :key="i">{{ p }}</text>
			</view>
		</view>

		<!-- 合作伙伴 -->
		<view class="card">
			<text class="card-title">{{ $t('about.partnersTitle') }}</text>
			<view class="partner-list">
				<view
					class="partner"
					v-for="p in partners"
					:key="p.key"
					hover-class="partner-hover"
					@tap="openSite(p)"
				>
					<image class="partner-logo" :src="p.logo" mode="aspectFill"></image>
					<text class="partner-name">{{ p.name }}</text>
				</view>
			</view>
		</view>

		<!-- 备案号预留区：号码在 package.json 的 beian_number 配置 -->
		<view class="beian-wrap" v-if="beianNumber">
			<text class="beian-text">{{ beianNumber }}</text>
		</view>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import pkg from '@/package.json'

	export default {
		data() {
			return {
				appName: (pkg && pkg.displayName) || 'RailKale: Next',
				appVersion: (pkg && pkg.version) || '1.0.0',
				beianNumber: String((pkg && pkg.beian_number) || '').trim()
			}
		},
		computed: {
			introParagraphs() {
				return [$t('about.p1'), $t('about.p2'), $t('about.p3'), $t('about.p4')]
			},
			partners() {
				return [
					{ key: 'railLog', name: 'RailLog', logo: '/static/partners/raillog.png', url: 'https://raillog.top' },
					{ key: 'railTrack', name: 'RailTrack', logo: '/static/partners/railtrack.jpg', url: 'https://railtrack.top/app' },
					{ key: 'trafarch', name: 'TrafArch', logo: '/static/partners/trafarch.png', url: 'https://trafarch.top' }
				]
			}
		},
		methods: {
			openSite(p) {
				// #ifdef H5
				window.open(p.url, '_blank')
				// #endif
				// #ifndef H5
				plus.runtime.openURL(p.url)
				// #endif
			}
		}
	}
</script>

<style lang="scss">
	.about {
		padding: 16px;
		background: var(--bg);
		min-height: 100vh;
		box-sizing: border-box;
	}

	.hero {
		padding: 28px 16px 24px;
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.hero-icon {
		width: 76px;
		height: 76px;
		border-radius: 18px;
	}
	.hero-name {
		margin-top: 14px;
		font-size: 19px;
		font-weight: 600;
		color: var(--text);
	}
	.hero-version {
		margin-top: 4px;
		font-size: 13px;
		color: var(--secondary);
	}

	.card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 14px;
	}
	.card-title {
		display: block;
		font-size: 15px;
		font-weight: 600;
		color: var(--text);
		margin-bottom: 10px;
	}

	.intro {
		display: flex;
		flex-direction: column;
	}
	.intro-p {
		display: block;
		font-size: 14px;
		line-height: 1.75;
		color: var(--text);
		margin-bottom: 10px;
	}
	.intro-p:last-child {
		margin-bottom: 0;
	}

	.partner-list {
		display: flex;
		flex-wrap: wrap;
	}
	.partner {
		display: flex;
		align-items: center;
		padding: 8px 12px 8px 8px;
		background: var(--theme-soft, var(--bg));
		border-radius: 10px;
		margin: 0 10px 10px 0;
	}
	.partner-hover {
		opacity: .7;
	}
	.partner-logo {
		width: 26px;
		height: 26px;
		border-radius: 7px;
		margin-right: 8px;
		flex-shrink: 0;
	}
	.partner-name {
		font-size: 13px;
		color: var(--text);
	}

	/* 备案号 */
	.beian-wrap {
		padding: 24px 16px calc(16px + env(safe-area-inset-bottom));
		display: flex;
		justify-content: center;
	}
	.beian-text {
		font-size: 11px;
		line-height: 1.6;
		color: var(--secondary);
		opacity: .7;
		text-align: center;
	}
</style>
