<template>
	<view class="page" :style="themeStyle">

		<!-- 行程信息（只读） -->
		<view class="trip-card" v-if="item">
			<view class="trip-head">
				<text class="trip-train">{{ item.train }}</text>
				<text class="trip-date">{{ dateText }}</text>
			</view>
			<view class="trip-route">
				<text class="trip-station">{{ item.start }}</text>
				<text class="trip-arrow">→</text>
				<text class="trip-station">{{ item.end }}</text>
			</view>
			<view class="trip-meta">
				<text class="trip-meta-item" v-if="item.departTime">{{ item.departTime }} 开</text>
				<text class="trip-meta-item" v-if="seatText">{{ seatText }}</text>
				<text class="trip-meta-item" v-if="item.name">{{ item.name }}</text>
			</view>
		</view>

		<!-- 生成前确认表单：所有票面字段可编辑，确认后按原动画出票 -->
		<view class="cf-mask" v-if="confirming" @tap="cancelConfirm" @touchmove.stop.prevent="noop">
			<view class="cf-sheet" @tap.stop="noop">
				<view class="cf-head">
					<text class="cf-cancel" @tap="cancelConfirm">{{ $t('common.cancel') }}</text>
					<text class="cf-title">{{ $t('travelTicket.confirmTitle') }}</text>
					<text class="cf-ok" @tap="confirmGenerate">{{ $t('travelTicket.generate') }}</text>
				</view>
				<scroll-view class="cf-body" scroll-y>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.train }">
							<text class="cf-label">{{ $t('travel.train') }}</text>
							<input class="cf-input" v-model="cf.train" @input="clearErr('train')" />
							<view class="cf-err" v-if="errors.train">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
						<view class="cf-field" :class="{ err: errors.date }">
							<text class="cf-label">{{ $t('travel.date') }}</text>
							<view class="cf-input cf-pick" @tap="pickCfDate">{{ cf.date }}</view>
							<view class="cf-err" v-if="errors.date">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.start }">
							<text class="cf-label">{{ $t('travel.departStation') }}</text>
							<input class="cf-input" v-model="cf.start" @input="clearErr('start')" />
							<view class="cf-err" v-if="errors.start">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
						<view class="cf-field" :class="{ err: errors.end }">
							<text class="cf-label">{{ $t('travel.arriveStation') }}</text>
							<input class="cf-input" v-model="cf.end" @input="clearErr('end')" />
							<view class="cf-err" v-if="errors.end">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.departTime }">
							<text class="cf-label">{{ $t('train.departTime') }}</text>
							<input class="cf-input" v-model="cf.departTime" placeholder="06:30" @input="clearErr('departTime')" />
							<view class="cf-err" v-if="errors.departTime">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
						<view class="cf-field" :class="{ err: errors.price }">
							<text class="cf-label">{{ $t('travel.price') }}</text>
							<input class="cf-input" v-model="cf.price" type="digit" @input="clearErr('price')" />
							<view class="cf-err" v-if="errors.price">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.carNum }">
							<text class="cf-label">{{ $t('travel.carNum') }}</text>
							<input class="cf-input" v-model="cf.carNum" type="number" @input="clearErr('carNum')" />
							<view class="cf-err" v-if="errors.carNum">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
						<view class="cf-field" :class="{ err: errors.seatNum }">
							<text class="cf-label">{{ $t('travel.seatNum') }}</text>
							<input class="cf-input" v-model="cf.seatNum" @input="clearErr('seatNum')" />
							<view class="cf-err" v-if="errors.seatNum">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.seatType }">
							<text class="cf-label">{{ $t('travel.seatType') }}</text>
							<input class="cf-input" v-model="cf.seatType" @input="clearErr('seatType')" />
							<view class="cf-err" v-if="errors.seatType">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
						<view class="cf-field" :class="{ err: errors.ticketNo }">
							<text class="cf-label">{{ $t('travelTicket.ticketNo') }}</text>
							<input class="cf-input" v-model="cf.ticketNo" @input="clearErr('ticketNo')" />
							<view class="cf-err" v-if="errors.ticketNo">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.identity }">
							<text class="cf-label">{{ $t('travelTicket.identity') }}</text>
							<input class="cf-input" v-model="cf.identity" @input="clearErr('identity')" />
							<view class="cf-err" v-if="errors.identity">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
						<view class="cf-field" :class="{ err: errors.name }">
							<text class="cf-label">{{ $t('travel.name') }}</text>
							<input class="cf-input" v-model="cf.name" @input="clearErr('name')" />
							<view class="cf-err" v-if="errors.name">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field cf-full" :class="{ err: errors.machineCode }">
							<text class="cf-label">{{ $t('travelTicket.machineCode') }}</text>
							<input class="cf-input" v-model="cf.machineCode" @input="clearErr('machineCode')" />
							<view class="cf-err" v-if="errors.machineCode">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field">
							<text class="cf-label">{{ $t('travelTicket.idType') }}</text>
							<view class="cf-input cf-pick" @tap="pickCfIdType">{{ idTypeLabel }}</view>
						</view>
						<view class="cf-field">
							<text class="cf-label">{{ $t('travelTicket.marks') }}</text>
							<view class="cf-marks">
								<view
									class="cf-mark"
									v-for="mk in markList"
									:key="mk.key"
									:class="{ on: cf.marks[mk.key] }"
									@tap="toggleCfMark(mk.key)"
								>
									<text>{{ mk.label }}</text>
								</view>
							</view>
						</view>
					</view>
				</scroll-view>
			</view>
		</view>

		<view class="empty" v-if="!item">
			<text>{{ $t('travel.notFound') }}</text>
		</view>

		<!-- 打印舞台：出票机吐票动画 -->
		<view class="print-stage" v-if="printing">
			<view class="printer">
				<view class="printer-slot"></view>
				<view class="printer-paper ejecting"></view>
			</view>
			<text class="print-text">{{ $t('travelTicket.printing') }}</text>
		</view>

		<!-- 车票结果 -->
		<view class="ticket-wrap" v-if="ticketSrc && !printing">
			<image
				class="ticket-image"
				:src="ticketSrc"
				mode="widthFix"
				@longpress="saveTicket"
				@longtap="saveTicket"
			></image>
			<view class="ticket-hint">{{ $t('travelTicket.hint') }}</view>
		</view>

		<!-- 底部按钮 -->
		<view class="footer" v-if="item && !printing">
			<button class="main-btn" v-if="!ticketSrc" @tap="printTicket" :loading="loading">
				<i class="fas fa-print icon-inline"></i> {{ $t('travelTicket.print') }}
			</button>
			<button class="main-btn" v-else @tap="saveTicket" :loading="saving">
				<i class="fas fa-download icon-inline"></i> {{ $t('travelTicket.saved') }}
			</button>
			<!-- 扫码导入的行程才有原始票码，可据此重建元数据 -->
			<button class="sub-btn" v-if="hasRawCode" @tap="rebuildMeta" :loading="rebuilding">
				<i class="fas fa-rotate icon-inline"></i> {{ $t('travelTicket.rebuildMeta') }}
			</button>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { getTravel, getTicketMeta, setTicketMeta, pickTicketMeta, updateTravel } from '@/common/travel.js'
	import { buildBottomTicketNoFromMeta, isValidTicketNo } from '@/common/bottom-ticket-no.js'
	import { parseTicketCode } from '@/common/ticket-code.js'
	import { getPinyin, getName } from '@/common/station.js'
	import { getSeatPrices } from '@/service/api.js'
	import { renderTicketImage } from '@/common/ticket-image.js'
	import { nextTicketSeq, formatTicketNo, parseTicketNo } from '@/common/ticketNo.js'

	// 身份证掩码：前 10 位原样，中间 4 位打星，末 4 位原样
	function maskIdentity(id) {
		const s = String(id || '').trim()
		if (s.length < 8) return s
		return s.slice(0, 10) + '****' + s.slice(-4)
	}

	/**
	 * 证件类型
	 *
	 * 用函数而不是模块常量：常量在模块加载时只求值一次，
	 * 切换语言后标签不会更新。
	 */
	function idTypes() {
		return [
			{ code: 'JM', label: $t('idType.jm') },
			{ code: 'NG', label: $t('idType.ng') },
			{ code: 'HZ', label: $t('idType.hz') },
			{ code: 'QT', label: $t('idType.qt') }
		]
	}

	export default {
		data() {
			return {
				travelId: '',
				idType: 'JM',   // 证件类型选择结果
				item: null,
				loading: false,
				saving: false,
				printing: false,
				ticketSrc: '',
				confirming: false,   // 生成前确认表单是否展开
				cf: null,            // 表单字段（确认时填充）
				cfResolve: null,     // 表单确认的 Promise resolve
				errors: {},          // 逐字段校验：{ 字段名: true }
				rebuilding: false,   // 正在重建元数据
			}
		},
		computed: {
			/** 元数据里是否留有原始票码（扫码导入的行程才有） */
			hasRawCode() {
				if (!this.item) return false
				const m = getTicketMeta(this.item.id) || {}
				return /^\d{144}$/.test(String(m.raw || ''))
			},
			/** 当前证件类型的中文名 */
			idTypeLabel() {
				const code = (this.cf && this.cf.idType) || this.idType || 'JM'
				const one = idTypes().find((x) => x.code === code)
				return one ? one.label : code
			},
			/** 票种标记（孩/学/网/惠） */
			markList() {
				return [
					{ key: 'child', label: $t('mark.child') },
					{ key: 'student', label: $t('mark.student') },
					{ key: 'online', label: $t('mark.online') },
					{ key: 'discount', label: $t('mark.discount') }
				]
			},
			dateText() {
				if (!this.item) return ''
				return this.item.date || ''
			},
			// 座席 + 车厢号 + 座位号
			seatText() {
				const it = this.item
				if (!it) return ''
				const seat = it.seatType || ''
				const place = (it.carNum ? $t('travel.carNo', { n: it.carNum }) : '') + (it.seatNum || '')
				if (seat && place) return `${seat} ${place}`
				return seat || place
			}
		},
		onLoad(options) {
			const id = options && options.travelId ? decodeURIComponent(options.travelId) : ''
			if (!id) return
			this.travelId = id
			this.item = getTravel(id)
		},
		methods: {
			/** 补齐票面必填信息：上票号 / 下票号 / 身份证 */
			async askTicketInfo(meta) {
				const m = meta || {}
				const seq = nextTicketSeq()
				// 有元数据时优先用真实票号
				const upperNo = m.ticketNo || formatTicketNo(seq)
				const lowerNo = formatTicketNo(seq + 1)

				// 1) 上票号（下票号自动为其 +1）
				const r1 = await this.dialog({
					title: $t('travelTicket.ticketNo'),
					content: $t('travelTicket.ticketNoNext', { no: lowerNo }),
					editable: true,
					placeholderText: upperNo,
					content: upperNo
				})
				if (!r1.confirm) return null
				const up = String(r1.content || '').trim() || upperNo
				const upper = parseTicketNo(up) || seq

				// 2) 证件号
				const r2 = await this.dialog({
					title: $t('travelTicket.identity'),
					content: $t('msg.identityMask'),
					hint: $t('msg.identityPrivacy'),
					editable: true,
					placeholderText: $t('travelTicket.identityPlaceholder2'),
					content: ''
				})
				if (!r2.confirm) return null
				const raw = String(r2.content || '').trim()

				// 3) 证件类型：从固定选项里选
				const idx = await this.sheet({
					title: $t('travelTicket.idType'),
					itemList: idTypes().map((t) => t.label)
				})
				if (idx < 0) return null
				const idType = idTypes()[idx] ? idTypes()[idx].code : 'JM'
				this.idType = idType

				const upperStr = formatTicketNo(upper)

				// 4) 机器码（底票号）
				//    扫码导入的行程按真实规则自动生成：
				//    TMISM(5) + 售票点类型(1) + 窗口号(4) + 出票日期(4) + 票号(7)
				//    客运站 TMISM 取不到，预留 00000
				const autoBottom = buildBottomTicketNoFromMeta(m)
				const defaultMachine = (isValidTicketNo(upperStr) && autoBottom)
					? autoBottom
					: `RAILKALE-TICKET${upperStr}`
				const r3 = await this.dialog({
					title: $t('travelTicket.machineCode'),
					content: autoBottom
						? $t('travelTicket.bottomNoAuto', { code: autoBottom })
						: $t('travelTicket.machineCodeDefault', { code: defaultMachine }),
					editable: true,
					placeholderText: defaultMachine,
					content: defaultMachine
				})
				if (!r3.confirm) return null
				let machineCode = String(r3.content || '').trim()
				if (!machineCode) machineCode = defaultMachine

				return {
					upperNo: upperStr,
					lowerNo: formatTicketNo(upper + 1),
					identity: raw ? maskIdentity(raw) : '',
					machineCode,
					idType
				}
			},

			/**
			 * 重建票面元数据
			 *
			 * 用元数据里保存的原始票码重新跑一遍解析，把结果覆盖回元数据。
			 * 目的是让旧版本导入的行程在解析规则修正后能直接更新，不必重新扫码。
			 */
			async rebuildMeta() {
				if (!this.item || this.rebuilding) return
				const old = getTicketMeta(this.item.id) || {}
				const raw = String(old.raw || '')
				if (!/^\d{144}$/.test(raw)) {
					this.toast($t('travelTicket.noRawCode'))
					return
				}
				this.rebuilding = true
				try {
					// 年份按当前年份推算，与扫码时同一套规则
					const year = new Date().getFullYear()
					const r = parseTicketCode(raw, { year })
					if (!r || r === -1) {
						this.toast($t('travelTicket.rebuildFailed'))
						return
					}
					// 覆盖元数据，同时把行程本体里能从票码确定的字段同步修正
					setTicketMeta(this.item.id, pickTicketMeta(r))
					// 站名从电报码翻译，取不到就保留原值
					let startName = ''
					let endName = ''
					try {
						const [o, d] = await Promise.all([getName(r.originCode), getName(r.destCode)])
						startName = o || ''
						endName = d || ''
					} catch (e) {}
					const patch = {
						train: r.trainCode || this.item.train,
						start: startName || this.item.start,
						end: endName || this.item.end,
						date: `${r.year}-${String(r.travelMonth).padStart(2, '0')}-${String(r.travelDay).padStart(2, '0')}`,
						carNum: String(Number(r.carriage) || '') || this.item.carNum,
						seatNum: r.seatCode == null ? this.item.seatNum : String(r.seatCode),
						seatType: r.seatName || this.item.seatType,
						price: r.fareYuan || this.item.price
					}
					try { updateTravel(this.item.id, patch) } catch (e) {}
					for (const k of Object.keys(patch)) this.$set(this.item, k, patch[k])
					this.toast($t('travelTicket.rebuildDone'))
				} catch (e) {
					this.toast($t('travelTicket.rebuildFailed'))
				} finally {
					this.rebuilding = false
				}
			},

			/** 打印车票：调接口出图，成功后播放吐票动画 */
			/**
			 * 生成前确认表单
			 *
			 * 把所有票面字段铺成一张可编辑表单，用户确认后再出票。
			 * 行程里已有的值预先填好，缺少的（如发车时间）由用户补。
			 *
			 * @param {Object} meta 打票元数据，用于预填票号/票价/席别等
			 * @returns {Promise<Object|null>} 确认后的字段；取消返回 null
			 */
			async openConfirm(meta) {
				const it = this.item || {}
				const m = meta || {}
				const seq = nextTicketSeq()
				this.idType = this.idType || 'JM'
				this.cf = {
					train: it.train || '',
					date: it.date || '',
					start: it.start || '',
					end: it.end || '',
					departTime: it.departTime || '',
					price: String(it.price || m.fareYuan || ''),
					carNum: String(it.carNum || ''),
					seatNum: String(it.seatNum || ''),
					seatType: it.seatType || m.classText || '',
					ticketNo: m.ticketNo || formatTicketNo(seq),
					// 身份证与姓名字段必填，但默认给占位值，用户可直接改成真实值
					identity: it.identity || '000000000000000000',
					name: it.name || '',
					machineCode: buildBottomTicketNoFromMeta(m) || '',
					idType: this.idType,
					marks: Object.assign(
						{ child: false, student: false, online: false, discount: false },
						Object.keys(it.marks || {}).length ? it.marks : (m.ticketMarks || {})
					)
				}
				this.errors = {}
				// 票价缺失时按「车次+区间」查接口补上，孩票半价、学生票 75 折
				if (!String(this.cf.price || '').trim()) {
					try {
						const prices = await getSeatPrices(this.cf.start, this.cf.end, this.cf.train, this.cf.date)
						if (prices.length) {
							const want = String(this.cf.seatType || '').replace(/[\s座卧]$/, '')
							let pick = want
								? prices.find((x) => String(x.name || '').replace(/[\s座卧]$/, '') === want)
								: null
							if (!pick) {
								pick = prices.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a), prices[0])
							}
							const base = Number(pick.price)
							if (base > 0) {
								const mk = this.cf.marks || {}
								let rate = 1
								if (mk.child) rate = 0.5
								else if (mk.student) rate = 0.75
								this.cf.price = (base * rate).toFixed(1)
								if (!this.cf.seatType) this.cf.seatType = pick.name || ''
							}
						}
					} catch (e) {}
				}
				this.confirming = true
				return new Promise((resolve) => { this.cfResolve = resolve })
			},
			/** 取消：关闭表单，不出票 */
			cancelConfirm() {
				this.confirming = false
				const r = this.cfResolve
				this.cfResolve = null
				if (r) r(null)
			},
			/** 点「生成」：把表单写回行程，再用原动画出票 */
			/** 清掉某字段的错误标记（用户开始输入时） */
			clearErr(key) {
				if (this.errors[key]) this.$set(this.errors, key, false)
			},
			/** 所有票面字段必填：逐项检查，缺哪个在该字段下方标红 */
			validateCf(cf) {
				const need = ['train', 'date', 'start', 'end', 'departTime', 'price',
					'carNum', 'seatNum', 'seatType', 'ticketNo', 'identity', 'name', 'machineCode']
				const e = {}
				for (const k of need) {
					if (!String(cf[k] == null ? '' : cf[k]).trim()) e[k] = true
				}
				return e
			},
			async confirmGenerate() {
				const cf = this.cf
				if (!cf) return
				// 有缺项：逐字段标红，不出票
				const e = this.validateCf(cf)
				this.errors = e
				if (Object.keys(e).length) {
					this.toast($t('travelTicket.hasRequired'))
					return
				}
				// 写回行程本体（下次进来不用再填）
				const patch = {
					train: cf.train.trim(),
					date: cf.date,
					start: cf.start.trim(),
					end: cf.end.trim(),
					departTime: cf.departTime.trim(),
					price: cf.price.trim(),
					carNum: cf.carNum.trim(),
					seatNum: cf.seatNum.trim(),
					seatType: cf.seatType.trim()
				}
				try { updateTravel(this.item.id, patch) } catch (e) {}
				this.$set(this.item, 'train', patch.train)
				this.$set(this.item, 'date', patch.date)
				this.$set(this.item, 'start', patch.start)
				this.$set(this.item, 'end', patch.end)
				this.$set(this.item, 'departTime', patch.departTime)
				this.$set(this.item, 'price', patch.price)
				this.$set(this.item, 'carNum', patch.carNum)
				this.$set(this.item, 'seatNum', patch.seatNum)
				this.$set(this.item, 'seatType', patch.seatType)
				this.$set(this.item, 'marks', Object.assign({}, cf.marks))

				this.confirming = false
				const r = this.cfResolve
				this.cfResolve = null
				if (r) r(Object.assign({}, cf))
			},
			/** 选择日期 */
			async pickCfDate() {
				if (!this.cf) return
				const v = await this.datePick({ value: this.cf.date })
				if (v) this.cf.date = v
			},
			/** 选择证件类型 */
			async pickCfIdType() {
				const idx = await this.sheet({
					title: $t('travelTicket.idType'),
					itemList: idTypes().map((x) => x.label)
				})
				if (idx < 0) return
				const t = idTypes()[idx]
				if (t) this.cf.idType = t.code
			},
			toggleCfMark(key) {
				if (!this.cf) return
				this.$set(this.cf.marks, key, !this.cf.marks[key])
			},

			async printTicket() {
				if (!this.item || this.loading) return
				// 扫码导入的行程带有打票元数据，票号/票价/席别可直接沿用真实值
				const meta = getTicketMeta(this.item.id) || {}
				this.loading = true
				try {
					// 先弹确认表单，用户可改全部字段；取消则不出票
					const cf = await this.openConfirm(meta)
					if (!cf) return
					const info = {
						upperNo: cf.ticketNo,
						machineCode: cf.machineCode,
						identity: cf.identity ? maskIdentity(cf.identity) : '',
						idType: cf.idType
					}
					const it = this.item
					// 站名拼音：票面顶部需要，取不到就留空
					let startPY = ''
					let endPY = ''
					try {
						if (it.start) startPY = await getPinyin(String(it.start).replace(/站$/, ''))
						if (it.end) endPY = await getPinyin(String(it.end).replace(/站$/, ''))
					} catch (e) {}
					// 走本地离线渲染器，与服务端接口无关
					this.ticketSrc = await renderTicketImage({
						ticketNo: info.upperNo,
						startStation: it.start || '',
						endStation: it.end || '',
						trainNo: it.train || '',
						date: it.date || '',
						time: it.departTime || '00:00',
						carriageNo: Number(it.carNum) || 1,
						seatNo: it.seatNum || '1',
						seatClass: it.seatType || m.classText || '二等座',
						price: it.price || m.fareYuan || '0.00',
						identity: info.identity || '000000000000000000',
						name: it.name || '',
						// 底部机器码：用户填写或默认 RAILKALE-TICKET{票号}
						ticketMachineId: info.machineCode || '',
						ticketSerial: '',
						idType: info.idType || '',
						qrcodeString: 'https://next.laide.net.cn/',
						checkinRoom: '',
						startStationPY: startPY || '',
						endStationPY: endPY || '',
						// 座席位置与标记：RailLog 行程没有这些字段，传空即可
						seatPosition: '',
						marks: (Object.keys(it.marks || {}).length ? it.marks : (meta.ticketMarks || {})),
						// 与纪念车票保持一致的票面说明
						lines: { line1: '', line2: $t('travelTicket.noForReimburse'), line3: null }
					})
					// 出票动画：先把车票盖住，动画结束再展示
					this.printing = true
					setTimeout(() => { this.printing = false }, 1600)
				} catch (e) {
					console.log('[行程车票] 出票失败:', e && (e.message || e))
					this.toast('出票失败，请重试')
				} finally {
					this.loading = false
				}
			},

			/** 保存车票：长按或点按钮 */
			async saveTicket() {
				if (!this.ticketSrc || this.saving) return
				this.saving = true
				try {
					// #ifdef H5
					const a = document.createElement('a')
					a.href = this.ticketSrc
					a.download = `RailKale-${this.item.train || 'travel'}.png`
					document.body.appendChild(a)
					a.click()
					document.body.removeChild(a)
					this.toast($t('msg.downloadStarted'))
					// #endif

					// #ifndef H5
					const filePath = await this.writeTempFile()
					await this.saveToAlbum(filePath)
					this.toast($t('msg.savedToAlbum'), 'success')
					// #endif
				} catch (e) {
					this.toast($t('msg.saveFailed'))
				} finally {
					this.saving = false
				}
			},
			// App / 小程序：先写临时文件，再存相册
			writeTempFile() {
				return new Promise((resolve, reject) => {
					const base64 = String(this.ticketSrc).split(',')[1] || ''
					const fs = uni.getFileSystemManager ? uni.getFileSystemManager() : null
					if (fs && fs.writeFile) {
						const path = `${uni.env.USER_DATA_PATH}/rail-ticket.png`
						fs.writeFile({
							filePath: path,
							data: base64,
							encoding: 'base64',
							success: () => resolve(path),
							fail: reject
						})
						return
					}
					// App 端走 plus.io
					try {
						const bitmap = new plus.nativeObj.Bitmap('ticket')
						bitmap.loadBase64Data(this.ticketSrc, () => {
							const path = '_doc/rail-ticket.png'
							bitmap.save(path, { overwrite: true }, () => {
								bitmap.clear()
								resolve(path)
							}, reject)
						}, reject)
					} catch (e) {
						reject(e)
					}
				})
			},
			saveToAlbum(filePath) {
				return new Promise((resolve, reject) => {
					uni.saveImageToPhotosAlbum({ filePath, success: resolve, fail: reject })
				})
			}
		}
	}
