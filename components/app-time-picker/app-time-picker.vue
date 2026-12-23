<template>
	<view class="tp-mask" :class="{ md3: isGoogleTheme }" v-if="visible" @tap="onCancel" @touchmove.stop>
		<view class="tp-panel" @tap.stop="noop">
			<view class="tp-head">
				<view class="tp-head-btn" @tap="onCancel"><text :style="cancelTextStyle">{{ cancelText || $t('common.cancel') }}</text></view>
				<text class="tp-head-title">{{ title }}</text>
				<view class="tp-head-btn" @tap="onConfirm"><text :style="confirmTextStyle">{{ confirmText || $t('common.confirm') }}</text></view>
			</view>

			<!-- 时 / 分 两列滚轮 -->
			<view class="tp-body">
				<picker-view class="tp-view" :value="indexes" :indicator-style="indicatorStyle" @change="onChange">
					<picker-view-column>
						<view class="tp-cell" v-for="h in hours" :key="h"><text class="tp-cell-text">{{ pad(h) }} 时</text></view>
					</picker-view-column>
					<picker-view-column>
						<view class="tp-cell" v-for="m in minutes" :key="m"><text class="tp-cell-text">{{ pad(m) }} 分</text></view>
					</picker-view-column>
				</picker-view>
			</view>
		</view>
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	/**
	 * 时间选择器（时 / 分两列滚轮）
	 *
	 *   const v = await this.$refs.timePick.open({ value: '09:30' })
	 * 返回 '09:30'；取消返回 ''。
	 *
	 * 结构与 app-date-picker 完全一致，只是把年月日换成时分，
	 * 吸附行为直接复用 picker-view。
	 */
	function pad(n) { return String(n).padStart(2, '0') }

	function parse(str) {
		const s = String(str == null ? '' : str).trim()
		let m = /^(\d{1,2}):(\d{2})$/.exec(s)
		if (!m) m = /^(\d{1,2})(\d{2})$/.exec(s)
		if (!m) return null
		const h = Number(m[1])
		const mi = Number(m[2])
		if (!(h >= 0 && h <= 23) || !(mi >= 0 && mi <= 59)) return null
		return { h, m: mi }
	}

	export default {
		name: 'app-time-picker',
		data() {
			return {
				visible: false,
				title: '',
				cancelText: '',
				confirmText: '',
				hours: Array.from({ length: 24 }, (_, i) => i),
				minutes: Array.from({ length: 60 }, (_, i) => i),
				indexes: [0, 0],
				_resolve: null
			}
		},
		computed: {
			hour() { return this.hours[this.indexes[0]] || 0 },
			minute() { return this.minutes[this.indexes[1]] || 0 },
			indicatorStyle() {
				const c = this.themeColor || '#007aff'
				return `height: 44px; border-top: 1px solid ${c}; border-bottom: 1px solid ${c};`
			},
			confirmTextStyle() { return 'color:' + (this.themeColor || '#007aff') + ';font-weight:600;' },
			cancelTextStyle() { return 'color:var(--secondary, #666);' }
		},
		methods: {
			pad,
			noop() {},
			open(opt) {
				const o = opt || {}
				this.title = o.title || $t('bigData.queryTime')
				this.cancelText = o.cancelText || $t('common.cancel')
				this.confirmText = o.confirmText || $t('common.confirm')
				const base = parse(o.value) || (() => {
					const d = new Date()
					return { h: d.getHours(), m: d.getMinutes() }
				})()
				this.setIndexes(base)
				this.visible = true
				return new Promise(resolve => { this._resolve = resolve })
			},
			setIndexes(base) {
				const hi = Math.max(0, this.hours.indexOf(base.h))
				const mi = Math.max(0, this.minutes.indexOf(base.m))
				this.indexes = [hi, mi]
			},
			onChange(e) {
				const v = e.detail.value || []
				this.indexes = [
					Math.min(Math.max(0, v[0] || 0), this.hours.length - 1),
					Math.min(Math.max(0, v[1] || 0), this.minutes.length - 1)
				]
			},
			currentValue() {
				return pad(this.hour) + ':' + pad(this.minute)
			},
			close(val) {
				const r = this._resolve
				this._resolve = null
				this.visible = false
				if (r) r(val || '')
			},
			onConfirm() { this.close(this.currentValue()) },
			onCancel() { this.close('') }
		}
	}
</script>

<style lang="scss">
	.tp-mask {
		position: fixed;
		left: 0;
		top: 0;
		right: 0;
		bottom: 0;
		background: rgba(0, 0, 0, 0.35);
		display: flex;
		flex-direction: column;
		justify-content: flex-end;
		z-index: 9985;
	}
	.tp-panel {
		background: var(--card, #fff);
		border-radius: 16px 16px 0 0;
		padding-bottom: calc(8px + env(safe-area-inset-bottom));
	}
	.tp-head {
		height: 52px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 14px;
		border-bottom: 1px solid var(--separator, #f0f0f0);
	}
	.tp-head-btn {
		min-width: 52px;
		font-size: 16px;
	}
	.tp-head-title {
		font-size: 16px;
		font-weight: 600;
		color: var(--label, #111);
	}
	.tp-body { height: 216px; padding: 0 8px; }
	.tp-view { height: 216px; }
	.tp-cell {
		height: 44px;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.tp-cell-text {
		font-size: 16px;
		color: var(--label, #111);
		font-variant-numeric: tabular-nums;
	}
</style>
