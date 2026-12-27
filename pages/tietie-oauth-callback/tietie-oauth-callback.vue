<template>
	<view class="page" :style="themeStyle">
		<view class="card">
			<view class="state" v-if="status === 'working'">
				<i class="fas fa-spinner fa-spin icon"></i>
				<text class="title">正在登录问铁铁…</text>
				<text class="sub">正在验证授权并同步额度</text>
			</view>
			<view class="state" v-else-if="status === 'ok'">
				<i class="fas fa-circle-check icon ok"></i>
				<text class="title">登录成功</text>
				<text class="sub">马上回到问铁铁</text>
			</view>
			<view class="state" v-else>
				<i class="fas fa-circle-exclamation icon err"></i>
				<text class="title">登录失败</text>
				<text class="sub" v-if="errMsg">{{ errMsg }}</text>
				<view class="btn" @tap="goAsk">返回问铁铁</view>
			</view>
		</view>
		<app-toast ref="toast" />
	</view>
</template>

<script>
	import { completeAuth } from '@/common/tietie-oauth.js'

	export default {
		data() {
			return { status: 'working', errMsg: '' }
		},
		onLoad(options) {
			this.handle(options)
		},
		methods: {
			fullUrl(options) {
				// #ifdef H5
				try { return window.location.href } catch (e) {}
				// #endif
				const o = options || {}
				const q = Object.keys(o).map(k => k + '=' + encodeURIComponent(o[k])).join('&')
				return 'railkale://oauth/tietie-callback' + (q ? '?' + q : '')
			},
			async handle(options) {
				const url = this.fullUrl(options)
				try {
					const r = await completeAuth(url)
					if (r && r.ok) {
						this.status = 'ok'
						// #ifdef H5
						try { history.replaceState(null, '', '/h5/#/pages/ask-tietie/ask-tietie') } catch (e) {}
						// #endif
						setTimeout(() => this.goAsk(), 500)
					} else {
						this.status = 'failed'
						this.errMsg = (r && r.msg) || '授权失败，请重试'
					}
				} catch (e) {
					this.status = 'failed'
					this.errMsg = (e && e.message) || '授权失败，请重试'
				}
			},
			goAsk() {
				uni.redirectTo({ url: '/pages/ask-tietie/ask-tietie' })
			}
		}
	}
</script>

<style lang="scss">
	.page { min-height: 100vh; background: var(--bg); display: flex; align-items: center; justify-content: center; padding: 24px; box-sizing: border-box; }
	.card { width: 100%; max-width: 360px; background: var(--card); border-radius: 24px; padding: 36px 24px; text-align: center; box-shadow: 0 12px 36px rgba(20, 30, 60, .08); }
	.state { display: flex; flex-direction: column; align-items: center; gap: 10px; }
	.icon { font-size: 40px; color: var(--theme-text); }
	.icon.ok { color: #12a150; }
	.icon.err { color: #d64545; }
	.title { font-size: 20px; font-weight: 700; color: var(--label); }
	.sub { font-size: 13px; color: var(--secondary); }
	.btn { margin-top: 14px; padding: 10px 26px; border-radius: 12px; background: var(--theme); color: #fff; font-size: 15px; font-weight: 600; }
</style>
