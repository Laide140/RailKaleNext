<template>
	<view class="as-mask" :class="{ md3: isGoogleTheme }" v-if="visible" @tap="onCancel">
		<view class="as-sheet" @tap.stop="noop" @touchmove.stop>
			<view class="as-head" v-if="title">
				<text class="as-title">{{ title }}</text>
			</view>
			<!-- 选项列表用 scroll-view：城市/线路可能有几十项，
			     普通 view + overflow 在移动端滚动不可靠 -->
			<scroll-view class="as-list" scroll-y>
				<view
					class="as-item"
					v-for="(it, i) in itemList"
					:key="i"
					hover-class="as-hover"
					@tap="onPick(i)"
				>
					<text class="as-item-text">{{ it }}</text>
				</view>
			</scroll-view>
			<view class="as-gap"></view>
			<view class="as-item as-cancel" hover-class="as-hover" @tap="onCancel">
				<text class="as-item-text">{{ cancelText }}</text>
			</view>
		</view>
	</view>
</template>

<script>
	/**
	 * 自绘底部选项表，替代 uni.showActionSheet / plus.nativeUI.actionSheet
	 *   const idx = await this.$refs.sheet.pick({ itemList: ['A', 'B'], title: '选择' })
	 * 返回被点中的下标；取消返回 -1。
	 */
	import { t as $t } from '@/common/i18n.js'

	export default {
		name: 'app-action-sheet',
		data() {
			return {
				visible: false,
				title: '',
				itemList: [],
				cancelText: '',
				_resolve: null
			}
		},
		computed: {
			/** 选项区高度：按条数算，最多 8 行 */
			listHeight() {
				const n = (this.itemList || []).length
				const rows = Math.min(Math.max(n, 1), 8)
				return rows * 54 + 'px'
			}
		},
		methods: {
			noop() {},
			open(opt) {
				const o = opt || {}
				this.title = o.title || ''
				this.itemList = o.itemList || []
				this.cancelText = o.cancelText || $t('common.cancel')
				this.visible = true
				return new Promise(resolve => { this._resolve = resolve })
			},
			async pick(opt) {
				return await this.open(opt)
			},
			close(idx) {
				const r = this._resolve
				this._resolve = null
				this.visible = false
				if (r) r(typeof idx === 'number' ? idx : -1)
			},
			onPick(i) { this.close(i) },
			onCancel() { this.close(-1) }
		}
	}
</script>

<style lang="scss">
	.as-mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.35);
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		z-index: 9980;
	}
	.as-sheet {
		background: var(--card, #fff);
		border-radius: 16px 16px 0 0;
		padding: 6px 0 calc(10px + constant(safe-area-inset-bottom));
		padding-bottom: calc(10px + env(safe-area-inset-bottom));
		display: flex;
		flex-direction: column;
	}
	/* 选项区独立滚动。
	   uni 的 scroll-view 在 H5 下会包一层 .uni-scroll-view，
	   如果外层高度是设死的而内层没继承，内容就撑不出滚动区，
	   表现为「列表满屏但滑不动」。这里把两层高度都钉住。 */
	/* 选项区：最多 8 行，超出则内部滚动；取消按钮始终固定在底部 */
	.as-list {
		width: 100%;
		height: 432px;      /* 8 行 × 54px */
		flex: 0 0 auto;
	}
	.as-head {
		padding: 14px 20px 10px;
	}
	.as-title {
		font-size: 13px;
		color: var(--secondary, #8e8e93);
		text-align: center;
		display: block;
	}
	.as-item {
		height: 54px;
		min-height: 54px;
		flex: 0 0 54px;
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0 20px;
	}
	.as-item + .as-item {
		border-top: 1px solid var(--separator, #f0f0f0);
	}
	.as-item-text {
		font-size: 17px;
		color: var(--label, #111);
		text-align: center;
	}
	.as-gap {
		height: 8px;
		background: var(--bg, #f2f2f7);
	}
	.as-cancel .as-item-text {
		color: var(--secondary, #666);
		font-weight: 600;
	}
	.as-hover { opacity: 0.55; }
</style>
