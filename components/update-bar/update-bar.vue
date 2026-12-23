<template>
	<!--
	  新版本提示条（App 专用，H5 不渲染）
	  规范要求：识别到新版本后顶部弹出，永不自动关闭 —— 没有关闭按钮，
	  也不随页面滚动隐藏，只有点击后进入更新页。
	-->
	<view class="update-bar" :class="{ md3: isGoogleTheme }" v-if="visible" @tap="goUpdate">
		<i class="fas fa-circle-up bar-icon"></i>
		<view class="bar-text">
			<text class="bar-title">发现新版本 {{ latestName }}</text>
			<text class="bar-sub">当前 {{ curName }}，点击查看更新</text>
		</view>
		<i class="fas fa-chevron-right bar-arrow"></i>
	</view>
</template>

<script>
	import { checkNewVersion, isUpdateSupported, currentVersionCode, currentVersionName } from '@/common/update.js'

	export default {
		name: 'update-bar',
		data() {
			return {
				visible: false,
				latestName: '',
				curName: ''
			}
		},
		computed: {
			curCode() {
				return currentVersionCode()
			}
		},
		created() {
			this.check()
		},
		methods: {
			async check() {
				if (!isUpdateSupported()) return
				this.curName = currentVersionName() || ''
				try {
					const info = await checkNewVersion()
					if (info) {
						this.latestName = info.verName || this.formatName(info.ver)
						this.visible = true
					}
				} catch (e) {
					// 检查失败不打扰用户，不显示提示条
				}
			},
			/** 1200 → 1.2.0（仅作兜底，正常拿接口里的 verName） */
			formatName(code) {
				const s = String(code)
				if (s.length < 4) return s
				const major = s.slice(0, s.length - 3)
				const minor = s.slice(s.length - 3, s.length - 1)
				const patch = s.slice(-1)
				return `${major}.${minor}.${patch}`
			},
			goUpdate() {
				uni.navigateTo({ url: '/pages/update/update' })
			}
		}
	}
</script>

<style lang="scss">
	.update-bar {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 10px 14px;
		background: var(--theme-soft, #cce4ff);
		border-bottom: 1px solid var(--theme-border, rgba(0, 122, 255, 0.22));
	}
	.bar-icon { font-size: 16px; color: var(--theme-text, #3B7DD8); flex-shrink: 0; }
	.bar-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
	.bar-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--theme-text, #3B7DD8);
	}
	.bar-sub { font-size: 11px; color: var(--secondary, #8e8e93); }
	.bar-arrow { font-size: 12px; color: var(--theme-text, #3B7DD8); flex-shrink: 0; }
</style>
