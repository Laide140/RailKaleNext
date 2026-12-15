<template>
	<view class="force-mask" v-if="visible">
		<view class="force-box">
			<!-- 图标 -->
			<image class="force-icon" src="/static/icon_next.png" mode="aspectFit"></image>

			<!-- 名称 + 目标版本 -->
			<text class="force-name">{{ appName }}</text>
			<text class="force-ver" v-if="targetName">({{ targetName }})</text>

			<!-- 状态文字 -->
			<text class="force-tip">{{ tipText }}</text>

			<!-- 进度条 -->
			<view class="force-track">
				<view class="force-fill" :style="{ width: progress + '%' }"></view>
			</view>
			<text class="force-pct">{{ progress }}%</text>
		</view>
	</view>
</template>

<script>
	import { checkForceUpdate, downloadAndInstall, installUrl, currentVersionName } from '@/common/update.js'
	import pkg from '@/package.json'

	/**
	 * 强制更新遮罩
	 *
	 * 启动时检查版本列表的 strongPush 字段：
	 *   若当前平台被标记强推、且远端版本号 > 本地，则整屏遮罩接管界面，
	 *   后台自动下载安装包，下载完成后拉起系统安装器。
	 *
	 * 遮罩不提供关闭入口 —— 这是「强制」的含义。
	 */
	export default {
		data() {
			return {
				visible: false,
				progress: 0,
				tipText: '',
				targetName: '',
				appName: (pkg && pkg.displayName) || 'RailKale'
			}
		},
		mounted() {
			// 延后检查：不在启动关键路径上发请求，避免拖慢首屏
			// （版本接口超时 15s，阻塞启动会让冷启动明显变慢）
			setTimeout(() => this.run(), 1200)
		},
		methods: {
			async run() {
				let info = null
				try {
					info = await checkForceUpdate()
				} catch (e) {
					return  // 网络异常时静默失败，不打扰用户
				}
				if (!info) return

				this.targetName = info.verName || ''
				this.tipText = '正在自动更新...'
				this.visible = true

				const url = installUrl(info)
				if (!url) {
					this.tipText = '当前版本已停止支持，请到应用商店更新'
					return
				}

				try {
					await downloadAndInstall(url, {
						onProgress: (p) => { this.progress = p },
						onState: (t) => { this.tipText = t }
					})
					this.tipText = '正在安装…'
				} catch (e) {
					this.tipText = '更新失败，请检查网络后重启应用'
				}
			}
		}
	}
</script>

<style lang="scss">
	.force-mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		z-index: 99999;
		background: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
	}

	.force-box {
		width: 100%;
		padding: 0 48px;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.force-icon {
		width: 84px;
		height: 84px;
		border-radius: 20px;
	}

	.force-name {
		margin-top: 18px;
		font-size: 19px;
		font-weight: 600;
		color: #111827;
	}

	.force-ver {
		margin-top: 2px;
		font-size: 14px;
		color: #6b7280;
	}

	.force-tip {
		margin-top: 28px;
		font-size: 14px;
		color: #4b5563;
	}

	.force-track {
		margin-top: 14px;
		width: 100%;
		height: 6px;
		border-radius: 999px;
		background: rgba(59, 125, 216, 0.15);
		overflow: hidden;
	}

	.force-fill {
		height: 100%;
		border-radius: 999px;
		background: #3B7DD8;
		transition: width 0.25s ease;
	}

	.force-pct {
		margin-top: 10px;
		font-size: 13px;
		color: #3B7DD8;
		font-variant-numeric: tabular-nums;
	}
</style>
