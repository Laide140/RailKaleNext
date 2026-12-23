<template>
	<view class="page" :style="themeStyle">

		<!-- 搜索框 -->
		<view class="search-box">
			<i class="fas fa-search search-icon"></i>
			<input
				class="search-input"
				v-model="keyword"
				:placeholder="$t('station.searchName')"
				placeholder-class="ph"
				confirm-type="search"
				@input="onInput"
				@confirm="onInput"
			/>
			<text class="search-clear" v-if="keyword" @tap="clearKeyword">✕</text>
		</view>

		<!-- 车站卡片列表 -->
		<view class="card-list" v-if="list.length">
			<view class="station-card" v-for="(s, i) in list" :key="s.telecode + i">
				<!-- 头部：类型角标 + 站名/城市/英文 -->
				<view class="card-head">
					<!-- logo + 文字整体作为一组居中 -->
					<view class="head-group">
					<!-- 路局 logo：宽度与文字块齐高，图片暂缺时隐藏 -->
					<image
						class="bureau-logo"
						v-if="bureauLogoSrc(s) && !logoBroken[s.telecode]"
						:src="bureauLogoSrc(s)"
						mode="aspectFit"
						@error="logoBroken[s.telecode] = true"
					></image>
					<view class="head-main">
						<view class="name-row">
							<text class="station-name">{{ s.name }}</text>
							<text
								class="type-badge"
								v-for="(t, ti) in (s.type || [])"
								:key="ti"
								:style="badgeStyle(t)"
							>{{ typeLabel(t) }}</text>
						</view>
						<text class="station-city">{{ cityLine(s) }}</text>
					</view>
					</view>
				</view>

				<!-- 底部：电报码/拼音简拼 + 所属路局 -->
				<view class="card-foot">
					<text class="foot-code">{{ s.pinyinTriple }}/-{{ s.telecode }}</text>
					<text class="foot-bureau">{{ $t('station.bureauBelong', { bureau: s.bureau, belong: s.belong }) }}</text>
				</view>
