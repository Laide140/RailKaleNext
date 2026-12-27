<template>
	<view class="home" :style="themeStyle">

		<!-- 新版本提示条：识别到新版本后常驻顶部，不自动关闭（仅 App） -->
		<update-bar />

		<!-- 强制更新遮罩：命中强推时整屏接管，自动下载并安装 -->
		<app-force-update />

		<!-- 通知条：点击查看全文 -->

		<!-- 顶部搜索：问铁铁入口只放灰色线稿 logo，与搜索框齐平、在搜索框左侧 -->
		<view class="search-wrap">
			<view class="home-search-row">
				<view class="home-ask-logo-wrap" hover-class="home-ask-hover" @tap="goAskTietie">
					<image class="home-ask-logo" :src="askLogoSrc" mode="aspectFit" />
				</view>
				<view class="search-section">
				<i class="fas fa-search search-icon"></i>
				<input
					class="search-input"
					v-model="searchText"
					:placeholder="$t('home.searchPlaceholder')"
					placeholder-class="search-placeholder"
					confirm-type="search"
					@input="onSearchInput"
					@focus="onSearchFocus"
					@confirm="doSearch"
				/>
				<text class="search-cancel" v-if="searchText" @click="clearSearch">✕</text>
				<view class="search-btn" @click="doSearch">{{ $t('home.search') }}</view>
				</view>
			</view>

			<!-- 候选列表：点选直接进对应页面，继续输入则实时刷新 -->
			<view class="suggest" v-if="showSuggest && suggestions.length">
				<scroll-view class="suggest-scroll" scroll-y>
					<view
						class="suggest-item"
						v-for="(it, i) in suggestions"
						:key="it.kind + it.value + i"
						hover-class="suggest-hover"
						@tap="pickSuggestion(it)"
					>
						<i class="fas suggest-icon" :class="kindIcon(it.kind)"></i>
						<view class="suggest-body">
							<text class="suggest-name">{{ it.value }}</text>
							<text class="suggest-meta">{{ it.meta }}</text>
						</view>
						<text class="suggest-kind">{{ kindLabel(it.kind) }}</text>
					</view>
				</scroll-view>
			</view>
		</view>

		<!-- 点空白处收起候选 -->
		<view class="suggest-mask" v-if="showSuggest && suggestions.length" @tap="hideSuggest"></view>

		<!-- 2026 年度报告入口：仅在 12-31 23:30~23:59（权威时间）挂在首页 -->
		<view class="annual-entry" v-if="annualEntryVisible" @tap="goAnnualReport">
			<view class="annual-entry-glow"></view>
			<view class="annual-entry-left">
				<text class="annual-entry-kicker">RAILKALE · 2026</text>
				<text class="annual-entry-title">我的 2026 年度乘车报告</text>
				<text class="annual-entry-sub">这一年坐过的车，都值得被记住</text>
			</view>
			<view class="annual-entry-arrow"><i class="fas fa-arrow-right-long"></i></view>
		</view>
		<!-- 模式一：分区卡片（2.0：仅图标 + 标题，无副标题/功能列表） -->
		<template v-if="homeLayout === 'card'">
			<view
				class="section-card"
				v-for="sec in sections"
				:key="sec.id"
				@click="onSectionTap(sec)"
			>
				<view class="card-overlay">
					<view class="card-top">
						<view class="card-icon">
							<i class="fas" :class="sec.icon"></i>
						</view>
						<text class="card-title">{{ sec.titleKey ? $t(sec.titleKey) : sec.title }}</text>
						<text class="card-arrow">›</text>
					</view>
					<text class="card-subtitle">{{ sec.subtitleKey ? $t(sec.subtitleKey) : sec.subtitle }}</text>
				</view>
			</view>
		</template>

		<!-- 模式二：宫格 -->
		<template v-if="homeLayout === 'grid'">
			<view class="section-block" v-for="sec in sections" :key="sec.id">
				<view class="grid-section-title">
					<i class="fas" :class="sec.icon"></i>
					<text>{{ sec.titleKey ? $t(sec.titleKey) : sec.title }}</text>
				</view>
				<view class="grid">
					<view class="grid-item" v-for="fid in sec.features" :key="fid" @click="goToPage(featurePath(fid))">
						<view class="grid-icon">
							<i class="fas grid-icon-text" :class="featureIcon(fid)"></i>
						</view>
						<text class="grid-label">{{ featureLabel(fid) }}</text>
					</view>
				</view>
			</view>
		</template>

		<!-- 模式三：自定义卡片 -->
		<template v-if="homeLayout === 'custom'">
			<view
				class="section-card custom-card"
				:class="{ 'has-bg': !!card.bgImage }"
				v-for="card in customCards"
				:key="card.id"
				:style="customCardStyle(card)"
				@click="goToCustom(card.id)"
			>
				<view class="card-overlay">
					<view class="card-top">
						<view class="card-icon">
							<i class="fas fa-th-large"></i>
						</view>
						<text class="card-arrow">›</text>
					</view>
					<text class="card-title">{{ card.title || '未命名卡片' }}</text>
					<view class="card-tags">
						<text class="card-tag" v-for="fid in card.features" :key="fid">{{ featureLabel(fid) }}</text>
					</view>
				</view>
			</view>
			<view class="empty-custom" v-if="!customCards.length" @click="goEditor">
				<i class="fas fa-palette"></i>
				<text>还没有自定义卡片，去创建</text>
			</view>
		</template>


		<app-toast ref="toast" />
		<app-modal ref="modal" />

		<!-- 备案号 -->
		<app-beian />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { FEATURES, SECTIONS, getFeature } from '@/common/features.js'
	import { getTelecode, matchStations } from '@/common/station.js'
	import { matchFreightStations } from '@/common/freight.js'
	import { preselectTrain } from '@/service/api.js'
	import pkg from '@/package.json'
	import AppForceUpdate from '@/components/app-force-update/app-force-update.vue'
	import { tietieLineartSvg } from '@/common/tietie-lineart.js'
	import { getAuthoritativeNow, getAnnualTimeState, ANNUAL_WINDOWS } from '@/common/authoritative-time.js'
	import { isAnnualSplashSeen, markAnnualSplashSeen } from '@/common/annual-report.js'

	export default {
		components: { AppForceUpdate },
		data() {
			return {
				sections: SECTIONS,
				allFeatures: FEATURES,
				searchText: '',
				suggestions: [],
				showSuggest: false,
				searchTimer: null,
				searchSeq: 0,
				annualEntryVisible: false,
				annualBusy: false
			}
		},
		computed: {
			homeLayout() { return this.$store.state.settings.homeLayout },
			customCards() { return this.$store.state.settings.customCards },
			// 首页左上角：线稿 SVG，按当前主题色着色（其他位置继续用彩色原稿）
			askLogoSrc() {
				const svg = tietieLineartSvg(this.themeColor)
				return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
			}
		},
		onShow() {
			this.checkAnnualReport()
		},
		methods: {
			noop() {},
			/** 权威时间判断年度报告入口 / 元旦开屏（只弹一次） */
			async checkAnnualReport() {
				if (this.annualBusy) return
				this.annualBusy = true
				try {
					const now = await getAuthoritativeNow()
					const st = getAnnualTimeState(now.ms)
					this.annualEntryVisible = !!st.entry
					if (st.splash && !isAnnualSplashSeen()) {
						markAnnualSplashSeen()
						uni.navigateTo({ url: '/pages/annual-report/annual-report?mode=splash' })
					}
				} catch (e) {
					this.annualEntryVisible = false
				} finally {
					this.annualBusy = false
				}
			},
			goAnnualReport() {
				uni.navigateTo({ url: '/pages/trip-report/trip-report?year=2026' })
			},
			/** 搜索「年度报告」再次打开：2027-01-01 00:00 前提示活动未开放 */
			async openAnnualFromSearch() {
				try {
					const now = await getAuthoritativeNow()
					if (!now || now.ms < ANNUAL_WINDOWS.splashStart) {
						this.toast('活动未开放')
						return
					}
					uni.navigateTo({ url: '/pages/annual-report/annual-report?mode=report' })
				} catch (e) {
					this.toast('活动未开放')
				}
			},
			goAskTietie() {
				uni.navigateTo({ url: '/pages/ask-tietie/ask-tietie' })
			},
			featureIcon(id) { const f = getFeature(id); return f ? f.icon : 'fa-question' },
			featureLabel(id) {
				const f = getFeature(id)
				if (!f) return id
				return f.labelKey ? this.$t(f.labelKey) : f.label
			},
			featurePath(id) { const f = getFeature(id); return f ? f.path : id },

			// ===== 搜索候选 =====
			onSearchFocus() {
				if (this.suggestions.length) this.showSuggest = true
			},
			onSearchInput() {
				if (this.searchTimer) clearTimeout(this.searchTimer)
				const kw = String(this.searchText || '').trim().replace(/站$/, '')
				if (!kw) {
					this.suggestions = []
					this.showSuggest = false
					return
				}
				// 防抖：输入停顿 260ms 后再查
				this.searchTimer = setTimeout(() => this.buildSuggestions(kw), 260)
			},
			/**
			 * 生成候选：车站（查本地车站表）+ 车次（RailGo 车次预选）
			 * 两者并发，谁先到先显示，最终合并。
			 */
			async buildSuggestions(kw) {
				const seq = ++this.searchSeq
				const out = []

				// 年度报告：搜索「年度报告」出现专用候选（点击/回车都走年度报告入口 + 时间门禁）
				if (String(kw || '').indexOf('年度报告') >= 0) {
					out.push({
						kind: 'annual',
						value: '2026 年度报告',
						meta: '查看这一年的铁路记忆'
					})
				}

				// 车站：本地车站表前缀/包含匹配，最多 5 条
				try {
					const stations = await matchStations(kw, 0)
					stations.forEach(x => out.push({
						kind: 'station',
						value: x.name,
						meta: [x.city, x.telecode].filter(Boolean).join(' · '),
						telecode: x.telecode
					}))
				} catch (e) {}

				// 货运站：本地快照数据（static/data/freight-stations.json，首次查询时加载）
				try {
					const fgs = await matchFreightStations(kw, 20)
					fgs.forEach(x => out.push({
						kind: 'freight',
						value: x.name,
						// 货运站展示 TMISM（95306 主键），不用电报码
						meta: [x.bureau, 'TMISM ' + x.tmism].filter(Boolean).join(' · '),
						tmism: x.tmism,
						candidate: x
					}))
				} catch (e) {}

				// 车次：RailGo 预选词，最多 6 条
				try {
					const trains = await preselectTrain(kw)
					trains.forEach(no => out.push({
						kind: 'train',
						value: no,
						meta: '车次'
					}))
				} catch (e) {}

				// 丢弃过期结果
				if (seq !== this.searchSeq) return
				// 不再限制总数，由列表的滚动容器承载
				this.suggestions = out
				this.showSuggest = out.length > 0
			},
			hideSuggest() {
				this.showSuggest = false
			},
			clearSearch() {
				this.searchText = ''
				this.suggestions = []
				this.showSuggest = false
			},
			/** 候选类型 → 图标 */
			kindIcon(kind) {
				if (kind === 'station') return 'fa-location-dot'
				if (kind === 'freight') return 'fa-box'
				if (kind === 'annual') return 'fa-star'
				return 'fa-train'
			},
			/** 候选类型 → 右侧标签 */
			kindLabel(kind) {
				if (kind === 'station') return '车站'
				if (kind === 'freight') return '货运'
				if (kind === 'annual') return '年度报告'
				return '车次'
			},
			pickSuggestion(it) {
				this.showSuggest = false
				if (it.kind === 'annual') {
					this.openAnnualFromSearch()
					return
				}
				if (it.kind === 'freight') {
					// 跳车站页展示货运卡片（带 kind 区分，避免同名客运站先命中）
					uni.navigateTo({
						url: `/pages/station-query/station-query?kind=freight&name=${encodeURIComponent(it.value)}`
					})
					return
				}
				if (it.kind === 'station') {
					uni.navigateTo({
						url: `/pages/station-query/station-query?name=${encodeURIComponent(it.value)}`
					})
					return
				}
				this.searchText = it.value
				this.goTrainDetail(it.value)
			},

			/**
			 * 顶部统一搜索：输入可能是车次也可能是车站。
			 * 判定方式：去掉末尾的「站」字后，能在车站表里查到就是车站，
			 * 否则按车次处理。
			 */
			async doSearch() {
				let q = String(this.searchText || '').trim()
				if (!q) {
					this.toast($t('msg.enterTrainOrStation'))
					return
				}
				if (q.indexOf('年度报告') >= 0) {
					this.hideSuggest()
					this.openAnnualFromSearch()
					return
				}
				// 自动剔除末尾的「站」字（北京南站 → 北京南）
				q = q.replace(/站$/, '')
				if (!q) {
					this.toast($t('msg.enterTrainOrStation'))
					return
				}

				// 先按车站名查表
				let telecode = null
				try {
					telecode = await getTelecode(q)
				} catch (e) { /* 车站表加载失败则按车次处理 */ }

				if (telecode) {
					// 是车站 → 进车站卡片页
					uni.navigateTo({
						url: `/pages/station-query/station-query?name=${encodeURIComponent(q)}`
					})
					return
				}

				// 不是车站 → 当作车次
				this.goTrainDetail(q.toUpperCase())
			},
			goTrainDetail(trainNo) {
				if (!trainNo) return
				this.$store.commit('addSearchHistory', { train: trainNo, time: Date.now() })
				uni.navigateTo({
					url: `/pages/train-detail/train-detail?train=${encodeURIComponent(trainNo)}`
				})
			},
			customCardStyle(card) {
				if (card.bgImage) {
					return {
						backgroundImage: `url(${card.bgImage})`,
						backgroundSize: 'cover',
						backgroundPosition: 'center',
						transform: 'translateZ(0)'
					}
				}
				// 无背景图时统一使用主题色淡底（不再逐卡片配色）
				return { backgroundColor: 'var(--theme-soft)' }
			},
			goToPage(path) {
				const url = `/pages/${path}/${path}`
				const tabBarPages = ['home', 'settings', 'about']
				if (tabBarPages.includes(path)) {
					uni.switchTab({ url })
				} else {
					uni.navigateTo({ url })
				}
			},
			goToSection(id) {
				uni.navigateTo({ url: `/pages/section-detail/section-detail?id=${id}` })
			},
			/** 2.0 卡片点击：有 directPath 的直接跳（地图 → 路网地图），否则进二级页 */
			onSectionTap(sec) {
				if (sec && sec.directPath) {
					this.goToPage(sec.directPath)
					return
				}
				this.goToSection(sec.id)
			},
			goToCustom(cardId) {
				uni.navigateTo({ url: `/pages/section-detail/section-detail?id=custom-${cardId}` })
			},
			goEditor() {
				uni.navigateTo({ url: '/pages/custom-editor/custom-editor' })
			}
		}
	}
