<template>
	<view class="page" :style="themeStyle">

		<!-- 搜索 -->
		<view class="search-card">
			<input
				class="search-input"
				v-model="station"
				:placeholder="$t('station.stationPlaceholder3')"
				@confirm="search"
				@input="onInput"
			/>
			<app-button class="search-btn" @tap="search" :loading="loading">
				<i class="fas fa-search" style="font-size: 16px;"></i>
				<text>{{ $t('train.query') }}</text>
			</app-button>
		</view>

		<!-- 结果 -->
		<view class="result-section" v-if="searched">
			<!-- 0台0线且没有股道图：整页显示「未找到该站股道信息。」 -->
			<view class="empty-state" v-if="info && isEmptyScale && !layoutImg && !layoutPending">
				<i class="fas fa-train-subway" style="font-size: 40px; color: #c6c6c8; margin-bottom: 10px;"></i>
				<text>{{ $t('station.noLayoutInfo') }}</text>
			</view>
			<view class="result-card" v-else-if="info">
				<view class="result-station">
					<view class="station-icon">
						<i class="fas fa-train"></i>
					</view>
					<text class="station-title">{{ info.station }}</text>
				</view>
				<view class="metric-text" v-if="!isEmptyScale">
					<text class="metric-prefix">{{ $t('station.areaScale') }}</text>
					<text class="metric-plat">{{ platformText }}台</text>
					<text class="metric-line">{{ lineText }}线</text>
				</view>
				<!-- 0台0线：不显示台线数，改为提示反馈 -->
				<view class="metric-text metric-empty" v-else>
					<text>{{ $t('station.noScaleData') }}</text>
					<text class="feedback-link" @tap.stop="openFeedback">{{ $t('station.clickFeedback') }}</text>
				</view>
				<view class="tip" v-if="info.matched">
					<text>「{{ info.matched }}」近似匹配到 {{ info.station }}</text>
				</view>

				<!-- 车站布线图 -->
				<view class="layout-section" v-if="layoutImg">
					<view class="layout-title">
						<i class="fas fa-project-diagram"></i>
						<text>{{ $t('train.stationLayout') }}</text>
					</view>
					<view class="layout-thumb" @tap="previewLayout">
						<image class="layout-img" :src="layoutImg" mode="widthFix" @error="onLayoutError" @load="onLayoutLoad" />
						<view class="layout-mask">
							<i class="fas fa-expand"></i>
							<text>{{ $t('common.tapToView') }}</text>
						</view>
					</view>
				</view>
			</view>
			<view class="empty-state" v-if="!info && !loading">
				<i class="fas fa-train-subway" style="font-size: 40px; color: #c6c6c8; margin-bottom: 10px;"></i>
				<text>{{ $t('station.noPlatform') }}</text>
			</view>
		</view>
		<app-toast ref="toast" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getStationArea } from '@/service/api.js'
	import { openExternalUrl } from '@/common/raillog-oauth.js'

	// 车站布线图地址（维基图片库）
	const LAYOUT_IMG_BASE = 'https://next.laide.net.cn/images/station_line_image_wikipedia/'

	export default pageAsComponent({
		data() {
			return {
				station: '',
				loading: false,
				searched: false,
				info: null,
				layoutImg: '',        // 布线图地址（404 时清空，不显示）
				layoutPending: false, // 布线图还没加载完（避免误判「没图」）
			}
		},
		computed: {
			// 接口未返回数值时显示 --
			platformText() {
				const v = this.info && this.info.platform
				return (v === undefined || v === null || v === '') ? '--' : v
			},
			lineText() {
				const v = this.info && this.info.line
				return (v === undefined || v === null || v === '') ? '--' : v
			},
			/** 0台0线（视为无规模数据） */
			isEmptyScale() {
				const p = this.info && this.info.platform
				const l = this.info && this.info.line
				const num = (x) => (x === undefined || x === null || x === '' ? 0 : Number(x) || 0)
				return num(p) === 0 && num(l) === 0
			}
		},
		methods: {
			/** 打开反馈页（浏览器） */
			openFeedback() {
				try {
					openExternalUrl('https://next.laide.net.cn/bug-report/?isApp=1&type=1')
				} catch (e) {
					this.toast($t('msg.openFailed'))
				}
			},
			onInput() {
				// 输入变化时清除上次结果
				if (this.searched) {
					this.searched = false
					this.info = null
					this.layoutImg = ''
				}
			},
			async search() {
				const val = this.station.trim()
				if (!val) {
					this.toast($t('msg.enterStationName'))
					return
				}
				this.loading = true
				this.searched = true
				this.info = null
				this.layoutImg = ''
				try {
					const res = await getStationArea(val)
					// 成功：code === 200 且 data 存在
					if (res && (res.code === 200 || res.success) && res.data && res.data.station) {
						const stationName = res.data.station
						this.info = {
							station: stationName,
							platform: res.data.platform,
							line: res.data.line,
							matched: (res.message && res.message.includes('模糊')) ? val : null
						}
						this.buildLayoutImg(stationName, val)
					} else {
						this.toast($t('msg.stationNotFound'))
					}
				} catch (err) {
					console.error($t('msg.platformQueryFailed'), err)
					this.toast($t('msg.networkAbnormal'))
				} finally {
					this.loading = false
				}
			},
			// 构造布线图地址：站名（带“站”后缀）
			buildLayoutImg(stationName, fallbackName) {
				const name = this.withStationSuffix(stationName || fallbackName)
				if (!name) { this.layoutImg = ''; this.layoutPending = false; return }
				this.layoutPending = true
				this.layoutImg = LAYOUT_IMG_BASE + encodeURIComponent(name) + '.png'
			},
			// 补上“站”后缀（接口一般已返回，如“北京南站”；兜底处理“北京南”）
			withStationSuffix(name) {
				const n = String(name || '').trim()
				if (!n) return ''
				return n.endsWith('站') ? n : n + '站'
			},
			// 图片 404 / 加载失败 → 不显示
			onLayoutError() {
				this.layoutImg = ''
				this.layoutPending = false
			},
			onLayoutLoad() {
				this.layoutPending = false
			},
			// 查看大图
			previewLayout() {
				if (!this.layoutImg) return
				uni.previewImage({
					urls: [this.layoutImg],
					current: this.layoutImg
				})
			}
		}
	})
