<template>
	<view class="ask-page" :style="themeStyle">
		<!-- 顶部装饰光晕 -->
		<view class="ambient ambient-a"></view>
		<view class="ambient ambient-b"></view>

		<!-- 自定义顶栏：左上角灰色线稿 logo -->
		<view class="topbar" :style="{ paddingTop: (safeTop + 10) + 'px' }">
			<view class="brand">
				<view class="menu-btn" @tap="openSidebar" title="会话">
					<i class="fas fa-bars"></i>
				</view>
				<view class="brand-logo-wrap">
					<image class="brand-logo" src="/static/ask-tietie-mascot.png" mode="aspectFit" />
				</view>
				<view class="brand-text">
					<text class="brand-name">问铁铁</text>
					<text class="brand-sub">{{ activeConvTitle || 'RailKale 出行助手' }}</text>
				</view>
			</view>
			<view class="top-actions">
				<view class="mini-btn" @tap="goBack" title="返回">
					<i class="fas fa-chevron-left"></i>
				</view>
				<view class="quota-pill" v-if="auth" @tap="openAccount">
					<text class="quota-k">今日</text>
					<text class="quota-v">¥{{ todaySpentShort }}</text>
				</view>
				<view class="login-pill" v-else @tap="login">登录</view>
				<view class="avatar" v-if="auth" @tap="openAccount">
					<text class="avatar-txt">{{ initial }}</text>
				</view>
			</view>
		</view>

		<!-- 对话 / 空状态 -->
		<scroll-view class="scroll" scroll-y :scroll-into-view="scrollInto" scroll-with-animation :show-scrollbar="false">
			<view class="scroll-inner">
				<!-- 空状态 -->
				<view class="empty" v-if="!messages.length">
					<view class="hero-title">
						<text>想去哪，</text>
						<text class="hero-accent">跟铁铁说一声</text>
					</view>
					<text class="hero-sub">查车次、比线路、看票价、算换乘，一句话帮你安排明白。</text>

					<view class="cap-row">
						<view class="cap"><i class="fas fa-train"></i><text>查车次</text></view>
						<view class="cap"><i class="fas fa-route"></i><text>线路候选</text></view>
						<view class="cap"><i class="fas fa-ticket"></i><text>席别票价</text></view>
					</view>

					<!-- 未登录引导 -->
					<view class="login-card" v-if="!auth" @tap="login">
						<view class="login-card-logo">
							<image src="/static/ask-tietie-mascot.png" mode="aspectFit" />
						</view>
						<view class="login-card-main">
							<text class="login-card-title">登录铁铁账号，开始问行程</text>
							<text class="login-card-sub">每日赠送 ¥0.10 免费额度</text>
						</view>
						<i class="fas fa-arrow-right login-card-arrow"></i>
					</view>

					<view class="suggest-head">
						<text class="suggest-title">试试这样问</text>
						<text class="suggest-more">点一下就能发</text>
					</view>
					<view class="suggest-list">
						<view class="suggest-item" v-for="(s, i) in prompts" :key="i" @tap="usePrompt(s.text)">
							<view class="suggest-icon"><i class="fas" :class="s.icon"></i></view>
							<text class="suggest-text">{{ s.text }}</text>
							<i class="fas fa-arrow-right suggest-arrow"></i>
						</view>
					</view>

				</view>

				<!-- 消息列表 -->
				<view class="chat-list" v-else>
					<block v-for="m in messages" :key="m.id">
						<!-- 用户 -->
						<view class="msg-row user" v-if="m.role === 'user'" :id="'msg-' + m.id">
							<view class="user-bubble">
								<text class="user-text">{{ m.text }}</text>
								<text class="msg-time">{{ m.time }}</text>
							</view>
						</view>

						<!-- Agent -->
						<view class="msg-row assistant" v-else :id="'msg-' + m.id">
							<view class="mini-logo-wrap">
								<image class="mini-logo" src="/static/ask-tietie-mascot.png" mode="aspectFit" />
							</view>
							<view class="agent-content">
								<view class="agent-head">
									<text class="agent-name">问铁铁</text>
									<text class="agent-time">{{ m.time }}</text>
								</view>

								<!-- 深度思考：流式时显示进行中，结束后可展开 -->
								<view class="think-block" v-if="m.thinking || m.reasoning">
									<view class="think-toggle" @tap="toggleReasoning(m)">
										<view class="think-left">
											<i class="fas fa-wand-magic-sparkles think-icon"></i>
											<text class="think-label">{{ m.thinking ? '正在思考中' : ('已深度思考，用时 ' + (m.thinkingSeconds || 1) + ' 秒') }}</text>
										</view>
										<i class="fas think-chev" :class="m.showReasoning ? 'fa-chevron-up' : 'fa-chevron-down'"></i>
									</view>
									<scroll-view class="think-body" scroll-y v-if="m.showReasoning">
										<text class="think-text">{{ m.reasoning || '…' }}</text>
									</scroll-view>
								</view>

								<!-- 正在调用工具 -->
								<view class="tool-live" v-if="m.streaming && m.currentToolLabel">
									<view class="tool-live-dot"></view>
									<text>正在查询{{ m.currentToolLabel }}…</text>
								</view>

								<view class="steps" v-if="m.steps && m.steps.length">
									<block v-for="(st, si) in m.steps" :key="si">
										<view class="step-chip"><i class="fas fa-check"></i><text>{{ st }}</text></view>
										<i class="fas fa-chevron-right step-chev" v-if="si < m.steps.length - 1"></i>
									</block>
								</view>

								<view class="agent-text" v-if="m.text"><text>{{ m.text }}</text><text class="stream-caret" v-if="m.streaming">▍</text></view>

								<view class="plan-list" v-if="m.plans && m.plans.length">
									<view class="plan-card" v-for="(p, pi) in m.plans" :key="p.id || pi" :class="{ best: pi === 0 }">
										<view class="best-ribbon" v-if="pi === 0">首选推荐</view>
										<view class="plan-head">
											<view class="train-wrap">
												<text class="train-no">{{ p.trainNo }}</text>
												<text class="train-tag" v-if="p.tags && p.tags.length">{{ p.tags[0] }}</text>
											</view>
											<view class="price-wrap" v-if="p.price">
												<text class="price-symbol">¥</text>
												<text class="price-num">{{ p.price }}</text>
												<text class="price-suffix">起</text>
											</view>
										</view>

										<view class="plan-times">
											<view class="time-col">
												<text class="time-big">{{ p.departTime }}</text>
												<text class="station-name">{{ p.from }}</text>
											</view>
											<view class="journey">
												<text class="duration">{{ p.durationText || p.duration }}</text>
												<view class="journey-line">
													<view class="journey-dot"></view>
													<view class="journey-line-core"></view>
													<view class="journey-dot"></view>
												</view>
												<text class="journey-label">{{ planMeta(p) }}</text>
											</view>
											<view class="time-col right">
												<text class="time-big">{{ p.arriveTime }}</text>
												<text class="station-name">{{ p.to }}</text>
											</view>
										</view>

										<view class="plan-foot">
											<text class="seat-label">{{ seatLabel(p) }}</text>
											<view class="plan-btns">
												<view class="ghost-btn" @tap.stop="openTimetable(p)"><i class="fas fa-clock"></i><text>时刻表</text></view>
												<view class="route-btn" @tap.stop="openRoute(p)"><text>查看线路</text><i class="fas fa-arrow-right"></i></view>
											</view>
										</view>
									</view>
								</view>

								<view class="action-row" v-if="m.actions && m.actions.length && !(m.plans && m.plans.length)">
									<view class="action-chip" v-for="(a, ai) in m.actions" :key="ai" @tap="runAction(a)" v-if="a.type === 'openRoute'">
										<i class="fas fa-route"></i><text>查看线路</text><i class="fas fa-chevron-right"></i>
									</view>
								</view>

								<!-- 回答结束：工具调用统计 -->
								<view class="tool-summary" v-if="!m.streaming && m.toolCount">
									<i class="fas fa-check"></i>
									<text>已调用 {{ m.toolCount }} 个工具</text>
								</view>
							</view>
						</view>
					</block>
					<view id="chat-end"></view>
				</view>
			</view>
		</scroll-view>

		<!-- 底部输入区 -->
		<view class="composer-zone">
			<scroll-view class="quick-scroll" scroll-x v-if="messages.length && !sending" :show-scrollbar="false">
				<view class="quick-row">
					<view class="quick-chip" v-for="q in quickReplies" :key="q" @tap="usePrompt(q)">{{ q }}</view>
				</view>
			</scroll-view>
			<view class="composer">
				<textarea
					class="composer-input"
					v-model="input"
					auto-height
					:maxlength="800"
					placeholder="告诉铁铁你想去哪…"
					placeholder-class="composer-ph"
					confirm-type="send"
					@confirm="send"
				/>
				<view class="send-btn" :class="{ on: canSend, busy: sending }" @tap="send">
					<i class="fas" :class="sending ? 'fa-spinner fa-spin' : 'fa-arrow-right'"></i>
				</view>
			</view>
			<text class="ai-note">问铁铁可能会出错，请以车站实际信息为准</text>
		</view>

		<!-- 会话侧栏（类似 DeepSeek 的会话列表） -->
		<view class="side-mask" v-if="sidebarOpen" @tap="sidebarOpen = false">
			<view class="side" @tap.stop :style="{ paddingTop: (safeTop + 12) + 'px' }">
				<view class="side-head">
					<view class="side-brand">
						<image class="side-logo" src="/static/ask-tietie-mascot.png" mode="aspectFit" />
						<text class="side-brand-name">问铁铁</text>
					</view>
					<view class="side-close" @tap="sidebarOpen = false"><i class="fas fa-xmark"></i></view>
				</view>

				<view class="side-new-btn" @tap="newChat">
					<view class="side-new-icon"><i class="fas fa-plus"></i></view>
					<text>开启新对话</text>
				</view>

				<view class="side-search">
					<i class="fas fa-search"></i>
					<input class="side-search-input" v-model="convSearch" placeholder="搜索会话" placeholder-class="side-search-ph" />
					<text class="side-search-clear" v-if="convSearch" @tap="convSearch = ''">✕</text>
				</view>

				<scroll-view class="side-scroll" scroll-y :show-scrollbar="false">
					<view class="side-list" v-if="convGroups.length">
						<view class="conv-group" v-for="g in convGroups" :key="g.label">
							<text class="conv-group-title">{{ g.label }}</text>
							<view
								class="conv-item"
								v-for="c in g.items"
								:key="c.id"
								:class="{ active: c.id === activeConvId }"
								@tap="openConversation(c)"
							>
								<view class="conv-title-wrap">
									<input
										v-if="renamingId === c.id"
										class="conv-rename-input"
										v-model="renameText"
										:focus="true"
										maxlength="40"
										@confirm="finishRename(c)"
										@blur="finishRename(c)"
										@tap.stop
									/>
									<text v-else class="conv-title">{{ c.title }}</text>
								</view>
								<view class="conv-more" v-if="renamingId !== c.id" @tap.stop="openConvAction(c)">
									<text>⋯</text>
								</view>
							</view>
						</view>
					</view>
					<view class="side-empty" v-else>
						<i class="fas fa-comment-dots"></i>
						<text class="side-empty-title">{{ convSearch ? '没有匹配的会话' : '还没有会话' }}</text>
						<text class="side-empty-sub">{{ convSearch ? '换个关键词试试' : '开启一段新的行程规划吧' }}</text>
					</view>
				</scroll-view>

				<view class="side-account" @tap="openSidebarAccount">
					<view class="avatar side-avatar" v-if="auth"><text class="avatar-txt">{{ initial }}</text></view>
					<view class="avatar side-avatar side-avatar-guest" v-else><i class="fas fa-user"></i></view>
					<view class="side-account-main">
						<text class="side-account-name">{{ auth ? userName : '登录铁铁账号' }}</text>
						<text class="side-account-sub">{{ auth ? ('今日 ¥' + todaySpentShort + ' · 余额 ¥' + balanceYuan) : '登录后保存额度与账号信息' }}</text>
					</view>
					<i class="fas fa-chevron-right side-account-arrow"></i>
				</view>
				<text class="side-note">会话仅保存在本机</text>
			</view>
		</view>

		<!-- 会话操作：重命名 / 删除 -->
		<view class="conv-action-mask" v-if="showConvAction" @tap="closeConvAction">
			<view class="conv-action-sheet" @tap.stop>
				<view class="conv-action-title">{{ convActionTitle }}</view>
				<block v-if="convActionMode === 'menu'">
					<view class="conv-action-btn" @tap="beginRenameAction"><i class="fas fa-pen"></i><text>重命名</text></view>
					<view class="conv-action-btn danger" @tap="convActionMode = 'confirm'"><i class="fas fa-trash-can"></i><text>删除会话</text></view>
					<view class="conv-action-cancel-full" @tap="closeConvAction">取消</view>
				</block>
				<block v-else>
					<text class="conv-action-confirm">删除后不可恢复，确定删除这个会话吗？</text>
					<view class="conv-action-row">
						<view class="conv-action-cancel" @tap="closeConvAction">取消</view>
						<view class="conv-action-danger" @tap="confirmDeleteAction">删除</view>
					</view>
				</block>
			</view>
		</view>

		<!-- 账户 / 额度面板 -->
		<view class="sheet-mask" v-if="showAccount" @tap="showAccount = false">
			<view class="sheet" @tap.stop>
				<view class="sheet-handle"></view>
				<view class="sheet-head">
					<text class="sheet-title">铁铁账号</text>
					<view class="sheet-close" @tap="showAccount = false"><i class="fas fa-xmark"></i></view>
				</view>
				<view class="person">
					<view class="avatar big"><text class="avatar-txt">{{ initial }}</text></view>
					<view class="person-main">
						<text class="person-name">{{ userName }}</text>
						<text class="person-id">ID {{ userId || '—' }}</text>
					</view>
					<text class="person-status" v-if="quota && quota.status === 'active'">正常</text>
				</view>
				<view class="balance-box">
					<view class="balance-top">
						<view>
							<text class="balance-label">账户余额</text>
							<text class="balance-num">¥{{ balanceYuan }}</text>
						</view>
						<view class="balance-free">
							<text class="free-k">每日免费额度</text>
							<text class="free-v">¥{{ limitYuan }}</text>
						</view>
					</view>
					<view class="quota-line">
						<text class="quota-line-label">今日已用 ¥{{ todaySpentDetail }}</text>
						<text class="quota-line-label">{{ quotaPct }}%</text>
					</view>
					<view class="quota-bar"><view class="quota-fill" :style="{ width: quotaPct + '%' }"></view></view>
				</view>
				<view class="sheet-actions">
					<view class="sheet-btn" @tap="openCenter"><i class="fas fa-user"></i><text>账号中心</text><i class="fas fa-chevron-right"></i></view>
					<view class="sheet-btn" @tap="refreshQuota"><i class="fas" :class="refreshing ? 'fa-spinner fa-spin' : 'fa-rotate'"></i><text>刷新额度</text><i class="fas fa-chevron-right"></i></view>
					<view class="sheet-btn danger" @tap="logout"><i class="fas fa-arrow-right"></i><text>退出登录</text></view>
				</view>
				<text class="sheet-note">额度和余额由 tietie.laide.net.cn 提供</text>
			</view>
		</view>
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { askTietieStream } from '@/service/api.js'
	import { loadAuth, startAuth, getAccessToken, refreshProfileAndQuota, logoutAuth, TIETIE_ACCOUNT_URL } from '@/common/tietie-oauth.js'
	import { openExternalUrl } from '@/common/raillog-oauth.js'
	import { markAskTietieUsed } from '@/common/app-icon.js'

	function pad(n) { return String(n).padStart(2, '0') }
	function timeNow() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()) }
	function durationText(dur) {
		const s = String(dur || '')
		const m = /^(\d{1,2}):(\d{2})$/.exec(s)
		if (!m) return s
		const h = Number(m[1]), mi = Number(m[2])
		return (h ? h + '时' : '') + (mi ? mi + '分' : '')
	}
	function safeId(prefix) { return prefix + '_' + Date.now() + '_' + Math.floor(Math.random() * 10000) }
	function blankState() { return { from: '', to: '', date: '', timePreference: '', preference: [], via: [] } }
	function makeConvTitle(text) {
		const t = String(text || '').replace(/\s+/g, ' ').trim()
		return t ? (t.length > 26 ? t.slice(0, 26) + '…' : t) : '新对话'
	}

	const CONV_KEY = 'tietie_conversations_v1'
	const ACTIVE_CONV_KEY = 'tietie_active_conv_v1'

	// 工具名 → 用户可读的「正在查询…」文案
	const TOOL_LABELS = {
		station_resolve: '站点信息',
		train_search: '车次',
		train_timetable: '时刻表',
		train_status: '正晚点',
		route_candidates: '线路方案',
		route_multi: '多站线路',
		ticket_price: '票价',
		station_info: '车站信息'
	}

	export default pageAsComponent({
		data() {
			return {
				safeTop: 0,
				auth: null,
				messages: [],
				input: '',
				sending: false,
				scrollInto: '',
				showAccount: false,
				refreshing: false,
				agentState: { from: '', to: '', date: '', timePreference: '', preference: [], via: [] },
				prompts: [
					{ icon: 'fa-clock', text: '明天北京南到上海虹桥，上午出发，少换乘' },
					{ icon: 'fa-route', text: '广州南到武汉，下午到就行' },
					{ icon: 'fa-ticket', text: 'G1 二等座多少钱？' }
				],
				quickReplies: ['换成下午出发', '只看直达', '看票价'],
				// 会话管理
				conversations: [],
				activeConvId: '',
				sidebarOpen: false,
				convSearch: '',
				showConvAction: false,
				convActionId: '',
				convActionTitle: '',
				convActionMode: 'menu',
				renamingId: '',
				renameText: ''
			}
		},
		computed: {
			isLoggedIn() { return !!(this.auth && this.auth.accessToken) },
			userName() { return (this.auth && this.auth.user && (this.auth.user.name || this.auth.user.username)) || '铁铁用户' },
			userId() { return (this.auth && this.auth.user && this.auth.user.sub) || '' },
			initial() { return String(this.userName || '铁').slice(0, 1).toUpperCase() },
			quota() { return (this.auth && this.auth.quota) || null },
			balanceYuan() {
				const q = this.quota
				return q && q.balanceYuan !== undefined ? Number(q.balanceYuan).toFixed(2) : this.microYuan(q && q.balanceMicro)
			},
			limitYuan() {
				const q = this.quota
				return q && q.dailyLimitYuan !== undefined ? Number(q.dailyLimitYuan).toFixed(2) : this.microYuan(q && q.dailyLimitMicro)
			},
			todaySpentDetail() {
				const q = this.quota
				return q && q.todaySpentYuan !== undefined ? Number(q.todaySpentYuan).toFixed(3) : this.microYuan(q && q.todaySpentMicro)
			},
			todaySpentShort() {
				const q = this.quota
				const v = q && q.todaySpentYuan !== undefined ? Number(q.todaySpentYuan) : Number(q && q.todaySpentMicro || 0) / 1e6
				return v.toFixed(2)
			},
			quotaPct() {
				const q = this.quota
				if (!q) return 0
				const spent = q.todaySpentYuan !== undefined ? Number(q.todaySpentYuan) * 1e6 : Number(q.todaySpentMicro || 0)
				const limit = q.dailyLimitYuan !== undefined ? Number(q.dailyLimitYuan) * 1e6 : Number(q.dailyLimitMicro || 0)
				if (!limit) return 0
				return Math.max(0, Math.min(100, Math.round(spent / limit * 100)))
			},
			canSend() { return !!String(this.input || '').trim() && !this.sending },
			activeConvTitle() {
				const c = this.conversations.find(x => x.id === this.activeConvId)
				return c ? c.title : ''
			},
			convGroups() {
				const q = String(this.convSearch || '').trim().toLowerCase()
				const list = this.conversations
					.filter(c => {
						if (!q) return true
						if (String(c.title || '').toLowerCase().includes(q)) return true
						return (c.messages || []).some(m => String(m.text || '').toLowerCase().includes(q))
					})
					.slice()
					.sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))
				const now = new Date(); now.setHours(0, 0, 0, 0)
				const t0 = now.getTime(); const DAY = 86400000
				const buckets = { '今天': [], '昨天': [], '7 天内': [], '更早': [] }
				list.forEach(c => {
					const ts = c.updatedAt || c.createdAt || 0
					let key = '更早'
					if (ts >= t0) key = '今天'
					else if (ts >= t0 - DAY) key = '昨天'
					else if (ts >= t0 - 6 * DAY) key = '7 天内'
					buckets[key].push(c)
				})
				return Object.keys(buckets).filter(k => buckets[k].length).map(k => ({ label: k, items: buckets[k] }))
			}
		},
		mounted() {
			try { this.safeTop = (uni.getSystemInfoSync().statusBarHeight || 0) } catch (e) {}
			this._onAuth = () => { this.syncAuth() }
			uni.$on('tietie-auth-changed', this._onAuth)
			// App 从后台切回来：重新读本地登录态并刷新额度；不能把瞬时失败当成退出登录
			this._onAppShow = () => { this.syncAuth() }
			uni.$on('app-show', this._onAppShow)
		},
		onUnload() {
			try { uni.$off('tietie-auth-changed', this._onAuth) } catch (e) {}
			try { uni.$off('app-show', this._onAppShow) } catch (e) {}
		},
		onLoad() {
			this.loadConversations()
			this.auth = loadAuth()
			this.syncAuth()
		},
		methods: {
			microYuan(v) { return (Number(v || 0) / 1e6).toFixed(2) },
			async syncAuth() {
				this.auth = loadAuth()
				if (!this.auth) return
				try {
					const t = await getAccessToken()
					// 刷新 token 失败（断网/切屏恢复/服务端瞬时异常）不能直接清空登录态；
					// 只有本地 auth 真的被清掉（明确 401/退出登录）才显示未登录。
					if (!t) { this.auth = loadAuth(); return }
					const a = await refreshProfileAndQuota()
					this.auth = a || loadAuth()
				} catch (e) {
					this.auth = loadAuth()
				}
			},
			async login() {
				this.refreshing = true
				try {
					const r = await startAuth()
					if (r && r.ok === false) uni.showToast({ title: r.msg || '无法打开授权页', icon: 'none' })
				} catch (e) {
					uni.showToast({ title: '无法打开授权页', icon: 'none' })
				} finally { this.refreshing = false }
			},
			goBack() {
				const pages = getCurrentPages()
				if (pages && pages.length > 1) uni.navigateBack({ delta: 1 })
				else uni.switchTab({ url: '/pages/home/home' })
			},
			// ===== 会话管理 =====
			loadConversations() {
				let raw = ''
				try { raw = uni.getStorageSync(CONV_KEY) || '' } catch (e) {}
				let list = raw
				if (typeof raw === 'string' && raw) { try { list = JSON.parse(raw) } catch (e) { list = [] } }
				if (!Array.isArray(list)) list = []
				this.conversations = list.filter(c => c && c.id && Array.isArray(c.messages)).map(c => ({
					id: c.id,
					title: c.title || '新对话',
					createdAt: c.createdAt || Date.now(),
					updatedAt: c.updatedAt || c.createdAt || Date.now(),
					messages: c.messages,
					state: Object.assign(blankState(), c.state || {})
				}))
				let active = ''
				try { active = uni.getStorageSync(ACTIVE_CONV_KEY) || '' } catch (e) {}
				const conv = this.conversations.find(c => c.id === active)
				if (conv) {
					this.activeConvId = conv.id
					this.messages = conv.messages
					this.agentState = conv.state
					this.$nextTick(() => this.scrollBottom())
				} else {
					this.activeConvId = ''
					this.messages = []
					this.agentState = blankState()
				}
			},
			saveConversations() {
				try {
					uni.setStorageSync(CONV_KEY, JSON.stringify(this.conversations))
					if (this.activeConvId) uni.setStorageSync(ACTIVE_CONV_KEY, this.activeConvId)
					else uni.removeStorageSync(ACTIVE_CONV_KEY)
				} catch (e) {}
			},
			ensureConversation(text) {
				let conv = this.conversations.find(c => c.id === this.activeConvId)
				if (!conv) {
					conv = { id: safeId('conv'), title: makeConvTitle(text), createdAt: Date.now(), updatedAt: Date.now(), messages: [], state: blankState() }
					this.conversations.unshift(conv)
					this.activeConvId = conv.id
					this.messages = conv.messages
					this.agentState = conv.state
				}
				if (!conv.title || conv.title === '新对话') conv.title = makeConvTitle(text)
				return conv
			},
			openSidebar() { this.sidebarOpen = true; this.convSearch = '' },
			newChat() {
				if (this.sending) { uni.showToast({ title: '铁铁正在回复，请稍候', icon: 'none' }); return }
				this.sidebarOpen = false
				this.activeConvId = ''
				this.messages = []
				this.agentState = blankState()
				this.input = ''
				this.convSearch = ''
				this.scrollInto = ''
				try { uni.removeStorageSync(ACTIVE_CONV_KEY) } catch (e) {}
			},
			openConversation(c) {
				if (!c) return
				if (this.sending) { uni.showToast({ title: '铁铁正在回复，请稍候', icon: 'none' }); return }
				this.activeConvId = c.id
				this.messages = c.messages
				this.agentState = Object.assign(blankState(), c.state || {})
				this.sidebarOpen = false
				this.convSearch = ''
				this.scrollInto = ''
				try { uni.setStorageSync(ACTIVE_CONV_KEY, c.id) } catch (e) {}
				this.$nextTick(() => this.scrollBottom())
			},
			openConvAction(c) {
				if (!c) return
				this.convActionId = c.id
				this.convActionTitle = c.title || '新对话'
				this.convActionMode = 'menu'
				this.showConvAction = true
			},
			closeConvAction() { this.showConvAction = false; this.convActionMode = 'menu' },
			beginRenameAction() {
				const c = this.conversations.find(x => x.id === this.convActionId)
				if (!c) { this.closeConvAction(); return }
				this.showConvAction = false
				this.renamingId = c.id
				this.renameText = c.title
			},
			finishRename(c) {
				if (!c || this.renamingId !== c.id) return
				const t = String(this.renameText || '').trim()
				if (t) c.title = t.slice(0, 40)
				this.renamingId = ''
				this.renameText = ''
				this.saveConversations()
			},
			confirmDeleteAction() {
				this.deleteConversation(this.convActionId)
				this.showConvAction = false
				this.convActionMode = 'menu'
			},
			deleteConversation(id) {
				const i = this.conversations.findIndex(c => c.id === id)
				if (i < 0) return
				this.conversations.splice(i, 1)
				if (this.activeConvId === id) {
					this.activeConvId = ''
					this.messages = []
					this.agentState = blankState()
					this.scrollInto = ''
				}
				this.saveConversations()
				uni.showToast({ title: '会话已删除', icon: 'none' })
			},
			openSidebarAccount() {
				this.sidebarOpen = false
				if (!this.auth) { this.login(); return }
				this.showAccount = true
			},
			usePrompt(text) {
				if (this.sending) return
				this.input = text
				this.$nextTick(() => this.send())
			},
			toolLabel(name) { return TOOL_LABELS[name] || name || '信息' },
			toggleReasoning(m) {
				if (!m) return
				this.$set(m, 'showReasoning', !m.showReasoning)
			},
			scrollBottomSoon() {
				if (this._scrollTimer) return
				this._scrollTimer = setTimeout(() => {
					this._scrollTimer = null
					this.scrollBottom()
				}, 80)
			},
			onStreamEvent(m, ev) {
				if (!m || !ev || !ev.type) return
				if (ev.type === 'reasoning') {
					const c = String(ev.content || '')
					if (c) {
						const cur = String(m.reasoning || '')
						if (cur.length < 20000) m.reasoning = (cur + c).slice(0, 20000)
					}
					this.scrollBottomSoon()
					return
				}
				if (ev.type === 'tool') {
					m.tools = m.tools || []
					m.tools.push(ev.name || '')
					m.toolCount = (m.toolCount || 0) + 1
					m.currentToolLabel = this.toolLabel(ev.name)
					this.scrollBottomSoon()
					return
				}
				if (ev.type === 'delta') {
					const c = String(ev.content || '')
					if (c) {
						if (!m.thinkingSeconds) m.thinkingSeconds = Math.max(1, Math.round((Date.now() - (m.startedAt || Date.now())) / 1000))
						m.currentToolLabel = ''
						m.text = (m.text || '') + c
						this.scrollBottomSoon()
					}
				}
			},
			applyAskError(m, res) {
				const code = res.code || ''
				let text = res.message || '网络异常'
				if (code === 'TIETIE_AUTH_REQUIRED') {
					// 先尝试刷新；若只是瞬时失败，保留登录态，用户可直接重试
					this.auth = loadAuth()
					this.syncAuth()
					text = '登录状态校验失败，请重试；仍不行再重新登录铁铁账号。'
				} else if (code === 'AI_QUOTA_EXCEEDED') {
					text = res.message || '今日免费额度已用完，充值后可继续使用'
				} else if (code === 'AI_UNAVAILABLE' || !code) {
					text = '网络异常'
				}
				if (m) {
					m.streaming = false
					m.thinking = false
					m.currentToolLabel = ''
					m.text = (m.text ? m.text + '\n\n' : '') + text
					if (!m.thinkingSeconds) m.thinkingSeconds = Math.max(1, Math.round((Date.now() - (m.startedAt || Date.now())) / 1000))
				}
			},
			async send() {
				const text = String(this.input || '').trim()
				if (!text || this.sending) return
				if (!this.auth) this.auth = loadAuth()
				if (!this.auth) {
					uni.showToast({ title: '请先登录铁铁账号', icon: 'none' })
					this.login()
					return
				}
				this.input = ''
				const conv = this.ensureConversation(text)
				conv.updatedAt = Date.now()
				this.messages.push({ id: safeId('u'), role: 'user', text, time: timeNow() })
				const now = Date.now()
				const assistant = {
					id: safeId('a'), role: 'assistant', text: '', time: timeNow(),
					streaming: true, thinking: true, reasoning: '', thinkingSeconds: 0, showReasoning: false,
					tools: [], toolCount: 0, currentToolLabel: '', startedAt: now
				}
				this.messages.push(assistant)
				this.saveConversations()
				this.sending = true
				this.scrollBottom()
				try {
					const token = await getAccessToken()
					if (!token) {
						this.auth = null
						this.applyAskError(assistant, { code: 'TIETIE_AUTH_REQUIRED', message: '请先登录问铁铁' })
						conv.updatedAt = Date.now()
						this.saveConversations()
						return
					}
					const history = this.messages
						.filter(m => (m.role === 'user' || m.role === 'assistant') && String(m.text || '').trim())
						.slice(-10)
						.map(m => ({ role: m.role, content: m.text }))
					const res = await askTietieStream(history, this.agentState, token, (ev) => this.onStreamEvent(assistant, ev))
					if (!res || res.ok === false) {
						this.applyAskError(assistant, res || {})
						conv.updatedAt = Date.now()
						this.saveConversations()
						return
					}
					this.agentState = res.state || this.agentState
					conv.state = this.agentState
					this.mergeQuota(res.quota)
					// 首次成功使用问铁铁 → 解锁铁铁图标（仅 Android App 生效）
					if (markAskTietieUsed()) {
						uni.showToast({ title: '已解锁铁铁图标', icon: 'none' })
					}
					const plans = (res.plans || []).slice(0, 3).map((p, i) => this.preparePlan(p, i))
					assistant.text = res.reply || assistant.text || (plans.length ? '帮你找到了这几个方案：' : '暂时没查到合适的方案，换个条件试试。')
					assistant.plans = plans
					assistant.actions = res.actions || []
					assistant.streaming = false
					assistant.thinking = false
					assistant.currentToolLabel = ''
					if (!assistant.thinkingSeconds) assistant.thinkingSeconds = Math.max(1, Math.round((Date.now() - (assistant.startedAt || now)) / 1000))
					conv.updatedAt = Date.now()
					this.saveConversations()
				} catch (e) {
					this.applyAskError(assistant, { code: 'AI_UNAVAILABLE' })
					conv.updatedAt = Date.now()
					this.saveConversations()
				} finally {
					if (this._scrollTimer) { clearTimeout(this._scrollTimer); this._scrollTimer = null }
					this.sending = false
					this.scrollBottom()
				}
			},
			mergeQuota(q) {
				if (!q || !this.auth) return
				const old = this.auth.quota || {}
				const next = Object.assign({}, old)
				if (q.balanceYuan !== undefined) { next.balanceYuan = q.balanceYuan; next.balanceMicro = Math.round(Number(q.balanceYuan) * 1e6) }
				if (q.todaySpentYuan !== undefined) { next.todaySpentYuan = q.todaySpentYuan; next.todaySpentMicro = Math.round(Number(q.todaySpentYuan) * 1e6) }
				if (q.dailyLimitYuan !== undefined) { next.dailyLimitYuan = q.dailyLimitYuan; next.dailyLimitMicro = Math.round(Number(q.dailyLimitYuan) * 1e6) }
				this.auth = Object.assign({}, this.auth, { quota: next })
				try { uni.setStorageSync('tietie_auth_v1', this.auth) } catch (e) {}
			},
			preparePlan(p, i) {
				const out = Object.assign({}, p)
				out.durationText = durationText(out.duration)
				return out
			},
			planMeta(p) {
				const tr = Number(p.transferCount || 0)
				const direct = tr <= 0 ? '直达' : tr + ' 次换乘'
				const st = p.stationCount ? ' · ' + p.stationCount + ' 站' : ''
				return direct + st
			},
			seatLabel(p) {
				if (p.seatLabel) return p.seatLabel
				if (p.price) return '二等座 ¥' + p.price + ' 起'
				return '票价以查询结果为准'
			},
			openRoute(p) {
				const f = p.from || (p.fromStation) || ''
				const t = p.to || (p.toStation) || ''
				uni.navigateTo({ url: '/pages/route-planner/route-planner?from=' + encodeURIComponent(f) + '&to=' + encodeURIComponent(t) })
			},
			openTimetable(p) {
				uni.navigateTo({ url: '/pages/timetable/timetable?train=' + encodeURIComponent(p.trainNo || '') + '&date=' + encodeURIComponent(p.date || '') })
			},
			runAction(a) {
				if (!a) return
				if (a.type === 'openRoute') {
					const pl = a.payload || {}
					uni.navigateTo({ url: '/pages/route-planner/route-planner?from=' + encodeURIComponent(pl.from || '') + '&to=' + encodeURIComponent(pl.to || '') })
				}
			},
			scrollBottom() {
				this.scrollInto = ''
				this.$nextTick(() => { this.scrollInto = 'chat-end' })
			},
			openAccount() {
				if (!this.auth) { this.login(); return }
				this.showAccount = true
			},
			async refreshQuota() {
				if (this.refreshing) return
				this.refreshing = true
				try {
					const a = await refreshProfileAndQuota()
					if (a) { this.auth = a; uni.showToast({ title: '额度已刷新', icon: 'none' }) }
					else { this.auth = null; uni.showToast({ title: '登录已过期', icon: 'none' }) }
				} finally { this.refreshing = false }
			},
			openCenter() {
				try { openExternalUrl(TIETIE_ACCOUNT_URL) } catch (e) { uni.showToast({ title: '无法打开账号中心', icon: 'none' }) }
			},
			async logout() {
				await logoutAuth()
				this.auth = null
				this.showAccount = false
				this.sidebarOpen = false
				this.activeConvId = ''
				this.messages = []
				this.agentState = blankState()
				this.saveConversations()
				uni.showToast({ title: '已退出登录', icon: 'none' })
			},

		}
	})
