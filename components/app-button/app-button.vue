<template>
	<view
		class="app-button"
		:class="{ 'is-loading': loading, 'is-disabled': disabled || loading }"
		:disabled="(disabled || loading) ? true : null"
		@tap="onTap"
		hover-class="app-button-hover"
		:hover-stay-time="80"
	>
		<view class="app-button-spinner" v-if="loading"></view>
		<view class="app-button-inner"><slot /></view>
	</view>
</template>

<script>
	/**
	 * 自绘按钮，替代 uni 自带 <button>
	 * 用法与 button 基本一致：class / :loading / :disabled / @tap
	 * 样式由使用方的 class 决定；根节点预留 flex 居中与 loading 转圈。
	 */
	export default {
		name: 'app-button',
		props: {
			loading: { type: Boolean, default: false },
			disabled: { type: Boolean, default: false }
		},
		methods: {
			onTap(e) {
				if (this.loading || this.disabled) return
				// uni-app H5 会把模板里的 @tap 编译成组件的 click 监听；
				// App 端则保留 tap。按实际监听器只触发一次。
				if (this.$listeners && this.$listeners.click && !this.$listeners.tap) this.$emit('click', e)
				else this.$emit('tap', e)
			}
		}
	}
</script>

<style lang="scss">
	.app-button {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		box-sizing: border-box;
		position: relative;
		cursor: pointer;
		-webkit-tap-highlight-color: transparent;
		user-select: none;
	}
	.app-button.is-disabled { opacity: .5; pointer-events: none; }
	.app-button-hover { opacity: .82; }
	.app-button-inner { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-width: 0; }
	.app-button-spinner { width: 14px; height: 14px; border: 2px solid currentColor; border-top-color: transparent; border-radius: 50%; animation: appButtonSpin .7s linear infinite; flex-shrink: 0; margin-right: 3px; }
	@keyframes appButtonSpin { to { transform: rotate(360deg); } }
</style>
