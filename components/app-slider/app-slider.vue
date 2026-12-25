<template>
	<view
		class="app-slider"
		@touchstart.stop.prevent="onTouchStart"
		@touchmove.stop.prevent="onTouchMove"
		@touchend.stop="onTouchEnd"
		@touchcancel.stop="onTouchEnd"
	>
		<view class="app-slider-track" :style="{ backgroundColor: backgroundColor }">
			<view class="app-slider-fill" :style="{ width: pct + '%', backgroundColor: activeColor }"></view>
			<view
				class="app-slider-thumb"
				:style="{ left: pct + '%', width: size + 'px', height: size + 'px', borderColor: activeColor }"
			></view>
		</view>
	</view>
</template>

<script>
	/**
	 * 自绘滑块，替代 uni <slider>
	 * 支持触摸拖动、点击定位；鼠标拖动在 H5 下额外监听 document。
	 * 事件参数与 slider 相同：{ detail: { value } }
	 */
	export default {
		name: 'app-slider',
		props: {
			value: { type: Number, default: 0 },
			min: { type: Number, default: 0 },
			max: { type: Number, default: 100 },
			step: { type: Number, default: 1 },
			activeColor: { type: String, default: '#007aff' },
			backgroundColor: { type: String, default: '#e5e5ea' },
			blockSize: { type: [Number, String], default: 20 }
		},
		data() {
			return { inner: 0, dragging: false, _rect: null, _startX: 0, _moved: false, _suppressTap: 0 }
		},
		computed: {
			size() { return Number(this.blockSize) || 20 },
			pct() {
				const span = this.max - this.min
				if (!span) return 0
				return Math.max(0, Math.min(100, ((this.inner - this.min) / span) * 100))
			}
		},
		watch: {
			value: { immediate: true, handler(v) { this.inner = this.clamp(Number(v)) } }
		},
		mounted() {
			this.measure()
			// #ifdef H5
			this._mouseMove = (e) => {
				if (!this.dragging) return
				if (Math.abs(e.clientX - this._startX) > 2) this._moved = true
				this.updateFromX(e.clientX, false)
			}
			this._mouseUp = (e) => {
				if (!this.dragging) return
				this.dragging = false
				if (typeof e.clientX === 'number') this.updateFromX(e.clientX, true)
				else this.emitChange()
				if (this._moved) this._suppressTap = Date.now() + 200
			}
			this._mouseDown = (e) => {
				if (e.button !== undefined && e.button !== 0) return
				this.dragging = true
				this._moved = false
				this._startX = e.clientX
				this.ensureRect(() => this.updateFromX(e.clientX, false))
			}
			try {
				const el = this.$el
				if (el && el.addEventListener) el.addEventListener('mousedown', this._mouseDown)
				document.addEventListener('mousemove', this._mouseMove)
				document.addEventListener('mouseup', this._mouseUp)
			} catch (e) {}
			// #endif
		},
		beforeDestroy() {
			// #ifdef H5
			try {
				const el = this.$el
				if (el && el.removeEventListener) el.removeEventListener('mousedown', this._mouseDown)
				document.removeEventListener('mousemove', this._mouseMove)
				document.removeEventListener('mouseup', this._mouseUp)
			} catch (e) {}
			// #endif
		},
		methods: {
			clamp(v) {
				const n = Number(v)
				if (!isFinite(n)) return this.min
				const step = Number(this.step) || 0
				let x = Math.max(this.min, Math.min(this.max, n))
				if (step > 0) x = this.min + Math.round((x - this.min) / step) * step
				return Math.max(this.min, Math.min(this.max, Number(x.toFixed(4))))
			},
			measure() {
				// #ifdef H5
				try {
					const el = this.$el && this.$el.querySelector && this.$el.querySelector('.app-slider-track')
					if (el) {
						const r = el.getBoundingClientRect()
						this._rect = { left: r.left, width: r.width }
						return
					}
				} catch (e) {}
				// #endif
				try {
					uni.createSelectorQuery().in(this).select('.app-slider-track').boundingClientRect((r) => {
						if (r) this._rect = { left: r.left, width: r.width }
					}).exec()
				} catch (e) {}
			},
			ensureRect(cb) {
				if (this._rect && this._rect.width > 0) { cb(); return }
				this.measure()
				setTimeout(cb, 30)
			},
			valueFromX(x) {
				const r = this._rect
				if (!r || !r.width) return this.inner
				const ratio = Math.max(0, Math.min(1, (x - r.left) / r.width))
				return this.clamp(this.min + ratio * (this.max - this.min))
			},
			updateFromX(x, final) {
				const v = this.valueFromX(x)
				if (v !== this.inner) {
					this.inner = v
					this.$emit('changing', { detail: { value: v } })
				}
				if (final) this.emitChange()
			},
			emitChange() {
				this.$emit('change', { detail: { value: this.inner } })
			},
			onTouchStart(e) {
				const t = e.touches && e.touches[0]
				if (!t) return
				this.dragging = true
				this._moved = false
				this._startX = t.clientX
				this.ensureRect(() => this.updateFromX(t.clientX, false))
			},
			onTouchMove(e) {
				if (!this.dragging) return
				const t = e.touches && e.touches[0]
				if (!t) return
				if (Math.abs(t.clientX - this._startX) > 2) this._moved = true
				this.updateFromX(t.clientX, false)
			},
			onTouchEnd(e) {
				if (!this.dragging) return
				this.dragging = false
				const t = e.changedTouches && e.changedTouches[0]
				if (t && typeof t.clientX === 'number') this.updateFromX(t.clientX, true)
				else this.emitChange()
				if (this._moved) this._suppressTap = Date.now() + 200
			}
		}
	}
</script>

<style lang="scss">
	.app-slider { width: 100%; height: 34px; display: flex; align-items: center; padding: 0 10px; box-sizing: border-box; touch-action: none; cursor: pointer; }
	.app-slider-track { position: relative; flex: 1; height: 4px; border-radius: 2px; background: #e5e5ea; }
	.app-slider-fill { position: absolute; left: 0; top: 0; height: 100%; border-radius: 2px; }
	.app-slider-thumb { position: absolute; top: 50%; transform: translate(-50%, -50%); box-sizing: border-box; background: #fff; border: 2px solid #007aff; border-radius: 50%; box-shadow: 0 1px 5px rgba(0, 0, 0, .22); }
</style>
