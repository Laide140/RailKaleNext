<template>
	<view class="detail" :style="themeStyle">

		<!-- 左上角返回箭头：悬浮在功能页之上（自定义导航栏，需避让状态栏） -->
		<view class="back-wrap" :style="{ top: (statusBarHeight + 8) + 'px' }">
			<view class="back-btn" hover-class="back-hover" @tap="goBack">
				<i class="fas fa-chevron-left"></i>
			</view>
			<text class="back-title">{{ section.titleKey ? $t(section.titleKey) : section.title }}</text>
		</view>

		<!-- 内容区：整个页面就是这个功能本身（动态组件渲染） -->
		<view class="content" :style="{ bottom: (floatingHeight + 20) + 'px', top: (statusBarHeight + 56) + 'px' }">
			<view class="feature-host">
				<component
					:is="currentComp"
					:key="current.path"
					:page-options="pageOptions"
				/>
			</view>
		</view>

		<!-- 悬浮切换条：矩形区域，图标 + 功能名 -->
		<!-- 宽度自适应内容，超出可用宽度时横向滚动 -->
		<view class="floatbar-wrap">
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

	const COMPONENTS = {
		'train-query': TrainQuery,
		'timetable': Timetable,
		'train-locate': TrainLocate,
		'train-radar': TrainRadar,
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
	}

	export default {
		components: COMPONENTS,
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
	.detail {
		min-height: 100vh;
		background: var(--bg);
		position: relative;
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
		position: fixed;
		left: 0;
		right: 0;
		bottom: 98px;
		overflow: hidden;
	}

	.feature-host {
		width: 100%;
		height: 100%;
		overflow-y: auto;
		-webkit-overflow-scrolling: touch;
	}

	/* ===== 悬浮切换条 ===== */
	/* 外层负责定位 + 居中，不撑满宽度 */
	.floatbar-wrap {
		position: fixed;
		left: 12px;
		right: 12px;
		bottom: 12px;
		z-index: 100;
		display: flex;
		justify-content: center;
		pointer-events: none;
	}

	/* 条本身宽度自适应内容；只有超宽时才撑满 */
	.floatbar {
		max-width: 100%;
		background: var(--card);
		border-radius: 18px;
		box-shadow: 0 6px 24px rgba(0, 0, 0, 0.14);
		overflow: hidden;
		pointer-events: auto;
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
