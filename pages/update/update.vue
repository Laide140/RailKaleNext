<template>
	<view class="page" :style="themeStyle">

		<!-- 当前版本 -->
		<view class="head-card">
			<view class="head-left">
				<text class="head-label">{{ $t('settings.versionCurrent') }}</text>
				<text class="head-ver">{{ curName }} <text class="head-code">({{ curCode }})</text></text>
			</view>
			<view class="head-right" v-if="latest">
				<text class="head-label">{{ $t('update.latest') }}</text>
				<text class="head-ver latest">{{ latest.verName }}</text>
			</view>
		</view>

		<!-- 加载中 / 失败 -->
		<view class="state-tip" v-if="loading">{{ $t('update.checking') }}</view>
		<view class="state-tip error" v-else-if="errorText">
			{{ errorText }}
			<text class="retry" @tap="load">{{ $t('common.retry') }}</text>
		</view>

		<!-- 新版列表 -->
		<template v-else>
			<view class="section" v-if="newVersions.length">
				<text class="section-title">{{ $t('update.available') }}</text>
				<view class="ver-card" v-for="v in newVersions" :key="v.ver">
					<view class="ver-head">
						<text class="ver-name">{{ v.verName }}</text>
						<text class="ver-badge new" v-if="v.ver === latestVerCode">{{ $t('settings.versionLatest') }}</text>
					</view>
					<text class="ver-log">{{ v.changeLog || $t('settings.versionNoLog') }}</text>
					<app-button
						class="ver-btn"
						:class="{ disabled: actionOf(v) === 'none', running: isBusy(v) }"
						:disabled="actionOf(v) === 'none' || isBusy(v)"
						@tap="onAction(v)"
					>
						<text v-if="isBusy(v)">{{ busyText }}</text>
						<text v-else-if="actionOf(v) === 'install'">{{ $t('update.install') }}</text>
						<text v-else-if="actionOf(v) === 'store'">{{ $t('update.store') }}</text>
						<text v-else-if="actionOf(v) === 'download'">{{ $t('update.download') }}</text>
						<text v-else>{{ iosMode ? $t('update.iosOnly') : $t('update.unsupported') }}</text>
					</app-button>
					<view class="ver-progress" v-if="isBusy(v)">
						<view class="ver-progress-bar" :style="{ width: progress + '%' }"></view>
					</view>
				</view>
			</view>

			<view class="empty-tip" v-else>{{ $t('update.upToDate') }}</view>

			<!-- 当前版本 + 历史版本：iOS 下均为不可点击卡片 -->
			<view class="section">
				<text class="section-title">{{ $t('settings.versionCurrent') }}</text>
				<view class="ver-card now">
					<view class="ver-head">
						<text class="ver-name">{{ currentEntry.verName }}</text>
						<text class="ver-badge now">{{ $t('settings.versionInUse') }}</text>
					</view>
					<text class="ver-log">{{ currentEntry.changeLog || $t('settings.versionInUse') }}</text>
				</view>
			</view>

			<view class="section" v-if="oldVersions.length">
				<text class="section-title">{{ $t('update.history') }}</text>
				<view class="ver-card old" v-for="v in oldVersions" :key="v.ver">
					<view class="ver-head">
						<text class="ver-name">{{ v.verName }}</text>
						<text class="ver-badge old">{{ $t('update.badgeOld') }}</text>
					</view>
					<text class="ver-log">{{ v.changeLog || $t('settings.versionNoLog') }}</text>
					<!-- iOS：旧版一律不可点击 -->
					<view class="ver-btn disabled" v-if="iosMode">{{ $t('update.iosNoOld') }}</view>
					<app-button
						class="ver-btn"
						v-else
						:class="{ disabled: actionOf(v) === 'none' }"
						:disabled="actionOf(v) === 'none'"
						@tap="onAction(v)"
					>{{ $t('update.download') }}</app-button>
				</view>
			</view>

			<text class="foot-tip" v-if="iosMode">iOS 版通过 App Store 分发，只能更新到最新版本：其它版本仅作展示，无法安装。</text>
		</template>
		<app-toast ref="toast" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import {
		currentPlatform, currentVersionCode, currentVersionName, isIOS, isUpdateSupported,
		loadUpdateList, installUrl, versionAction, downloadAndInstall, downloadOnly, openStore
	} from '@/common/update.js'

	export default {
		data() {
			return {
				loading: true,
				errorText: '',
				list: [],
				curCode: 0,
				curName: '',
				// 下载状态
				busyVer: 0,
				progress: 0,
				busyText: ''
			}
		},
		computed: {
			iosMode() {
				return isIOS()
			},
			latest() {
				return this.list[0] || null
			},
			latestVerCode() {
				return this.list[0] ? this.list[0].ver : 0
			},
			/** 比当前版本新的版本（新→旧） */
			newVersions() {
				return this.list.filter((v) => v.ver > this.curCode)
			},
			/** 当前版本这一条（接口里通常没有，用本地版本信息补一条） */
			currentEntry() {
				if (this.list.some((v) => v.ver === this.curCode)) {
					return this.list.find((v) => v.ver === this.curCode)
				}
				return { ver: this.curCode, verName: this.curName, changeLog: '', app: {}, _self: true }
			},
			/** 比当前版本旧的版本（新→旧） */
			oldVersions() {
				return this.list.filter((v) => v.ver < this.curCode)
			}
		},
		onLoad() {
			// H5 不需要应用内更新（刷新页面即可拿到最新版），整个功能移除：
			// 直接退回上一页，避免用户通过直链进入看到判断不了的版本信息。
			if (!isUpdateSupported()) {
				this.toast($t('msg.h5NoUpdate'))
				setTimeout(() => {
					const pages = getCurrentPages()
					if (pages.length > 1) uni.navigateBack()
					else uni.reLaunch({ url: '/pages/home/home' })
				}, 800)
				return
			}
			this.curCode = currentVersionCode()
			this.curName = currentVersionName() || '—'
			this.load()
		},
		methods: {
			async load() {
				this.loading = true
				this.errorText = ''
				try {
					this.list = await loadUpdateList()
				} catch (e) {
					this.errorText = $t('msg.updateCheckFailed')
				} finally {
					this.loading = false
				}
			},
			actionOf(v) {
				return versionAction(v, this.curCode, currentPlatform())
			},
			isBusy(v) {
				return this.busyVer === v.ver
			},
			async onAction(v) {
				if (this.busyVer) return
				const act = this.actionOf(v)
				if (act === 'none') return
				const url = installUrl(v)
				if (act === 'store') {
					openStore(url)
					return
				}
				this.busyVer = v.ver
				this.progress = 0
				this.busyText = act === 'install' ? $t('msg.downloadPreparing') : $t('msg.downloadPreparing')
				const hooks = {
					onProgress: (p) => {
						this.progress = p
						this.busyText = '下载中 ' + p + '%'
					},
					onState: (t) => {
						this.busyText = t
					}
				}
				try {
					if (act === 'install') {
						await downloadAndInstall(url, hooks)
						this.toast($t('msg.installOpened'), 'none', 2600)
					} else {
						const path = await downloadOnly(url, hooks)
						this.toast('已下载到：' + path, 'none', 3200)
					}
				} catch (e) {
					this.toast((e && e.message) || $t('msg.operationFailed'))
				} finally {
					this.busyVer = 0
					this.progress = 0
					this.busyText = ''
				}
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

	.head-card {
		display: flex;
		align-items: center;
		justify-content: space-between;
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 16px;
	}
	.head-left, .head-right { display: flex; flex-direction: column; gap: 4px; }
	.head-right { align-items: flex-end; }
	.head-label { font-size: 12px; color: var(--secondary); }
	.head-ver { font-size: 20px; font-weight: 700; color: var(--label); }
	.head-ver.latest { color: var(--theme-text); }
	.head-code { font-size: 13px; font-weight: 400; color: var(--secondary); }

	.state-tip {
		text-align: center;
		padding: 40px 0;
		color: var(--secondary);
		font-size: 14px;
	}
	.state-tip.error { color: #D64545; }
	.retry {
		margin-left: 8px;
		color: var(--theme-text);
		text-decoration: underline;
	}

	.section { margin-bottom: 20px; }
	.section-title {
		display: block;
		font-size: 13px;
		color: var(--secondary);
		margin: 0 0 10px 4px;
	}

	.ver-card {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 12px;
	}
	.ver-card.old { opacity: 0.92; }
	/* 当前版本卡片：弱化显示，明确不可操作 */
	.ver-card.now {
		background: var(--card2, #f8f8fa);
		border: 1px solid var(--separator, rgba(60,60,67,0.08));
	}
	.ver-badge.now { background: rgba(142, 142, 147, 0.15); color: var(--secondary); }
	/* iOS 下的禁用按钮（用 view 渲染，避免 button 在 iOS 上的默认样式） */
	view.ver-btn.disabled {
		background: var(--fill);
		color: var(--secondary);
		line-height: 42px;
		text-align: center;
	}
	.ver-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	.ver-name { font-size: 17px; font-weight: 700; color: var(--label); }
	.ver-badge {
		font-size: 11px;
		padding: 2px 8px;
		border-radius: 6px;
		font-weight: 600;
	}
	.ver-badge.new { background: var(--theme-soft); color: var(--theme-text); }
	.ver-badge.old { background: rgba(142, 142, 147, 0.15); color: var(--secondary); }

	.ver-log {
		display: block;
		font-size: 13px;
		line-height: 1.6;
		color: #4B5563;
		white-space: pre-wrap;
		margin-bottom: 14px;
	}

	.ver-btn {
		width: 100%;
		height: 42px;
		line-height: 42px;
		border-radius: 10px;
		background: var(--theme);
		color: #fff;
		font-size: 14px;
		font-weight: 600;
		border: none;
		padding: 0;
	}
	.ver-btn::after { border: none; }
	.ver-btn.disabled {
		background: var(--fill);
		color: var(--secondary);
	}
	.ver-btn.running { background: var(--theme-strong); }

	.ver-progress {
		margin-top: 10px;
		height: 4px;
		border-radius: 2px;
		background: var(--fill);
		overflow: hidden;
	}
	.ver-progress-bar {
		height: 100%;
		background: var(--theme);
		transition: width 0.2s ease;
	}

	.empty-tip {
		text-align: center;
		padding: 36px 0;
		color: var(--secondary);
		font-size: 14px;
	}
	.foot-tip {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		line-height: 1.6;
		padding: 4px 4px 20px;
	}
</style>
