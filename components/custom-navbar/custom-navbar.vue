<template>
	<!--
		自绘导航栏
		
		替代 uni 原生 bar：原生 bar 在部分 Android 机型上会出现
		高度不一致、刘海适配差、背景色偏灰等问题，且样式无法统一。
		
		用法：
		  <custom-navbar title="车次查询" />
		  <custom-navbar :title="$t('train.detail')" :show-back="true" />
		  
		组件会自动占位（状态栏 + 标题栏高度），页面内容无需再留白。
	-->
	<view class="navbar-wrap" :style="wrapStyle">
		<view class="navbar-inner" :style="innerStyle">
			<!-- 状态栏占位 -->
			<view class="status-bar" :style="{ height: statusBarHeight + 'px' }"></view>

			<!-- 标题栏 -->
			<view class="nav-bar">
				<!-- 左侧：返回 -->
				<view class="nav-side nav-left" @tap="onBack" v-if="showBack">
					<i class="fas fa-chevron-left nav-back-icon"></i>
				</view>
				<view class="nav-side nav-left" v-else></view>

				<!-- 中间：标题 -->
				<view class="nav-title-wrap">
					<text class="nav-title">{{ title }}</text>
					<text class="nav-sub" v-if="subtitle">{{ subtitle }}</text>
				</view>

				<!-- 右侧插槽，默认占位保持标题居中 -->
				<view class="nav-side nav-right">
					<slot name="right"></slot>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
	export default {
		name: 'custom-navbar',
		props: {
			/** 标题（调用方自行传入已翻译的文案） */
			title: { type: String, default: '' },
			/** 副标题，可选 */
			subtitle: { type: String, default: '' },
			/** 是否显示返回按钮 */
			showBack: { type: Boolean, default: true },
			/** 背景色，默认跟随主题卡片色 */
			bgColor: { type: String, default: '' }
		},
		data() {
			return {
				statusBarHeight: 0,
				navBarHeight: 44
			}
		},
		computed: {
			wrapStyle() {
				return `padding-top:${this.statusBarHeight}px;`
			},
			innerStyle() {
				const bg = this.bgColor || 'var(--card)'
				return `background:${bg};`
			}
		},
		created() {
			this.measure()
		},
		mounted() {
			this.measure()
		},
		methods: {
			/** 读取状态栏高度 */
			measure() {
				// #ifdef APP-PLUS
				try {
					this.statusBarHeight = plus.navigator.getStatusbarHeight() || 0
					return
				} catch (e) {}
				// #endif

				// #ifdef H5
				// H5 没有状态栏，给一个小的安全间距
				this.statusBarHeight = 0
				// #endif
			},
			/** 返回上一页；无上一页时回首页 */
			onBack() {
				const pages = getCurrentPages()
				if (pages.length > 1) {
					uni.navigateBack()
				} else {
					uni.switchTab({ url: '/pages/home/home' })
				}
			}
		}
	}
</script>

<style lang="scss">
	.navbar-wrap {
		position: sticky;
		top: 0;
		left: 0;
		right: 0;
		z-index: 999;
	}

	.navbar-inner {
		border-bottom: 0.5px solid var(--separator, rgba(60, 60, 67, 0.12));
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
	}

	.status-bar {
		width: 100%;
	}

	.nav-bar {
		height: 44px;
		display: flex;
		align-items: center;
		padding: 0 8px;
		box-sizing: border-box;
	}

	.nav-side {
		width: 52px;
		flex-shrink: 0;
		display: flex;
		align-items: center;
	}
	.nav-left { justify-content: flex-start; padding-left: 6px; }
	.nav-right { justify-content: flex-end; }

	.nav-back-icon {
		font-size: 18px;
		color: var(--theme, #1E6FD9);
		padding: 8px;
	}

	.nav-title-wrap {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1px;
	}
	.nav-title {
		font-size: 17px;
		font-weight: 600;
		color: var(--label, #1A1A1A);
		max-width: 100%;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.nav-sub {
		font-size: 11px;
		color: var(--secondary, #8E8E93);
	}
</style>
