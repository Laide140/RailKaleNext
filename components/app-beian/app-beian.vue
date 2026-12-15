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
	 * 号码在 package.json 里配置，为空则不显示：
	 *   beian_number     App 端（应用市场 / App 备案）
	 *   h5_beian_number  H5 端（网站 ICP 备案，必须展示）
	 *
	 * 两端备案体系不同、号码也不同，因此按平台取对应字段。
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
					// #ifdef H5
					return String((pkg && pkg.h5_beian_number) || '').trim()
					// #endif
					// #ifndef H5
					return String((pkg && pkg.beian_number) || '').trim()
					// #endif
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
