<template>
	<view class="amap-box" :style="boxStyle">
		<web-view
			v-if="src"
			:src="src"
			class="amap-web"
			@message="onMessage"
		></web-view>
		<view class="amap-empty" v-if="!valid">
			<text>{{ emptyText }}</text>
		</view>
	</view>
</template>

<script>
	import { getKey } from '@/common/keys.js'

	/**
	 * 高德地图（web-view 内嵌 JS API）
	 *
	 * 关键设计：src 只在挂载时构建一次，之后不再变化。
	 *
	 * src 一变 web-view 就会整体重载，表现为「marker 丢失、画面闪烁、
	 * 用户拖动后被打回原位」。所以坐标与标注的后续更新一律走 evalJS
	 * 注入，让内嵌页自己改，地图实例和用户的拖动/缩放状态都不受影响。
	 *
	 * @property {number} lng      中心经度
	 * @property {number} lat      中心纬度
	 * @property {string} title    标注标题（站名）
	 * @property {number} zoom     初始缩放，默认 16
	 * @property {string} height   容器高度，默认 200px
	 */
	export default {
		name: 'amap-view',
		props: {
			lng: { type: [Number, String], default: 0 },
			lat: { type: [Number, String], default: 0 },
			title: { type: String, default: '' },
			zoom: { type: [Number, String], default: 16 },
			height: { type: String, default: '200px' }
		},
		data() {
			return {
				src: '',
				emptyText: '暂无坐标'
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
			// 坐标变化只更新标注位置，不重建 src
			lng() { this.pushMarker() },
			lat() { this.pushMarker() },
			title() { this.pushMarker() }
		},
		mounted() {
			this.buildSrc()
		},
		methods: {
			/** 只在挂载时构建一次，避免 web-view 重载 */
			buildSrc() {
				if (!this.valid) return
				const key = getKey('amap_js')
				const sec = getKey('amap_sec')
				if (!key) {
					this.emptyText = '未配置地图密钥'
					return
				}
				const q = [
					'key=' + encodeURIComponent(key),
					'sec=' + encodeURIComponent(sec),
					'lng=' + Number(this.lng),
					'lat=' + Number(this.lat),
					'zoom=' + (Number(this.zoom) || 16),
					'title=' + encodeURIComponent(this.title || '')
				]
				const qs = q.join('&')
				// #ifdef H5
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

			/**
			 * 把新坐标推给内嵌页
			 *
			 * 不重载页面，内嵌页自己移动已有标注，
			 * 因此用户当前的地图视角不会被重置。
			 */
			pushMarker() {
				if (!this.src || !this.valid) return
				const payload = JSON.stringify({
					lng: Number(this.lng),
					lat: Number(this.lat),
					title: this.title || ''
				})
				const code = 'window.__setMarker && window.__setMarker(' + payload + ')'

				// #ifdef APP-PLUS
				try {
					const pages = getCurrentPages()
					const page = pages[pages.length - 1]
					const pageWv = page && page.$getAppWebview && page.$getAppWebview()
					const list = pageWv && pageWv.children ? pageWv.children() : []
					for (const wv of list) {
						if (wv && wv.evalJS) {
							wv.evalJS(code)
							return
						}
					}
				} catch (e) {}
				// #endif

				// #ifdef H5
				try {
					const ifr = document.querySelector('.amap-web iframe, iframe.amap-web')
					if (ifr && ifr.contentWindow) ifr.contentWindow.eval(code)
				} catch (e) {}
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
	}
	.amap-web {
		width: 100%;
		height: 100%;
		display: block;
	}
	.amap-empty {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: center;
		justify-content: center;
		font-size: 13px;
		color: var(--secondary);
	}
</style>