</script>

<style lang="scss">
	/* ===== 生成前确认表单 ===== */
	.cf-mask {
		position: fixed; inset: 0; z-index: 9500;
		background: rgba(0, 0, 0, .45);
		display: flex; align-items: flex-end;
	}
	.cf-sheet {
		width: 100%;
		background: var(--card);
		border-radius: 18px 18px 0 0;
		padding-bottom: env(safe-area-inset-bottom);
		display: flex; flex-direction: column;
		max-height: 86vh;
	}
	.cf-head {
		position: relative;
		display: flex; align-items: center; justify-content: space-between;
		padding: 14px 16px;
		border-bottom: 1px solid var(--border, rgba(0,0,0,.06));
	}
	.cf-title {
		position: absolute; left: 0; right: 0; text-align: center;
		font-size: 16px; font-weight: 600; color: var(--text);
		pointer-events: none;
	}
	.cf-cancel { font-size: 15px; color: var(--secondary); z-index: 1; }
	.cf-ok { font-size: 15px; font-weight: 600; color: var(--theme); z-index: 1; }
	.cf-body { flex: 1; padding: 8px 16px 20px; }
	.cf-row { display: flex; gap: 10px; }
	.cf-field { flex: 1; min-width: 0; margin-top: 10px; }
	.cf-full { flex: 1 0 100%; }
	.cf-label {
		display: block; font-size: 12px; color: var(--secondary);
		margin-bottom: 4px;
	}
	.cf-input {
		width: 100%; box-sizing: border-box;
		height: 42px; border-radius: 10px;
		background: var(--bg);
		padding: 0 12px; font-size: 14px; color: var(--text);
	}
	.cf-pick { display: flex; align-items: center; }
	.cf-field.err .cf-input { box-shadow: inset 0 0 0 1.5px #D92B2B; }
	.cf-err {
		display: flex; align-items: center; gap: 4px;
		margin-top: 4px;
	}
	.cf-err-icon {
		width: 14px; height: 14px; border-radius: 50%;
		background: #D92B2B; color: #fff;
		font-size: 10px; font-weight: 700; line-height: 14px;
		text-align: center; flex: 0 0 14px;
	}
	.cf-err-text { font-size: 11px; color: #D92B2B; }
	.cf-marks { display: flex; gap: 8px; height: 42px; align-items: center; }
	.cf-mark {
		width: 36px; height: 32px; border-radius: 8px;
		border: 1.5px solid var(--border, rgba(0,0,0,.18));
		display: flex; align-items: center; justify-content: center;
		font-size: 14px; color: var(--secondary);
		&.on { border-color: var(--theme); color: var(--theme); background: var(--theme-soft, rgba(0,122,255,.08)); }
	}

	.page {
		min-height: 100vh;
		background: var(--bg);
		padding: 20px 16px 40px;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
	}

	/* 行程信息卡 */
	.trip-card {
		background: var(--card);
		border-radius: 16px;
		border: 1px solid var(--theme-border);
		padding: 16px;
		margin-bottom: 18px;
	}
	.trip-head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 10px;
	}
	.trip-train { font-size: 20px; font-weight: 800; color: var(--theme-text); }
	.trip-date { font-size: 13px; color: var(--secondary); font-variant-numeric: tabular-nums; }
	.trip-route {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 8px;
	}
	.trip-station { font-size: 17px; font-weight: 700; color: var(--label); }
	.trip-arrow { font-size: 15px; color: var(--secondary); }
	.trip-meta { display: flex; flex-wrap: wrap; gap: 10px; }
	.trip-meta-item { font-size: 13px; color: var(--secondary); }

	.empty { padding: 60px 0; text-align: center; font-size: 14px; color: var(--secondary); }

	/* 打印舞台：出票机吐票 */
	.print-stage {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
		padding: 40px 0;
	}
	.printer {
		position: relative;
		width: 220px;
		height: 110px;
		overflow: hidden;
	}
	.printer-slot {
		position: absolute;
		left: 0; right: 0; top: 0;
		height: 12px;
		border-radius: 6px;
		background: var(--theme);
		z-index: 2;
	}
	.printer-paper {
		position: absolute;
		left: 12px; right: 12px; top: 10px;
		height: 0;
		border-radius: 0 0 6px 6px;
		background: repeating-linear-gradient(
			to bottom,
			var(--card) 0px,
			var(--card) 8px,
			var(--fill) 8px,
			var(--fill) 9px
		);
		box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
	}
	.printer-paper.ejecting {
		animation: eject 1.5s cubic-bezier(0.22, 0.61, 0.36, 1) forwards;
	}
	@keyframes eject {
		0%   { height: 0; }
		70%  { height: 92px; }
		100% { height: 96px; }
	}
	.print-text { font-size: 13px; color: var(--secondary); }

	/* 车票结果 */
	.ticket-wrap {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
	}
	.ticket-image {
		width: 100%;
		border-radius: 12px;
		box-shadow: 0 4px 16px rgba(0, 0, 0, 0.12);
	}
	.ticket-hint { font-size: 12px; color: var(--secondary); }

	/* 底部按钮 */
	.footer { margin-top: auto; padding-top: 20px; }
	/* 次级按钮：重新生成票面元数据 */
	.sub-btn {
		width: 100%;
		height: 42px;
		margin-top: 10px;
		border-radius: 12px;
		background: transparent;
		color: var(--secondary);
		font-size: 14px;
		border: 1px solid var(--border, rgba(0, 0, 0, .12));
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
	}
	.main-btn {
		width: 100%;
		height: 48px;
		border-radius: 12px;
		background: var(--theme);
		color: #fff;
		font-size: 16px;
		font-weight: 600;
		border: none;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.main-btn .icon-inline { margin-right: 6px; }
</style>