</script>

<style lang="scss">
	.ask-page {
		position: relative;
		height: 100vh;
		display: flex;
		flex-direction: column;
		overflow: hidden;
		background: var(--bg);
	}
	.ambient { position: absolute; pointer-events: none; border-radius: 50%; z-index: 0; }
	.ambient-a { top: -110px; right: -80px; width: 330px; height: 330px; background: var(--theme-soft); opacity: .70; filter: blur(18px); }
	.ambient-b { top: 310px; left: -130px; width: 260px; height: 260px; background: var(--theme-softer); opacity: .85; filter: blur(26px); }

	/* ===== 顶栏 ===== */
	.topbar { position: relative; z-index: 3; display: flex; align-items: center; justify-content: space-between; padding-left: 16px; padding-right: 16px; padding-bottom: 8px; flex-shrink: 0; }
	.brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
	.brand-logo-wrap { width: 46px; height: 46px; border-radius: 15px; background: rgba(255,255,255,.78); border: 1px solid rgba(255,255,255,.95); box-shadow: 0 5px 16px rgba(35, 56, 92, .08); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
	.brand-logo { width: 39px; height: 39px; opacity: .92; }
	.brand-text { display: flex; flex-direction: column; min-width: 0; }
	.brand-name { font-size: 21px; font-weight: 800; color: var(--label); letter-spacing: .4px; line-height: 1.2; }
	.brand-sub { font-size: 10px; color: var(--secondary); letter-spacing: 1.1px; margin-top: 3px; transform: scale(.96); transform-origin: left center; }

	.top-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
	.mini-btn { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,.62); border: 1px solid rgba(255,255,255,.9); color: var(--secondary); font-size: 12px; }
	.quota-pill { display: flex; align-items: baseline; gap: 4px; height: 32px; padding: 0 10px; border-radius: 999px; background: rgba(255,255,255,.72); border: 1px solid rgba(255,255,255,.95); box-shadow: 0 2px 8px rgba(30,50,90,.04); }
	.quota-k { font-size: 10px; color: var(--secondary); }
	.quota-v { font-size: 12px; font-weight: 700; color: var(--label); font-variant-numeric: tabular-nums; }
	.login-pill { height: 32px; line-height: 32px; padding: 0 14px; border-radius: 999px; background: var(--theme); color: #fff; font-size: 13px; font-weight: 600; box-shadow: 0 4px 12px rgba(40,80,160,.2); }
	.avatar { width: 32px; height: 32px; border-radius: 50%; background: linear-gradient(145deg, var(--theme), var(--theme-strong)); display: flex; align-items: center; justify-content: center; color: #fff; font-size: 13px; font-weight: 700; box-shadow: 0 3px 10px rgba(40,80,160,.22); border: 2px solid rgba(255,255,255,.9); }
	.avatar.big { width: 46px; height: 46px; font-size: 18px; }

	/* ===== 滚动区 ===== */
	.scroll { position: relative; z-index: 1; flex: 1; min-height: 0; }
	.scroll-inner { max-width: 560px; margin: 0 auto; padding: 0 16px 10px; box-sizing: border-box; }

	/* ===== 空状态 ===== */
	.empty { padding-top: 22px; }
	.hero-title { margin-top: 15px; font-size: 31px; line-height: 1.3; font-weight: 800; letter-spacing: -1px; color: var(--label); }
	.hero-accent { color: var(--theme-text); }
	.hero-sub { display: block; margin-top: 9px; font-size: 13.5px; line-height: 1.65; color: var(--secondary); }
	.cap-row { display: flex; gap: 7px; margin-top: 14px; }
	.cap { display: flex; align-items: center; gap: 5px; padding: 6px 9px; border-radius: 9px; background: rgba(255,255,255,.62); border: 1px solid rgba(255,255,255,.9); font-size: 11px; color: var(--label); }
	.cap i { font-size: 10px; color: var(--theme-text); }
	.login-card { display: flex; align-items: center; gap: 10px; margin-top: 16px; padding: 12px 13px; border-radius: 18px; background: linear-gradient(135deg, var(--theme) 0%, var(--theme-strong) 100%); box-shadow: 0 10px 24px rgba(38,80,160,.22); }
	.login-card-logo { width: 36px; height: 36px; border-radius: 12px; background: rgba(255,255,255,.92); display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
	.login-card-logo image { width: 30px; height: 30px; }
	.login-card-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
	.login-card-title { color: #fff; font-size: 13.5px; font-weight: 700; }
	.login-card-sub { color: rgba(255,255,255,.76); font-size: 11px; }
	.login-card-arrow { color: rgba(255,255,255,.9); font-size: 12px; }
	.suggest-head { display: flex; align-items: baseline; justify-content: space-between; margin-top: 20px; margin-bottom: 8px; }
	.suggest-title { font-size: 13px; font-weight: 700; color: var(--label); }
	.suggest-more { font-size: 10px; color: var(--secondary); }
	.suggest-list { display: flex; flex-direction: column; gap: 8px; }
	.suggest-item { display: flex; align-items: center; gap: 10px; padding: 12px 12px; border-radius: 16px; background: rgba(255,255,255,.82); border: 1px solid rgba(255,255,255,.95); box-shadow: 0 4px 14px rgba(26,44,80,.045); }
	.suggest-icon { width: 32px; height: 32px; border-radius: 11px; background: var(--theme-softer); color: var(--theme-text); display: flex; align-items: center; justify-content: center; font-size: 13px; flex-shrink: 0; }
	.suggest-text { flex: 1; font-size: 13.5px; line-height: 1.5; color: var(--label); }
	.suggest-arrow { font-size: 10px; color: var(--secondary); opacity: .65; }

	/* ===== 消息 ===== */
	.chat-list { padding-top: 10px; padding-bottom: 6px; }
	.msg-row { margin-top: 16px; }
	.msg-row.user { display: flex; justify-content: flex-end; }
	.user-bubble { max-width: 82%; padding: 10px 14px 8px; border-radius: 19px 19px 5px 19px; background: var(--theme); color: #fff; box-shadow: 0 8px 18px rgba(38,82,160,.18); display: flex; flex-direction: column; }
	.user-text { font-size: 14.5px; line-height: 1.55; }
	.msg-time { align-self: flex-end; margin-top: 3px; font-size: 9px; color: rgba(255,255,255,.62); }
	.msg-row.assistant { display: flex; align-items: flex-start; gap: 8px; }
	.mini-logo-wrap { width: 32px; height: 32px; border-radius: 12px; background: rgba(255,255,255,.85); border: 1px solid rgba(255,255,255,.98); display: flex; align-items: center; justify-content: center; flex-shrink: 0; box-shadow: 0 3px 10px rgba(30,50,80,.06); }
	.mini-logo { width: 27px; height: 27px; }
	.agent-content { flex: 1; min-width: 0; }
	.agent-head { display: flex; align-items: center; gap: 6px; margin-bottom: 5px; }
	.agent-name { font-size: 11px; font-weight: 700; color: var(--label); }
	.agent-time { font-size: 9.5px; color: var(--secondary); }
	.steps { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin-bottom: 7px; }
	.step-chip { display: inline-flex; align-items: center; gap: 4px; padding: 3px 7px; border-radius: 999px; background: rgba(255,255,255,.75); border: 1px solid rgba(255,255,255,.95); font-size: 9.5px; color: var(--secondary); }
	.step-chip i { font-size: 8px; color: #13a35c; }
	.step-chev { font-size: 7px; color: var(--secondary); opacity: .45; }
	.agent-text { display: inline-block; padding: 9px 12px; border-radius: 4px 16px 16px 16px; background: rgba(255,255,255,.88); border: 1px solid rgba(255,255,255,.98); box-shadow: 0 4px 14px rgba(25,45,80,.04); font-size: 14px; line-height: 1.6; color: var(--label); }
	.plan-list { margin-top: 9px; }
	.plan-card { position: relative; padding: 13px 13px 11px; margin-top: 9px; border-radius: 19px; background: var(--card); border: 1.5px solid rgba(60,60,67,.08); box-shadow: 0 7px 20px rgba(25,45,80,.055); overflow: hidden; }
	.plan-card.best { border-color: var(--theme-border); background: linear-gradient(155deg, #ffffff 35%, var(--theme-softer) 140%); }
	.best-ribbon { position: absolute; top: 0; right: 0; padding: 3px 9px 4px 11px; border-radius: 0 17px 0 12px; background: var(--theme); color: #fff; font-size: 9px; font-weight: 700; letter-spacing: .3px; }
	.plan-head { display: flex; align-items: center; justify-content: space-between; padding-right: 52px; }
	.plan-card:not(.best) .plan-head { padding-right: 0; }
	.train-wrap { display: flex; align-items: center; gap: 7px; }
	.train-no { font-size: 20px; font-weight: 800; letter-spacing: .4px; color: var(--label); font-variant-numeric: tabular-nums; }
	.train-tag { font-size: 9.5px; color: var(--theme-text); background: var(--theme-fill); padding: 2px 6px; border-radius: 5px; }
	.price-wrap { display: flex; align-items: baseline; color: var(--theme-text); }
	.price-symbol { font-size: 11px; font-weight: 700; }
	.price-num { font-size: 20px; font-weight: 800; line-height: 1; margin: 0 1px; font-variant-numeric: tabular-nums; }
	.price-suffix { font-size: 9px; color: var(--secondary); }
	.plan-times { display: flex; align-items: center; margin-top: 11px; }
	.time-col { width: 68px; display: flex; flex-direction: column; gap: 1px; }
	.time-col.right { align-items: flex-end; text-align: right; }
	.time-big { font-size: 23px; font-weight: 800; line-height: 1.15; color: var(--label); letter-spacing: -.5px; font-variant-numeric: tabular-nums; }
	.station-name { font-size: 10.5px; color: var(--secondary); }
	.journey { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; padding: 0 6px; }
	.duration { font-size: 10px; color: var(--secondary); }
	.journey-line { width: 100%; display: flex; align-items: center; margin: 4px 0 3px; }
	.journey-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--theme); flex-shrink: 0; }
	.journey-line-core { flex: 1; height: 1.5px; margin: 0 2px; background: linear-gradient(90deg, var(--theme), var(--theme-soft)); border-radius: 2px; }
	.journey-label { font-size: 9.5px; color: var(--secondary); }
	.plan-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 9px; border-top: 1px dashed var(--separator); }
	.seat-label { font-size: 10px; color: var(--secondary); flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.plan-btns { display: flex; align-items: center; gap: 5px; flex-shrink: 0; }
	.ghost-btn, .route-btn { display: flex; align-items: center; gap: 3px; height: 28px; padding: 0 8px; border-radius: 9px; font-size: 10.5px; font-weight: 600; }
	.ghost-btn { color: var(--secondary); background: var(--fill); }
	.ghost-btn i { font-size: 9px; }
	.route-btn { color: #fff; background: var(--theme); box-shadow: 0 3px 9px rgba(42,84,160,.18); }
	.route-btn i { font-size: 8px; }
	.action-row { margin-top: 8px; }
	.action-chip { display: inline-flex; align-items: center; gap: 5px; padding: 6px 10px; border-radius: 9px; background: var(--theme-fill); color: var(--theme-text); font-size: 11px; font-weight: 600; }

	/* 思考中 */
	.thinking-row { margin-top: 14px; }
	.thinking-card { display: inline-flex; align-items: center; gap: 8px; padding: 10px 13px; border-radius: 4px 16px 16px 16px; background: rgba(255,255,255,.88); border: 1px solid rgba(255,255,255,.98); }
	.thinking-dots { display: flex; gap: 3px; }
	.thinking-dots text { width: 5px; height: 5px; border-radius: 50%; background: var(--theme-text); opacity: .35; animation: tietieDot 1.1s infinite ease-in-out; }
	.thinking-dots text:nth-child(2) { animation-delay: .15s; }
	.thinking-dots text:nth-child(3) { animation-delay: .3s; }
	@keyframes tietieDot { 0%, 80%, 100% { opacity: .25; transform: translateY(0); } 40% { opacity: 1; transform: translateY(-2px); } }
	.thinking-text { font-size: 12px; color: var(--secondary); }

	/* ===== 底部输入 ===== */
	.composer-zone { position: relative; z-index: 4; flex-shrink: 0; padding: 5px 14px 8px; padding-bottom: calc(8px + env(safe-area-inset-bottom)); background: linear-gradient(180deg, rgba(247,249,253,0) 0%, var(--bg) 44%); max-width: 560px; width: 100%; margin: 0 auto; box-sizing: border-box; }
	.quick-scroll { white-space: nowrap; margin-bottom: 8px; }
	.quick-row { display: flex; gap: 6px; padding: 2px 1px; }
	.quick-chip { display: inline-flex; align-items: center; flex-shrink: 0; height: 30px; padding: 0 11px; border-radius: 999px; background: rgba(255,255,255,.78); border: 1px solid rgba(255,255,255,.95); box-shadow: 0 2px 8px rgba(20,40,80,.04); font-size: 11px; color: var(--label); }
	.composer { display: flex; align-items: flex-end; gap: 8px; padding: 6px 6px 6px 15px; border-radius: 23px; background: #fff; border: 1px solid rgba(60,60,67,.08); box-shadow: 0 8px 26px rgba(25,50,100,.1); }
	.composer-input { flex: 1; min-height: 24px; max-height: 90px; padding: 8px 0 7px; font-size: 15px; line-height: 1.5; color: var(--label); background: transparent; border: none; outline: none; resize: none; }
	.composer-ph { color: var(--secondary); opacity: .75; }
	.send-btn { width: 36px; height: 36px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--theme); color: #fff; flex-shrink: 0; opacity: .35; transition: opacity .15s; }
	.send-btn.on { opacity: 1; box-shadow: 0 4px 12px rgba(40,80,160,.26); }
	.send-btn.busy { opacity: .6; }
	.send-btn i { font-size: 13px; }
	.ai-note { display: block; text-align: center; margin-top: 6px; font-size: 9.5px; color: var(--secondary); opacity: .7; }

	/* ===== 账户面板 ===== */
	.sheet-mask { position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 100; background: rgba(15,25,45,.34); display: flex; align-items: flex-end; justify-content: center; }
	.sheet { width: 100%; max-width: 560px; background: var(--card); border-radius: 26px 26px 0 0; padding: 9px 18px calc(18px + env(safe-area-inset-bottom)); box-sizing: border-box; box-shadow: 0 -12px 40px rgba(10,20,40,.14); }
	.sheet-handle { width: 36px; height: 4px; border-radius: 4px; background: var(--separator); margin: 0 auto 11px; }
	.sheet-head { display: flex; align-items: center; justify-content: space-between; }
	.sheet-title { font-size: 16px; font-weight: 700; color: var(--label); }
	.sheet-close { width: 28px; height: 28px; border-radius: 50%; background: var(--fill); display: flex; align-items: center; justify-content: center; color: var(--secondary); font-size: 12px; }
	.person { display: flex; align-items: center; gap: 10px; margin-top: 12px; }
	.person-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.person-name { font-size: 15px; font-weight: 700; color: var(--label); }
	.person-id { font-size: 10px; color: var(--secondary); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
	.person-status { font-size: 10px; padding: 2px 8px; border-radius: 999px; color: #13a35c; background: rgba(19,163,92,.1); }
	.balance-box { margin-top: 13px; padding: 13px; border-radius: 17px; background: linear-gradient(145deg, var(--theme-softer), var(--theme-soft)); }
	.balance-top { display: flex; align-items: flex-end; justify-content: space-between; }
	.balance-label { display: block; font-size: 10px; color: var(--secondary); margin-bottom: 2px; }
	.balance-num { font-size: 27px; font-weight: 800; color: var(--label); letter-spacing: -.5px; }
	.balance-free { text-align: right; display: flex; flex-direction: column; gap: 2px; }
	.free-k { font-size: 9px; color: var(--secondary); }
	.free-v { font-size: 12px; font-weight: 700; color: var(--theme-text); }
	.quota-line { display: flex; justify-content: space-between; margin-top: 11px; }
	.quota-line-label { font-size: 10px; color: var(--secondary); }
	.quota-bar { height: 5px; border-radius: 5px; background: rgba(255,255,255,.72); margin-top: 5px; overflow: hidden; }
	.quota-fill { height: 100%; border-radius: 5px; background: var(--theme); }
	.sheet-actions { margin-top: 12px; }
	.sheet-btn { display: flex; align-items: center; gap: 9px; height: 46px; border-bottom: 1px solid var(--separator); font-size: 13.5px; color: var(--label); }
	.sheet-btn i:first-child { width: 17px; text-align: center; color: var(--theme-text); font-size: 12px; }
	.sheet-btn text { flex: 1; }
	.sheet-btn i:last-child { font-size: 9px; color: var(--secondary); }
	.sheet-btn.danger { color: #d64545; border-bottom: none; }
	.sheet-btn.danger i { color: #d64545 !important; }
	.sheet-note { display: block; text-align: center; margin-top: 4px; font-size: 9.5px; color: var(--secondary); opacity: .65; }

	/* ===== 会话侧栏（类似 DeepSeek） ===== */
	.menu-btn { width: 30px; height: 30px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(255,255,255,.62); border: 1px solid rgba(255,255,255,.9); color: var(--secondary); font-size: 12px; flex-shrink: 0; margin-right: 1px; }
	.side-mask { position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 80; background: rgba(15,25,45,.32); display: flex; justify-content: flex-start; }
	.side { width: 84%; max-width: 328px; height: 100%; box-sizing: border-box; background: var(--card); border-radius: 0 24px 24px 0; padding: 0 14px 12px; display: flex; flex-direction: column; box-shadow: 12px 0 40px rgba(10,20,40,.16); }
	.side-head { display: flex; align-items: center; justify-content: space-between; padding: 0 2px 11px; flex-shrink: 0; }
	.side-brand { display: flex; align-items: center; gap: 7px; }
	.side-logo { width: 30px; height: 30px; border-radius: 10px; }
	.side-brand-name { font-size: 17px; font-weight: 800; color: var(--label); letter-spacing: .2px; }
	.side-close { width: 30px; height: 30px; border-radius: 50%; background: var(--fill); color: var(--secondary); display: flex; align-items: center; justify-content: center; font-size: 12px; }
	.side-new-btn { display: flex; align-items: center; gap: 8px; height: 44px; padding: 0 12px; margin-bottom: 10px; border-radius: 14px; background: var(--card); border: 1px solid var(--separator); box-shadow: 0 3px 10px rgba(25,45,80,.05); font-size: 13.5px; font-weight: 600; color: var(--label); flex-shrink: 0; }
	.side-new-icon { width: 24px; height: 24px; border-radius: 50%; background: var(--theme-soft); color: var(--theme-strong); display: flex; align-items: center; justify-content: center; font-size: 10px; }
	.side-search { display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 10px; margin-bottom: 5px; border-radius: 11px; background: var(--fill); flex-shrink: 0; }
	.side-search > i { font-size: 11px; color: var(--secondary); }
	.side-search-input { flex: 1; min-width: 0; height: 36px; font-size: 12.5px; color: var(--label); background: transparent; border: none; outline: none; }
	.side-search-ph { color: var(--secondary); opacity: .7; }
	.side-search-clear { font-size: 11px; color: var(--secondary); padding: 4px 2px 4px 5px; }
	.side-scroll { flex: 1; min-height: 0; margin: 0 -4px; }
	.side-list { padding: 0 4px 8px; }
	.conv-group-title { display: block; font-size: 10.5px; color: var(--secondary); font-weight: 500; padding: 11px 7px 5px; }
	.conv-item { display: flex; align-items: center; gap: 2px; min-height: 38px; padding: 7px 5px 7px 8px; margin-bottom: 1px; border-radius: 10px; color: var(--label); font-size: 13.5px; }
	.conv-item.active { background: var(--theme-soft); color: var(--theme-strong); font-weight: 600; }
	.conv-title-wrap { flex: 1; min-width: 0; }
	.conv-title { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; line-height: 1.45; }
	.conv-more { width: 27px; height: 27px; border-radius: 7px; display: flex; align-items: center; justify-content: center; color: var(--secondary); font-size: 17px; line-height: 1; flex-shrink: 0; }
	.conv-rename-input { width: 100%; height: 30px; box-sizing: border-box; padding: 0 6px; border: 1px solid var(--theme-border); border-radius: 7px; background: var(--card); color: var(--label); font-size: 13px; outline: none; }
	.side-empty { display: flex; flex-direction: column; align-items: center; gap: 5px; padding: 42px 10px 20px; color: var(--secondary); }
	.side-empty i { font-size: 26px; opacity: .35; margin-bottom: 3px; }
	.side-empty-title { font-size: 13px; color: var(--label); font-weight: 600; }
	.side-empty-sub { font-size: 10.5px; color: var(--secondary); }
	.side-account { display: flex; align-items: center; gap: 8px; padding: 10px 5px 7px; border-top: 1px solid var(--separator); flex-shrink: 0; }
	.side-avatar { width: 32px; height: 32px; font-size: 12px; border: none; box-shadow: none; background: var(--theme-soft); color: var(--theme-strong); flex-shrink: 0; }
	.side-avatar-guest { background: var(--fill); color: var(--secondary); display: flex; align-items: center; justify-content: center; font-size: 12px; }
	.side-account-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
	.side-account-name { font-size: 12.5px; font-weight: 600; color: var(--label); }
	.side-account-sub { font-size: 9.5px; color: var(--secondary); overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.side-account-arrow { font-size: 9px; color: var(--secondary); opacity: .6; }
	.side-note { display: block; text-align: center; font-size: 9px; color: var(--secondary); opacity: .55; padding-top: 4px; }

	/* 会话操作面板 */
	.conv-action-mask { position: fixed; left: 0; right: 0; top: 0; bottom: 0; z-index: 110; background: rgba(15,25,45,.38); display: flex; align-items: flex-end; justify-content: center; }
	.conv-action-sheet { width: 100%; max-width: 560px; background: var(--card); border-radius: 24px 24px 0 0; padding: 14px 16px calc(16px + env(safe-area-inset-bottom)); box-sizing: border-box; box-shadow: 0 -12px 40px rgba(10,20,40,.16); }
	.conv-action-title { text-align: center; font-size: 11.5px; color: var(--secondary); padding: 0 12px 10px; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.conv-action-btn { display: flex; align-items: center; gap: 10px; height: 48px; padding: 0 10px; border-radius: 12px; font-size: 14px; color: var(--label); }
	.conv-action-btn i { width: 18px; text-align: center; color: var(--theme-text); font-size: 13px; }
	.conv-action-btn.danger { color: #d64545; }
	.conv-action-btn.danger i { color: #d64545; }
	.conv-action-cancel-full { text-align: center; height: 44px; line-height: 44px; margin-top: 5px; border-radius: 12px; background: var(--fill); color: var(--secondary); font-size: 13px; }
	.conv-action-confirm { display: block; text-align: center; font-size: 13px; color: var(--label); line-height: 1.6; padding: 6px 10px 14px; }
	.conv-action-row { display: flex; gap: 10px; }
	.conv-action-cancel, .conv-action-danger { flex: 1; height: 44px; line-height: 44px; text-align: center; border-radius: 12px; font-size: 13.5px; font-weight: 600; }
	.conv-action-cancel { background: var(--fill); color: var(--secondary); }
	.conv-action-danger { background: #d64545; color: #fff; }

	/* ===== 深度思考 / 工具调用 ===== */
	.think-block { margin-bottom: 7px; }
	.think-toggle { display: inline-flex; align-items: center; justify-content: space-between; gap: 10px; padding: 3px 1px; color: var(--secondary); font-size: 11px; }
	.think-left { display: inline-flex; align-items: center; gap: 5px; }
	.think-icon { font-size: 10px; color: var(--theme-text); opacity: .85; }
	.think-label { font-size: 11px; color: var(--secondary); }
	.think-chev { font-size: 8px; opacity: .7; margin-left: 3px; }
	.think-body { margin-top: 4px; max-height: 260px; box-sizing: border-box; padding: 9px 11px; border-left: 2px solid var(--theme-soft); border-radius: 0 12px 12px 0; background: rgba(255,255,255,.55); }
	.think-text { display: block; font-size: 11.5px; line-height: 1.65; color: var(--secondary); white-space: pre-wrap; word-break: break-word; }
	.tool-live { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 7px; padding: 4px 9px; border-radius: 999px; background: var(--theme-fill); color: var(--theme-strong); font-size: 10.5px; }
	.tool-live-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--theme); animation: toolPulse 1.1s infinite ease-in-out; }
	@keyframes toolPulse { 0%, 100% { opacity: .3; transform: scale(.85); } 50% { opacity: 1; transform: scale(1.1); } }
	.tool-summary { display: flex; align-items: center; gap: 5px; margin-top: 8px; padding-left: 2px; font-size: 10.5px; color: var(--secondary); }
	.tool-summary i { font-size: 9px; color: var(--theme-text); }
	.stream-caret { color: var(--theme-text); margin-left: 2px; animation: streamBlink .8s steps(1) infinite; }
	@keyframes streamBlink { 50% { opacity: 0; } }
</style>