</script>

<style lang="scss">
	.home {
		padding: 0 16px 24px;
		background: var(--bg);
		min-height: 100vh;
	}

	/* ===== Search ===== */
	/* 搜索框外层：给候选列表定位用 */
	/* 通知条 */


	/* ===== 问铁铁入口：只放 logo，与搜索框齐平、位于搜索框左侧 ===== */
	.home-search-row { display: flex; align-items: center; gap: 8px; margin: 12px 0 10px; }
	.home-ask-logo-wrap { width: 48px; height: 48px; border-radius: 15px; background: var(--card); border: 1px solid var(--theme-border); box-shadow: 0 2px 10px rgba(30, 50, 90, .05); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
	.home-ask-logo { width: 41px; height: 41px; opacity: .9; }
	.home-ask-hover { opacity: .7; }

	.search-wrap { position: relative; z-index: 20; }
	/* 候选列表 */
	.suggest {
		position: absolute;
		left: 56px; right: 0; top: 100%;
		margin-top: 6px;
		background: var(--card);
		border-radius: 12px;
		border: 1px solid var(--theme-border);
		box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
		overflow: hidden;
		z-index: 30;
	}
	/* 列表可滚动，最多显示约 6 条 */
	.suggest-scroll { max-height: 330px; }
	.suggest-item {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 11px 14px;
		border-bottom: 1px solid var(--separator);
	}
	.suggest-item:last-child { border-bottom: none; }
	.suggest-hover { background: var(--fill); }
	.suggest-icon { font-size: 14px; color: var(--theme-text); flex-shrink: 0; }
	.suggest-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.suggest-name { font-size: 15px; font-weight: 600; color: var(--label); }
	.suggest-meta { font-size: 11px; color: var(--secondary); }
	.suggest-kind { font-size: 11px; color: var(--secondary); flex-shrink: 0; }

	/* 点空白收起候选 */
	.suggest-mask { position: fixed; left: 0; top: 0; right: 0; bottom: 0; z-index: 10; }

	.search-section {
		display: flex; align-items: center; gap: 10px;
		background: var(--card);
		backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
		flex: 1; min-width: 0;
		border-radius: 12px; padding: 10px 10px 10px 16px; margin: 0;
		box-shadow: 0 1px 3px rgba(0,0,0,0.06);
		border: 1px solid var(--theme-border);
	}
	.search-icon { font-size: 17px; color: var(--theme-text); }
	.search-input { flex: 1; font-size: 17px; color: var(--label); height: 38px; }
	.search-placeholder { color: var(--secondary); }
	.search-cancel { font-size: 15px; color: var(--secondary); padding: 0 6px; }
	.search-btn {
		flex-shrink: 0;
		background: var(--theme);
		color: #fff;
		font-size: 15px;
		font-weight: 600;
		border-radius: 10px;
		padding: 8px 16px;
		line-height: 1.2;
	}

	/* ===== Section Card ===== */
	.section-card {
		position: relative;
		border-radius: 16px;
		overflow: hidden;
		margin-bottom: 14px;
		padding: 18px 20px 20px;
		background: var(--card);
		border: 1px solid var(--theme-border);
		box-shadow: 0 2px 16px rgba(0,0,0,0.06);
		display: flex;
		flex-direction: column;
		transition: transform 0.25s cubic-bezier(0.25, 0.46, 0.45, 0.94), box-shadow 0.25s;

		&:active {
			transform: scale(0.97);
			box-shadow: 0 1px 6px rgba(0,0,0,0.05);
		}
	}

	/* ===== 自定义卡片：主题色淡底 + 白色 3px 边框 ===== */
	.custom-card {
		border: 3px solid #fff;
		box-shadow: 0 2px 16px rgba(0,0,0,0.12);
	}
	/* 自定义卡片设了背景图时，压一层中性白色渐变保证文字可读（非彩色遮罩） */
	.custom-card.has-bg {
		padding: 0;
	}
	.custom-card.has-bg .card-overlay {
		background: linear-gradient(to bottom, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0.92) 62%);
		padding: 18px 20px 20px;
	}

	/* 卡片内容容器：卡片本身已有内边距，这里只做纵向排布。
	 * 不能再绝对定位 —— 否则内容被 overflow:hidden 裁掉，
	 * 且卡片高度不随内容增长（表现为「分区卡片显示不完全」） */
	.card-overlay {
		display: flex;
		flex-direction: column;
		width: 100%;
		box-sizing: border-box;
	}

	.card-top {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 10px;
	}

	/* 图标无底色：直接用主题色绘制字形 */
	.card-icon {
		width: 42px;
		height: 42px;
		display: flex;
		align-items: center;
		justify-content: center;
		i { font-size: 24px; color: var(--theme); }
	}

	.card-arrow {
		margin-left: auto;   /* 箭头始终靠右 */
		font-size: 28px;
		color: var(--secondary);
		font-weight: 300;
		margin-top: 6px;
	}

	/* 标题在图标右侧，不再独占一行 */
	.card-title {
		font-size: 20px;
		font-weight: 700;
		color: var(--label);
		flex: 1;
		min-width: 0;
	}

	.card-subtitle {
		font-size: 13px;
		color: var(--secondary);
		font-weight: 400;
		margin-bottom: 10px;
	}

	.card-tags {
		display: flex;
		gap: 6px;
		flex-wrap: wrap;
	}

	.card-tag {
		padding: 3px 10px;
		background: var(--theme-fill);
		border-radius: 20px;
		font-size: 11px;
		color: var(--theme-text);
		font-weight: 500;
	}

	/* ===== Grid Mode ===== */
	.section-block { margin-bottom: 20px; }
	.grid-section-title {
		display: flex; align-items: center; gap: 8px;
		font-size: 15px; font-weight: 700; color: var(--label);
		margin-bottom: 10px; padding-left: 4px;
		i { color: var(--theme-text); font-size: 15px; }
	}
	.grid {
		display: flex; flex-wrap: wrap;
		background: var(--card);
		border-radius: 14px; padding: 8px 0;
		box-shadow: 0 1px 3px rgba(0,0,0,0.06);
	}
	.grid-item { width: 25%; display: flex; flex-direction: column; align-items: center; padding: 14px 0; }
	.grid-icon {
		width: 36px; height: 36px; border-radius: 10px;
		display: flex; align-items: center; justify-content: center;
		margin-bottom: 6px;
		background: var(--theme-fill);
	}
	.grid-icon-text { font-size: 18px; color: var(--theme-text); }
	.grid-label { font-size: 12px; color: var(--label); font-weight: 500; }

	/* ===== Custom mode empty ===== */
	.empty-custom {
		display: flex; flex-direction: column; align-items: center; gap: 10px;
		padding: 60px 0; color: var(--secondary); font-size: 15px;
		i { font-size: 40px; color: var(--secondary); }
	}

	/* ===== Footer ===== */

	/* ===== 2026 年度报告入口 ===== */
	.annual-entry {
		position: relative; overflow: hidden; display: flex; align-items: center; gap: 12px;
		margin: 0 16px 14px; padding: 16px 16px 15px; border-radius: 18px;
		background: linear-gradient(125deg, #0b1220 0%, #17233d 62%, #2a3b5c 100%);
		box-shadow: 0 10px 26px rgba(11, 18, 32, .22);
	}
	.annual-entry-glow {
		position: absolute; right: -34px; top: -44px; width: 140px; height: 140px; border-radius: 50%;
		background: radial-gradient(circle, rgba(246,200,95,.4), transparent 68%); pointer-events: none;
	}
	.annual-entry-left { flex: 1; min-width: 0; position: relative; z-index: 1; display: flex; flex-direction: column; }
	.annual-entry-kicker { font-size: 9px; letter-spacing: 1.8px; color: #f6c85f; font-weight: 600; }
	.annual-entry-title { margin-top: 5px; font-size: 18px; line-height: 1.3; font-weight: 700; color: #fff; letter-spacing: .2px; }
	.annual-entry-sub { margin-top: 5px; font-size: 11px; color: rgba(255,255,255,.6); }
	.annual-entry-arrow {
		position: relative; z-index: 1; flex-shrink: 0; width: 38px; height: 38px; border-radius: 50%;
		background: #f6c85f; color: #0b1220; display: flex; align-items: center; justify-content: center; font-size: 14px;
	}
</style>
