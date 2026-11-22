<template>
	<view class="amap-box" :style="boxStyle">
		<web-view
			v-if="src"
			:src="src"
			class="amap-web"
			@message="onMessage"
		></web-view>
		<view class="amap-fallback" v-else-if="fallbackSrc">
			<image class="amap-static" :src="fallbackSrc" mode="aspectFill"></image>
		</view>
		<view class="amap-empty" v-else>
			<text>暂无坐标</text>
		</view>
	</view>
</template>

<script>
	import { getKey } from '@/common/keys.js'

	/**
	 * 高德地图（web-view 内嵌 JS API）
	 *
	 * 用真实地图替代静态图片：支持双指缩放、拖动、点击标注。
	 * H5 端 web-view 会退化成 iframe，同样可用；小程序端不支持 web-view 时
	 * 回退到静态地图图片。
	 *
	 * @property {number} lng      中心经度
	 * @property {number} lat      中心纬度
	 * @property {string} title    标注标题（站名 / 车次）
	 * @property {number} zoom     初始缩放，默认 16
	 * @property {string} mode     'station' | 'train'
	 * @property {Array}  points   列车轨迹点 [{lng,lat}]
	 * @property {string} height   容器高度，默认 200px
	 */
	export default {
		name: 'amap-view',
		props: {
			lng: { type: [Number, String], default: 0 },
			lat: { type: [Number, String], default: 0 },
			title: { type: String, default: '' },
			zoom: { type: [Number, String], default: 16 },
			mode: { type: String, default: 'station' },
			points: { type: Array, default: () => [] },
			height: { type: String, default: '200px' }
		},
		data() {
			return {
				src: '',
				fallbackSrc: ''
			}
		},
		computed: {
			boxStyle() {
				return 'height:' + this.height
			},
			/** 坐标是否有效 */
			valid() {
				const l = Number(this.lng)
				const a = Number(this.lat)
				return !isNaN(l) && !isNaN(a) && l !== 0 && a !== 0
			}
		},
		watch: {
			lng() { this.build() },
			lat() { this.build() },
			mode() { this.build() }
		},
		mounted() {
			this.build()
		},
		methods: {
			build() {
				if (!this.valid) {
					this.src = ''
					this.fallbackSrc = ''
					return
				}
				const key = getKey('amap_js')
				const sec = getKey('amap_sec')
				if (!key) {
					this.src = ''
					return
				}
				const q = [
					'key=' + encodeURIComponent(key),
					'sec=' + encodeURIComponent(sec),
					'lng=' + Number(this.lng),
					'lat=' + Number(this.lat),
					'zoom=' + Number(this.zoom) || 16,
					'mode=' + encodeURIComponent(this.mode),
					'title=' + encodeURIComponent(this.title || '')
				]
				if (this.points && this.points.length) {
					q.push('points=' + encodeURIComponent(JSON.stringify(this.points)))
				}
				const qs = q.join('&')
				// #ifdef H5
				// 走 baseURI 解析，部署在子路径下也不会命中域名根
				try {
					this.src = new URL('static/map.html', document.baseURI).href + '?' + qs
				} catch (e) {
					this.src = '/static/map.html?' + qs
				}
				// #endif
				// #ifndef H5
				this.src = '/static/map.html?' + qs
				// #endif
			},
			onMessage(e) {
				this.$emit('message', e)
			}
		}
	}
</script>

<style lang="scss">
	.amap-box {
		position: relative;
		width: 100%;
		border-radius: 12px;
		overflow: hidden;
		background: var(--bg);
		// web-view 是原生组件，需要显式尺寸
		-webkit-overflow-scrolling: touch;
	}
	.amap-web {
		width: 100%;
		height: 100%;
		display: block;
	}
	.amap-fallback,
	.amap-empty {
		width: 100%;
		height: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.amap-static { width: 100%; height: 100%; }
	.amap-empty { font-size: 13px; color: var(--secondary); }
</style>
