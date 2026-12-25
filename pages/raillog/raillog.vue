<template>
	<view class="page" :style="themeStyle">


		<!-- 已绑定：显示账户信息 -->
		<view class="card" v-if="binding">
			<view class="acc-row">
				<image class="acc-avatar" :src="binding.avatarUrl || defaultAvatar" mode="aspectFill"></image>
				<view class="acc-info">
					<text class="acc-name">{{ binding.displayName || $t('msg.unnamed') }}</text>
					<text class="acc-id">{{ binding.id }}</text>
					<text class="acc-email" v-if="binding.email">{{ binding.email }}</text>
				</view>
			</view>
			<view class="acc-actions">
				<view class="btn-ghost" @tap="refresh">{{ $t('raillog.refresh') }}</view>
				<view class="btn-danger-ghost" @tap="unbind">{{ $t('raillog.unbind') }}</view>
			</view>
			<text class="acc-tip">{{ $t('raillog.boundTip') }}</text>
		</view>

		<!-- 未绑定：只保留 OAuth 授权 -->
		<view class="oauth-card" v-else>
			<view class="oauth-head">
				<i class="fas fa-shield-halved oauth-icon"></i>
				<text class="oauth-title">{{ $t('raillog.oauthTitle') }}</text>
			</view>
			<text class="oauth-desc">{{ $t('raillog.oauthDesc') }}</text>
			<app-button class="oauth-btn" :disabled="oauthLoading" @tap="startOAuth">
				{{ oauthLoading ? $t('raillog.oauthRunning') : $t('raillog.oauthBtn') }}
			</app-button>
			<text class="oauth-note">{{ $t('raillog.oauthNote') }}</text>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { fetchUser, loadBinding, saveBinding, clearBinding } from '@/common/raillog.js'
	import { startAuth, getPending, testRailLogReachable } from '@/common/raillog-oauth.js'

	export default {
		data() {
			return {
				loading: false,
				binding: null,
				oauthLoading: false,
				defaultAvatar: 'data:image/svg+xml;base64,' +
					'PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIxMjAiIGhlaWdodD0iMTIwIj48cmVjdCB3aWR0aD0iMTIwIiBoZWlnaHQ9IjEyMCIgZmlsbD0iI2U1ZTdlYiIvPjxjaXJjbGUgY3g9IjYwIiBjeT0iNDYiIHI9IjIyIiBmaWxsPSIjYjhiZGM4Ii8+PHBhdGggZD0iTTE4IDEwMGMyMC0yNiA2NC0yNiA4NCAwIiBmaWxsPSIjYjhiZGM4Ii8+PC9zdmc+'
			}
		},
		computed: {
			/** 是否 App 端（H5 不提供跳转授权，保留原有的手动绑定） */
			isApp() {
				// #ifdef APP-PLUS
				return true
				// #endif
				// #ifndef APP-PLUS
				return false
				// #endif
			}
		},
		onShow() {
			// 从 RailLog 授权返回：App.vue 已处理结果，这里刷新展示
			const b = loadBinding()
			const changed = JSON.stringify(b) !== JSON.stringify(this.binding)
			if (changed) this.binding = b
		},
		onLoad() {
			this.binding = loadBinding()
			// 授权改走系统浏览器 + 标准回调，不再需要检测 RailLog 是否安装
		},
		methods: {
			/**
			 * 问用户是否允许用代理访问 RailLog
			 *
			 * 复用页面里的 app-modal：标题红色、正文黑色、底部灰色小字，
			 * 「取消」白底按钮 / 「允许」红色按钮。
			 */
			askProxy() {
				return new Promise((resolve) => {
					this.$refs.modal.open({
						title: $t('raillog.proxyTitle'),
						content: $t('raillog.proxyContent'),
						hint: $t('raillog.proxyHint'),
						confirmText: $t('raillog.proxyAllow'),
						cancelText: $t('raillog.proxyCancel'),
						showCancel: true,
						actionsColumn: false,
						themeColor: '#E53935'
					}).then((r) => resolve(!!(r && r.confirm)))
				})
			},
			/**
			 * 发起 RailLog 授权
			 *
			 * 标准 OAuth 授权码 + PKCE：用系统浏览器打开 RailLog 授权页，
			 * 用户登录并同意后回跳 railkale://oauth/callback（App）或本页（H5）。
			 */
			async startOAuth() {
				if (this.oauthLoading) return

				this.oauthLoading = true
				try {
					// 先探一探 RailLog 能不能直连；连不上就问用户要不要走代理
					let reachable = true
					try { reachable = await testRailLogReachable() } catch (e) { reachable = true }
					if (!reachable) {
						const allow = await this.askProxy()
						if (!allow) {
							this.oauthLoading = false
							return
						}
						this._useProxy = true
					} else {
						this._useProxy = false
					}
					// 标准 OAuth 授权码流程：由系统浏览器打开 RailLog 授权页，
					// 不再依赖 RailLog App 是否安装，也不经由 raillog:// scheme。
					const pending = await startAuth({ useProxy: this._useProxy })
					console.log('[RailLog] 已打开授权页, state=', pending && pending.state ? pending.state.slice(0, 8) + '…' : '无')
					this.toast($t('raillog.authInBrowser'), 'none', 3000)
				} catch (e) {
					console.log('[RailLog] startOAuth 失败:', e && (e.message || e))
					this.toast((e && e.message) || '无法发起授权')
				} finally {
					this.oauthLoading = false
				}
			},

			/** 刷新账户信息 */
			async refresh() {
				if (!this.binding) return
				this.loading = true
				try {
					const { user } = await fetchUser(this.binding.id)
					this.binding = saveBinding(user)
					this.toast($t('msg.refreshed'), 'success')
				} catch (e) {
					this.toast((e && e.message) || $t('msg.refreshFailed'))
				} finally {
					this.loading = false
				}
			},

			/** 解除绑定 */
			async unbind() {
				const r = await this.dialog({
					title: $t('raillog.unbind'),
					content: $t('msg.unbindHint'),
					confirmText: $t('msg.removeConfirm'),
					cancelText: '取消'
				})
				if (!r.confirm) return
				clearBinding()
				this.binding = null
				this.toast($t('msg.unbound'))
			}
		}
	}
