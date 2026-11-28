<template>
	<view class="page" :style="themeStyle">
		<!-- 地图区：web-view 在 App 端是原生层，会盖住任何悬浮元素，
		     所以车站卡片必须放在它下方（正常文档流），不能做悬浮 -->
		<view class="map-area">
			<amap-view
				v-if="hasCoord"
				:lng="lng"
				:lat="lat"
				:title="name"
				:zoom="zoom"
				height="100%"
			/>
			<view class="map-empty" v-else>
				<i class="fas fa-location-dot"></i>
				<text>暂无坐标</text>
			</view>
		</view>

		<!-- 底部车站卡片 -->
		<view class="station-card">
			<view class="card-head">
				<text class="card-name">{{ name || $t('station.mapTitle') }}</text>
				<text class="card-tag" v-if="telecode">{{ telecode }}</text>
			</view>
			<view class="card-row" v-if="address">
				<i class="fas fa-location-dot row-icon"></i>
				<text class="row-text">{{ address }}</text>
			</view>
			<view class="card-row" v-if="hasCoord">
				<i class="fas fa-crosshairs row-icon"></i>
				<text class="row-text">{{ coordText }}</text>
			</view>
			<view class="card-row" v-if="areaText">
				<i class="fas fa-layer-group row-icon"></i>
				<text class="row-text">{{ areaText }}</text>
			</view>
			<view class="card-actions" v-if="hasCoord">
				<view class="act-btn" @tap="copyCoord">
					<i class="fas fa-copy"></i>
					<text>复制坐标</text>
				</view>
				<view class="act-btn" @tap="navTo">
					<i class="fas fa-diamond-turn-right"></i>
					<text>导航</text>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
	/**
	 * 全屏地图页
	 *
	 * 为什么地图要单独开一页：
	 * App 端 <web-view> 是原生组件，渲染在独立原生层，不参与文档流。
	 * 嵌在可滚动的列表里会出现「位置固定不动、滚动后标注丢失、
	 * 点击无法穿透」等问题，所以把可交互地图放进独立页面，
	 * 列表里只留一张静态缩略图做入口。
	 */
	export default {
		data() {
			return {
				name: '',
				telecode: '',
				address: '',
				lng: 0,
				lat: 0,
				zoom: 16,
				areaText: ''
			}
		},
		computed: {
			hasCoord() {
				return !!this.lng && !!this.lat
			},
			coordText() {
				if (!this.hasCoord) return ''
				return this.lng.toFixed(5) + ', ' + this.lat.toFixed(5)
			}
		},
		onLoad(options) {
			const o = options || {}
			const dec = (v) => {
				if (!v) return ''
				try { return decodeURIComponent(v) } catch (e) { return String(v) }
			}
			this.name = dec(o.name)
			this.telecode = dec(o.telecode)
			this.address = dec(o.address)
			this.areaText = dec(o.area)
			this.lng = Number(o.lng) || 0
			this.lat = Number(o.lat) || 0
			this.zoom = Number(o.zoom) || 16
			if (this.name) uni.setNavigationBarTitle({ title: this.name })
		},
		methods: {
			copyCoord() {
				uni.setClipboardData({
					data: this.lng + ',' + this.lat,
					success: () => uni.showToast({ title: '已复制', icon: 'none' })
				})
			},
			/** 调起系统地图导航（App 走高德，其他端复制坐标） */
			navTo() {
				const nm = encodeURIComponent(this.name || '目的地')
				// #ifdef APP-PLUS
				try {
					plus.runtime.openURL(
						'androidamap://viewMap?sourceApplication=railkale&poiname=' + nm +
						'&lat=' + this.lat + '&lon=' + this.lng + '&dev=0',
						() => uni.showToast({ title: '未安装高德地图', icon: 'none' })
					)
					return
				} catch (e) {}
				// #endif
				uni.setClipboardData({
					data: this.lng + ',' + this.lat,
					success: () => uni.showToast({ title: '坐标已复制', icon: 'none' })
				})
			}
		}
	}
</script>

<style lang="scss">
	.page {
		display: flex;
		flex-direction: column;
		width: 100%;
		height: 100vh;
		background: var(--bg);
		box-sizing: border-box;
	}
	/* 地图占满剩余高度，卡片在下方独立占位，二者不重叠 */
	.map-area {
		position: relative;
		flex: 1;
		min-height: 200px;
		background: #eef1f5;
		overflow: hidden;
	}
	.map-empty {
		position: absolute;
		top: 0; left: 0; right: 0; bottom: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 8px;
		color: var(--secondary);
		font-size: 13px;
		i { font-size: 26px; opacity: .5; }
	}
	.station-card {
		flex: 0 0 auto;
		background: var(--card);
		border-radius: 16px 16px 0 0;
		padding: 16px 18px calc(14px + env(safe-area-inset-bottom));
		box-shadow: 0 -4px 20px rgba(0, 0, 0, .08);
	}
	.card-head {
		display: flex;
		align-items: baseline;
		gap: 8px;
		margin-bottom: 10px;
	}
	.card-name {
		font-size: 18px;
		font-weight: 600;
		color: var(--text);
	}
	.card-tag {
		font-size: 12px;
		color: var(--secondary);
		background: var(--bg);
		padding: 2px 7px;
		border-radius: 5px;
	}
	.card-row {
		display: flex;
		align-items: flex-start;
		gap: 9px;
		margin-top: 7px;
	}
	.row-icon {
		font-size: 13px;
		color: var(--theme-text);
		margin-top: 2px;
		flex: 0 0 13px;
	}
	.row-text {
		font-size: 13px;
		line-height: 1.5;
		color: var(--secondary);
		flex: 1;
	}
	.card-actions {
		display: flex;
		gap: 10px;
		margin-top: 14px;
	}
	.act-btn {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		height: 38px;
		border-radius: 10px;
		background: var(--bg);
		font-size: 13px;
		color: var(--theme-text);
		i { font-size: 13px; }
	}
</style>
