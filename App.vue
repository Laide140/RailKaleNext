<script>
	import { applyTheme } from '@/common/settings.js'
	import { updateNavigationTitles, updateTabBarText } from '@/common/i18n.js'
	// H5 端 oauth-callback 页与 App 端都要用，不能放在条件编译块里
	import { completeAuth as completeOAuth } from '@/common/raillog-oauth.js'
	import { completeAuth as completeTietieAuth, isTietieCallback } from '@/common/tietie-oauth.js'
	// #ifdef APP-PLUS
	import { syncCurrentIcon } from '@/common/app-icon.js'
	// #endif

	/**
	 * RailLog 授权相关（模块级，不依赖组件 this）
	 *
	 * 放在组件外而非 methods 里：App.vue 的生命周期钩子在部分基座上
	 * 拿到的 this 并不是可靠的组件实例，调用 methods 会报
	 * “this.xxx is not a function”。
	 */
	let oauthBusy = false

	/**
	 * 全局回调里的轻提示：优先走当前页面的自绘 app-toast，
	 * 当前页面没有挂载时最后才退回 uni.showToast。
	 */
	function appToast(text, icon) {
		if (!text) return
		try {
			const pages = typeof getCurrentPages === 'function' ? getCurrentPages() : []
			const top = pages && pages[pages.length - 1]
			const vm = top && (top.$vm || top)
			if (vm && typeof vm.toast === 'function') { vm.toast(text, icon || 'none'); return }
		} catch (e) {}
		uni.showToast({ title: String(text), icon: icon || 'none' })
	}

	/**
	 * 取本次唤起 App 的 URL
	 *
	 * RailLog 授权完成后会回跳 railkale://oauth/callback?code=...&state=...
	 * Android 走 newintent，iOS 走 openURL 回调。
	 */
	/** 热唤起时缓存的新 URL，供 currentLaunchUrl 取用 */
	let cachedUrl = ''

	/**
	 * 取本次唤起 App 的 URL
	 *
	 * Android 上要区分两种情况：
	 *   - 冷启动：Activity 刚创建，URL 在启动用的 intent 里
	 *   - 热唤起：App 已在运行，系统通过 onNewIntent 投递新 intent，
	 *     此时 getIntent() 仍是旧的那个，必须读新 intent
	 *
	 * 两种路径都要覆盖，否则从浏览器授权回来会「切回 App 但拿不到 code」。
	 */
	function currentLaunchUrl() {
		// #ifdef APP-PLUS
		try {
			// 优先取刚缓存下来的 URL（热唤起时由 newintent 钩子写入）
			if (cachedUrl) {
				const u = cachedUrl
				cachedUrl = ''
				return u
			}
			if (plus.os.name === 'Android') {
				const main = plus.android.runtimeMainActivity()
				const intent = main.getIntent()
				plus.android.importClass(intent)
				const data = intent.getData()
				return data ? String(plus.android.invoke(data, 'toString')) : ''
			}
			// iOS：冷启动 URL 由 launcher 提供
			const launcher = plus.runtime.launcher
			if (launcher && launcher === 'scheme') {
				return String(plus.runtime.arguments || '')
			}
		} catch (e) {}
		// #endif
		return ''
	}

	/**
	 * 从 Android Intent 里取 URL
	 * @param {object} intent
	 */
	function urlOfIntent(intent) {
		// #ifdef APP-PLUS
		try {
			if (!intent) return ''
			plus.android.importClass(intent)
			const data = intent.getData()
			if (!data) return ''
			return String(plus.android.invoke(data, 'toString'))
		} catch (e) {}
		// #endif
		return ''
	}

	/** 监听 scheme 唤起：RailLog 授权完成后回跳回调地址 */
	function watchOAuthCallback() {
		// #ifdef APP-PLUS
		try {
			plus.globalEvent.addEventListener('newintent', (e) => {
				// 事件里带的是本次投递的新 intent，优先用它
				let url = ''
				try {
					url = urlOfIntent(e && e.intent)
				} catch (err) {}
				if (!url) url = currentLaunchUrl()
				if (url) {
					// 同时缓存，避免 resume 重复处理时取不到
					cachedUrl = url
					tryCompleteOAuth(url)
				}
			})
		} catch (e) {}
		try {
			plus.globalEvent.addEventListener('resume', () => {
				const url = currentLaunchUrl()
				if (url) tryCompleteOAuth(url)
			})
		} catch (e) {}
		// #endif
	}


	/**
	 * 用回调地址换取令牌并完成绑定
	 * @param {string} url 回调地址
	 */
	async function tryCompleteOAuth(url) {
		if (oauthBusy) return
		if (url && isTietieCallback(url)) {
			oauthBusy = true
			try {
				const r = await completeTietieAuth(url)
				if (r && r.ok) {
					console.log('[问铁铁] 授权成功:', r.user && r.user.name)
					uni.$emit('tietie-auth-changed')
					appToast('登录成功', 'success')
				} else if (r && r.msg) {
					console.log('[问铁铁] 授权失败:', r.msg)
					appToast(r.msg)
				}
			} catch (e) {
				console.log('[问铁铁] 授权检查失败:', e && e.message)
			} finally {
				oauthBusy = false
			}
			return
		}
		oauthBusy = true
		try {
			const r = await completeOAuth(url)
			if (!r) return
			if (r.ok) {
				console.log('[RailLog] 授权成功:', r.account && r.account.displayName)
				uni.$emit('raillog-changed')
				appToast('绑定成功', 'success')
			} else if (r.msg) {
				console.log('[RailLog] 授权失败:', r.msg)
				appToast(r.msg)
			}
		} catch (e) {
			console.log('[RailLog] 授权检查失败:', e && e.message)
		} finally {
			oauthBusy = false
		}
	}

	export default {
		onLaunch: function() {
			console.log('RailKale App Launch');
			// 语言切换后刷新导航栏标题
			try {
				uni.$on('locale-changed', () => {
					setTimeout(() => { updateNavigationTitles(); updateTabBarText() }, 50)
				})
			} catch (e) {}
			// 应用持久化的主题色
			if (this.$store && this.$store.state.settings) {
				applyTheme(this.$store.state.settings.themeColor, this.$store.state.settings.themeMode)
			}
			// 监听 RailLog 授权回调（scheme 唤起）
			watchOAuthCallback()
			// 冷启动就带着回调地址（App 被授权页拉起）时立即处理
			setTimeout(() => {
				const u = currentLaunchUrl()
				if (u) tryCompleteOAuth(u)
			}, 600)
			// #ifdef APP-PLUS
			// 校准本地记录的当前图标（以系统实际启用状态为准）。
			// 注意：这里绝不能禁用主 Activity —— 它是所有 alias 的宿主
			// 和默认图标入口，禁用会导致应用打不开、系统提示「已卸载」。
			syncCurrentIcon()
			// #endif
		},
		onShow: function() {
			console.log('App Show')
			// 确保页面 DOM 就绪后主题色仍生效
			if (this.$store && this.$store.state.settings) {
				applyTheme(this.$store.state.settings.themeColor, this.$store.state.settings.themeMode)
			}
			// 通知页面：App 已从后台回到前台（问铁铁会据此重新同步登录态）
			try { uni.$emit('app-show') } catch (e) {}
			// 从 RailLog 切回来：若存在进行中的授权则尝试取回结果
			tryCompleteOAuth()
		},
		onHide: function() {
			console.log('App Hide')
			try { uni.$emit('app-hide') } catch (e) {}
		},
		globalData: { test: '' }
	}
