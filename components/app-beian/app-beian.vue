<template>
	<view class="beian" :class="{ compact }" v-if="beianNumber">
		<text class="beian-text">{{ beianNumber }}</text>
	</view>
</template>

<script>
	import pkg from '@/package.json'

	/**
	 * 备案号
	 *
	 * 号码在 package.json 的 beian_number 里配置，为空则不显示。
	 */
	export default {
		name: 'app-beian',
		props: {
			/** 紧凑模式：用于悬浮场景（如二级页），去掉大边距 */
			compact: { type: Boolean, default: false }
		},
		computed: {
			beianNumber() {
				try {
					return String((pkg && pkg.beian_number) || '').trim()
				} catch (e) {
					return ''
				}
			}
		}
	}
</script>

<style lang="scss">
	.beian {
		padding: 24px 16px calc(16px + env(safe-area-inset-bottom));
		display: flex;
		justify-content: center;
	}
	.beian.compact {
		padding: 4px 16px;
	}
	.beian-text {
		font-size: 11px;
		line-height: 1.6;
		color: var(--secondary);
		opacity: .7;
		text-align: center;
	}
</style>