</script>

<style lang="scss">
	.page {
		font-family: var(--font);
		min-height: 100vh;
		background: var(--bg);
		padding: 16px;
		box-sizing: border-box;
	}

	/* ===== 卡片 ===== */
	.card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 14px;
	}
	.card.preview { border: 1px solid var(--theme-border); }
	.preview-title {
		display: block;
		font-size: 13px;
		font-weight: 600;
		color: var(--theme-text);
		margin-bottom: 12px;
	}

	/* ===== 账户信息 ===== */
	.acc-row { display: flex; align-items: center; gap: 12px; }
	.acc-avatar {
		width: 52px;
		height: 52px;
		border-radius: 50%;
		flex-shrink: 0;
		background: #e5e7eb;
	}
	.acc-info { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.acc-name { font-size: 16px; font-weight: 600; color: var(--label); }
	.acc-id {
		font-size: 11px;
		color: var(--secondary);
		word-break: break-all;
	}
	.acc-email { font-size: 12px; color: var(--secondary); }
	.acc-actions {
		display: flex;
		gap: 10px;
		margin-top: 16px;
	}
	.btn-ghost, .btn-danger-ghost {
		flex: 1;
		height: 40px;
		line-height: 40px;
		text-align: center;
		border-radius: 10px;
		font-size: 14px;
		font-weight: 500;
	}
	.btn-ghost { background: var(--fill); color: var(--theme-text); }
	.btn-danger-ghost { background: rgba(229, 72, 77, 0.1); color: #C62B2F; }
	.acc-tip {
		display: block;
		margin-top: 12px;
		font-size: 12px;
		color: var(--secondary);
		line-height: 1.5;
	}

	/* ===== 方式切换 ===== */
	.tabs {
		display: flex;
		background: var(--card);
		border-radius: 12px;
		padding: 4px;
		margin-bottom: 14px;
	}
	.tab {
		flex: 1;
		text-align: center;
		padding: 9px 0;
		border-radius: 9px;
		font-size: 14px;
		color: var(--secondary);
	}
	.tab.active {
		background: var(--theme);
		color: #fff;
		font-weight: 600;
	}

	/* ===== 表单 ===== */
	.label {
		display: block;
		font-size: 13px;
		color: var(--secondary);
		margin: 14px 0 8px;
	}
	.label:first-child { margin-top: 0; }
	.input {
		height: 46px;
		background: var(--fill);
		border-radius: 10px;
		padding: 0 14px;
		font-size: 14px;
		color: var(--label);
	}
	.hint {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		line-height: 1.6;
		margin-top: 10px;
	}
	.primary-btn {
		width: 100%;
		height: 46px;
		line-height: 46px;
		margin-top: 18px;
		border-radius: 12px;
		background: var(--theme);
		color: #fff;
		font-size: 15px;
		font-weight: 600;
		border: none;
	}
	.primary-btn::after { border: none; }
	.primary-btn[disabled] { opacity: 0.6; }

	/* ===== 一键授权（App） ===== */
	.oauth-card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 18px;
		border: 1px solid var(--theme-border);
	}
	.oauth-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	.oauth-icon { font-size: 16px; color: var(--theme); }
	.oauth-title { font-size: 15px; font-weight: 600; color: var(--label); }
	.oauth-desc {
		display: block;
		font-size: 12.5px;
		line-height: 1.6;
		color: var(--secondary);
		margin-bottom: 14px;
	}
	.oauth-btn {
		width: 100%;
		height: 44px;
		line-height: 44px;
		border-radius: 11px;
		background: var(--theme);
		color: #fff;
		font-size: 14.5px;
		font-weight: 600;
		border: none;
	}
	.oauth-btn::after { border: none; }
	.oauth-btn[disabled] { opacity: 0.6; }
	/* 授权补充说明：与 oauth-desc 同档小字、灰字，置于按钮下方 */
	.oauth-note {
		display: block;
		margin-top: 10px;
		font-size: 12px;
		line-height: 1.6;
		color: var(--secondary);
		text-align: center;
	}
	.oauth-hint {
		display: block;
		margin-top: 10px;
		font-size: 12px;
		color: #C62B2F;
		text-align: center;
	}
	.alt-title {
		display: block;
		font-size: 13px;
		color: var(--secondary);
		margin: 4px 0 10px;
	}
</style>