</view>
		</view>

		<!-- 货运站卡片（纯离线数据，与客运体系分开） -->
		<view class="card-list" v-if="freightList.length">
			<view class="station-card freight-card" v-for="(f, i) in freightList" :key="'fr' + f.tmism + i">
				<view class="card-head">
					<view class="head-main">
						<view class="name-row">
							<text class="station-name">{{ f.name }}</text>
							<text class="type-badge freight-badge">{{ $t('station.freight') }}</text>
						</view>
						<text class="station-city">{{ f.province || '' }}{{ f.bureau ? ' · ' + f.bureau : '' }}</text>
					</view>
				</view>
				<view class="card-foot">
					<text class="foot-code">TMISM {{ f.tmism }}</text>
					<text class="foot-bureau">{{ f.depot || f.yard || $t('station.freightStation') }}</text>
				</view>
			</view>
		</view>

		<!-- Tab 栏（独立于卡片） -->
		<view class="tab-bar" v-if="list.length">
			<view
				class="tab-item"
				:class="{ active: tab === t.key }"
				v-for="t in tabs"
				:key="t.key"
				@tap="switchTab(t.key)"
			>{{ t.label }}</view>
		</view>

		<!-- Tab 内容（独立卡片） -->
		<view class="tab-panel" v-if="list.length">
			<!-- 车次：该站办理的客车次 -->
			<view v-if="tab === 'trains'">
				<view class="loading-inline" v-if="trainsLoading">{{ $t('common.loading') }}</view>
				<view class="empty-inline" v-else-if="!stationTrains.length">{{ $t('common.noTrainData') }}</view>
				<template v-else>
					<!-- 筛选与排序 -->
					<view class="filter-bar">
						<view class="filter-item" @tap="togglePanel('sort')">
							<text>{{ sortLabel }}</text>
							<i class="fas fa-chevron-down"></i>
						</view>
						<view class="filter-item" @tap="togglePanel('type')">
							<text>{{ $t('train.trainType') }}{{ typeSummary }}</text>
							<i class="fas fa-chevron-down"></i>
						</view>
						<view class="filter-item" @tap="togglePanel('style')">
							<text>{{ $t('train.model') }}{{ styleLabel }}</text>
							<i class="fas fa-chevron-down"></i>
						</view>
					</view>

					<!-- 排序面板 -->
					<view class="filter-panel" v-if="panel === 'sort'">
						<view
							class="opt"
							:class="{ active: sort === 'asc' }"
							@tap="setSort('asc')"
						>{{ $t('station.sortAsc') }}</view>
						<view
							class="opt"
							:class="{ active: sort === 'desc' }"
							@tap="setSort('desc')"
						>{{ $t('station.sortDesc') }}</view>
					</view>

					<!-- 车次类型面板：始终显示全部类型，含 0 趟 -->
					<view class="filter-panel" v-if="panel === 'type'">
						<view
							class="opt"
							:class="{ active: !typeFilter.length }"
							@tap="clearTypes"
						>{{ $t('common.all') }}</view>
						<view
							class="opt"
							v-for="t in trainTypes"
							:key="t.code"
							:class="{ active: typeFilter.includes(t.code) }"
							@tap="toggleType(t.code)"
						>{{ t.label }}（{{ t.count }}）</view>
					</view>

					<!-- 车型面板 -->
					<view class="filter-panel" v-if="panel === 'style'">
						<view
							class="opt"
							:class="{ active: !styleFilter.length }"
							@tap="clearStyles"
						>{{ $t('common.all') }}</view>
						<view
							class="opt"
							v-for="m in styles"
							:key="m.name"
							:class="{ active: styleFilter.includes(m.name) }"
							@tap="toggleStyle(m.name)"
						>{{ m.name }}（{{ m.count }}）</view>
					</view>

					<view class="empty-inline" v-if="!shownTrains.length">{{ $t('station.noMatchingTrain') }}</view>

					<view class="train-list" v-else>
					<!-- v-for 用 template 包裹，让「车次行 + 详情」共享同一个作用域 -->
					<template v-for="(t, ti) in shownTrains">
						<view class="train-card" :key="'r' + ti">
							<!-- 车次号：点击进入该车次详情 -->
							<view class="tc-left" @tap.stop="goTrainDetail(t)">
								<text class="tc-no">{{ t.station_train_code }}</text>
								<text class="tc-route">{{ t.start_station_name }} ›› {{ t.end_station_name }}</text>
								<!-- 显示别名，鼠标悬浮 / 手机轻点显示原始模版号 -->
								<text
									class="tc-style"
									:hover-class="'tc-style-hover'"
									:title="t.train_style"
									@click.stop="openStyleTip(t.train_style, $event)"
									@longpress.stop="openStyleTip(t.train_style, $event)"
								>{{ styleName(t.train_style) }}</text>
							</view>
							<view class="tc-right">
								<text class="tc-cell">{{ $t('train.departAbbr') }} {{ t.start_time || '—' }}</text>
								<text class="tc-cell">{{ $t('train.arriveAbbr') }} {{ t.arrive_time || '—' }}</text>
								<text class="tc-cell">{{ $t('train.stopAbbr') }} {{ stopText(t) }}</text>
								<!-- 展开/收起该车次的经停站 -->
								<view
									class="tc-expand"
									:class="{ open: expandedTrain === trainKey(t) }"
									@tap.stop="toggleTrainDetail(t)"
								>
									<i class="fas fa-chevron-down"></i>
								</view>
							</view>
						</view>
						<!-- 展开的经停站列表 -->
						<view class="tc-detail" :key="'d' + ti" v-if="expandedTrain === trainKey(t)">
							<view class="loading-inline" v-if="detailLoading">{{ $t('common.loading') }}</view>
							<view class="empty-inline" v-else-if="!detailStops.length">{{ $t('train.noTimetable') }}</view>
							<template v-else>
								<view class="detail-stop" v-for="(st, si) in detailStops" :key="si">
									<text class="ds-no">{{ st.station_no }}</text>
									<!-- 站名可点：跳车站查询 -->
									<text
										class="ds-name tappable"
										:class="{ now: isCurrentStation(st.station_name) }"
										@tap.stop="goStationQuery(st.station_name)"
									>{{ st.station_name }}</text>
									<!-- 到/开分开写，避免「06:00 / 06:03」被误读成耗时 -->
									<text class="ds-time">
										<text v-if="st.arrive_time" class="ds-arr">{{ st.arrive_time }} 到</text>
										<text v-if="st.depart_time && st.depart_time !== st.arrive_time" class="ds-dep">{{ st.depart_time }} 开</text>
										<text v-if="!st.arrive_time && !st.depart_time">—</text>
									</text>
								</view>
							</template>
						</view>
					</template>
					</view>
				</template>
			</view>

			<!-- 大屏 -->
			<view v-if="tab === 'screen'">
				<view class="loading-inline" v-if="screenLoading">加载中…</view>
				<view class="empty-inline" v-else-if="!screenList.length">暂无大屏数据</view>
				<template v-else>
					<!-- 检票时间提示：来自接口 leadMinutes / stopLeadMinutes -->
					<view class="sc-lead-tip" v-if="screenLeadMinutes != null && screenStopLeadMinutes != null">
						<text class="sc-lead-item">提前{{ fmtLead(screenLeadMinutes) }}分钟开始检票</text>
						<text class="sc-lead-item">发车前{{ fmtLead(screenStopLeadMinutes) }}分钟停止检票</text>
					</view>
					<view class="screen-list">
					<view
						class="screen-row"
						v-for="(r, ri) in screenList"
						:key="ri"
						hover-class="sc-hover"
						@tap="openScreenTrain(r)"
					>
						<!-- 车次 / 时间 / 区间 / 检票口 / 状态 -->
						<view class="sc-main">
							<view class="sc-line1">
								<text class="sc-train">{{ r.trainNum }}</text>
								<text class="sc-time">发车 {{ r.time }}</text>
								<text class="sc-delay" v-if="r.timeDelay > 0">晚{{ r.timeDelay }}分</text>
							</view>
							<text class="sc-route">
								{{ r.trainStartStation }} <text class="sc-arrow">››</text> {{ r.trainEndStation }}
							</text>
						</view>
						<view class="sc-side">
							<text class="sc-port" v-if="r.bigScreenPort && r.bigScreenPort.length">检票口：{{ r.bigScreenPort.join(' ') }}</text>
							<text class="sc-status" :class="'st-' + r.bigScreenStatusCode">{{ r.bigScreenStatus }}</text>
						</view>
					</view>
					</view>
				</template>
			</view>

			<!-- 交通：换乘接驳信息 -->
			<view v-if="tab === 'traffic'">
				<view class="loading-inline" v-if="trafficLoading">加载中…</view>
				<view class="empty-inline" v-else-if="!trafficTabs.length">暂无交通接驳数据</view>
				<view class="traffic-list" v-else>
					<view class="traffic-group" v-for="(g, gi) in trafficTabs" :key="gi">
						<text class="traffic-group-title">{{ g.tabName }}</text>
						<view class="node-card" v-for="(n, ni) in g.nodes" :key="ni">
							<view class="node-header">
								<text class="node-name">{{ n.name }}</text>
								<text class="node-desc" v-if="n.desc">{{ n.desc }}</text>
							</view>
							<view class="line-list" v-if="n.lines && n.lines.length">
								<view class="line-item" v-for="(ln, li) in n.lines" :key="li">
									<view class="line-color" v-if="ln.color" :style="{ backgroundColor: ln.color }"></view>
									<text class="line-name" :class="{ 'has-color': ln.color }">{{ ln.name }}</text>
								</view>
							</view>
							<!-- 没有子线路时（如停车场），把站点名本身当作标签显示 -->
							<view class="line-list" v-else>
								<view class="line-item">
									<text class="line-name">{{ n.name }}</text>
								</view>
							</view>
						</view>
					</view>
				</view>
			</view>

			<!-- 介绍：地址 + 位置地图 -->
			<!-- 评价：写评价 + 查看已有评价 -->
			<view v-if="tab === 'evaluate'">
				<!-- 写评价 -->
				<view class="eval-form">
					<text class="eval-form-title">写下你的评价</text>

					<text class="eval-label">方面</text>
					<view class="eval-chips">
						<view
							class="eval-chip"
							v-for="t in evalTypes"
							:key="t"
							:class="{ on: evalType === t }"
							@click="evalType = t"
						>{{ t }}</view>
					</view>

					<text class="eval-label">星级</text>
					<!-- 五颗星对应 1~5 星，星下标注该档评级；点亮黄色，未点灰色 -->
					<view class="star-row">
						<view
							class="star"
							v-for="s in starLevels"
							:key="s.n"
							@click="pickStar(s.n)"
						>
							<i class="fas fa-star" :class="{ lit: evalStar >= s.n }"></i>
							<text class="star-label" :class="{ lit: evalStar >= s.n }">{{ s.label }}</text>
						</view>
					</view>

					<text class="eval-label">正文</text>
					<textarea
						class="eval-textarea"
						v-model="evalText"
						placeholder="说说你的真实体验…"
						:maxlength="1000"
					></textarea>
					<text class="eval-count">{{ evalText.length }}/1000</text>

					<button
						class="eval-submit"
						:disabled="evalSubmitting || !evalText.trim()"
						@tap="submitEvaluate"
					>{{ evalSubmitting ? '提交中…' : '提交评价' }}</button>
				</view>

				<!-- 已有评价 -->
				<text class="eval-section-title">全部评价<text v-if="evaluates.length">（{{ evaluates.length }}）</text></text>
				<view class="loading-inline" v-if="evaluateLoading">加载中…</view>
				<view class="empty-inline" v-else-if="evaluateError">{{ evaluateError }}</view>
				<!-- 只有万花筒和 RailLog 都没有评价时才算空 -->
				<view class="empty-inline" v-else-if="!totalEvaluateCount">{{ $t('station.noEvaluate') }}</view>
				<!-- 万花筒自己的评价：带方面标签 -->
				<view class="eval-item" v-for="(ev, ei) in evaluates" :key="'own' + ei">
					<view class="eval-item-head">
						<text class="eval-item-type">{{ ev.type || $t('evaluate.typeService') }}</text>
						<view class="eval-item-stars">
							<i class="fas fa-star" v-for="n in 5" :key="n" :class="{ dim: (ev.star || 0) < n }"></i>
							<text class="eval-item-score">{{ starText(ev.star) }}</text>
						</view>
					</view>
					<text class="eval-item-text">{{ ev.context }}</text>
					<view class="eval-item-foot" v-if="ev.time">
						<text class="eval-item-time">{{ ev.time }}</text>
					</view>
				</view>

				<!-- RailLog 评价直连失败：提示开启代理 -->
				<view class="rail-proxy-tip" v-if="railNeedProxy && !railEvaluates.length">
					<text class="rail-proxy-text">{{ $t('raillog.reviewsNeedProxy') }}</text>
					<view class="rail-proxy-btn" @tap="askEnableProxy">{{ $t('raillog.enableProxy') }}</view>
				</view>

				<!-- RailLog 的评价：显示用户名与头像，不显示方面标签 -->
				<view class="eval-item rail-eval" v-for="(ev, ei) in railEvaluates" :key="'rl' + ei">
					<view class="eval-user">
						<image class="eval-avatar" v-if="ev.avatarUrl" :src="ev.avatarUrl" mode="aspectFill"></image>
						<view class="eval-avatar eval-avatar-ph" v-else><i class="fas fa-user"></i></view>
						<text class="eval-username">{{ ev.displayName || 'RailLog' }}</text>
						<view class="eval-item-stars">
							<i class="fas fa-star" v-for="n in 5" :key="n" :class="{ dim: (ev.star || 0) < n }"></i>
						</view>
					</view>
					<text class="eval-item-text">{{ ev.text }}</text>

					<!-- 评价关联的行程卡片（与行程记录页同款） -->
					<view class="eval-trip" v-if="ev.trip">
						<travel-card :item="ev.trip" :hide-actions="true" @open="noop" @speed="noop" @ticket="noop" @share="noop" @askRemove="noop" @edit="noop" />
					</view>

					<view class="eval-bottom">
						<!-- 贴表情：左下角，多个显示 ×2 / ×3 -->
						<view class="eval-reactions" v-if="ev.reactions && ev.reactions.length">
							<!-- 用 view 而不是 text：text 是行内元素，圆角背景不生效 -->
							<view class="reaction" v-for="(r, ri) in ev.reactions" :key="ri">
								<text class="reaction-emoji">{{ r.emoji }}</text>
								<text class="reaction-count" v-if="r.count > 1">×{{ r.count }}</text>
							</view>
						</view>
						<text class="eval-item-time" v-if="ev.time">{{ ev.time }}</text>
					</view>
				</view>
			</view>

			<view v-if="tab === 'intro'">
				<view class="loading-inline" v-if="infoLoading">加载中…</view>
				<template v-else>
					<!-- 地址（灰字） -->
					<text class="intro-address">{{ stationAddress || '暂无地址信息' }}</text>

					<!-- 地图入口：静态缩略图，点击进全屏可交互地图页
					     不在列表里内嵌 web-view —— App 端 web-view 是原生组件，
					     会脱离文档流固定于屏幕、滚动后标注丢失，且不可点击 -->
					<view class="map-thumb" v-if="staticMapUrl" @tap="openFullMap" hover-class="thumb-hover">
						<image class="thumb-img" :src="staticMapUrl" mode="aspectFill"></image>
						<view class="thumb-mask">
							<i class="fas fa-expand"></i>
							<text>{{ $t('station.viewMap') }}</text>
						</view>
					</view>

					<!-- 站线信息 -->
					<view class="area-info" v-if="areaLoaded">
						<text class="area-prefix">车站规模</text>
						<text class="area-plat">{{ areaPlatform }}<text class="area-unit">台</text></text>
						<text class="area-line">{{ areaLine }}<text class="area-unit">线</text></text>
					</view>

					<!-- 站场图（车站布线图） -->
					<view class="layout-section" v-if="layoutImg">
						<view class="layout-title">
							<i class="fas fa-project-diagram"></i>
							<text>站场图</text>
						</view>
						<view class="layout-thumb" @tap="previewLayout">
							<image class="layout-img" :src="layoutImg" mode="widthFix" @error="layoutImg = ''" />
						</view>
					</view>
				</template>
			</view>
		</view>

		<!-- 空态 -->
		<view class="empty" v-if="!list.length && !freightList.length">
			<i class="fas fa-building empty-icon"></i>
			<text class="empty-text">{{ keyword ? $t('station.noMatch') : $t('station.searchHint') }}</text>
		</view>

		<!-- 模版号气泡：点车型弹出，点空白关闭 -->
		<view class="style-tip-mask" v-if="styleTip" @tap="closeStyleTip" @touchmove.stop.prevent="noop">
			<view class="style-tip" :style="styleTipPos" @tap.stop="noop">
				<text class="style-tip-alias" v-if="styleTip.alias">{{ styleTip.alias }}</text>
				<text class="style-tip-raw">{{ styleTip.raw }}</text>
			</view>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import { getRailLogMode, setRailLogMode, isRailLogNetworkError } from '@/common/raillog.js'

	import {
		getStationByTelecode, getStationTrains, getStationBigScreen,
		getStationInfo, getStationArea, getTrainTimeTable, getAmapStaticMap,
		getStationEvaluate, putStationEvaluate, getRailLogStationReviews, BUREAU_CODES
	} from '@/service/api.js'
	import { getTelecode } from '@/common/station.js'
	import TravelCard from '@/components/travel-card/travel-card.vue'
	import { matchFreightStations } from '@/common/freight.js'

	/**
	 * 省会 / 直辖市 / 特别行政区列表（城市名 → 自身）
	 * 用于车站卡片城市行：省会的城市名与省份同名，直接显示城市；
	 * 非省会需要带上省份前缀，如「广东深圳」。
	 */
	const PROVINCE_CAPITALS = {
		'北京': '北京', '天津': '天津', '上海': '上海', '重庆': '重庆',
		'石家庄': '石家庄', '太原': '太原', '呼和浩特': '呼和浩特',
		'沈阳': '沈阳', '长春': '长春', '哈尔滨': '哈尔滨',
		'南京': '南京', '杭州': '杭州', '合肥': '合肥', '福州': '福州',
		'南昌': '南昌', '济南': '济南', '郑州': '郑州', '武汉': '武汉',
		'长沙': '长沙', '广州': '广州', '南宁': '南宁', '海口': '海口',
		'成都': '成都', '贵阳': '贵阳', '昆明': '昆明', '拉萨': '拉萨',
		'西安': '西安', '兰州': '兰州', '西宁': '西宁', '银川': '银川',
		'乌鲁木齐': '乌鲁木齐', '香港': '香港', '澳门': '澳门',
		'台北': '台北'
	}

	// 车次类型（按字母顺序固定展示，0 趟也显示）
	const TRAIN_TYPE_ORDER = [
		{ code: 'G', label: $t('trainType.g') },
		{ code: 'K', label: $t('trainType.k') },
		{ code: 'C', label: $t('trainType.c') },
		{ code: 'S', label: $t('trainType.s') },
		{ code: 'V', label: $t('trainType.v') },
		{ code: 'T', label: $t('trainType.t') },
		{ code: 'Z', label: $t('trainType.z') },
		{ code: 'Y', label: $t('trainType.y') },
		{ code: 'L', label: $t('trainType.l') },
		{ code: 'N', label: $t('trainType.n') }
	]

	/**
	 * 车次类型：按车次号首字符判断。
	 * 纯数字车次（如 1461）统一归为 'N'，不能把首位的 1 当成类型。
	 */
	function trainTypeOf(code) {
		const s = String(code || '').trim()
		if (!s) return ''
		const c = s.charAt(0).toUpperCase()
		// 纯数字车次在 2026 调图中改为 V 字头
		return /\d/.test(c) ? 'V' : c
	}

	/**
	 * 车型显示名映射表（严格查表，不做任何推断）
	 * key 为接口返回的 train_style 原值，value 为筛选列表里显示的名称。
	 * 查不到的原样显示。
	 */
	const STYLE_MAP = {
		'CRH1_668': 'CRH1A（定员668人）',
		'CRH1_646': 'CRH1A（定员646人）',
		'CRH1A_649': 'CRH1A（定员649人）',
		'CRH1_122': 'CRH1E',
		'CRH2E_110': 'CRH2E',
		'CR400AF-Z_578': 'CR400AF-Z（一代）',
		'CR400BF-Z_578': 'CR400BF-Z（一代）',
		'CR400BF-Z_577_new': 'CR400BF-Z（二代）',
		'CR400AF-AE_652': 'CR400AF-AE',
		'CRH380AL_1099': 'CRH380AL（定员1099人）',
		'CRH380AL_1066': 'CRH380AL（定员1066人）',
		'CRH380B_556': 'CRH380B（统型）',
		'CRH2A_613': 'CRH2A（统型）',
		'CRH2E_642': 'CRH2E（新款横向卧铺）',
		'CRH380A_556': 'CRH380A（统型）',
		'CRH380A-0251': 'CRH380A（动感号）',
		'CRH380A_494': 'CRH380A（非统型）',
		'CRH380BL_1043': 'CRH380BL（一阶段）',
		'CRH380BL_1015': 'CRH380BL（二阶段）',
		'CRH3A_613': 'CRH3A',
		'CRH3C_556': 'CRH3C（定员556人）',
		'CRH6A_A_208': 'CRH6A-A（珠机）',
		'CRH6A_472': 'CRH6A',
		'CRH6A-613': 'CRH6A（深茂）',
		'CR200J_16': 'CR200J（16编）',
		'CR200J_1012': 'CR200J（长编）',
		'CRH5A_586': 'CRH5A',
		'CR300BF_613': 'CR300BF',
		'CR400BF-BZ_1285': 'CR400BF-BZ',
		'CRH2C1_610': 'CRH2C（一阶段）',
		'CRH2A_610': 'CRH2A（非统型）',
		'CRH2C2_610': 'CRH2C（二阶段）',
		'CRH380B_551': 'CRH380B（高寒）',
		'CRH1_1299': 'CRH1B',
		'CRH2B_1230H': 'CRH2B（高寒）',
		'CRH2B_1230': 'CRH2B',
		'CR200J3-C_1012': 'CR200J3-C（长编）'
	}

	/** 车型显示名：查表，查不到返回原值 */
	function styleName(v) {
		const s = String(v || '').trim()
		if (!s) return ''
		return STYLE_MAP[s] || s
	}

	// 车站布线图（维基图片库），与「站台规模」页用同一来源
	const LAYOUT_IMG_BASE = 'https://next.laide.net.cn/images/station_line_image_wikipedia/'

	/** 今天 YYYY-MM-DD */
	function todayStr() {
		const d = new Date()
		const p = (n) => String(n).padStart(2, '0')
		return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
	}

	export default {
		data() {
			return {
				keyword: '',
				date: todayStr(),     // 跳车次详情 / 查时刻表用，默认今天
				list: [],
				searchTimer: null,
				searchSeq: 0,
				tabs: [
					{ key: 'trains', label: $t('station.tabTrains') },
					{ key: 'screen', label: $t('station.board') },
					{ key: 'traffic', label: $t('station.transit') },
					{ key: 'evaluate', label: $t('station.tabEvaluate') },
					{ key: 'intro', label: $t('station.intro') }
				],
				tab: 'trains',
				trainsLoading: false,
				screenLoading: false,
				trafficLoading: false,
				// 评价
				evaluates: [],        // 万花筒自己的评价
				railEvaluates: [],    // RailLog 的评价（排在后面）
				railNeedProxy: false, // RailLog 请求失败，是否提示开启代理
				evaluateLoading: false,
				evaluateError: '',
				evalType: $t('evaluate.typeService'),   // 当前选择方面
				evalStar: 5,            // 当前星级 0~5
				evalText: '',           // 正文
				evalSubmitting: false,
				infoLoading: false,
				stationTrains: [],
				expandedTrain: '',      // 当前展开时刻表的车次键
				detailStops: [],        // 展开车次的经停站
				detailLoading: false,
				logoBroken: {},
				freightList: [],     // 货运站（纯离线，95306 快照）
				panel: '',          // '' | sort | type | style
				sort: 'asc',        // asc 从早到晚 / desc 从晚到早
				typeFilter: [],     // 多选：车次类型代码数组
				styleFilter: [],    // 多选：车型名数组
				styleTip: null,     // { alias, raw, x, y }
				screenList: [],
				screenLeadMinutes: null,
				screenStopLeadMinutes: null,
				trafficTabs: [],   // [{ tabName, nodes: [{ name, desc, lines: [{name,color}] }] }]
				stationAddress: '',
				stationLng: 0,
				stationLat: 0,
				areaLoaded: false,
				areaPlatform: '--',
				areaLine: '--',
				layoutImg: ''
			}
		},
		computed: {
			/** 评价方面（固定三项） */
			evalTypes() {
				return [$t('evaluate.typeService'), $t('evaluate.typeTraffic'), $t('evaluate.typeTransfer')]
			},
			/**
			 * 星级档位：0~5，共六档，每档一颗星 + 评级文字
			 * 0 档同样用星星表示，只是不满一颗，标注「极差」
			 */
			starLevels() {
				// 界面上的五颗星：1 星「差」… 5 星「极好」；0 星「极差」单列一档
				return this.starLabels
					.map((label, n) => ({ n, label }))
					.filter((x) => x.n >= 1)
			},
			/** 全部星级文案，下标即星数（0=极差 … 5=极好） */
			starLabels() {
				return [$t('evaluate.status0'), '差', $t('evaluate.status1'), $t('evaluate.status3'), $t('evaluate.status4'), $t('evaluate.status5')]
			},
			/** 评价总数：万花筒 + RailLog */
			totalEvaluateCount() {
				return (this.evaluates ? this.evaluates.length : 0) +
					(this.railEvaluates ? this.railEvaluates.length : 0)
			},
			/** 当前查询的车站名（用于高亮时刻表里的本站在站点） */
			currentStationName() {
				const first = (this.list && this.list[0]) || null
				return (first && first.name) || this.keyword || ''
			},
			/** 车型归一化：去掉 _ 及之后的部分，A_B 转 A-B
			 *  CRH6A_A_123 → CRH6A-A，CR400BF-Z_577_new → CR400BF-Z */
			styles() {
				// 车型计数跟随当前选中的车次类型；未选类型时统计全部
				const map = {}
				for (const t of this.stationTrains) {
					if (this.typeFilter.length && !this.typeFilter.includes(trainTypeOf(t.station_train_code))) continue
					const m = styleName(t.train_style)
					if (!m) continue
					map[m] = (map[m] || 0) + 1
				}
				return Object.keys(map).sort().map(name => ({ name, count: map[name] }))
			},
			/** 车次类型：固定全量展示，0 趟也显示 */
			trainTypes() {
				const counts = {}
				for (const t of this.stationTrains) {
					const c = trainTypeOf(t.station_train_code)
					counts[c] = (counts[c] || 0) + 1
				}
				// 先列已知类型（保持顺序），再补其他实际出现的字母
				const known = TRAIN_TYPE_ORDER.map(x => ({
					code: x.code,
					label: x.label,
					count: counts[x.code] || 0
				}))
				const extra = Object.keys(counts)
					.filter(c => !TRAIN_TYPE_ORDER.some(x => x.code === c))
					.sort()
					.map(c => ({ code: c, label: c, count: counts[c] }))
				return known.concat(extra)
			},
			/** 排序 + 筛选后的车次 */
			shownTrains() {
				let list = this.stationTrains.slice()
				if (this.typeFilter.length) {
					list = list.filter(t => this.typeFilter.includes(trainTypeOf(t.station_train_code)))
				}
				if (this.styleFilter.length) {
					list = list.filter(t => this.styleFilter.includes(styleName(t.train_style)))
				}
				const key = t => String(t.start_time || '99:99')
				list.sort((a, b) => this.sort === 'asc'
					? key(a).localeCompare(key(b))
					: key(b).localeCompare(key(a)))
				return list
			},
			// 气泡定位：以点击处为中心，超出边界时贴边
			styleTipPos() {
				const t = this.styleTip
				if (!t) return ''
				const W = 200
				let x = (t.x || 0) - W / 2
				const maxX = (typeof window !== 'undefined' ? window.innerWidth : 375) - W - 12
				x = Math.max(12, Math.min(x, maxX))
				return `left:${x}px;top:${(t.y || 0)}px;width:${W}px;`
			},

			// 筛选条上的已选摘要
			typeSummary() {
				if (!this.typeFilter.length) return ''
				if (this.typeFilter.length === 1) {
					const t = this.trainTypes.find(x => x.code === this.typeFilter[0])
					return ' · ' + (t ? t.label : this.typeFilter[0])
				}
				return $t('station.selectedCount', { n: this.typeFilter.length })
			},
			styleLabel() {
				if (!this.styleFilter.length) return ''
				return this.styleFilter.length === 1
					? ' · ' + this.styleFilter[0]
					: $t('station.selectedCount', { n: this.styleFilter.length })
			},
			/** App 端缩略图：静态地图（点击进全屏页看可交互地图） */
			staticMapUrl() {
				if (!this.stationLng || !this.stationLat) return ''
				// 高德静态图 v3 标注格式：尺寸,颜色,标签:经度,纬度
				// 注意是「逗号分隔」而不是竖线；写成竖线服务端会返回
				// UNKNOWN_ERROR(20003)，整张图都出不来（表现就是一片灰）
				const marker = `large,0xE8453C,A:${this.stationLng},${this.stationLat}`
				return getAmapStaticMap('750*420', marker, null) +
					`&location=${this.stationLng},${this.stationLat}&zoom=16&scale=2`
			},
			sortLabel() {
				return this.sort === 'asc' ? $t('station.sortAsc') : $t('station.sortDesc')
			}
		},
		onLoad(options) {
			// 从首页搜索跳转过来时带着站名，直接查询
			const name = options && options.name ? decodeURIComponent(options.name) : ''
			const kind = options && options.kind ? String(options.kind) : ''
			if (name) {
				this.keyword = name
				// 首页点的是货运候选：只查货运，避免同名客运站先命中
				if (kind === 'freight') this.searchFreight(name)
				else this.search(name)
			}
		},
		methods: {
			/**
			 * 直连 RailLog 失败 → 询问是否开启代理
			 * 确认后切代理并重新拉评价
			 */
			async askEnableProxy() {
				const ok = await this.dialog({
					title: $t('raillog.enableProxyTitle'),
					content: $t('raillog.enableProxyContent', { service: $t('raillog.serviceReviews') }),
					hint: $t('raillog.enableProxyHint'),
					confirmText: $t('raillog.continue'),
					showCancel: true,
					actionsColumn: false
				})
				if (!ok) return
				setRailLogMode('proxy')
				this.railNeedProxy = false
				const s = this.list && this.list[0]
				if (s) this.loadEvaluate(s.telecode)
			},
			/** 分钟数格式化：整数去掉小数位（6.5 → 6.5，6.0 → 6） */
			fmtLead(v) {
				const n = Number(v)
				if (!isFinite(n)) return String(v)
				return Math.round(n * 10) / 10 % 1 === 0 ? String(Math.round(n)) : String(Math.round(n * 10) / 10)
			},
			/** 打开全屏地图页（地图在独立页面承载，避免 web-view 与滚动冲突） */
			openFullMap() {
				if (!this.stationLng || !this.stationLat) return
				const q = [
					'name=' + encodeURIComponent(this.currentStationName || ''),
					'lng=' + this.stationLng,
					'lat=' + this.stationLat
				]
				if (this.stationAddress) q.push('address=' + encodeURIComponent(this.stationAddress))
				if (this.areaLoaded) q.push('area=' + encodeURIComponent(this.areaPlatform + '台' + this.areaLine + '线'))
				uni.navigateTo({ url: '/pages/map-full/map-full?' + q.join('&') })
			},

			/**
			 * RailLog 行程 → 行程卡片结构
			 *
			 * 卡片只需要 train/start/end/date/departTime/model 这几个字段，
			 * 其余一概不传，避免卡片上的操作按钮对只读数据产生副作用。
			 */
			railTripToCard(trip, reviewId) {
				if (!trip || typeof trip !== 'object') return null
				const dep = String(trip.departureTime || '')
				const seat = String(trip.seatNumber || '')
				const m = /^(\d+)\s*车\s*(.+)$/.exec(seat)
				return {
					// 用评价 id 拼一个稳定 key，避免多条评价的行程 id 冲突
					id: 'rt_' + (reviewId || '') + '_' + (trip.ticketId || ''),
					source: 'raillog',
					readonly: true,
					train: String(trip.trainNumber || ''),
					start: String(trip.fromStation || ''),
					end: String(trip.toStation || ''),
					date: dep.slice(0, 10),
					departTime: dep.slice(11, 16),
					model: String(trip.rollingStock || ''),
					seatType: String(trip.seatType || ''),
					carNum: m ? m[1] : '',
					seatNum: m ? m[2].replace(/号$/, '') : seat.replace(/号$/, '')
				}
			},
			onInput() {
				// 输入防抖，避免每敲一个字都请求
				if (this.searchTimer) clearTimeout(this.searchTimer)
				const kw = this.keyword.trim()
				if (!kw) {
					this.list = []
					return
				}
				this.searchTimer = setTimeout(() => this.search(kw), 320)
			},
			/** 只查货运站（纯离线） */
			async searchFreight(name) {
				this.list = []
				this.stationTrains = []
				this.screenList = []
				this.trafficTabs = []
				this.stationAddress = ''
				try {
					this.freightList = await matchFreightStations(name, 10)
				} catch (e) {
					this.freightList = []
				}
			},
			/**
			 * 车站页只显示精确匹配的结果。
			 * 先按站名查电报码（本地车站表，精确），再取该站详情：
			 *   新源 → /api/v3/station，RailGo → /api/station/query
			 */
			async search(kw) {
				const seq = ++this.searchSeq
				const q = String(kw || '').trim()
				if (!q) {
					this.list = []
					return
				}

				this.freightList = []

				// 站名 → 电报码（精确匹配）
				let telecode = ''
				try {
					telecode = await getTelecode(q)
				} catch (e) {}
				if (seq !== this.searchSeq) return
				if (!telecode) {
					// 客运表没有：查货运站（纯离线，不请求接口）
					this.list = []
					try {
						this.freightList = await matchFreightStations(q, 10)
					} catch (e) {
						this.freightList = []
					}
					return
				}

				const d = await getStationByTelecode(telecode)
				if (seq !== this.searchSeq) return
				this.list = d ? [d] : []
				if (d) this.freightList = []
				if (d) this.loadTabs(d)
			},

			/** 切换 tab：首次进入某个 tab 时才拉对应数据 */
			switchTab(key) {
				this.tab = key
				const s = this.list[0]
				if (!s) return
				if (key === 'trains' && !this.stationTrains.length) this.loadTrains(s)
				if (key === 'evaluate') this.loadEvaluates(s)
				if (key === 'screen' && !this.screenList.length) this.loadScreen(s)
				if (key === 'traffic' && !this.trafficTabs.length) this.loadTraffic(s)
				if (key === 'intro' && !this.stationAddress) this.loadIntro(s)
			},

			/** 车站确定后：先取介绍（含坐标），其余 tab 按需加载 */
			loadTabs(s) {
				this.tab = 'trains'
				this.stationTrains = []
				this.screenList = []
				this.trafficTabs = []
				this.stationAddress = ''
				this.loadIntro(s)
				this.loadTrains(s)
			},

			/** 车次：/api/v3/stationTrains?station={电报码} */
			async loadTrains(s) {
				this.trainsLoading = true
				try {
					const res = await getStationTrains(s.telecode)
					this.stationTrains = (res && res.data) || []
				} finally {
					this.trainsLoading = false
				}
			},

			// 模板里用：车型别名
			styleName(v) {
				return styleName(v)
			},
			// 点车型：在其下方弹出模版号气泡
			openStyleTip(raw, e) {
				if (!raw) return
				const alias = STYLE_MAP[raw] || ''
				let x = 0
				let y = 0
				// 取点击位置（H5）；取不到就居中显示
				if (e) {
					const pt = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e
					x = pt.clientX || pt.pageX || 0
					y = (pt.clientY || pt.pageY || 0) + 16
				}
				if (!x || !y) {
					x = (typeof window !== 'undefined' ? window.innerWidth : 375) / 2
					y = 120
				}
				this.styleTip = { alias, raw, x, y }
			},
			closeStyleTip() {
				this.styleTip = null
			},
			noop() {},
			togglePanel(p) {
				this.panel = this.panel === p ? '' : p
			},
			setSort(v) {
				this.sort = v
				this.panel = ''
			},
			// 多选：点一下加入，再点一下取消；面板不自动关闭
			toggleType(code) {
				const i = this.typeFilter.indexOf(code)
				if (i >= 0) this.typeFilter.splice(i, 1)
				else this.typeFilter.push(code)
			},
			clearTypes() {
				this.typeFilter = []
			},
			toggleStyle(name) {
				const i = this.styleFilter.indexOf(name)
				if (i >= 0) this.styleFilter.splice(i, 1)
				else this.styleFilter.push(name)
			},
			clearStyles() {
				this.styleFilter = []
			},

			// ===== 评价 =====

			/**
			 * 选星：点未满档的星设为该档；再点当前这颗则取消为 0 星（全部星星置灰）
			 * @param {number} n 1~5
			 */
			pickStar(n) {
				this.evalStar = this.evalStar === n ? 0 : n
			},

			/** 星级文案：0极差 1差 2较差 3良好 4优秀 5极好 */
			starText(n) {
				const i = Math.max(0, Math.min(5, Number(n) || 0))
				return this.starLabels[i]
			},

			/** 当前车站电报码 */
			currentTelecode() {
				const first = (this.list && this.list[0]) || null
				return (first && first.telecode) || ''
			},

			/** 拉取该车站全部评价 */
			async loadEvaluates() {
				const code = this.currentTelecode()
				if (!code) return
				this.evaluateLoading = true
				this.evaluateError = ''
				try {
					this.evaluates = await getStationEvaluate(code)
				} catch (e) {
					this.evaluateError = $t('msg.evaluateLoadFailed')
					this.evaluates = []
				} finally {
					this.evaluateLoading = false
				}

				// RailLog 的评价单独拉取，失败不影响万花筒这边的展示
				this.railEvaluates = []
				this.railNeedProxy = false
				try {
					const name = this.currentStationName
					console.log('[评价] 拉取 RailLog 评价, 车站名=', name)
					if (name) {
						const list = await getRailLogStationReviews(name)
						console.log('[评价] RailLog 返回条数=', (list || []).length)
						const mapped = (list || []).map((r) => ({
							id: r.id,
							displayName: String(r.displayName || ''),
							avatarUrl: String(r.avatarUrl || ''),
							star: Number(r.rating) || 0,
							text: String(r.comment || ''),
							time: String(r.createdAt || '').replace('T', ' ').slice(0, 19),
							reactions: Array.isArray(r.reactions) ? r.reactions : [],
							// 评价关联的行程，转成卡片能直接用的结构
							trip: this.railTripToCard(r.trip, r.id)
						}))
						console.log('[评价] 映射完成条数=', mapped.length)
						this.railEvaluates = mapped
						console.log('[评价] 赋值后 railEvaluates=', this.railEvaluates.length)
					}
				} catch (e) {
					console.log('[评价] RailLog 处理失败:', e && (e.message || e), e && e.stack)
					this.railEvaluates = []
					if (getRailLogMode() !== 'proxy' && isRailLogNetworkError(e)) {
						this.railNeedProxy = true
					}
				}
			},

			/** 提交评价 */
			async submitEvaluate() {
				if (this.evalSubmitting) return
				const code = this.currentTelecode()
				const ctx = String(this.evalText || '').trim()
				if (!code) {
					this.toast($t('msg.noTelecode'))
					return
				}
				if (!ctx) {
					this.toast($t('msg.fillEvaluate'))
					return
				}
				this.evalSubmitting = true
				try {
					await putStationEvaluate({
						station: code,
						type: this.evalType,
						star: this.evalStar,
						context: ctx
					})
					this.toast($t('msg.evaluateSubmitted'), 'success')
					this.evalText = ''
					this.evalStar = 5
					this.evalType = $t('evaluate.typeService')
					// 重新拉取，保证列表与服务端一致
					await this.loadEvaluates()
				} catch (e) {
					this.toast((e && e.message) || $t('msg.submitFailed'))
				} finally {
					this.evalSubmitting = false
				}
			},

			/** 车次唯一键：车次号 + 始发终到，避免同号不同车 */
			trainKey(t) {
				return `${t.station_train_code}|${t.start_station_name || ''}|${t.end_station_name || ''}`
			},

			/** 该站是否是当前查询的车站（展开列表里高亮） */
			isCurrentStation(name) {
				const n = String(name || '').replace(/站$/, '')
				return !!n && n === String(this.currentStationName || '').replace(/站$/, '')
			},

			/** 点击站名 → 车站查询 */
			goStationQuery(name) {
				const n = String(name || '').trim().replace(/站$/, '')
				if (!n) return
				uni.navigateTo({
					url: `/pages/station-query/station-query?name=${encodeURIComponent(n)}`
				})
			},

			/** 大屏某一行 → 该车次详情 */
			openScreenTrain(r) {
				const no = r && r.trainNum
				if (!no) return
				uni.navigateTo({
					url: `/pages/train-detail/train-detail?train=${encodeURIComponent(no)}&date=${this.date}`
				})
			},

			/** 进入该车次详情页 */
			goTrainDetail(t) {
				const code = t && t.station_train_code
				if (!code) return
				uni.navigateTo({
					url: `/pages/train-detail/train-detail?train=${encodeURIComponent(code)}&date=${this.date}`
				})
			},

			/**
			 * 展开 / 收起某车次的经停站
			 * 已展开则收起；展开另一趟时重新拉取时刻表
			 */
			async toggleTrainDetail(t) {
				const key = this.trainKey(t)
				if (this.expandedTrain === key) {
					this.expandedTrain = ''
					return
				}
				this.expandedTrain = key
				this.detailStops = []
				this.detailLoading = true
				try {
					const res = await getTrainTimeTable(t.station_train_code, this.date)
					// 期间用户可能又点了别的车次，丢弃过期结果
					if (this.expandedTrain !== key) return
					const d = (res && res.code === 0 && res.data) ? res.data : null
					this.detailStops = (d && d.stops) || []
				} catch (e) {
					this.detailStops = []
				} finally {
					if (this.expandedTrain === key) this.detailLoading = false
				}
			},

			// 停靠时间文案
			stopText(t) {
				const m = Number(t && t.stopover_time)
				if (!m) return '—'
				return m + '分'
			},

			/**
			 * 路局 logo：/static/bureaus/{代码}.jpg
			 * App 打包不接受中文文件名，所以 logo 以路局代码命名，
			 * 这里把接口返回的中文名（如「北京局」）映射成代码（P → P.jpg）。
			 */
			bureauLogoSrc(s) {
				if (!s || !s.bureau) return ''
				const code = BUREAU_CODES[s.bureau]
				if (!code) return ''
				return `/static/bureaus/${code}.jpg`
			},

			/** 大屏 */
			async loadScreen(s) {
				this.screenLoading = true
				try {
					const res = await getStationBigScreen(s.telecode)
					this.screenList = (res && res.data) || []
					this.screenLeadMinutes = res && res.leadMinutes != null ? res.leadMinutes : null
					this.screenStopLeadMinutes = res && res.stopLeadMinutes != null ? res.stopLeadMinutes : null
				} finally {
					this.screenLoading = false
				}
			},

			/** 交通接驳 */
			async loadTraffic(s) {
				this.trafficLoading = true
				try {
					const res = await getStationInfo(s.telecode)
					const d = (res && res.content && res.content.data) || {}
					// 结构同交通接驳页：tabList 是分类，nodeList 是分类下的站点，
					// 每个站点再挂 nodeList（线路名 + 线路色）
					const tabs = d.tabList || []
					const nodes = d.nodeList || []
					// 结构：tabList 是分类，nodeList 是该分类下的站点，
					// 每个站点再用 nodeList 挂具体线路（地铁线/公交线）
					this.trafficTabs = tabs.map(t => ({
						tabName: t.tabName,
						nodes: nodes
							.filter(n => n.nodeType === t.tabType)
							.map(n => ({
								name: n.nodeName || '',
								desc: n.des || '',
								lines: (n.nodeList || []).map(l => ({
									name: l.nodeName || '',
									color: l.color || ''
								}))
							}))
					})).filter(t => t.nodes.length)
				} finally {
					this.trafficLoading = false
				}
			},

			/** 介绍：地址 + 坐标 + 静态地图 */
			async loadIntro(s) {
				this.infoLoading = true
				try {
					const res = await getStationInfo(s.telecode)
					const st = (res && res.station) || {}
					this.stationAddress = st.address || ''
					this.stationLng = Number(st.lng) || 0
					this.stationLat = Number(st.lat) || 0
					// 站线与站场图：取站台规模
					const area = await getStationArea(s.name)
					const ad = (area && area.data) || {}
					this.areaPlatform = (ad.platform === undefined || ad.platform === null || ad.platform === '') ? '--' : ad.platform
					this.areaLine = (ad.line === undefined || ad.line === null || ad.line === '') ? '--' : ad.line
					this.areaLoaded = true
					// 车站布线图：{站名}站.png，404 时自动隐藏
					const nm = String(s.name || '').trim()
					if (nm) {
						this.layoutImg = LAYOUT_IMG_BASE + encodeURIComponent(nm.endsWith('站') ? nm : nm + '站') + '.png'
					}
				} finally {
					this.infoLoading = false
				}
			},

			// 双指缩放：记录缩放倍率（不重置位置，允许拖出边界）

			previewLayout() {
				if (!this.layoutImg) return
				uni.previewImage({ urls: [this.layoutImg], current: this.layoutImg })
			},

			clearKeyword() {
				this.keyword = ''
				this.list = []
				this.freightList = []
			},
			/**
			 * 类型角标配色：客蓝、高红、货黄，其余灰
			 */
			// 类型角标文案：客/高/货 → 客运/高速/货运
			typeLabel(t) {
				const map = { '客': $t('station.passenger'), '高': $t('station.highSpeed'), '货': $t('station.freight') }
				return map[t] || t
			},

			/**
			 * 城市行：省会写「广州市 / Guangzhou」，非省会写「广东深圳 / Shenzhen」
			 *
			 * 中文站名去掉尾部「站」，英文取拼音 + Station。
			 *
			 * 特别行政区（香港/澳门）不设「市」这一级，只写地名本身，
			 * 如「香港 / Hong Kong」。这类地区 province 与 city 常常同名
			 * （香港 / 香港特别行政区），按普通省份拼接会得到「香港香港」。
			 */
			cityLine(s) {
				const rawProvince = String(s.province || '').trim()
				const rawCity = String(s.city || '').trim()
				// 去掉「市」后缀便于比较
				const city = (rawCity || rawProvince).replace(/市$/, '')
				// 省份去掉行政级别后缀后的纯名称，用于判断是否与城市同名
				const provName = rawProvince.replace(/省|市|自治区|特别行政区|壮族|回族|维吾尔|自治州/g, '')

				let cn
				if (/特别行政区$/.test(rawProvince) || city === '香港' || city === '澳门') {
					// 特别行政区无「市」建制，用全称「香港特别行政区」
					cn = city + '特别行政区'
				} else if (PROVINCE_CAPITALS[city]) {
					// 省会：城市名 + 市
					cn = city + '市'
				} else if (!provName || provName === city) {
					// 直辖市等省市同名的情形，避免「北京北京」
					cn = city + '市'
				} else {
					// 普通地级市：广东深圳
					cn = provName + city
				}
				const en = s.pinyin ? (s.pinyin.charAt(0).toUpperCase() + s.pinyin.slice(1)) : ''
				return en ? `${cn} / ${en}` : cn
			},

			badgeStyle(t) {
				// 客：蓝；高：红；货：黄；其余：灰
				// 客：蓝 / 高：红 / 货：黄 / 其他：灰
				const map = { '客': '#1E6FD9', '高': '#D64545', '货': '#E0A100' }
				const c = map[t] || '#7A7A7A'
				return `background:${c};color:#fff;`
			}
		}
	}
