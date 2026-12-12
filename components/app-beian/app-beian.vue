<template>
	<view class="beian" v-if="beianNumber">
		<text class="beian-text">{{ beianNumber }}</text>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import pkg from '@/package.json'

	/**
	 * 备案号
	 *
	 * 号码在 package.json 的 beian_number 里配置，为空则不显示。
	 * 目前只在三级页面底部使用。
	 */
	export default {
		name: 'app-beian',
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
	.beian-text {
		font-size: 11px;
		line-height: 1.6;
		color: var(--secondary);
		opacity: .7;
		text-align: center;
	}
</style>
