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
					<!-- 证件类型：只有 4 个选项，直接平铺成选项片
					     不用再弹一层选择器（弹窗里再弹选择器本来就别扭） -->
					<view class="cf-row">
						<view class="cf-field cf-full">
							<text class="cf-label">{{ $t('travelTicket.idType') }}</text>
							<view class="id-chips">
								<view
									class="id-chip"
									v-for="t in idTypeList"
									:key="t.code"
									:class="{ on: cf.idType === t.code }"
									@tap="selectCfIdType(t.code)"
								>
									<text>{{ t.label }}</text>
								</view>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field cf-full" :class="{ err: errors.identity }">
							<text class="cf-label">{{ $t('travelTicket.identity') }}</text>
							<input
								class="cf-input"
								v-model="cf.identity"
								:placeholder="identityPlaceholder"
								placeholder-class="ph"
								@input="onIdentityInput"
							/>
							<view class="cf-err" v-if="errors.identity">
								<text class="cf-err-icon">!</text>
								<text class="cf-err-text">{{ errors.identityFormat ? $t('travelTicket.identityFormat') : $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
					<view class="cf-row">
						<view class="cf-field" :class="{ err: errors.name }">
							<text class="cf-label">{{ $t('travel.name') }}</text>
							<input class="cf-input" v-model="cf.name" @input="clearErr('name')" />
							<view class="cf-err" v-if="errors.name">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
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
					<view class="cf-row">
						<view class="cf-field cf-full" :class="{ err: errors.machineCode }">
							<text class="cf-label">{{ $t('travelTicket.machineCode') }}</text>
							<input class="cf-input" v-model="cf.machineCode" @input="clearErr('machineCode')" />
							<view class="cf-err" v-if="errors.machineCode">
								<text class="cf-err-icon">!</text><text class="cf-err-text">{{ $t('travelTicket.required') }}</text>
							</view>
						</view>
					</view>
				</scroll-view>
			</view>
		</view>

		<view class="empty" v-if="!item && !railResolving">
			<text>{{ $t('travel.notFound') }}</text>
		</view>
		<view class="empty" v-else-if="railResolving">
			<text>{{ $t('common.loading') }}</text>
		</view>

		<!-- 离屏画布：App 端出票要先用 canvas 渲染再导出图片。
		     没有这个节点时 uni.createCanvasContext 拿不到画布，
		     会抛 Cannot read property 'id' of undefined（栈里是 createCanvasContext）。
		     尺寸与 manifest.json 的 canvases 声明保持一致（800×535）。 -->
		<!-- #ifndef H5 -->
		<view class="canvas-holder">
			<canvas
				canvas-id="ticketCanvas"
				id="ticketCanvas"
				class="render-canvas"
				:style="canvasStyle"
			></canvas>
		</view>
		<!-- #endif -->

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
			<app-button class="main-btn" v-if="!ticketSrc" @tap="printTicket" :loading="loading">
				<i class="fas fa-print icon-inline"></i> {{ $t('travelTicket.print') }}
			</app-button>
			<app-button class="main-btn" v-else @tap="saveTicket" :loading="saving">
				<i class="fas fa-download icon-inline"></i> {{ $t('travelTicket.saved') }}
			</app-button>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />
		<!-- 选择器必须挂 ref，否则 this.sheet / this.datePick 会退化成
		     系统 popup 甚至空实现（日期点了完全没反应） -->
		<app-action-sheet ref="sheet" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { getTravel, getTicketMeta, setTicketMeta, setRailTravels, updateTravel } from '@/common/travel.js'
	import { fetchBoundTrips } from '@/common/raillog.js'
	import { buildBottomTicketNo, buildBottomTicketNoFromMeta, isValidTicketNo } from '@/common/bottom-ticket-no.js'
	import { getPinyin } from '@/common/station.js'
	import { getSeatPrices } from '@/service/api.js'
	import { renderTicketImage } from '@/common/ticket-image.js'
	import { nextTicketSeq, formatTicketNo, parseTicketNo } from '@/common/ticketNo.js'

	/**
	 * 证件号掩码
	 *
	 * 必须按证件类型区分：旧实现无脑套用身份证的「前 10 + 4 星 + 末 4」，
	 * 护照号（如 E12345678）会被补成 E12345678****5678 —— 凭空多出数字、
	 * 长度也变了，印在票面上就是错的。
	 *
	 * 身份证 / 港澳台居住证固定 18 位，沿用国铁风格遮罩；
	 * 其余证件保留首尾、中间等长打星，长度不变。
	 *
	 * @param {string} id 证件号
	 * @param {string} idType 证件类型码（JM / NG / HZ / QT）
	 * @returns {string}
	 */
	function maskIdentity(id, idType) {
		const s = String(id || '').trim()
		if (!s) return ''
		const code = String(idType || 'JM')
		// 只有居民身份证是 18 位固定长度，才套国铁式遮罩；
		// 港澳通行证、护照等号码长度不一，走等长打星
		if (code === 'JM' && s.length === 18) {
			return s.slice(0, 10) + '****' + s.slice(-4)
		}
		// 非身份证或长度异常：只保留首尾，中间等长替换
		if (s.length <= 4) return s
		return s.slice(0, 2) + '*'.repeat(s.length - 4) + s.slice(-2)
	}

	/**
	 * 证件号格式校验（按类型）
	 *
	 * 仅做「看起来是不是这类证件」的基础校验，不做校验位计算。
	 */
	function identityOk(id, idType) {
		const s = String(id || '').trim()
		if (!s) return false
		const code = String(idType || 'JM')
		// 居民身份证：17 位数字 + 校验位（数字或 X）
		if (code === 'JM') return /^\d{17}[\dXx]$/.test(s)
		// 往来港澳通行证：C/G + 8~10 位数字，也允许纯数字旧号
		if (code === 'NG') return /^[A-Za-z]?\d{8,10}$/.test(s)
		// 护照：字母开头，字母数字混合，5~20 位
		if (code === 'HZ') return /^[A-Za-z][A-Za-z0-9]{4,19}$/.test(s)
		return s.length >= 4
	}

	/**
	 * 给 Promise 加超时
	 *
	 * 出票链路上有多处原生回调（字体加载、文件写入、canvas 导出），
	 * 任意一个不回调都会让界面永远停在工作态。
	 *
	 * @param {Promise} p
	 * @param {number} ms
	 * @param {string} [msg]
	 */
	function withTimeout(p, ms, msg) {
		return new Promise((resolve, reject) => {
			let settled = false
			const timer = setTimeout(() => {
				if (settled) return
				settled = true
				reject(new Error(msg || '生成超时，请重试'))
			}, ms)
			Promise.resolve(p).then(
				(v) => { if (!settled) { settled = true; clearTimeout(timer); resolve(v) } },
				(e) => { if (!settled) { settled = true; clearTimeout(timer); reject(e) } }
			)
		})
	}

	/** RailLog 行程的 id 带 rl_ 前缀（见 common/raillog.js 的 toTravelShape） */
	function isRailTravelId(id) {
		return /^rl[_-]/.test(String(id || ''))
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
				railResolving: false,   // 正在重新同步 RailLog 行程
				idType: 'JM',   // 证件类型选择结果
				item: null,
				loading: false,
				saving: false,
				printing: false,
				ticketSrc: '',
				confirming: false,   // 生成前确认表单是否展开
				cf: null,            // 表单字段（确认时填充）
				cfResolve: null,     // 表单确认的 Promise resolve
				errors: {}           // 逐字段校验：{ 字段名: true }
			}
		},
		computed: {
			/** 离屏画布尺寸：与 manifest 的 canvases 声明一致 */
			canvasStyle() {
				return 'width:800px;height:535px;'
			},
			/** 当前证件类型的中文名 */
			/** 证件类型选项（函数式，切换语言会自动重算） */
			idTypeList() {
				return idTypes()
			},
			/** 证件号输入提示：跟着类型变，避免用户在身份证栏填护照号 */
			identityPlaceholder() {
				const code = (this.cf && this.cf.idType) || this.idType || 'JM'
				if (code === 'JM') return $t('travelTicket.phIdCard')
				if (code === 'NG') return $t('travelTicket.phPermit')
				if (code === 'HZ') return $t('travelTicket.phPassport')
				return $t('travelTicket.phOther')
			},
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
		async onLoad(options) {
			const id = options && options.travelId ? decodeURIComponent(options.travelId) : ''
			if (!id) return
			this.travelId = id
			this.item = getTravel(id)
			if (this.item) return
			// RailLog 行程不落本地存储，只存在于内存缓存里。
			// 冷启动 / 页面栈重建后缓存是空的，按 id 就取不到，
			// 之前会直接让 this.item 变成 undefined 并在出票时崩溃。
			// 这里重新同步一次 RailLog 行程再取。
			if (!isRailTravelId(id)) return
			this.railResolving = true
			try {
				const r = await fetchBoundTrips()
				setRailTravels(r.trips || [])
				this.item = getTravel(id)
			} catch (e) {
				// 网络失败就保持空态，由页面提示「行程不存在」
			} finally {
				this.railResolving = false
			}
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
					identity: raw ? maskIdentity(raw, idType) : '',
					machineCode,
					idType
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
			/**
			 * 生成默认底票号（无扫码元数据时）
			 *
			 * 底票号形如 65948 3 0230 407 W085468：
			 * TMISM(5) + 售票点类型(1) + 窗口(4) + 月日(4) + 票号。
			 * 手工行程拿不到真实 TMISM，用预留值 00000 占位。
			 */
			defaultBottomNo(ticketNo, item) {
				const it = item || this.item || {}
				const no = ticketNo || ''
				// 从行程日期里取月日，取不到就用今天
				let mo = ''
				let dy = ''
				const mm = /(\d{4})-(\d{2})-(\d{2})/.exec(String(it.date || ''))
				if (mm) {
					mo = Number(mm[2])
					dy = Number(mm[3])
				} else {
					const d = new Date()
					mo = d.getMonth() + 1
					dy = d.getDate()
				}
				return buildBottomTicketNo({
					ticketNo: no,
					issueMonth: mo,
					issueDay: dy
				})
			},
			async openConfirm(meta) {
				const it = this.item || {}
				const m = meta || {}
				const seq = nextTicketSeq()
				this.idType = this.idType || 'JM'
				// 先定票号：确认表单与底票号必须用同一个
				const upperNo = m.ticketNo || formatTicketNo(seq)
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
					ticketNo: upperNo,
					// 身份证与姓名字段必填，但默认给占位值，用户可直接改成真实值
					// 证件号默认留空：不再预填 18 个 0 的假号码。
					// 票面要印的是真实号码，占位值只会印出一个不存在的身份。
					identity: m.identity || it.identity || '',
					name: m.name || it.name || '',
					// 底票号：扫码行程用真实元数据；手工行程按出票日期造一个
					// 合法默认值，避免该字段空着导致永远校验不过、出不了票
					machineCode: m.machineCode || buildBottomTicketNoFromMeta(m) || this.defaultBottomNo(upperNo, it),
					idType: m.idType || this.idType,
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
				// 证件号要和证件类型对得上：身份证 18 位、护照字母数字等，
				// 否则票面上会印一个与类型矛盾的号码
				if (!e.identity && !identityOk(cf.identity, cf.idType)) {
					e.identity = true
					e.identityFormat = true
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
				if (!this.item) {
					this.toast($t('travel.notFound'))
					this.confirming = false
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

				// 票面私有字段（证件号/证件类型/票号/机器码）存进打票元数据，
				// 下次进确认表单自动带回，不用每次重填；这些字段不进卡片、不参与导出
				try {
					const prev = getTicketMeta(this.item.id) || {}
					setTicketMeta(this.item.id, Object.assign({}, prev, {
						ticketNo: patch.ticketNo || cf.ticketNo || '',
						machineCode: cf.machineCode || '',
						identity: cf.identity || '',
						idType: cf.idType || '',
						name: cf.name || ''
					}))
				} catch (e) {}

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
			/** 选中证件类型（选项片直接点，不弹选择器） */
			selectCfIdType(code) {
				if (!this.cf) return
				this.cf.idType = code
				// 换了类型，之前的格式判定作废，让用户重新看到提示
				if (this.errors.identityFormat) this.$set(this.errors, 'identityFormat', false)
			},
			/** 证件号输入：清掉必填/格式两种错误标记 */
			onIdentityInput() {
				this.clearErr('identity')
				if (this.errors.identityFormat) this.$set(this.errors, 'identityFormat', false)
			},
			toggleCfMark(key) {
				if (!this.cf) return
				this.$set(this.cf.marks, key, !this.cf.marks[key])
			},

			async printTicket() {
				if (this.loading) return
				this.loading = true
				try {
					// item 可能因为页面栈重建/RailLog 缓存清空而丢失，
					// 这里再按 id 取一次，取不到才提示，避免把 undefined.id
					// 这种内部错误抛给用户
					if (!this.item && this.travelId) {
						this.item = getTravel(this.travelId)
					}
					if (!this.item) {
						this.loading = false
						this.toast($t('travel.notFound'))
						return
					}
					// 扫码导入的行程带有打票元数据，票号/票价/席别可直接沿用真实值
					const meta = getTicketMeta(this.item.id) || {}
					// 先弹确认表单，用户可改全部字段；取消则不出票
					const cf = await this.openConfirm(meta)
					if (!cf) return
					const info = {
						upperNo: cf.ticketNo,
						machineCode: cf.machineCode,
						identity: cf.identity ? maskIdentity(cf.identity, cf.idType) : '',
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
					// 总的兜底超时：任何一步挂住都不该让按钮一直转圈
					this.ticketSrc = await withTimeout(renderTicketImage({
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
					}, this), 60000)
					// 出票动画：先把车票盖住，动画结束再展示
					this.printing = true
					setTimeout(() => { this.printing = false }, 1600)
				} catch (e) {
					const msg = (e && (e.message || e.errMsg)) || String(e)
					console.log('[行程车票] 出票失败:', msg, (e && e.stack) || '')
					// 带上堆栈首帧便于定位：真机上 console 看不到时只能靠 toast
					let where = ''
					const st = (e && e.stack) || ''
					const m = /at\s+([\w$.]+)\s*\(/.exec(st)
					if (m) where = ' @' + m[1]
					this.toast('出票失败：' + msg + where)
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
	/* 离屏画布：App 端出票用，移出可视区且不参与布局 */
	/* 离屏画布容器
	   App 端 draw() 的回到只有在节点真正参与渲染时才会触发：
	   把容器挪到 left:-2000px 时节点虽存在（节点查询能查到 800×535），
	   但 draw 回调永远不来，界面就卡在「生成中」。
	   这里改为留在视口内、完全透明、尺寸 0 + overflow 裁剪，
	   既看不见也不挡交互，同时保证原生 canvas 正常渲染。 */
	.canvas-holder {
		position: fixed;
		left: 0;
		top: 0;
		width: 0;
		height: 0;
		overflow: hidden;
		opacity: 0;
		pointer-events: none;
		z-index: -1;
	}
	.render-canvas {
		position: absolute;
		left: 0;
		top: 0;
	}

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
	/* 证件类型选项片 */
	.id-chips { display: flex; flex-wrap: wrap; gap: 8px; padding: 2px 0; }
	.id-chip {
		padding: 7px 14px;
		border-radius: 9px;
		background: var(--bg);
		font-size: 13px;
		color: var(--secondary);
		border: 1.5px solid transparent;
		&.on {
			background: var(--theme-soft);
			border-color: var(--theme);
			color: var(--theme-text);
			font-weight: 600;
		}
	}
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
