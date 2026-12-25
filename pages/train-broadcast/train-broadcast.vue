<template>
	<view class="broadcast" :style="themeStyle">

		<!-- 音源选择 -->
		<view class="section">
			<text class="section-title">{{ $t('broadcast.source') }}</text>
			<!-- 音源分段控件：胶囊滑块平滑滑动 -->
			<slide-tabs
				class="source-seg"
				variant="seg"
				bar-only
				:items="sourceItems"
				:value="sourceIndex"
				@change="onSourceChange"
			/>
		</view>

		<!-- 快捷广播语 -->
		<view class="section">
			<text class="section-title">{{ $t('broadcast.quickPhrases') }}</text>
			<scroll-view class="pills-scroll" scroll-x show-scrollbar="false">
				<view class="pills-row">
					<view class="pill" v-for="(item, i) in presets" :key="i" @click="selectPreset(item)">
						<text>{{ item.label }}</text>
					</view>
				</view>
			</scroll-view>
		</view>

		<!-- 输入区 -->
		<view class="input-card">
			<textarea
				class="broadcast-input"
				v-model="text"
				:placeholder="$t('broadcast.placeholder')"
				:maxlength="500"
				auto-height
			/>
			<view class="input-footer">
				<text class="char-count">{{ text.length }}/500</text>
				<text class="clear-btn" v-if="text" @click="text = ''">{{ $t('common.clear') }}</text>
			</view>
		</view>

		<!-- 播放状态 -->
		<view class="play-section">
			<app-button class="play-btn" :class="{ playing: isPlaying }" @tap="togglePlay" :disabled="!text.trim() || loading">
				<template v-if="loading">
					<i class="fas fa-spinner fa-pulse" style="font-size: 22px;"></i>
				</template>
				<template v-else-if="isPlaying">
					<i class="fas fa-stop" style="font-size: 22px;"></i>
				</template>
				<template v-else>
					<i class="fas fa-play" style="font-size: 22px; margin-left: 3px;"></i>
				</template>
			</app-button>

			<view class="play-status" v-if="statusText">
				<view class="status-dot" :class="{ active: isPlaying, error: isError }"></view>
				<text class="status-text" :class="{ error: isError }">{{ statusText }}</text>
			</view>
		</view>
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getTrainBroadcastUrl, getTypedBroadcastUrl } from '@/service/api.js'
	import SlideTabs from '@/components/slide-tabs/slide-tabs.vue'

	const PRESETS = [
		{ label: '广铁U彩', text: '广铁U彩提示您，前方到站是：广州南站，请下车的乘客提前做好下车准备。' },
		{ label: '抢铁U彩', text: '叮咚，抢铁U彩吓死您，前方到站是：抢州南站。请下车的乘客配合我们抢钱。' },
		{ label: '十八号线', text: '本次列车终点站为，万顷沙。下一站，番禺广场。' },
	]

	export default pageAsComponent({
		components: { SlideTabs },
		computed: {
			sourceItems() {
				return [
					{ key: 'yicheng', label: '易程' },
					{ key: 'beihai', label: '北海' },
					{ key: 'jingzhang', label: '京张' },
					{ key: 'xunfei', label: '广铁（讯飞）' }
				]
			},
			sourceIndex() {
				const i = this.sourceItems.findIndex(x => x.key === this.source)
				return i < 0 ? 0 : i
			}
		},
		data() {
			return {
				presets: PRESETS,
				text: '',
				source: 'yicheng',
				isPlaying: false,
				loading: false,
				isError: false,
				statusText: '',
				audioContext: null,
			}
		},
		onUnload() {
			this.destroyAudio()
		},
		methods: {
			onSourceChange(i) {
				const item = this.sourceItems[i]
				if (!item || item.key === this.source) return
				this.source = item.key
				if (this.isPlaying) this.stopPlay()
			},

			selectPreset(item) {
				this.text = item.text
				this.isError = false
			},
			async togglePlay() {
				if (this.isPlaying) {
					this.stopPlay()
					return
				}
				await this.startPlay()
			},
			async startPlay() {
				if (!this.text.trim()) return
				this.loading = true
				this.isError = false
				this.statusText = $t('msg.requesting')

				try {
					this.destroyAudio()

					const content = this.text.trim()
					const url = this.source === 'xunfei'
						? getTrainBroadcastUrl(content)
						: getTypedBroadcastUrl(content, this.source)

					const tempPath = await new Promise((resolve, reject) => {
						uni.downloadFile({
							url: url,
							success: (res) => {
								if (res.statusCode === 200) resolve(res.tempFilePath)
								else reject(new Error('HTTP ' + res.statusCode))
							},
							fail: reject
						})
					})

					this.playFromFile(tempPath)
				} catch (err) {
					console.error($t('msg.ttsRequestFailed'), err)
					this.loading = false
					this.isError = true
					this.statusText = $t('msg.requestFailed')
				}
			},
			playFromFile(filePath) {
				const audio = uni.createInnerAudioContext()
				audio.src = filePath
				audio.autoplay = true
				try { audio.obeyMuteSwitch = false } catch (e) { /* 部分平台不支持，忽略 */ }

				audio.onPlay(() => {
					this.loading = false
					this.isPlaying = true
					this.isError = false
					this.statusText = $t('msg.playing')
				})

				audio.onEnded(() => {
					this.isPlaying = false
					this.isError = false
					this.statusText = $t('msg.playFinished')
					setTimeout(() => {
						if (!this.isPlaying && !this.isError) this.statusText = ''
					}, 2000)
				})

				audio.onError((e) => {
					console.error($t('msg.ttsPlayError'), JSON.stringify(e))
					this.loading = false
					this.isPlaying = false
					this.isError = true
					this.statusText = $t('msg.playFailed')
				})

				audio.onStop(() => {
					this.isPlaying = false
				})

				this.audioContext = audio
			},
			stopPlay() {
				if (this.audioContext) {
					this.audioContext.stop()
					this.audioContext.destroy()
					this.audioContext = null
				}
				this.isPlaying = false
				this.loading = false
				this.isError = false
				this.statusText = $t('msg.stopped')
				setTimeout(() => {
					if (!this.isPlaying) this.statusText = ''
				}, 1500)
			},
			destroyAudio() {
				if (this.audioContext) {
					this.audioContext.destroy()
					this.audioContext = null
				}
			}
		}
	})
