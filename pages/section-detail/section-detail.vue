<template>
	<view class="detail" :class="{ 'is-fullscreen': isFullscreen }" :style="[themeStyle, { paddingTop: isFullscreen ? '0px' : (statusBarHeight + 56) + 'px' }]">

		<!-- 左上角返回箭头：悬浮在功能页之上（自定义导航栏，需避让状态栏） -->
		<view class="back-wrap" v-if="!isFullscreen" :style="{ top: (statusBarHeight + 8) + 'px' }">
			<view class="back-btn" hover-class="back-hover" @tap="goBack">
				<i class="fas fa-chevron-left"></i>
			</view>
			<text class="back-title">{{ section.titleKey ? $t(section.titleKey) : section.title }}</text>
		</view>

		<!-- 内容区：整个页面就是这个功能本身（动态组件渲染） -->
		<view class="content">
			<view class="feature-host">
				<rk-train-query v-if="current.path === 'train-query'" :page-options="pageOptions" />
				<rk-timetable v-else-if="current.path === 'timetable'" :page-options="pageOptions" />
				<rk-train-locate v-else-if="current.path === 'train-locate'" :page-options="pageOptions" />
				<rk-train-radar v-else-if="current.path === 'train-radar'" :page-options="pageOptions" />
				<rk-train-status v-else-if="current.path === 'train-status'" :page-options="pageOptions" />
				<rk-emu-query v-else-if="current.path === 'emu-query'" :page-options="pageOptions" />
				<rk-station-screen v-else-if="current.path === 'station-screen'" :page-options="pageOptions" />
				<rk-ticket-gate v-else-if="current.path === 'ticket-gate'" :page-options="pageOptions" />
				<rk-traffic-query v-else-if="current.path === 'traffic-query'" :page-options="pageOptions" />
				<rk-station-code v-else-if="current.path === 'station-code'" :page-options="pageOptions" />
				<rk-station-area v-else-if="current.path === 'station-area'" :page-options="pageOptions" />
				<rk-sale-time v-else-if="current.path === 'sale-time'" :page-options="pageOptions" />
				<rk-speed-test v-else-if="current.path === 'speed-test'" :page-options="pageOptions" />
				<rk-route-planner v-else-if="current.path === 'route-planner'" :page-options="pageOptions" />
				<rk-souvenir-ticket v-else-if="current.path === 'souvenir-ticket'" :page-options="pageOptions" />
				<rk-train-broadcast v-else-if="current.path === 'train-broadcast'" :page-options="pageOptions" />
				<rk-big-data v-else-if="current.path === 'big-data'" :page-options="pageOptions" />
				<rk-operation-share v-else-if="current.path === 'operation-share'" :page-options="pageOptions" />
				<rk-ask-tietie v-else-if="current.path === 'ask-tietie'" :page-options="pageOptions" />
			</view>
		</view>

		<!-- 悬浮切换条：矩形区域，图标 + 功能名 -->
		<!-- 宽度自适应内容，超出可用宽度时横向滚动 -->
		<view class="floatbar-wrap" v-if="!isFullscreen">
		<view class="floatbar" :class="{ 'is-scroll': isScroll }">
			<scroll-view class="floatbar-scroll" scroll-x :show-scrollbar="false">
				<view class="floatbar-inner">
					<view
						class="fb-item"
						:class="{ active: i === activeIndex }"
						v-for="(item, i) in features"
						:key="item.path"
						@tap="switchTo(i)"
					>
						<view class="fb-icon">
							<i class="fas" :class="item.icon"></i>
						</view>
						<text class="fb-label">{{ featureLabel(item) }}</text>
					</view>
				</view>
			</scroll-view>
		</view>
		</view>


		<!-- 备案号：整页已占满，改为悬浮在切换条下方（不参与 flex 布局） -->
		<view class="beian-float">
			<app-beian compact />
		</view>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { SECTIONS, getFeaturesByIds } from '@/common/features.js'

	// 功能页当作组件注册（页面文件已用 pageAsComponent 包装）
	import TrainQuery from '@/pages/train-query/train-query.vue'
	import Timetable from '@/pages/timetable/timetable.vue'
	import TrainLocate from '@/pages/train-locate/train-locate.vue'
	import TrainRadar from '@/pages/train-radar/train-radar.vue'
	import TrainStatus from '@/pages/train-status/train-status.vue'
	import EmuQuery from '@/pages/emu-query/emu-query.vue'
	import StationScreen from '@/pages/station-screen/station-screen.vue'
	import TicketGate from '@/pages/ticket-gate/ticket-gate.vue'
	import TrafficQuery from '@/pages/traffic-query/traffic-query.vue'
	import StationCode from '@/pages/station-code/station-code.vue'
	import StationArea from '@/pages/station-area/station-area.vue'
	import SaleTime from '@/pages/sale-time/sale-time.vue'
	import SpeedTest from '@/pages/speed-test/speed-test.vue'
	import RoutePlanner from '@/pages/route-planner/route-planner.vue'
	import SouvenirTicket from '@/pages/souvenir-ticket/souvenir-ticket.vue'
	import TrainBroadcast from '@/pages/train-broadcast/train-broadcast.vue'
	import BigData from '@/pages/big-data/big-data.vue'
	import OperationShare from '@/pages/operation-share/operation-share.vue'
	import AskTietie from '@/pages/ask-tietie/ask-tietie.vue'

	const COMPONENTS = {
		'train-query': TrainQuery,
		'timetable': Timetable,
		'train-locate': TrainLocate,
		'train-radar': TrainRadar,
		'train-status': TrainStatus,
		'emu-query': EmuQuery,
		'station-screen': StationScreen,
		'ticket-gate': TicketGate,
		'traffic-query': TrafficQuery,
		'station-code': StationCode,
		'station-area': StationArea,
		'sale-time': SaleTime,
		'speed-test': SpeedTest,
		'route-planner': RoutePlanner,
		'souvenir-ticket': SouvenirTicket,
		'train-broadcast': TrainBroadcast,
		'big-data': BigData,
		'operation-share': OperationShare,
		'ask-tietie': AskTietie,
	}

	export default {
		components: {
			'rk-train-query': TrainQuery,
			'rk-timetable': Timetable,
			'rk-train-locate': TrainLocate,
			'rk-train-radar': TrainRadar,
			'rk-train-status': TrainStatus,
			'rk-emu-query': EmuQuery,
			'rk-station-screen': StationScreen,
			'rk-ticket-gate': TicketGate,
			'rk-traffic-query': TrafficQuery,
			'rk-station-code': StationCode,
			'rk-station-area': StationArea,
			'rk-sale-time': SaleTime,
			'rk-speed-test': SpeedTest,
			'rk-route-planner': RoutePlanner,
			'rk-souvenir-ticket': SouvenirTicket,
			'rk-train-broadcast': TrainBroadcast,
			'rk-big-data': BigData,
			'rk-operation-share': OperationShare,
			'rk-ask-tietie': AskTietie,
		},
		data() {
			return {
				section: { title: '', subtitle: '', icon: '' },
				features: [],
				activeIndex: 0,
				floatingHeight: 78,
				pageOptions: {},
				isScroll: false,
				statusBarHeight: 0
			}
		},
		computed: {
			customCards() { return this.$store.state.settings.customCards },
			current() {
				return this.features[this.activeIndex] || { path: '', icon: 'fa-question', label: '' }
			},
			/** 雷达等需要独占全屏的功能：隐藏外层返回键与切换条 */
			isFullscreen() {
				return this.current.path === 'train-radar' || this.current.path === 'ask-tietie'
			},
			/** 条目总宽是否超出可用宽度（决定要不要横向滚动） */
			estimatedWidth() {
				// 每项 min-width 62px + 左右 padding 16px，取 78px 估宽
				return this.features.length * 78 + 20
			},
			currentComp() {
				return COMPONENTS[this.current.path] || null
			}
		},
		onLoad(options) {
			const id = options.id || 'travel'
			if (id.indexOf('custom-') === 0) {
				const cardId = id.substring(7)
				const card = this.customCards.find(c => c.id === cardId)
				if (card) {
					this.section = {
						title: card.title || $t('settings.myCards'),
						subtitle: '',
						icon: 'fa-th-large'
					}
					this.features = getFeaturesByIds(card.features)
				}
			} else {
				const sec = SECTIONS.find(s => s.id === id)
				if (sec) {
					this.section = {
						title: sec.title,
						titleKey: sec.titleKey,
						subtitle: sec.subtitle,
						subtitleKey: sec.subtitleKey,
						icon: sec.icon
					}
					this.features = getFeaturesByIds(sec.features)
				}
			}

			// 支持从外部指定初始功能（?id=travel&f=timetable）
			if (options.f) {
				const i = this.features.findIndex(x => x.path === options.f)
				if (i >= 0) this.activeIndex = i
			}

			// 自定义导航栏：取状态栏高度做避让
			try {
				const si = uni.getSystemInfoSync()
				this.statusBarHeight = si.statusBarHeight || 0
			} catch (e) {}

			// 切换条是否横向滚动：按屏幕可用宽度判断
			try {
				const si = uni.getSystemInfoSync()
				const avail = (si.windowWidth || 375) - 24   // 左右各 12px 边距
				this.isScroll = this.estimatedWidth > avail
				this.floatingHeight = 78
			} catch (e) {}

			const navTitle = this.section.titleKey ? $t(this.section.titleKey) : (this.section.title || $t('common.features'))
			uni.setNavigationBarTitle({ title: navTitle })
		},
		methods: {
			featureLabel(item) {
				if (!item) return ''
				return item.labelKey ? $t(item.labelKey) : (item.label || '')
			},
			switchTo(i) {
				if (i === this.activeIndex) return
				this.activeIndex = i
				this.pageOptions = {}
			},
			/** 返回上一页；没有历史时回首页 */
			goBack() {
				const pages = getCurrentPages()
				if (pages && pages.length > 1) {
					uni.navigateBack({ delta: 1 })
				} else {
					uni.switchTab({ url: '/pages/home/home' })
				}
			}
		}
	}