</script>

<style lang="scss">
	.page {
		padding: 0 16px 40px;
		background: #f2f2f7;
		min-height: 100vh;
	}

	/* ===== Search ===== */
	.search-card {
		display: flex;
		align-items: center;
		gap: 10px;
		background: rgba(255,255,255,0.8);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		border-radius: 14px;
		padding: 12px 16px;
		margin-bottom: 16px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.06);
		border: 0.5px solid rgba(60,60,67,0.06);
	}
	.search-input {
		flex: 1;
		font-size: 17px;
		color: #1c1c1e;
		background: #f5f7fa;
		border-radius: 10px;
		padding: 0 12px;
		border: none;
		outline: none;
		box-sizing: border-box;
		/* uni-app 的 input 不会仅靠 padding 撑开高度，必须显式指定 */
		height: 44px;
		line-height: 44px;
	}
	.search-btn {
		flex-shrink: 0;
		background: #5856d6;
		color: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		font-size: 15px;
		font-weight: 600;
		padding: 0 20px;
		height: 42px;
		border-radius: 21px;
		border: none;
		margin: 0;
	}
	.search-btn:active { opacity: 0.8; }

	/* ===== Quick Stations ===== */
	.section-title {
		font-size: 13px;
		font-weight: 600;
		color: #8e8e93;
		text-transform: uppercase;
		letter-spacing: 0.5px;
		margin-bottom: 10px;
		padding-left: 4px;
	}

	/* ===== Result ===== */
	.result-section { margin-top: 8px; }
	.result-card {
		background: rgba(255,255,255,0.8);
		backdrop-filter: blur(20px);
		-webkit-backdrop-filter: blur(20px);
		border-radius: 14px;
		padding: 22px 16px;
		box-shadow: 0 1px 3px rgba(0,0,0,0.06);
		border: 0.5px solid rgba(60,60,67,0.06);
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.result-station { display: flex; align-items: center; gap: 12px; margin-bottom: 18px; }
	.station-icon {
		width: 42px;
		height: 42px;
		border-radius: 12px;
		background: #5856d6;
		display: flex;
		align-items: center;
		justify-content: center;
		i { font-size: 20px; color: #fff; }
	}
	.station-title { font-size: 24px; font-weight: 700; color: #1c1c1e; }

	.metrics {
		display: flex;
		align-items: center;
		width: 100%;
		background: #f8f8fa;
		border-radius: 12px;
		padding: 16px 0;
	}
	.metric-item { flex: 1; display: flex; flex-direction: column; align-items: center; gap: 4px; }
	.metric-value {
		font-size: 40px;
		font-weight: 700;
		color: #5856d6;
		line-height: 1.1;
		font-variant-numeric: tabular-nums;
	}
	.metric-label { font-size: 13px; color: #8e8e93; font-weight: 500; }
	.metric-sep { width: 0.5px; height: 40px; background: rgba(60,60,67,0.1); }

	/* 查询结果文案：查询到车站规模为 X台 Y线 */
	.metric-text {
		display: flex;
		align-items: baseline;
		justify-content: center;
		flex-wrap: wrap;
		gap: 2px;
		width: 100%;
		background: #f8f8fa;
		border-radius: 12px;
		padding: 18px 16px;
	}
	.metric-prefix { font-size: 15px; color: #8e8e93; font-weight: 500; }
	.metric-plat { font-size: 30px; font-weight: 700; color: #5856d6; font-variant-numeric: tabular-nums; }
	.metric-line { font-size: 30px; font-weight: 700; color: #34c759; font-variant-numeric: tabular-nums; }

	/* 0台0线：没有该站数据 + 反馈链接 */
	.metric-empty {
		font-size: 14px;
		color: #8e8e93;
		justify-content: center;
	}
	.feedback-link {
		color: #007aff;
		font-weight: 600;
		margin-left: 4px;
	}

	.tip { margin-top: 14px; font-size: 12px; color: #c6c6c8; }

	/* ===== 车站布线图 ===== */
	.layout-section { width: 100%; margin-top: 18px; }
	.layout-title {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
		text-transform: uppercase;
		letter-spacing: 0.5px;
		margin-bottom: 10px;
		i { color: var(--blue); font-size: 13px; }
	}
	.layout-thumb {
		position: relative;
		border-radius: 12px;
		overflow: hidden;
		background: var(--fill);
		border: 0.5px solid var(--separator);
	}
	.layout-thumb:active { opacity: 0.85; }
	.layout-img { width: 100%; display: block; }
	.layout-mask {
		position: absolute;
		right: 10px;
		bottom: 10px;
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 5px 10px;
		border-radius: 14px;
		background: rgba(0,0,0,0.55);
		color: #fff;
		font-size: 12px;
		font-weight: 500;
		i { font-size: 12px; color: #fff; }
	}

	.empty-state {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 60px 0;
		color: #8e8e93;
		font-size: 15px;
	}
</style>
