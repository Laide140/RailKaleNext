<template>
	<view class="awp">
		<view class="awp-mask awp-mask-top"></view>
		<view class="awp-mask awp-mask-bottom"></view>
		<view class="awp-indicator" :style="indicatorStyle"></view>
		<view class="awp-cols">
			<view
				class="awp-col"
				v-for="(col, ci) in columns"
				:key="ci"
				@touchstart.stop="onTouchStart($event, ci)"
				@touchmove.stop.prevent="onTouchMove($event, ci)"
				@touchend.stop="onTouchEnd($event, ci)"
				@touchcancel.stop="onTouchEnd($event, ci)"
			>
				<view class="awp-track" :style="trackStyle(ci)">
					<view
						class="awp-item"
						v-for="(item, ii) in col"
						:key="ii"
						:class="{ active: (value[ci] || 0) === ii }"
						@tap="select(ci, ii)"
					>
						<text class="awp-text">{{ item.label !== undefined ? item.label : item }}</text>
					</view>
				</view>
			</view>
		</view>
	</view>
</template>

<script>
	/**
	 * 自绘滚轮选择器，替代 uni <picker-view> / <picker-view-column>
	 * 支持触摸拖动 + 点击选项；列数据为 [ [{label,value}, ...], ... ]。
	 * 事件参数与 picker-view 相同：{ detail: { value: indexes } }
	 */
	const ITEM_H = 44
	export default {
		name: 'app-wheel-picker',
		props: {
			columns: { type: Array, default: () => [] },
			value: { type: Array, default: () => [] },
			indicatorStyle: { type: String, default: '' }
		},
		data() {
			return { drag: null, _moved: false, _suppressTap: 0 }
		},
		methods: {
			indexOf(ci) { return Math.max(0, Math.min(this.columns[ci] ? this.columns[ci].length - 1 : 0, Number(this.value[ci]) || 0)) },
			trackStyle(ci) {
				const h = ITEM_H
				const pad = 2 * h
				if (this.drag && this.drag.col === ci) {
					const offset = this.drag.currentY - this.drag.startY
					return { transform: 'translateY(' + (pad - this.drag.startIndex * h + offset) + 'px)', transition: 'none' }
				}
				return { transform: 'translateY(' + (pad - this.indexOf(ci) * h) + 'px)', transition: 'transform .2s cubic-bezier(.22,.61,.36,1)' }
			},
			onTouchStart(e, ci) {
				const t = e.touches && e.touches[0]
				if (!t) return
				this._moved = false
				this.drag = { col: ci, startY: t.clientY, currentY: t.clientY, startIndex: this.indexOf(ci) }
			},
			onTouchMove(e, ci) {
				if (!this.drag || this.drag.col !== ci) return
				const t = e.touches && e.touches[0]
				if (!t) return
				if (Math.abs(t.clientY - this.drag.startY) > 2) this._moved = true
				this.drag.currentY = t.clientY
			},
			onTouchEnd(e, ci) {
				if (!this.drag || this.drag.col !== ci) return
				const d = this.drag
				this.drag = null
				if (this._moved) this._suppressTap = Date.now() + 220
				const delta = Math.round((d.startY - d.currentY) / ITEM_H)
				const col = this.columns[ci] || []
				const ni = Math.max(0, Math.min(col.length - 1, d.startIndex + delta))
				if (ni !== d.startIndex) this.emitIndex(ci, ni)
			},
			select(ci, ii) {
				if (Date.now() < this._suppressTap) return
				if (ii === this.indexOf(ci)) return
				this.emitIndex(ci, ii)
			},
			emitIndex(ci, ii) {
				const v = (this.value || []).slice()
				while (v.length < this.columns.length) v.push(0)
				v[ci] = ii
				this.$emit('change', { detail: { value: v } })
			}
		}
	}
</script>

<style lang="scss">
	.awp { position: relative; width: 100%; height: 216px; overflow: hidden; user-select: none; -webkit-user-select: none; }
	.awp-cols { display: flex; width: 100%; height: 100%; position: relative; z-index: 2; }
	.awp-col { flex: 1; height: 100%; overflow: hidden; position: relative; touch-action: none; }
	.awp-track { will-change: transform; }
	.awp-item { height: 44px; display: flex; align-items: center; justify-content: center; box-sizing: border-box; padding: 0 4px; color: var(--secondary, #888); }
	.awp-item.active { color: var(--label, #111); font-weight: 600; }
	.awp-text { font-size: 16px; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
	.awp-indicator { position: absolute; left: 0; right: 0; top: 88px; height: 44px; pointer-events: none; z-index: 1; box-sizing: border-box; }
	.awp-mask { position: absolute; left: 0; right: 0; height: 88px; z-index: 3; pointer-events: none; }
	.awp-mask-top { top: 0; background: linear-gradient(180deg, var(--card, #fff) 0%, rgba(255,255,255,0) 100%); }
	.awp-mask-bottom { bottom: 0; background: linear-gradient(0deg, var(--card, #fff) 0%, rgba(255,255,255,0) 100%); }
</style>
