/**
 * 页面 ⇄ 组件 桥接
 *
 * 首页二级栏目（section-detail）要把各功能页当作组件内嵌渲染，
 * 但这些页面原本是按「页面」写的：
 *   - 用 onLoad(options) 取启动参数
 *   - 用 onShow() 在每次显示时刷新
 * 组件里这两个钩子不会触发，这里在 mounted 时手动补一次。
 *
 * 用法：在页面组件里
 *   import pageAsComponent from '@/common/page-as-component.js'
 *   export default pageAsComponent({ ...原页面选项 })
 */
export const PAGE_BRIDGE_PROP = 'pageOptions'

export default function pageAsComponent(options) {
	const opt = options || {}
	const hooks = {}
	// 这两个是页面生命周期，组件里需要转换
	for (const k of ['onLoad', 'onShow', 'onReady', 'onHide', 'onUnload']) {
		if (typeof opt[k] === 'function') hooks[k] = opt[k]
	}
	const clean = { ...opt }
	for (const k of Object.keys(hooks)) delete clean[k]

	// 合并已有的 mounted
	const prevMounted = clean.mounted
	const prevUnmounted = clean.unmounted

	clean.props = { [PAGE_BRIDGE_PROP]: { type: Object, default: () => ({}) }, ...(clean.props || {}) }

	clean.mounted = function () {
		if (typeof prevMounted === 'function') prevMounted.call(this)
		// 模拟 onLoad：把外部传入的参数当作页面参数
		if (hooks.onLoad) {
			try { hooks.onLoad.call(this, this[PAGE_BRIDGE_PROP] || {}) } catch (e) { console.warn('[page-as-component] onLoad', e) }
		}
		if (hooks.onShow) {
			try { hooks.onShow.call(this) } catch (e) { console.warn('[page-as-component] onShow', e) }
		}
		if (hooks.onReady) {
			this.$nextTick(() => {
				try { hooks.onReady.call(this) } catch (e) { console.warn('[page-as-component] onReady', e) }
			})
		}
	}

	clean.unmounted = function () {
		if (hooks.onUnload) {
			try { hooks.onUnload.call(this) } catch (e) {}
		}
		if (typeof prevUnmounted === 'function') prevUnmounted.call(this)
	}

	return clean
}
