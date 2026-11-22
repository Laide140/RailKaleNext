<template>
	<view class="tabbar" :style="themeStyle">
		<view class="tabbar-bg"></view>
		<view class="tabbar-item" v-for="(tab, i) in tabs" :key="i" :class="{ active: activeTab === tab.page }" @tap="switchTab(tab.page)">
			<i class="tabbar-icon fas" :class="tab.icon" :style="activeTab === tab.page ? { color: themeColor } : ''"></i>
			<text class="tabbar-label" :style="activeTab === tab.page ? { color: themeColor } : ''">{{ tab.label }}</text>
		</view>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	export default {
		props: {
			/** 当前激活的 tab（页面传入，覆盖自动探测） */
			active: { type: String, default: '' }
		},
		data() {
			return {
				activeTab: 'home',
				localeTick: 0   // 语言切换后递增，触发标签重新计算
			}
		},
		computed: {
			/**
			 * 底栏标签
			 *
			 * 放在 computed 而不是 data 里：data 只在组件创建时求值一次，
			 * 切换语言后不会更新。
			 */
			tabs() {
				void this.localeTick
				return [
					{ icon: 'fa-home', label: $t('tabbar.home'), page: 'home' },
					{ icon: 'fa-map', label: $t('feature.railNetworkMap'), page: 'rail-network-map' },
					{ icon: 'fa-user', label: $t('tabbar.mine'), page: 'mine' }
				]
			}
		},
		mounted() {
			if (this.active) this.activeTab = this.active
			this.updateActiveTab()
			uni.$on('locale-changed', this.onLocaleChange)
		},
		onShow() {
			// 页面再次显示时按当前语言刷新标签（切换语言后回到首页也能更新）
			this.localeTick++
			this.updateActiveTab()
		},
		watch: {
			active(v) { if (v) this.activeTab = v }
		},
		beforeDestroy() {
			uni.$off('locale-changed', this.onLocaleChange)
		},
		methods: {
			onLocaleChange() {
				this.localeTick++
			},
			updateActiveTab() {
				const pages = getCurrentPages()
				if (pages.length > 0) {
					const route = pages[pages.length - 1].route || ''
					for (const tab of this.tabs) {
						if (route.includes(tab.page)) { this.activeTab = tab.page; break }
					}
				}
			},
			switchTab(page) {
				if (this.activeTab === page) return
				uni.switchTab({ url: `/pages/${page}/${page}` })
			}
		}
	}
</script>

<style lang="scss">
	.tabbar {
		position: fixed; bottom: 0; left: 0; right: 0;
		display: flex; align-items: flex-start;
		padding-top: 6px; height: 83px;
		padding-bottom: env(safe-area-inset-bottom, 0);
		z-index: 999;
	}
	.tabbar-bg {
		position: absolute; inset: 0;
		background: var(--card);
		backdrop-filter: blur(20px) saturate(180%);
		-webkit-backdrop-filter: blur(20px) saturate(180%);
		border-top: 0.5px solid var(--separator);
	}
	.tabbar-item {
		flex: 1; display: flex; flex-direction: column;
		align-items: center; justify-content: center;
		position: relative; z-index: 1;
		padding: 2px 0 4px;
		cursor: pointer; -webkit-tap-highlight-color: transparent;
	}
	.tabbar-icon { font-size: 23px; color: var(--secondary); margin-bottom: 1px; }
	.tabbar-label { font-size: 10px; color: var(--secondary); font-weight: 500; letter-spacing: -0.01em; }
	.tabbar-item.active .tabbar-icon { color: #007aff; }
	.tabbar-item.active .tabbar-label { color: #007aff; }
</style>
