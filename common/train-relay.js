/**
 * 中国铁路普速列车新旧车次对照（2026-11-25 调图）
 *
 * 数据行格式：[旧车次, 始发站, 终到站, 新车次]
 * 由 tools/train-relay-data.js 维护，这里只负责查询。
 */

import { RELAY_ROWS, RELAY_DATE } from './train-relay-data.js'

/**
 * 行格式 [A, 始发, 终到, B]：
 *   A 列是调图前的车次（K/T/Z/纯数字，用户能看到的真实车次）
 *   B 列是调图后的车次
 */
const A_TO_B = {}
const B_TO_A = {}
for (const row of RELAY_ROWS) {
	const [aCode, , , bCode] = row
	if (aCode) A_TO_B[aCode] = bCode
	if (bCode) B_TO_A[bCode] = aCode
}

/** 归一化日期为 YYYYMMDD（支持 2025-11-25 / 2025/11/25 / 20251125） */
function ymd8(v) {
	const s = String(v || '').replace(/[^\d]/g, '')
	return s.length >= 8 ? s.slice(0, 8) : ''
}

/**
 * 判断是否需要提示调图前后车次不一致
 *
 * 规则：
 *  - 查询日期早于调图日，输入的若是第 4 列（新车次）→ 提示改查第 1 列（旧车次）
 *  - 查询日期为调图日当天及之后，输入的若是第 1 列（旧车次）→ 提示改查第 4 列（新车次）
 *
 * @param {string} train 用户输入的车次
 * @param {string} date  查询日期（YYYY-MM-DD 或 YYYYMMDD）
 * @returns {{title:string, content:string, suggestion:string}|null}
 *   不需要提示时返回 null
 */
export function checkRelayTrain(train, date) {
	const code = String(train || '').trim().toUpperCase()
	const day = ymd8(date)
	if (!code || !day) return null

	const relayDay = RELAY_DATE.replace(/-/g, '')
	// 调图日当天起算调图后，因此只有严格早于调图日才算调图前
	const isBefore = day < relayDay

	if (isBefore) {
		// 调图前查询：输入的是新车次（第 4 列）→ 建议改查旧车次（第 1 列）
		const oldCode = B_TO_A[code]
		if (oldCode) {
			return {
				title: '车次可能已调整',
				content: `您可能输入的是调图后车次，是否查询旧车次 ${oldCode}？`,
				suggestion: oldCode
			}
		}
	} else {
		// 调图后查询：输入的是旧车次（第 1 列）→ 建议改查新车次（第 4 列）
		const newCode = A_TO_B[code]
		if (newCode) {
			return {
				title: '车次可能已调整',
				content: `您可能输入的是调图前车次，是否查询新车次 ${newCode}？`,
				suggestion: newCode
			}
		}
	}
	return null
}

/**
 * 弹窗询问并返回用户最终要查询的车次
 * @param {Object} vm 页面实例（需要 this.dialog）
 * @param {string} train
 * @param {string} date
 * @returns {Promise<string>} 用户确认改查则返回建议车次，否则返回原车次
 */
export async function askRelayTrain(vm, train, date) {
	const hit = checkRelayTrain(train, date)
	if (!hit) return train
	const r = await vm.dialog({
		title: hit.title,
		content: hit.content,
		confirmText: '查询',
		cancelText: '不改'
	})
	if (r && r.confirm) return hit.suggestion
	return train
}
