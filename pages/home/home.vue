<template>
	<view class="home" :style="themeStyle">

		<!-- 新版本提示条：识别到新版本后常驻顶部，不自动关闭（仅 App） -->
		<update-bar />

		<!-- 通知条：点击查看全文 -->
		<view class="notice-bar" v-if="!noticeRead" @tap="showRailgoNotice">
			<i class="fas fa-bell notice-icon"></i>
			<text class="notice-text">{{ $t('home.noticeTitle') }}</text>
			<i class="fas fa-chevron-right notice-arrow"></i>
		</view>

		<!-- 顶部搜索框：输入车次或车站，边输入边给候选 -->
		<view class="search-wrap">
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
		<view class="quick-trains" v-if="recentTrains.length">
			<text class="quick-label">{{ $t('home.recent') }}</text>
			<text class="quick-chip" v-for="t in recentTrains" :key="t" @click="goTrainDetail(t)">{{ t }}</text>
		</view>

		<!-- 模式一：分区卡片 -->
		<template v-if="homeLayout === 'card'">
			<view
				class="section-card"
				v-for="sec in sections"
				:key="sec.id"
				@click="goToSection(sec.id)"
			>
				<view class="card-overlay">
					<!-- 图标与标题同一行 -->
					<view class="card-top">
						<view class="card-icon">
							<i class="fas" :class="sec.icon"></i>
						</view>
						<text class="card-title">{{ sec.titleKey ? $t(sec.titleKey) : sec.title }}</text>
						<text class="card-arrow">›</text>
					</view>
					<text class="card-subtitle">{{ sec.subtitleKey ? $t(sec.subtitleKey) : sec.subtitle }}</text>
					<view class="card-tags">
						<text class="card-tag" v-for="fid in sec.features" :key="fid">{{ featureLabel(fid) }}</text>
					</view>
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

		<!-- RailGo 安装提示：图片做背景，文案叠在上面 -->
		<view class="railgo-mask" v-if="showRailgoTip" @tap="closeRailgoTip" @touchmove.stop.prevent="noop">
			<view class="railgo-card" @tap.stop="noop">
				<!-- 标题与正文直接压在背景图上 -->
				<image class="railgo-bg" src="@/static/railgo-tip.png" mode="widthFix"></image>
				<!-- 标题+正文：垂直居中偏上 -->
				<view class="railgo-overlay">
					<text class="railgo-title">{{ $t('home.railgoTipTitle') }}</text>
					<text class="railgo-text">{{ $t('home.noticeText') }}</text>
				</view>
				<!-- 按钮：贴在波浪上方 -->
				<view class="railgo-btn" @tap="closeRailgoTip">{{ $t('msg.understood') }}</view>
			</view>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { FEATURES, SECTIONS, getFeature } from '@/common/features.js'
	import { getTelecode, matchStations } from '@/common/station.js'
	import { matchFreightStations } from '@/common/freight.js'
	import { preselectTrain } from '@/service/api.js'

	export default {
		data() {
			return {
				sections: SECTIONS,
				allFeatures: FEATURES,
				searchText: '',
				showRailgoTip: false,
				noticeRead: false,
				suggestions: [],
				showSuggest: false,
				searchTimer: null,
				searchSeq: 0
			}
		},
		onLoad() {
			try { this.noticeRead = !!uni.getStorageSync('railgo_notice_read') } catch (e) {}
			// #ifdef APP-PLUS
			this.checkRailgoInstalled()
			// #endif
		},
		computed: {
			homeLayout() { return this.$store.state.settings.homeLayout },
			customCards() { return this.$store.state.settings.customCards },
			// 最近查询过的车次（来自 Vuex 搜索历史）
			recentTrains() {
				const list = this.$store.state.searchHistory || []
				const seen = []
				for (const item of list) {
					const no = typeof item === 'string' ? item : (item && (item.train || item.trainNo))
					if (no && seen.indexOf(no) < 0) seen.push(no)
					if (seen.length >= 6) break
				}
				return seen
			}
		},
		methods: {
			/**
			 * 检测本机是否装了 RailGo（包名 com.azstudio.railgo）
			 *
			 * 仅 Android 可检测：iOS 沙盒禁止读取其他应用，
			 * 也没有「查包名」的权限，无法判断是否安装，因此 iOS 不弹。
			 * 已提示过就不再弹（记住选择）。
			 */
			checkRailgoInstalled() {
				try {
					if (typeof plus === 'undefined' || !plus.runtime) return
					if (plus.os && plus.os.name === 'iOS') return
					const installed = plus.runtime.isApplicationExist({ pname: 'com.azstudio.railgo' })
					if (!installed) return
					if (uni.getStorageSync('railgo_tip_shown')) return
					this.showRailgoTip = true
				} catch (e) {}
			},
			closeRailgoTip() {
				this.showRailgoTip = false
				try { uni.setStorageSync('railgo_tip_shown', 1) } catch (e) {}
				// 看过正文后，首页通知条一并移除
				this.markNoticeRead()
			},
			// 标记通知已读：移除首页通知条
			markNoticeRead() {
				this.noticeRead = true
				try { uni.setStorageSync('railgo_notice_read', 1) } catch (e) {}
			},
			// 通知栏：展示同一段说明
			showRailgoNotice() {
				this.dialog({
					title: $t('home.noticeTitle2'),
					content: $t('home.noticeText'),
					showCancel: false,
					confirmText: $t('msg.understood')
				}).then(r => {
					// 点「我知道了」后移除通知条（返回按钮等非确认关闭不移除）
					if (r && r.confirm) this.markNoticeRead()
				})
			},
			noop() {},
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
				return 'fa-train'
			},
			/** 候选类型 → 右侧标签 */
			kindLabel(kind) {
				if (kind === 'station') return '车站'
				if (kind === 'freight') return '货运'
				return '车次'
			},
			pickSuggestion(it) {
				this.showSuggest = false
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
				const tabBarPages = ['home', 'rail-network-map', 'mine']
				if (tabBarPages.includes(path)) {
					uni.switchTab({ url })
				} else {
					uni.navigateTo({ url })
				}
			},
			goToSection(id) {
				uni.navigateTo({ url: `/pages/section-detail/section-detail?id=${id}` })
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
	.notice-bar {
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 8px 16px 4px;
		padding: 11px 14px;
		background: #FFF8E1;
		border-radius: 12px;
		border: 1px solid #F5E2A8;
		position: relative;
		z-index: 20;
	}
	.notice-bar:active { opacity: 0.8; }
	.notice-icon { font-size: 14px; color: #E0A100; }
	.notice-text { flex: 1; font-size: 13px; color: #8A6300; font-weight: 500; }
	.notice-arrow { font-size: 11px; color: #C9A227; }

	/* RailGo 提示弹窗 */
	.railgo-mask {
		position: fixed;
		left: 0; top: 0; right: 0; bottom: 0;
		background: rgba(0, 0, 0, 0.55);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 4000;
		padding: 0 28px;
	}
	.railgo-card {
		width: 100%;
		max-width: 320px;
		border-radius: 18px;
		overflow: hidden;
		background: var(--card);
		position: relative;
	}
	/* 背景图：原图 1086×1448（3:4） */
	.railgo-bg { width: 100%; display: block; }
	/*
	 * 文字层：压在图片上部空白区。
	 * 原图上半部约 75% 是纯色渐变留白，底部是波浪与 logo，
	 * 因此文字必须贴顶部排布，不能压到底部。
	 */
	.railgo-overlay {
		position: absolute;
		left: 0;
		right: 0;
		/* 上边界到波浪顶：图片高约 75% 是留白，文字块居中其中 */
		top: 8%;
		height: 58%;
		padding: 0 18px;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 14px;
		text-align: center;
	}
	.railgo-title {
		font-size: 18px;
		font-weight: 700;
		color: #1B3A6B;
		line-height: 1.4;
	}
	.railgo-text {
		font-size: 14.5px;
		line-height: 1.8;
		color: #41597E;
		/* 两端对齐：整行撑满；最后一行左对齐，避免被拉伸 */
		text-align: justify;
		text-align-last: left;
		word-break: break-word;
	}
	/* 按钮：绝对定位在波浪正上方（图片底部约 20% 为波浪带） */
	.railgo-btn {
		position: absolute;
		left: 50%;
		bottom: 25%;
		transform: translateX(-50%);
		min-width: 168px;
		text-align: center;
		padding: 12px 30px;
		border-radius: 24px;
		background: rgba(255, 255, 255, 0.94);
		color: #1B3A6B;
		font-size: 15.5px;
		font-weight: 600;
		box-shadow: 0 3px 12px rgba(31, 82, 158, 0.22);
	}
	.railgo-btn:active { opacity: 0.85; }

	.search-wrap { position: relative; z-index: 20; }
	/* 候选列表 */
	.suggest {
		position: absolute;
		left: 0; right: 0; top: 100%;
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
		border-radius: 12px; padding: 10px 10px 10px 16px; margin: 16px 0 10px;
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
	.quick-trains { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
	.quick-label { font-size: 12px; color: var(--secondary); }
	.quick-chip {
		font-size: 13px; font-weight: 600;
		color: var(--theme-text);
		background: var(--theme-fill);
		border-radius: 20px;
		padding: 3px 12px;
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
</style>