</script>

<style lang="scss">
	.page {
		min-height: 100vh;
		background: #F7F9F9;
		padding: 12px 16px 32px;
		box-sizing: border-box;
	}

	/* 搜索框 */
	.search-box {
		display: flex;
		align-items: center;
		gap: 8px;
		background: #fff;
		border-radius: 12px;
		padding: 0 12px;
		height: 46px;
		margin-bottom: 14px;
		box-shadow: 0 2px 10px rgba(17, 69, 152, 0.05);
	}
	.search-icon { font-size: 15px; color: var(--secondary); }
	.search-input {
		flex: 1;
		height: 46px;
		font-size: 15px;
		color: #2B2B2B;
	}
	.ph { color: #A0A6AD; }
	.search-clear { font-size: 14px; color: #A0A6AD; padding: 0 4px; }

	/* 卡片列表 */
	.card-list { display: flex; flex-direction: column; gap: 12px; }

	/* ── 车站卡片（样式对齐 RailGo） ── */
	.station-card {
		background: #fff;
		border-radius: 14px;
		overflow: hidden;
		box-shadow: 0 2px 10px rgba(17, 69, 152, 0.05);
	}

	/* 头部：18px 上 / 12px 下 / 16px 左右，内容整体居中 */
	.card-head {
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 18px 16px 12px;
	}
	/* logo 与文字块作为一个整体居中 */
	.head-group {
		display: flex;
		align-items: center;
	}
	/* 路局 logo：宽度自动，高度与右侧文字块齐高 */
	.bureau-logo {
		width: 46px;
		height: 46px;
		margin-right: 12px;
		flex-shrink: 0;
	}
	/* 站名 + 客高标记同一行 */
	.name-row {
		display: flex;
		align-items: center;
		gap: 6px;
	}
	.type-badge {
		display: inline-block;
		padding: 2px 6px;
		border-radius: 4px;
		font-size: 11px;
		font-weight: 600;
		line-height: 1;
		white-space: nowrap;
	}
	.head-main { display: flex; flex-direction: column; align-items: flex-start; }
	.station-name { font-size: 22px; font-weight: 700; color: #1A1A1A; line-height: 1.4; }
	.station-city { font-size: 12.5px; color: #6B7280; line-height: 1.55; }
	.station-en { font-size: 12.5px; color: #6B7280; line-height: 1.5; }

	/* 底部条：RailGo 用固定深蓝（rgb(17,69,152)），非主题色 */
	/* 底部改为淡色环绕（同首页卡片观感），不再用整块主题色 */
	.card-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0 12px 12px;
		padding: 9px 13px;
		background: var(--theme-soft);
		border-radius: 10px;
	}
	.foot-code {
		font-size: 12.5px;
		color: var(--theme-text);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.foot-bureau { font-size: 12px; color: var(--theme-text); opacity: 0.75; }

	/* 货运站卡片 */
	.freight-badge { background: #8A6D3B; color: #fff; }
	.freight-card .card-foot { background: #F6F1E7; }
	.freight-card .foot-code { color: #6B5427; }
	.freight-card .foot-bureau { color: #8A7550; opacity: 1; }

	/* Tab 栏：独立卡片，与上方车站卡片分离 */
	.tab-bar {
		display: flex;
		margin-top: 12px;
		background: #fff;
		border-radius: 14px;
		overflow: hidden;
		box-shadow: 0 2px 10px rgba(17, 69, 152, 0.05);
	}
	.tab-item {
		flex: 1;
		text-align: center;
		padding: 11px 0;
		font-size: 13px;
		color: #6B7280;
		position: relative;
	}
	.tab-item.active {
		color: var(--theme-text);
		font-weight: 600;
	}
	.tab-item.active::after {
		content: '';
		position: absolute;
		left: 50%;
		bottom: 0;
		width: 22px;
		height: 2px;
		margin-left: -11px;
		border-radius: 2px;
		background: var(--theme);
	}

	/* Tab 内容：另一张独立卡片 */
	.tab-panel {
		margin-top: 12px;
		background: #fff;
		border-radius: 14px;
		padding: 12px 16px 14px;
		box-shadow: 0 2px 10px rgba(17, 69, 152, 0.05);
	}
	.loading-inline, .empty-inline {
		text-align: center;
		padding: 22px 0;
		font-size: 13px;
		color: #A0A6AD;
	}

	/* 筛选与排序 */
	.filter-bar {
		display: flex;
		gap: 8px;
		margin-bottom: 8px;
	}
	.filter-item {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 4px;
		padding: 7px 6px;
		background: #F3F5F8;
		border-radius: 8px;
		font-size: 12px;
		color: #4B5563;
		i { font-size: 9px; color: #9CA3AF; }
	}
	.filter-panel {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		padding: 10px;
		margin-bottom: 8px;
		background: #F8F9FB;
		border-radius: 10px;
	}
	.filter-panel .opt {
		padding: 5px 11px;
		background: #fff;
		border-radius: 14px;
		font-size: 12px;
		color: #4B5563;
		border: 1px solid #E7EBF0;
	}
	.filter-panel .opt.active {
		background: var(--theme);
		color: #fff;
		border-color: var(--theme-text);
		font-weight: 600;
	}

	/* 车次 tab：每趟一行，左车次信息 / 右三行时刻 */
	.train-list { display: flex; flex-direction: column; }
	.train-card {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
		border-bottom: 1px solid #F2F4F7;
		position: relative;
		padding-right: 28px;   /* 给右下角展开箭头留位 */
	}
	.train-card:last-child { border-bottom: none; }
	.tc-left {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 3px;
		position: relative;
	}
	.tc-no { font-size: 15px; font-weight: 700; color: #1A1A1A; }
	.tc-route { font-size: 12.5px; color: #6B7280; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	/* 车底：右下角 */
	.tc-style-hover { opacity: 0.6; }

	/* 模版号气泡 */
	.style-tip-mask {
		position: fixed;
		left: 0; top: 0; right: 0; bottom: 0;
		z-index: 3000;
	}
	.style-tip {
		position: fixed;
		background: rgba(28, 28, 30, 0.94);
		border-radius: 10px;
		padding: 9px 12px;
		display: flex;
		flex-direction: column;
		gap: 3px;
		box-shadow: 0 6px 20px rgba(0, 0, 0, 0.24);
	}
	.style-tip-alias { font-size: 13px; font-weight: 600; color: #fff; }
	.style-tip-raw { font-size: 12px; color: rgba(255, 255, 255, 0.7); }
	.tc-style {
		position: absolute;
		right: 0;
		bottom: 0;
		font-size: 11px;
		color: #A0A6AD;
	}
	/* 发/到/停 作为整体靠右、垂直居中；内部三行等宽右对齐 */
	.tc-right {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: 3px;
		flex-shrink: 0;
		align-self: center;
	}
	/* 时刻表展开箭头 */
	.tc-expand {
		position: absolute;
		right: 10px;
		bottom: 10px;
		width: 22px;
		height: 22px;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--secondary);
		font-size: 11px;
		transition: transform 0.18s ease;
	}
	.tc-expand i { transition: transform 0.18s ease; }
	.tc-expand.open i { transform: rotate(180deg); }

	/* 展开的经停站列表 */
	.tc-detail {
		margin: -4px 0 10px;
		padding: 8px 12px;
		background: var(--fill);
		border-radius: 10px;
	}
	.detail-stop {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 5px 0;
		font-size: 12px;
		color: #4B5563;
	}
	.ds-no {
		width: 28px;
		flex-shrink: 0;
		color: var(--secondary);
		font-variant-numeric: tabular-nums;
	}
	.ds-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	/* 本站高亮 */
	.ds-name.now { color: var(--theme-text); font-weight: 600; }
	.ds-time {
		flex-shrink: 0;
		font-variant-numeric: tabular-nums;
		color: #6B7280;
	}

	.tc-cell {
		font-size: 12px;
		color: #4B5563;
		font-variant-numeric: tabular-nums;
		text-align: left;
		white-space: nowrap;
	}

	/* 大屏 tab */
	.screen-list { display: flex; flex-direction: column; }
	.screen-row {
		display: flex;
		align-items: center;
		gap: 12px;
		padding: 10px 0;
		border-bottom: 1px solid #F2F4F7;
	}
	.screen-row:last-child { border-bottom: none; }
	.sc-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
	.sc-line1 { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }
	.sc-train { font-size: 15px; font-weight: 700; color: var(--theme-text); }
	.sc-time { font-size: 14px; font-weight: 600; color: #1A1A1A; font-variant-numeric: tabular-nums; }
	.sc-delay { font-size: 11.5px; color: #F59E0B; }
	.sc-hover { background: rgba(0,0,0,0.03); }
	/* 检票时间提示：大屏 tab 顶部 */
	.sc-lead-tip {
		display: flex;
		justify-content: center;
		align-items: center;
		gap: 32rpx;
		padding: 20rpx 16rpx;
		margin-bottom: 8rpx;
		background: var(--card);
		border-radius: 12px;
	}
	.sc-lead-item {
		font-size: 12.5px;
		color: #6B7280;
	}
	.sc-route { font-size: 12.5px; color: #6B7280; }
	.sc-arrow { color: #B0B6BE; margin: 0 2px; }
	.sc-side { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; flex-shrink: 0; }
	.sc-port { font-size: 12px; color: var(--theme-text); font-weight: 600; }
	.sc-status { font-size: 12px; color: #6B7280; }
	/* 检票中：绿 */
	.sc-status.st-CHECKING { color: #2E7D32; font-weight: 600; }
	/* 候车：黄 */
	.sc-status.st-WAITING { color: #E6A700; font-weight: 600; }
	/* 停止检票：红 */
	.sc-status.st-STOP_CHECK { color: #C0392B; font-weight: 600; }

	/* 交通 tab：沿用交通接驳页的卡片样式 */
	.traffic-list { display: flex; flex-direction: column; gap: 14px; }
	.traffic-group { display: flex; flex-direction: column; gap: 8px; }
	.traffic-group-title { font-size: 13px; font-weight: 600; color: var(--theme-text); }
	.node-card {
		background: #F9FAFB;
		border-radius: 12px;
		padding: 12px;
	}
	.node-header { margin-bottom: 8px; }
	.node-name { font-size: 14px; font-weight: 600; color: #1A1A1A; display: block; }
	.node-desc { font-size: 12px; color: #9CA3AF; margin-top: 2px; display: block; }
	.line-list { display: flex; flex-wrap: wrap; gap: 6px; }
	.line-item {
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 4px 9px;
		background: #fff;
		border-radius: 6px;
	}
	.line-color { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
	.line-name { font-size: 12px; color: #333; }
	.has-color { font-weight: 600; }
	.line-list.empty .empty-text { color: #B0B6BE; }

	/* 介绍 tab */
	.intro-address {
		display: block;
		font-size: 13px;
		color: #6B7280;
		line-height: 1.6;
		margin-bottom: 10px;
	}

	/* App 端地图缩略图：点击进全屏页 */
	.map-thumb {
		position: relative;
		width: 100%;
		height: 180px;
		border-radius: 10px;
		overflow: hidden;
		margin-bottom: 12px;
		background: #F3F5F8;
	}
	.thumb-img {
		width: 100%;
		height: 100%;
		display: block;
	}
	.thumb-mask {
		position: absolute;
		right: 10px;
		bottom: 10px;
		display: flex;
		align-items: center;
		gap: 5px;
		padding: 5px 11px;
		border-radius: 16px;
		background: rgba(0, 0, 0, .55);
		color: #fff;
		font-size: 12px;
		i { font-size: 11px; }
	}
	/* 站线信息 */
	.area-info {
		display: flex;
		align-items: baseline;
		gap: 8px;
		margin-top: 12px;
		padding: 12px 14px;
		background: #F8F9FB;
		border-radius: 10px;
	}
	.area-prefix { font-size: 13px; color: #8E9299; }
	.area-plat { font-size: 22px; font-weight: 700; color: var(--theme-text); font-variant-numeric: tabular-nums; }
	.area-line { font-size: 22px; font-weight: 700; color: #2E7D32; font-variant-numeric: tabular-nums; }
	.area-unit { font-size: 13px; font-weight: 600; margin-left: 1px; }

	/* 站场图 */
	.layout-section { margin-top: 14px; }
	.layout-title {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: 13px;
		font-weight: 600;
		color: #8E9299;
		margin-bottom: 8px;
		i { color: var(--theme-text); font-size: 12px; }
	}
	.layout-thumb {
		border-radius: 10px;
		overflow: hidden;
		background: #F3F5F8;
	}
	.layout-img { width: 100%; display: block; }

	/* 空态 */
	.empty {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		padding: 70px 0;
	}
	.empty-icon { font-size: 30px; color: #A0A6AD; }
	.empty-text { font-size: 14px; color: #A0A6AD; }

	/* 小时刻表里可点击的站名：淡蓝；本站深蓝加粗 */
	.ds-name.tappable { color: #7EB3E8; }
	.ds-name.tappable:active { opacity: 0.6; }
	.ds-name.tappable.now { color: var(--theme-text); font-weight: 600; }

	/* ===== 车站评价 ===== */
	.eval-form {
		background: var(--fill);
		border-radius: 12px;
		padding: 14px;
		margin-bottom: 16px;
	}
	.eval-form-title {
		display: block;
		font-size: 14px;
		font-weight: 600;
		color: var(--label);
		margin-bottom: 12px;
	}
	.eval-label {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		margin: 12px 0 8px;
	}
	.eval-chips { display: flex; gap: 8px; flex-wrap: wrap; }
	.eval-chip {
		padding: 7px 14px;
		border-radius: 999px;
		background: #fff;
		border: 1px solid var(--separator);
		font-size: 13px;
		color: #4B5563;
	}
	.eval-chip.on {
		background: var(--theme-soft);
		border-color: var(--theme);
		color: var(--theme-text);
		font-weight: 600;
	}

	/* 星级：0~5 六颗星，星下标注评级；点亮黄色，未点灰色 */
	.star-row {
		display: flex;
		justify-content: space-between;
		gap: 4px;
		padding: 4px 0 2px;
	}
	.star {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
	}
	.star i {
		font-size: 20px;
		color: #D8D8DD;      /* 未点亮：灰色 */
		transition: color 0.12s ease;
	}
	.star i.lit {
		color: #F5A623;      /* 点亮：黄色 */
	}
	.star-label {
		font-size: 11px;
		color: #B0B0B8;
		white-space: nowrap;
	}
	.star-label.lit {
		color: #E08E00;
		font-weight: 600;
	}

	.eval-textarea {
		width: 100%;
		height: 96px;
		background: #fff;
		border-radius: 10px;
		border: 1px solid var(--separator);
		padding: 10px 12px;
		font-size: 13px;
		line-height: 1.6;
		box-sizing: border-box;
	}
	.eval-count {
		display: block;
		text-align: right;
		font-size: 11px;
		color: var(--secondary);
		margin-top: 4px;
	}
	.eval-submit {
		width: 100%;
		height: 42px;
		line-height: 42px;
		margin-top: 12px;
		border-radius: 10px;
		background: var(--theme);
		color: #fff;
		font-size: 14px;
		font-weight: 600;
		border: none;
	}
	.eval-submit::after { border: none; }
	.eval-submit[disabled] { opacity: 0.5; }

	.eval-section-title {
		display: block;
		font-size: 13px;
		color: var(--secondary);
		margin-bottom: 10px;
	}
	.eval-item {
		padding: 12px 0;
		border-bottom: 1px solid #F2F4F7;
	}
	.eval-item:last-child { border-bottom: none; }
	.eval-item-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin-bottom: 6px;
	}
	.eval-item-type {
		font-size: 12px;
		font-weight: 600;
		color: var(--theme-text);
		background: var(--theme-soft);
		padding: 2px 8px;
		border-radius: 6px;
	}
	.eval-item-stars { display: flex; align-items: center; gap: 2px; }
	.eval-item-stars i { font-size: 11px; color: #F5A623; }
	.eval-item-stars i.dim { color: #E5E5EA; }
	.eval-item-score {
		font-size: 11px;
		color: var(--secondary);
		margin-left: 4px;
	}
	/* 时间靠右下 */
	.eval-item-foot {
		display: flex;
		justify-content: flex-end;
		margin-top: 6px;
	}
	.eval-item-time {
		font-size: 11px;
		color: #A0A0A8;
		font-variant-numeric: tabular-nums;
	}
	.eval-item-text {
		display: block;
		font-size: 13px;
		line-height: 1.65;
		color: #4B5563;
		white-space: pre-wrap;
	}

	/* ===== RailLog 评价 ===== */
	.rail-proxy-tip {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px 14px;
		margin-bottom: 12px;
		background: var(--card);
		border-radius: 12px;
	}
	.rail-proxy-text { flex: 1; font-size: 13px; color: var(--secondary); }
	.rail-proxy-btn {
		font-size: 12px;
		font-weight: 600;
		color: #fff;
		background: var(--theme);
		padding: 5px 12px;
		border-radius: 999px;
		white-space: nowrap;
		flex-shrink: 0;
	}
	.rail-eval { padding-top: 14px; }
	.eval-user {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	.eval-avatar {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		flex-shrink: 0;
		background: var(--fill);
	}
	.eval-avatar-ph {
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--secondary);
		i { font-size: 13px; }
	}
	.eval-username {
		flex: 1;
		min-width: 0;
		font-size: 13px;
		font-weight: 600;
		color: var(--label);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* 底部一行：表情在左，时间在右 */
	.eval-bottom {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		margin-top: 8px;
	}
	.eval-reactions {
		display: flex;
		align-items: center;
		gap: 6px;
		flex-wrap: wrap;
	}
	/* 表情：圆形淡主题色底 */
	.reaction {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 2px;
		min-width: 26px;
		height: 26px;
		padding: 0 7px;
		box-sizing: border-box;
		border-radius: 13px;
		background: var(--theme-soft);
	}
	.reaction-emoji {
		font-size: 14px;
		line-height: 1;
	}
	.reaction-count {
		font-size: 11px;
		font-weight: 600;
		color: var(--theme-text);
	}

	/* 评价关联的行程卡片：与评论同宽，稍微缩进以示归属 */
	.eval-trip {
		margin: 10px 0 2px;
	}
	.eval-trip ::v-deep .card-swipe {
		padding: 0;
	}
</style>
