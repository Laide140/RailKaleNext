/**
 * 应用设置管理
 * 首页布局 / 主题色 / API 源 / 自定义卡片 的读写与持久化
 */

import { applyThemeVars } from '@/common/color.js'

export const SETTINGS_KEY = 'app_settings'

export const DEFAULT_SETTINGS = {
	homeLayout: 'card', // 'card' | 'grid' | 'custom'
	themeColor: '#3B7DD8',
	themeMode: 'classic', // 'classic' 原版 | 'google' Google Material 3
	classicThemeColor: '#3B7DD8', // 原版主题色，切 Google 前保存
	apiSource: 'next', // 'next'（新，推荐） | 'railgo'（RailGo API）
	// RailLog 访问方式：direct（优先直连）| proxy（优先代理）| auto（自动检测）
	railLogMode: 'direct',
	customCards: [], // [{ id, title, color, bgImage, features: ['train-query', ...] }]
	keys: {}, // 接口密钥覆盖：{ amap: 'default' | '自定义值', ... }，'default' 表示官方默认
}

export function loadSettings() {
	let saved = {}
	try {
		const raw = uni.getStorageSync(SETTINGS_KEY)
		if (raw) saved = typeof raw === 'string' ? JSON.parse(raw) : raw
	} catch (e) {}
	// 字体功能已移除：清掉历史遗留的 uiFont 字段，避免脏数据
	if (saved && saved.uiFont !== undefined) delete saved.uiFont
	// 从旧版 Google 主题迁移：之前 Google 模式未切换默认种子色，仍是原版蓝
	if (saved.themeMode === 'google' && !saved.md3PaletteMigrated) {
		if (!saved.classicThemeColor) saved.classicThemeColor = saved.themeColor || '#3B7DD8'
		saved.themeColor = '#6750A4'
		saved.md3PaletteMigrated = true
	}
	return { ...DEFAULT_SETTINGS, ...saved }
}

/**
 * 保存设置（持久化）
 */
export function saveSettings(settings) {
	try {
		uni.setStorageSync(SETTINGS_KEY, JSON.stringify(settings))
	} catch (e) {}
}

/**
 * 应用主题色到全局 CSS 变量
 *
 * 仅 H5 生效（App 端没有 document）。App 端的主题由页面根节点
 * :style="themeStyle" 绑定，见 main.js 的全局 mixin。
 *
 * @param {string} color - 十六进制颜色
 */
export function applyTheme(color, mode) {
	if (!color) return
	applyThemeVars(color, mode)
}

/**
 * 读取当前 API 源设置
 * @returns {string} 'next' | 'railgo'
 */
export function getApiSource() {
	try {
		return loadSettings().apiSource || 'next'
	} catch (e) {
		return 'next'
	}
}

/**
 * 生成唯一 id
 */
export function genId(prefix) {
	return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6)
}
