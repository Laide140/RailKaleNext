<template>
	<view class="page" :style="themeStyle">
		<view class="box">
			<view class="state" v-if="status === 'working'">
				<i class="fas fa-spinner fa-spin icon"></i>
				<text class="title">{{ $t('oauthCallback.working') }}</text>
			</view>

			<view class="state" v-else-if="status === 'ok'">
				<i class="fas fa-circle-check icon ok"></i>
				<text class="title">{{ $t('oauthCallback.ok') }}</text>
				<text class="sub" v-if="accountName">{{ accountName }}</text>
				<view class="btn" @tap="goBack">{{ $t('oauthCallback.backToRaillog') }}</view>
			</view>

			<view class="state" v-else>
				<i class="fas fa-circle-exclamation icon err"></i>
				<text class="title">{{ $t('oauthCallback.failed') }}</text>
				<text class="sub" v-if="errMsg">{{ errMsg }}</text>
				<view class="btn" @tap="goBack">{{ $t('oauthCallback.retry') }}</view>
			</view>
		</view>
		<app-toast ref="toast" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'
	import { completeAuth, parseCallback } from '@/common/raillog-oauth.js'

	/**
	 * H5 端 OAuth 回调页
	 *
	 * RailLog 登记的 redirect_uri 不含 #（https://next.laide.net.cn/h5/oauth/callback），
	 * 由 nginx 把它 302 到 https://next.laide.net.cn/h5/#/oauth/callback?code=...
	 * 这个页面接住 code，交给 completeAuth 完成换取与绑定，再跳回 RailLog 账户页。
	 */
	export default {
		data() {
			return {
				status: 'working',
				errMsg: '',
				accountName: ''
			}
		},
		onLoad(options) {
			this.handle(options)
		},
		methods: {
			/** 从 onLoad options 或当前 URL 里取回调地址 */
			fullUrl(options) {
				const o = options || {}
				// uni 会把 query 解析成 options，这里原样拼回标准回调串
				const qs = Object.keys(o)
					.map((k) => k + '=' + encodeURIComponent(o[k]))
					.join('&')
				if (qs) return 'https://next.laide.net.cn/h5/#/pages/oauth-callback/oauth-callback?' + qs
				// 没有 query 时直接读 location
				// #ifdef H5
				try {
					return window.location.href
				} catch (e) {}
				// #endif
				return ''
			},
			async handle(options) {
				const url = this.fullUrl(options)
				const cb = parseCallback(url)
				if (!cb) {
					this.status = 'failed'
					this.errMsg = $t('oauthCallback.badCallback')
					return
				}
				if (cb.error) {
					this.status = 'failed'
					this.errMsg = cb.errorDescription || cb.error
					return
				}
				try {
					const r = await completeAuth(url)
					if (r && r.ok) {
						this.status = 'ok'
						this.accountName = (r.account && r.account.displayName) || ''
						// 清掉 URL 里的授权码，避免留在历史记录里
						// #ifdef H5
						try {
							history.replaceState(null, '', '/h5/#/pages/oauth-callback/oauth-callback')
						} catch (e) {}
						// #endif
					} else {
						this.status = 'failed'
						this.errMsg = (r && r.msg) || $t('oauthCallback.failed')
					}
				} catch (e) {
					this.status = 'failed'
					this.errMsg = (e && e.message) || $t('oauthCallback.failed')
				}
			},
			goBack() {
				uni.redirectTo({ url: '/pages/raillog/raillog' })
			}
		}
	}
</script>

<style lang="scss">
	.page {
		min-height: 100vh;
		background: var(--bg);
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0 24px;
		box-sizing: border-box;
	}
	.box { width: 100%; max-width: 360px; text-align: center; }
	.state {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}
	.icon { font-size: 44px; color: var(--theme); }
	.icon.ok { color: #34A853; }
	.icon.err { color: #D92B2B; }
	.title { font-size: 16px; font-weight: 600; color: var(--text); }
	.sub { font-size: 13px; color: var(--secondary); }
	.btn {
		margin-top: 10px;
		padding: 11px 32px;
		border-radius: 12px;
		background: var(--theme);
		color: #fff;
		font-size: 15px;
		font-weight: 600;
	}
</style>