</script>

<style lang="scss">
	/* 整页 flex 列：内容区自适应剩余高度，切换条固定在底部 */
	.detail {
		height: 100vh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		background: var(--bg);
		position: relative;
		box-sizing: border-box;
	}

	/* ===== 左上角返回 ===== */
	.back-wrap {
		position: fixed;
		left: 8px;
		z-index: 120;
		display: flex;
		align-items: center;
	}

	.back-btn {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		display: flex;
		align-items: center;
		justify-content: center;
		background: rgba(255, 255, 255, 0.92);
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
		backdrop-filter: blur(8px);
		i {
			font-size: 15px;
			color: #333;
		}
	}

	.back-hover {
		background: rgba(240, 240, 240, 0.95);
		transform: scale(0.94);
	}

	.back-title {
		margin-left: 8px;
		padding: 5px 12px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 600;
		color: #333;
		background: rgba(255, 255, 255, 0.92);
		box-shadow: 0 2px 10px rgba(0, 0, 0, 0.12);
		backdrop-filter: blur(8px);
	}

	/* ===== 内容区：铺满，底部留出悬浮条空间 ===== */
	.content {
		flex: 1;
		min-height: 0;
		overflow: hidden;
		padding: 0 0 8px;
	}
	.detail.is-fullscreen .content { padding-bottom: 0; }

	.feature-host {
		width: 100%;
		height: 100%;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
		/* 底部悬浮切换条的高度：功能页的「固定悬浮」元素用 var(--floatbar-h)
		   往下让出这段，避免被切换条遮住；单独打开功能页时该变量未定义，用 0 */
		--floatbar-h: 78px;
	}

	/* ===== 悬浮切换条 ===== */
	/* 外层负责定位 + 居中，不撑满宽度 */
	/* 备案号悬浮层：脱离 flex 流，贴在切换条下方 */
	.beian-float {
		position: fixed;
		left: 0;
		right: 0;
		bottom: 2px;
		z-index: 90;
		pointer-events: none;
	}

	.floatbar-wrap {
		flex-shrink: 0;
		/* 底部多留 24px 给备案号，避免两者重叠 */
		padding: 0 12px 24px;
		display: flex;
		justify-content: center;
	}

	/* 条本身宽度自适应内容；只有超宽时才撑满 */
	.floatbar {
		max-width: 100%;
		background: var(--card);
		border-radius: 18px;
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.14);
		overflow: hidden;
	}

	/* 超宽时横向滚动，宽度锁定为可用宽度 */
	.floatbar.is-scroll {
		width: 100%;
	}

	.floatbar-scroll {
		white-space: nowrap;
		max-width: 100%;
	}

	.floatbar-inner {
		display: inline-flex;
		align-items: center;
		padding: 8px 10px;
	}

	.fb-item {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		min-width: 62px;
		padding: 6px 8px;
		border-radius: 12px;
		transition: background 0.18s;
	}

	.fb-item.active {
		background: var(--theme-soft);
	}

	.fb-icon {
		width: 26px;
		height: 26px;
		border-radius: 8px;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 4px;
		transition: background 0.18s;
		i {
			font-size: 14px;
			color: var(--secondary);
			transition: color 0.18s;
		}
	}

	.fb-item.active .fb-icon {
		background: var(--theme);
		i { color: #fff; }
	}

	.fb-label {
		font-size: 11px;
		color: var(--secondary);
		line-height: 1.2;
		text-align: center;
	}

	.fb-item.active .fb-label {
		color: var(--theme);
		font-weight: 600;
	}
</style>
