import App from './App'
import store from './store'
import { themeStyle } from './common/color.js'

// #ifndef VUE3
import Vue from 'vue'

// 全局注册自定义底栏

// 全局注册自绘交互组件（替代系统弹框/选择器，保证主题色与浅色风格统一）
import appModal from './components/app-modal/app-modal.vue'
import appActionSheet from './components/app-action-sheet/app-action-sheet.vue'
import appToast from './components/app-toast/app-toast.vue'
import appDatePicker from './components/app-date-picker/app-date-picker.vue'
import { t, initLocale, navTitleMixin } from './common/i18n.js'
import updateBar from './components/update-bar/update-bar.vue'
import amapView from './components/amap-view/amap-view.vue'
import appButton from './components/app-button/app-button.vue'
import appSlider from './components/app-slider/app-slider.vue'
import appWheelPicker from './components/app-wheel-picker/app-wheel-picker.vue'
Vue.component('app-modal', appModal)
Vue.component('app-action-sheet', appActionSheet)
Vue.component('app-toast', appToast)
Vue.component('app-date-picker', appDatePicker)
Vue.component('update-bar', updateBar)
Vue.component('amap-view', amapView)
Vue.component('app-button', appButton)
Vue.component('app-slider', appSlider)
Vue.component('app-wheel-picker', appWheelPicker)

Vue.config.productionTip = false
Vue.prototype.$store = store

// 统一提示：自绘组件优先，未挂载时退回原生 uni API。
// 用普通方法而不是 computed，页面里 this.toast('...') 直接可用。
Vue.prototype.toast = function (text, icon, duration) {
	const t = this.$refs && this.$refs.toast
	if (t) return t.show(text, icon, duration)
	uni.showToast({ title: String(text || ''), icon: icon || 'none', duration: duration || 1800 })
}
// ===== 国际化 =====
// 全局 $t，模板里直接 {{ $t('common.ok') }}
Vue.prototype.$t = function (key, params) {
	return t(key, params)
}
// 初始化语言（跟随系统，或被设置页的选项覆盖）
initLocale()
// 页面 onShow 时按当前语言刷新导航栏标题（pages.json 里是静态中文）
Vue.mixin(navTitleMixin)

Vue.prototype.dialog = function (opt) {
	const m = this.$refs && this.$refs.modal
	if (m) return m.open(opt)
	const o = opt || {}
	return new Promise(resolve => {
		uni.showModal({
			title: o.title || '',
			content: o.content || '',
			editable: !!o.editable,
			placeholderText: o.placeholderText || '',
			showCancel: o.showCancel !== false,
			confirmText: o.confirmText || t('common.confirm'),
			cancelText: o.cancelText || t('common.cancel'),
			success: r => resolve({ confirm: !!r.confirm, content: r.content || '' }),
			fail: () => resolve({ confirm: false, content: '' })
		})
	})
}
Vue.prototype.alert = function (opt) {
	const o = typeof opt === 'string' ? { content: opt } : (opt || {})
	return this.dialog(Object.assign({ showCancel: false }, o))
}
Vue.prototype.sheet = function (opt) {
	const s = this.$refs && this.$refs.sheet
	if (s) return s.pick(opt)
	const o = opt || {}
	return new Promise(resolve => {
		uni.showActionSheet({
			itemList: o.itemList || [],
			success: r => resolve(r.tapIndex),
			fail: () => resolve(-1)
		})
	})
}
Vue.prototype.datePick = function (opt) {
	const p = this.$refs && this.$refs.datePick
	if (p) return p.open(opt)
	return Promise.resolve((opt && opt.value) || '')
}

// 全局混入：提供 themeColor 等设置供页面内联样式绑定
Vue.mixin({
	computed: {
		themeColor() {
			return (this.$store && this.$store.state.settings && this.$store.state.settings.themeColor) || '#007aff'
		},
		themeMode() {
			return (this.$store && this.$store.state.settings && this.$store.state.settings.themeMode) || 'classic'
		},
		isGoogleTheme() { return this.themeMode === 'google' },
		// 主题调色板：页面根节点绑定 :style="themeStyle" 即可让整页主题生效。
		// 必须走内联响应式绑定 —— App 端没有 document，
		// 只写 document.documentElement 在 App 上不会生效。
		themeStyle() {
			return themeStyle(this.themeColor, this.themeMode)
		},
		homeLayout() {
			return (this.$store && this.$store.state.settings && this.$store.state.settings.homeLayout) || 'card'
		},
		customCards() {
			return (this.$store && this.$store.state.settings && this.$store.state.settings.customCards) || []
		}
	}
})

App.mpType = 'app'
const app = new Vue({
	store,
	...App
})
app.$mount()
// #endif

// #ifdef VUE3
import {
	createSSRApp
} from 'vue'
import * as Pinia from 'pinia';
import Vuex from "vuex";
export function createApp() {
	const app = createSSRApp(App)
	app.use(store)
	app.use(Pinia.createPinia());
	return {
		app,
		Vuex,
		Pinia
	}
}
// #endif
