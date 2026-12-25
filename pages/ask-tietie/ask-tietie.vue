<template>
	<view class="ask-page" :style="themeStyle">
		<!-- 顶部装饰光晕 -->
		<view class="ambient ambient-a"></view>
		<view class="ambient ambient-b"></view>

		<!-- 自定义顶栏：左上角灰色线稿 logo -->
		<view class="topbar" :style="{ paddingTop: (safeTop + 10) + 'px' }">
			<view class="brand">
				<view class="brand-logo-wrap">
					<image class="brand-logo" src="/static/ask-tietie-logo.png" mode="aspectFit" />
				</view>
				<view class="brand-text">
					<text class="brand-name">问铁铁</text>
					<text class="brand-sub">RailKale 出行助手</text>
				</view>
			</view>
			<view class="top-actions">
				<view class="mini-btn" v-if="messages.length" @tap="resetChat" title="新对话">
					<i class="fas fa-plus"></i>
				</view>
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
					<view class="eyebrow">
						<view class="live-dot"></view>
						<text>RAILKALE · TRAVEL AGENT</text>
					</view>
					<view class="hero-title">
						<text>想去哪，</text>
						<text class="hero-accent">跟铁铁说一声</text>
					</view>
					<text class="hero-sub">查车次、比线路、看票价、算换乘，一句话帮你安排明白。</text>

					<view class="cap-row">
						<view class="cap"><i class="fas fa-train"></i><text>实时车次</text></view>
						<view class="cap"><i class="fas fa-route"></i><text>线路候选</text></view>
						<view class="cap"><i class="fas fa-ticket"></i><text>席别票价</text></view>
					</view>

					<!-- 未登录引导 -->
					<view class="login-card" v-if="!auth" @tap="login">
						<view class="login-card-logo">
							<image src="/static/ask-tietie-logo.png" mode="aspectFit" />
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

					<view class="trust-row">
						<i class="fas fa-shield-halved"></i>
						<text>车次、时间、票价均来自实时查询</text>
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
								<image class="mini-logo" src="/static/ask-tietie-logo.png" mode="aspectFit" />
							</view>
							<view class="agent-content">
								<view class="agent-head">
									<text class="agent-name">问铁铁</text>
									<text class="agent-time">{{ m.time }}</text>
									<text class="agent-badge" v-if="m.demoTag">预览</text>
								</view>

								<view class="steps" v-if="m.steps && m.steps.length">
									<block v-for="(st, si) in m.steps" :key="si">
										<view class="step-chip"><i class="fas fa-check"></i><text>{{ st }}</text></view>
										<i class="fas fa-chevron-right step-chev" v-if="si < m.steps.length - 1"></i>
									</block>
								</view>

								<view class="agent-text"><text>{{ m.text }}</text></view>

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
							</view>
						</view>
					</block>

					<!-- 思考中 -->
					<view class="msg-row assistant thinking-row" v-if="sending" id="chat-end">
						<view class="mini-logo-wrap"><image class="mini-logo" src="/static/ask-tietie-logo.png" mode="aspectFit" /></view>
						<view class="agent-content">
							<view class="agent-head"><text class="agent-name">问铁铁</text><text class="agent-time">正在思考</text></view>
							<view class="thinking-card">
								<view class="thinking-dots"><text></text><text></text><text></text></view>
								<text class="thinking-text">{{ thinkingText }}</text>
							</view>
						</view>
					</view>
					<view id="chat-end" v-if="!sending"></view>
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
	import { askTietie } from '@/service/api.js'
	import { loadAuth, startAuth, getAccessToken, refreshProfileAndQuota, logoutAuth, TIETIE_ACCOUNT_URL } from '@/common/tietie-oauth.js'
	import { openExternalUrl } from '@/common/raillog-oauth.js'

	function pad(n) { return String(n).padStart(2, '0') }
	function dayStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
	function timeNow() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()) }
	function tomorrow() { const d = new Date(); d.setDate(d.getDate() + 1); return d }
	function durationText(dur) {
		const s = String(dur || '')
		const m = /^(\d{1,2}):(\d{2})$/.exec(s)
		if (!m) return s
		const h = Number(m[1]), mi = Number(m[2])
		return (h ? h + '时' : '') + (mi ? mi + '分' : '')
	}
	function safeId(prefix) { return prefix + '_' + Date.now() + '_' + Math.floor(Math.random() * 10000) }

	export default pageAsComponent({
		data() {
			return {
				safeTop: 0,
				demo: false,
				auth: null,
				messages: [],
				input: '',
				sending: false,
				sendingStep: 0,
				scrollInto: '',
				showAccount: false,
				refreshing: false,
				agentState: { from: '', to: '', date: '', timePreference: '', preference: [], via: [] },
				prompts: [
					{ icon: 'fa-clock', text: '明天北京南到上海虹桥，上午出发，少换乘' },
					{ icon: 'fa-route', text: '广州南到武汉，下午到就行' },
					{ icon: 'fa-ticket', text: 'G1 二等座多少钱？' }
				],
				quickReplies: ['换成下午出发', '只看直达', '看票价']
			}
		},
		computed: {
			thinkingText() {
				const texts = ['正在查车次…', '正在比较线路…', '正在整理方案…']
				return texts[Math.min(texts.length - 1, this.sendingStep || 0)]
			},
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
			canSend() { return !!String(this.input || '').trim() && !this.sending }
		},
		mounted() {
			try { this.safeTop = (uni.getSystemInfoSync().statusBarHeight || 0) } catch (e) {}
			this._onAuth = () => { this.syncAuth() }
			uni.$on('tietie-auth-changed', this._onAuth)
		},
		onUnload() { try { uni.$off('tietie-auth-changed', this._onAuth) } catch (e) {} },
		onLoad(options) {
			const o = options || {}
			let demoFlag = String(o.demo || '') === '1'
			// 兼容 H5 直接打开 /#/pages/ask-tietie/ask-tietie?demo=1
			// （组件模式下 onLoad 由 page-as-component 转发，页面模式下由框架传入）
			// #ifdef H5
			try { if (typeof window !== 'undefined' && /[?&]demo=1(?:&|$)/.test(window.location.href)) demoFlag = true } catch (e) {}
			// #endif
			this.demo = demoFlag
			if (this.demo) { this.setupDemo(); return }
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
					if (!t) { this.auth = null; return }
					const a = await refreshProfileAndQuota()
					if (a) this.auth = a
					else this.auth = null
				} catch (e) {}
			},
			async login() {
				if (this.demo) { this.auth = this.demoAuth(); return }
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
			resetChat() {
				this.messages = []
				this.agentState = { from: '', to: '', date: '', timePreference: '', preference: [], via: [] }
				this.input = ''
				this.scrollInto = ''
			},
			usePrompt(text) {
				if (this.sending) return
				this.input = text
				this.$nextTick(() => this.send())
			},
			async send() {
				const text = String(this.input || '').trim()
				if (!text || this.sending) return
				if (this.demo) { this.sendDemo(text); return }
				if (!this.auth) {
					uni.showToast({ title: '请先登录铁铁账号', icon: 'none' })
					this.login()
					return
				}
				this.input = ''
				this.messages.push({ id: safeId('u'), role: 'user', text, time: timeNow() })
				this.sending = true
				this.sendingStep = 0
				this._stepT1 = setTimeout(() => { if (this.sending) this.sendingStep = 1 }, 1200)
				this._stepT2 = setTimeout(() => { if (this.sending) this.sendingStep = 2 }, 2800)
				this.scrollBottom()
				try {
					const token = await getAccessToken()
					if (!token) {
						this.auth = null
						this.messages.push({ id: safeId('a'), role: 'assistant', text: '登录已过期，请重新登录铁铁账号。', time: timeNow() })
						return
					}
					const history = this.messages
						.filter(m => m.role === 'user' || m.role === 'assistant')
						.slice(-10)
						.map(m => ({ role: m.role, content: m.text }))
					const res = await askTietie(history, this.agentState, token)
					if (!res || res.ok === false) {
						this.handleAskError(res || {})
						return
					}
					this.agentState = res.state || this.agentState
					this.mergeQuota(res.quota)
					const plans = (res.plans || []).slice(0, 3).map((p, i) => this.preparePlan(p, i))
					this.messages.push({
						id: safeId('a'),
						role: 'assistant',
						text: res.reply || (plans.length ? '帮你找到了这几个方案：' : '暂时没查到合适的方案，换个条件试试。'),
						plans,
						actions: res.actions || [],
						time: timeNow()
					})
				} catch (e) {
					this.messages.push({ id: safeId('a'), role: 'assistant', text: '网络异常', time: timeNow() })
				} finally {
					clearTimeout(this._stepT1)
					clearTimeout(this._stepT2)
					this.sending = false
					this.sendingStep = 0
					this.scrollBottom()
				}
			},
			handleAskError(res) {
				const code = res.code || ''
				let text = res.message || '网络异常'
				if (code === 'TIETIE_AUTH_REQUIRED') {
					this.auth = null
					text = '登录已过期，请重新登录铁铁账号。'
				} else if (code === 'AI_QUOTA_EXCEEDED') {
					text = res.message || '今日免费额度已用完，充值后可继续使用'
				} else if (code === 'AI_UNAVAILABLE' || !code) {
					text = '网络异常'
				}
				this.messages.push({ id: safeId('a'), role: 'assistant', text, time: timeNow() })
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
				if (this.demo) { uni.showToast({ title: '额度已刷新', icon: 'none' }); return }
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
				if (!this.demo) await logoutAuth()
				this.auth = null
				this.showAccount = false
				this.messages = []
				uni.showToast({ title: '已退出登录', icon: 'none' })
			},
			demoAuth() {
				return {
					accessToken: 'demo',
					user: { sub: 'u_0a4330efdff6', name: '赖德' },
					quota: { balanceMicro: 820000, balanceYuan: '0.82', todaySpentMicro: 24000, todaySpentYuan: '0.024', dailyLimitMicro: 100000, dailyLimitYuan: '0.10', balanceOk: true, quotaOk: true, status: 'active' }
				}
			},
			setupDemo() {
				this.auth = this.demoAuth()
				const d = tomorrow()
				const date = dayStr(d)
				const md = (d.getMonth() + 1) + '月' + d.getDate() + '日'
				const plans = [
					{ id: 'p1', trainNo: 'G1', from: '北京南', to: '上海虹桥', date, departTime: '06:30', arriveTime: '11:24', duration: '04:54', price: 795, transferCount: 0, stationCount: 7, tags: ['上午出发'], best: true },
					{ id: 'p2', trainNo: 'G547', from: '北京南', to: '上海虹桥', date, departTime: '06:18', arriveTime: '12:11', duration: '05:53', price: 795, transferCount: 0, stationCount: 8, tags: ['上午出发'] },
					{ id: 'p3', trainNo: 'G531', from: '北京南', to: '上海虹桥', date, departTime: '06:08', arriveTime: '12:04', duration: '05:56', price: 795, transferCount: 0, stationCount: 9, tags: ['上午出发'] }
				].map((p, i) => this.preparePlan(p, i))
				this.messages = [
					{ id: 'd1', role: 'user', text: '明天北京南到上海虹桥，上午出发，少换乘', time: '09:41' },
					{
						id: 'd2', role: 'assistant', text: '上午的直达车不少，G1 最快也最稳；想晚一点出门，可以看 G547 或 G531。先给你排了这三个：',
						steps: ['查询车次', '比较线路', '整理方案'], plans, time: '09:41'
					}
				]
			},
			sendDemo(text) {
				this.input = ''
				this.messages.push({ id: safeId('u'), role: 'user', text, time: timeNow() })
				this.sending = true
				this.scrollBottom()
				setTimeout(() => {
					this.sending = false
					this.messages.push({
						id: safeId('a'), role: 'assistant',
						text: '这是界面预览。接上 V3 的 askTietie 后，换时间、改偏好、查票价都会重新为你规划。',
						time: timeNow()
					})
					this.scrollBottom()
				}, 900)
			}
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
	.eyebrow { display: inline-flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 999px; background: rgba(255,255,255,.65); border: 1px solid rgba(255,255,255,.9); color: var(--theme-strong); font-size: 9px; font-weight: 700; letter-spacing: 1.2px; }
	.live-dot { width: 6px; height: 6px; border-radius: 50%; background: #19b764; box-shadow: 0 0 0 3px rgba(25,183,100,.12); }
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
	.trust-row { display: flex; align-items: center; justify-content: center; gap: 6px; margin-top: 20px; color: var(--secondary); font-size: 10.5px; opacity: .8; }
	.trust-row i { font-size: 10px; }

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
	.agent-badge { font-size: 9px; color: var(--theme-text); background: var(--theme-soft); border-radius: 5px; padding: 1px 5px; }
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
</style>