</script>

<style lang="scss">
	@import '@/uni_modules/uni-scss/index.scss';
	@import './common/uni.css';
	@import '@/static/customicons.css';
	@import '@/static/fontawesome/fontawesome-all.css';
	@import '@/static/material-icons.css';

	:root {
		--font: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'PingFang SC', 'Microsoft YaHei', sans-serif;

		/* ===== 主题色令牌 =====
		 * 仅用于 UI 装饰：图标、按钮、分区、选中态、链接。
		 * 由「设置 → 主题色」决定，运行时由 applyTheme / themeStyle 覆写。
		 *
		 * 注意：状态色、线路色等「语义色」（车站大屏状态、地图线路、
		 * 报警/错误提示）不在此列，必须保持各自原值 —— 那是信息，不是配色。
		 */
		--blue: #3B7DD8;          /* 主题色（历史变量名，等价于 --theme） */
		--theme: #3B7DD8;
		--theme-text: #3B7DD8;    /* 白底上可读的主题色（图标 / 文字） */
		--theme-strong: #0062cc;
		--theme-soft: #cce4ff;
		--theme-softer: #ebf4ff;
		--theme-border: rgba(0, 122, 255, 0.22);
		--theme-fill: rgba(0, 122, 255, 0.08);
		--theme-fill-strong: rgba(0, 122, 255, 0.14);

		/* ===== 中性色（浅色底 / 文字 / 分隔线）===== */
		--bg: #f2f2f7;
		--card: #ffffff;
		--card2: #f8f8fa;
		--label: #1c1c1e;
		--secondary: #8e8e93;
		--separator: rgba(60, 60, 67, 0.08);
		--fill: #f5f7fa;
		--radius: 14px;
	}

	page {
		font-family: var(--font);
		background-color: var(--bg);
		color: var(--label);
		font-size: 17px;
		line-height: 1.5;
		-webkit-font-smoothing: antialiased;
		-moz-osx-font-smoothing: grayscale;
	}

	/* iOS-style translucent nav bar */
	uni-page-head {
		background: rgba(255, 255, 255, 0.72) !important;
		backdrop-filter: blur(20px) saturate(180%) !important;
		-webkit-backdrop-filter: blur(20px) saturate(180%) !important;
		border-bottom: 0.5px solid rgba(60, 60, 67, 0.08) !important;
	}

	uni-page-head .uni-page-head {
		background: transparent !important;
	}

	/* Page body */
	uni-page-body {
		background-color: var(--bg) !important;
		min-height: 100% !important;
		height: auto !important;
	}

	/* iOS-style cards */
	.card {
		background: var(--card);
		border-radius: var(--radius);
		padding: 16px;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
		margin-bottom: 16px;
	}

	/* iOS-style pill button */
	.btn-pill {
		background: var(--theme);
		color: #fff;
		border: none;
		border-radius: 25px;
		padding: 12px 28px;
		font-size: 17px;
		font-weight: 500;
		cursor: pointer;
		transition: opacity 0.2s;
	}
	.btn-pill:active { opacity: 0.7; }

	/* iOS-style separator */
	.separator {
		height: 0.5px;
		background: var(--separator);
		margin: 0 16px;
	}

	/* H5 desktop */
	@media screen and (min-width: 768px) {
		body { overflow-y: scroll; }
		uni-page-body { max-width: 420px; margin: 0 auto; }
	}

	/* ===== Google Material 3：自绘组件样式 ===== */
	.md3 .am-box { border-radius: var(--md3-radius-dialog, 28px); background: var(--md3-surface-container, #fff); padding: 24px 22px 18px; }
	.md3 .am-title { font-size: 21px; font-weight: 700; color: var(--md3-on-surface, #1b1b1f); }
	.md3 .am-content { color: var(--md3-on-surface-variant, #5f6368); }
	.md3 .am-actions { gap: 10px; margin-top: 20px; }
	.md3 .am-btn { border-radius: var(--md3-radius-pill, 999px); padding: 10px 20px; }
	.md3 .am-btn-primary { background: var(--md3-primary, var(--theme)); color: #fff !important; }
	.md3 .am-input { border-radius: 14px; background: var(--fill, #f2f2f7); padding: 10px 12px; }
	.md3 .as-sheet { border-radius: var(--md3-radius-card, 24px) var(--md3-radius-card, 24px) 0 0; background: var(--md3-surface-container, #fff); }
	.md3 .as-head { border-bottom-color: var(--separator); }
	.md3 .as-title { font-size: 20px; font-weight: 700; }
	.md3 .as-item { border-radius: 16px; }
	.md3 .ap-panel, .md3 .tp-panel { border-radius: var(--md3-radius-dialog, 28px) var(--md3-radius-dialog, 28px) 0 0; background: var(--md3-surface-container, #fff); }
	.md3 .ap-head, .md3 .tp-head { padding-left: 18px; padding-right: 18px; }
	.md3 .ap-head-btn, .md3 .tp-head-btn { border-radius: var(--md3-radius-pill, 999px); }
	.md3 .at-box { border-radius: var(--md3-radius-dialog, 28px); background: var(--md3-surface-high, #2b2b2e); padding: 14px 22px; }
	.md3 .update-bar { border-radius: var(--md3-radius-card, 24px); background: var(--md3-primary-container, var(--theme-soft)); }
</style>