</script>

<style lang="scss">
	.broadcast {
		padding: 0 20px 40px;
		background: #f2f2f7;
		min-height: 100vh;
	}

	/* ===== Section ===== */
	.section { margin-bottom: 20px; }
	.section-title {
		font-size: 13px;
		font-weight: 600;
		color: #8e8e93;
		text-transform: uppercase;
		letter-spacing: 0.5px;
		margin-bottom: 8px;
		padding-left: 4px;
	}

	/* ===== Segmented Control ===== */
	.segmented-control {
		display: flex;
		background: rgba(120,120,128,0.12);
		border-radius: 9px;
		padding: 2px;
	}

	.seg-item {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 6px 0;
		border-radius: 7px;
		font-size: 13px;
		font-weight: 600;
		color: #8e8e93;
		transition: all 0.25s;

		&.active {
			background: #fff;
			color: #007aff;
			box-shadow: 0 1px 3px rgba(0,0,0,0.08);
		}
	}

	.source-baidu .seg-item.active { color: #2932e1; }

	/* ===== Preset Pills ===== */
	.pills-scroll {
		overflow: hidden;
		white-space: nowrap;
		margin: 0 -4px;
	}
	.pills-row {
		display: inline-flex;
		gap: 8px;
		padding: 2px 4px;
	}
	.pill {
		display: inline-flex;
		align-items: center;
		padding: 7px 14px;
		background: #e5e5ea;
		border-radius: 8px;
		font-size: 15px;
		font-weight: 500;
		color: #1c1c1e;
		letter-spacing: 0.2px;
		line-height: 1.3;
		transition: opacity 0.15s;

		&:active { opacity: 0.5; }
	}

	/* ===== Input Card ===== */
	.input-card {
		background: #fff;
		border-radius: 12px;
		overflow: hidden;
		margin-bottom: 24px;
	}

	.broadcast-input {
		width: 100%;
		min-height: 120px;
		padding: 16px 16px 8px;
		font-size: 17px;
		color: #1c1c1e;
		line-height: 1.6;
		background: transparent;
		box-sizing: border-box;
		border: none;
		outline: none;
	}

	.input-footer {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 4px 16px 10px;
	}

	.char-count { font-size: 12px; color: #c6c6c8; }
	.clear-btn { font-size: 15px; color: #007aff; font-weight: 500; }
	.source-baidu .clear-btn { color: #2932e1; }

	/* ===== Play Section ===== */
	.play-section {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}

	.play-btn {
		width: 64px;
		height: 64px;
		border-radius: 32px;
		background: #007aff;
		color: #fff;
		font-size: 26px;
		border: none;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 0;
		transition: transform 0.2s, background 0.2s;
		box-shadow: none;

		&.playing {
			background: #ff3b30;
		}

		&:active {
			transform: scale(1.12);
		}

		&[disabled] {
			opacity: 0.3;
		}

		i { font-style: normal; }
	}

	.source-baidu .play-btn:not(.playing) { background: #2932e1; }

	.play-status {
		display: flex;
		align-items: center;
		gap: 6px;
		height: 20px;
	}

	.status-dot {
		width: 6px;
		height: 6px;
		border-radius: 3px;
		background: transparent;

		&.active {
			background: #007aff;
			animation: dot-pulse 1s ease-in-out infinite;
		}
		&.error { background: #ff3b30; }
	}

	.source-baidu .status-dot.active { background: #2932e1; }

	@keyframes dot-pulse {
		0%, 100% { opacity: 1; }
		50%      { opacity: 0.3; }
	}

	.status-text {
		font-size: 14px;
		color: #007aff;
		font-weight: 500;

		&.error { color: #ff3b30; }
	}

	.source-baidu .status-text:not(.error) { color: #2932e1; }
</style>
