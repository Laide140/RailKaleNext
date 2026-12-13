<template>
	<view class="splash" :style="themeStyle">

		<!-- 第一幕：版本海报 + 现在开始 -->
		<view class="stage intro" v-if="stage === 'intro'">
			<!-- 海报铺满全屏（aspectFill 放大，不压缩比例） -->
			<image class="poster" :src="posterSrc" mode="aspectFill"></image>
			<!-- 按钮浮在列车上方，不挤压海报 -->
			<view class="intro-bottom">
				<view class="start-btn" hover-class="start-hover" @tap="goChanges">
					<text class="start-text">{{ $t('splash.start') }}</text>
				</view>
				<text class="version-tag">{{ versionLabel }}</text>
			</view>
		</view>

		<!-- 第二幕：更新内容 -->
		<view class="stage changes" v-else>
			<scroll-view class="changes-scroll" scroll-y>
				<view class="changes-head">
					<text class="changes-title">{{ $t('splash.whatsNew') }}</text>
					<text class="changes-version">{{ versionLabel }}</text>
				</view>

				<view class="item" v-for="(it, i) in items" :key="i">
					<view class="item-head">
						<view class="item-icon">
							<i class="fas" :class="it.icon"></i>
						</view>
						<text class="item-title">{{ it.title }}</text>
					</view>
					<text class="item-body">{{ it.body }}</text>
				</view>

				<view class="changes-foot">
					<text class="foot-text">{{ $t('splash.farewell') }}</text>
				</view>
			</scroll-view>

			<!-- 右下角箭头：进入主页 -->
			<view class="next-btn" hover-class="next-hover" @tap="enterApp">
				<i class="fas fa-arrow-right"></i>
			</view>
		</view>

	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import pkg from '@/package.json'
	import { markVersionSeen } from '@/common/splash.js'

	export default {
		data() {
			return {
				stage: 'intro',
				version: (pkg && pkg.version) || '',
				posterSrc: '/static/splash/v1.2.4.jpg'
			}
		},
		computed: {
			versionLabel() {
				return 'v' + this.version
			},
			items() {
				return [
					{ icon: 'fa-layer-group', title: $t('splash.i1Title'), body: $t('splash.i1Body') },
					{ icon: 'fa-mobile-screen', title: $t('splash.i2Title'), body: $t('splash.i2Body') },
					{ icon: 'fa-arrow-left', title: $t('splash.i3Title'), body: $t('splash.i3Body') },
					{ icon: 'fa-wand-magic-sparkles', title: $t('splash.i4Title'), body: $t('splash.i4Body') },
					{ icon: 'fa-broom', title: $t('splash.i5Title'), body: $t('splash.i5Body') }
				]
			}
		},
		onLoad() {
			uni.hideHomeButton && uni.hideHomeButton()
			// 部分基座会带系统导航栏，这里自定义布局不需要
			uni.setNavigationBarTitle && uni.setNavigationBarTitle({ title: '' })
		},
		methods: {
			goChanges() {
				this.stage = 'changes'
			},
			enterApp() {
				// 记录本版本已浏览，之后直接进主页
				markVersionSeen(this.version)
				uni.reLaunch({ url: '/pages/home/home' })
			}
		}
	}
</script>

<style lang="scss">
	.splash {
		position: fixed;
		inset: 0;
		background: #fff;
		overflow: hidden;
	}

	.stage {
		position: absolute;
		inset: 0;
	}

	/* ===== 第一幕：海报 ===== */
	.intro {
		background: #eff4fa;
	}

	/* 海报铺满全屏：aspectFill 等比放大填满，不改变图片比例 */
	.poster {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}

	/* 按钮浮在列车上方，海报本身不被挤压 */
	.intro-bottom {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 0 32px calc(22px + env(safe-area-inset-bottom));
	}

	.start-btn {
		width: 100%;
		max-width: 320px;
		height: 52px;
		border-radius: 999px;
		/* 淡主题色：主题色浅底 + 主题色文字，与整张海报的浅蓝调协调 */
		background: rgba(255, 255, 255, 0.72);
		border: 1.5px solid var(--theme, #3B7DD8);
		backdrop-filter: blur(12px);
		-webkit-backdrop-filter: blur(12px);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 6px 20px rgba(59, 125, 216, 0.16);
		transition: transform 0.15s, background 0.15s;
	}

	.start-hover {
		transform: scale(0.97);
		background: rgba(255, 255, 255, 0.92);
	}

	.start-text {
		font-size: 17px;
		font-weight: 600;
		color: var(--theme, #3B7DD8);
		letter-spacing: 2px;
	}

	.version-tag {
		margin-top: 12px;
		font-size: 12px;
		color: #9fb2c9;
		letter-spacing: 1px;
	}

	/* ===== 第二幕：更新内容 ===== */
	.changes {
		background: #fff;
	}

	.changes-scroll {
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		bottom: 0;
		padding: 0 24px;
		box-sizing: border-box;
	}

	.changes-head {
		padding: calc(56px + env(safe-area-inset-top)) 0 22px;
		display: flex;
		flex-direction: column;
	}

	.changes-title {
		font-size: 26px;
		font-weight: 700;
		color: #111827;
		letter-spacing: 0.5px;
	}

	.changes-version {
		margin-top: 6px;
		font-size: 13px;
		color: #9ca3af;
	}

	.item {
		padding: 16px 0;
		border-bottom: 1px solid #f1f2f4;
	}

	.item:last-of-type {
		border-bottom: none;
	}

	.item-head {
		display: flex;
		align-items: center;
		margin-bottom: 8px;
	}

	.item-icon {
		width: 28px;
		height: 28px;
		border-radius: 9px;
		background: var(--theme, #3B7DD8);
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 10px;
		flex-shrink: 0;
		i {
			font-size: 13px;
			color: #fff;
		}
	}

	.item-title {
		font-size: 16px;
		font-weight: 600;
		color: #111827;
	}

	.item-body {
		display: block;
		font-size: 14px;
		line-height: 1.75;
		color: #4b5563;
	}

	.changes-foot {
		padding: 20px 0 calc(120px + env(safe-area-inset-bottom));
	}

	.foot-text {
		font-size: 13px;
		line-height: 1.7;
		color: #9ca3af;
	}

	/* ===== 右下角箭头 ===== */
	.next-btn {
		position: absolute;
		right: 24px;
		bottom: calc(28px + env(safe-area-inset-bottom));
		width: 56px;
		height: 56px;
		border-radius: 50%;
		background: var(--theme, #3B7DD8);
		display: flex;
		align-items: center;
		justify-content: center;
		box-shadow: 0 8px 22px rgba(59, 125, 216, 0.35);
		transition: transform 0.15s;
		i {
			font-size: 18px;
			color: #fff;
		}
	}

	.next-hover {
		transform: scale(0.92);
	}
</style>
