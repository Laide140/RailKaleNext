<template>
	<view class="page" :style="themeStyle">

		<view class="form-card">
			<view class="form-row">
				<view class="form-group half">
					<text class="form-label">{{ $t('train.trainNo') }}<text class="req">*</text></text>
					<view class="train-input-row">
						<input
							class="form-input train-input"
							v-model="form.trainNo"
							:placeholder="$t('train.trainExample')"
							confirm-type="done"
							@blur="autoFillGate(false)"
							@confirm="autoFillGate(false)"
						/>
						<!-- 随机车次：仅 RailGo 数据源可用 -->
						<view class="lucky-btn" v-if="isRailgo" hover-class="lucky-hover" @tap="pickLuckyTrain">
							<i class="fas fa-gift"></i>
						</view>
					</view>
				</view>
				<view class="form-group half">
					<text class="form-label">{{ $t('travel.date') }}</text>
					<view class="form-input" @tap="pickDate">{{ form.date }}</view>
				</view>
			</view>
			<view class="form-row">
				<view class="form-group half">
					<text class="form-label">{{ $t('travel.departStation') }}<text class="req">*</text></text>
					<input class="form-input" v-model="form.startStation" :placeholder="$t('ph.beijingSouth')" />
				</view>
				<view class="form-group half">
					<text class="form-label">{{ $t('train.endStation') }}<text class="req">*</text></text>
					<input class="form-input" v-model="form.endStation" :placeholder="$t('ph.shanghaiHongqiao')" />
				</view>
			</view>
			<view class="form-row">
				<view class="form-group half">
					<text class="form-label">{{ $t('train.departTime') }}</text>
					<view class="train-input-row">
						<input
							class="form-input train-input"
							v-model="form.time"
							:placeholder="$t('travel.timeExample')"
							confirm-type="done"
							@confirm="autoFillTime"
						/>
						<!-- 回车按钮：按车次回填始发站发车时间 -->
						<view class="lucky-btn" hover-class="lucky-hover" @tap="autoFillTime">
							<i class="fas" :class="timeFilling ? 'fa-spinner fa-spin' : 'fa-level-down-alt'"></i>
						</view>
					</view>
				</view>
				<view class="form-group half">
					<text class="form-label">{{ $t('travel.price') }}</text>
					<view class="train-input-row">
						<input
							class="form-input train-input"
							v-model="form.price"
							:placeholder="$t('travel.priceExample')"
						/>
						<!-- 回车按钮：按车次+区间查该席别票价 -->
						<view class="lucky-btn" hover-class="lucky-hover" @tap="autoFillPrice">
							<i class="fas" :class="priceFilling ? 'fa-spinner fa-spin' : 'fa-level-down-alt'"></i>
						</view>
					</view>
				</view>
			</view>
			<view class="form-row">
				<view class="form-group half">
					<text class="form-label">{{ $t('travel.carNum') }}</text>
					<input class="form-input" v-model="form.carriageNo" :placeholder="$t('travel.carExample')" />
				</view>
				<view class="form-group half">
					<text class="form-label">{{ $t('travel.seatNum') }}</text>
					<input class="form-input" v-model="form.seatNo" :placeholder="$t('travel.seatExample2')" />
				</view>
			</view>
			<view class="form-row">
				<view class="form-group half">
					<text class="form-label">{{ $t('travel.seatType') }}</text>
					<input class="form-input" v-model="form.seatClass" :placeholder="$t('travel.seatExample')" />
				</view>
				<view class="form-group half">
					<text class="form-label">{{ $t('feature.ticketGate') }}</text>
					<view class="train-input-row">
						<input
							class="form-input train-input"
							v-model="form.checkinRoom"
							:placeholder="$t('station.gatePlaceholder')"
							confirm-type="done"
							@confirm="autoFillGate(true)"
						/>
						<!-- 回车按钮：按车次回填始发站检票口 -->
						<view class="lucky-btn" hover-class="lucky-hover" @tap="autoFillGate(true)">
							<i class="fas" :class="gateFilling ? 'fa-spinner fa-spin' : 'fa-level-down-alt'"></i>
						</view>
					</view>
				</view>
			</view>
			<view class="form-group">
				<text class="form-label">{{ $t('station.passengerName') }}<text class="req">*</text></text>
				<input class="form-input" v-model="form.name" :placeholder="$t('travel.namePlaceholder')" />
			</view>
			<view class="form-group">
				<view class="label-with-info">
					<text class="form-label">{{ $t('travelTicket.identity') }}</text>
					<!-- 信息图标：桌面端悬浮显示，移动端点击也用 toast 兜底 -->
					<view class="info-wrap" @tap="showIdentityTip">
						<i class="fas fa-circle-info info-icon"></i>
						<view class="info-tip">{{ $t('travelTicket.identityPrivacy') }}</view>
					</view>
				</view>
				<input class="form-input" v-model="form.identity" :placeholder="$t('travelTicket.identityPlaceholder')" />
			</view>
			<view class="form-group">
				<text class="form-label">{{ $t('travelTicket.ticketNo') }}</text>
				<input class="form-input" v-model="form.ticketNo" :placeholder="$t('travel.ticketExample')" />
			</view>

			<!-- 底部机器码：票面号段 + 证件类型 -->
			<view class="form-row">
				<view class="form-group half">
					<text class="form-label">{{ $t('travelTicket.machineCode') }}</text>
					<input class="form-input" v-model="form.ticketSerial" :placeholder="$t('travel.idExample')" />
				</view>
				<view class="form-group half">
					<text class="form-label">{{ $t('travelTicket.idType') }}</text>
					<view class="form-input date-input" @tap="pickIdType">{{ idTypeLabel }}</view>
				</view>
			</view>

			<!-- 票种标记：对应票面「孩 / 学 / 网 / 惠」圈标，可多选 -->
			<view class="form-group">
				<text class="form-label">{{ $t('travelTicket.marks') }}</text>
				<view class="mark-row">
					<view
						v-for="m in markOptions"
						:key="m.key"
						class="mark-chip"
						:class="{ on: form.marks[m.key] }"
						hover-class="mark-chip-hover"
						@tap="toggleMark(m.key)"
					>
						<view class="mark-box"><i v-if="form.marks[m.key]" class="fas fa-check"></i></view>
						<text class="mark-char">{{ m.label }}</text>
					</view>
				</view>
			</view>

			<app-button class="generate-btn" @tap="generateTicket" :loading="generating"><i class="fas fa-ticket-alt icon-inline"></i>{{ $t('feature.souvenirTicket') }}</app-button>

			<!-- 渲染用画布：本地绘制票面，不上传任何数据 -->
			<!--
			  H5 端不使用 uni 的 <canvas> 组件：uni-h5 会把画布像素尺寸按 DPR
			  自动放大（800×535 → 1600×1070），而 2D 上下文的 transform 仍是 1:1，
			  绘制内容只落在左上角四分之一区域，表现为「车票只剩左上角」。
			  这里改为直接由 JS 创建原生 canvas 元素，像素尺寸与绘制坐标严格 1:1，
			  不受任何组件内部逻辑影响。
			-->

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

			<!-- 车票预览 -->
			<!--
			  为避免各端图片组件语义差异（uni-image 内部结构、img 的 object-fit、
			  宽高回调时序）导致「只显示左上角一块」，预览不再使用任何 <img>/<image>
			  节点，而是把车票作为 CSS 背景图绘制在一个由 padding-bottom 撑出固定
			  宽高比的盒子上：
			    - 盒子宽度 = 父级可用宽度；
			    - 高度 = 宽度 × 画布比例（padding-bottom 百分比，纯 CSS 计算，
			      不经过 JS 测量）；
			    - 背景图 background-size:100% 100%，完整铺满盒子。
			  盒子与票面比例天然一致，且不存在「图片按原始像素撑开」的可能。
			-->
			<view class="ticket-preview" v-if="ticketSrc">
				<view class="preview-title">{{ $t('feature.souvenirTicket') }}</view>
				<view class="ticket-frame" :style="frameStyle" @tap="saveTicket">
					<view class="ticket-bg" :style="ticketBgStyle"></view>
				</view>
				<view class="save-hint" @tap="saveTicket">{{ $t('msg.longPressSave') }}</view>
				<app-button class="save-btn" @tap="saveTicket" :loading="saving">
					<i class="fas fa-download icon-inline"></i>{{ $t('msg.saveToAlbum') }}</app-button>
			</view>
		</view>
		<app-toast ref="toast" />
		<app-modal ref="modal" />
		<app-date-picker ref="datePick" />
		<app-action-sheet ref="sheet" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import { getLuckyTrain, currentSource, getTrainTimeTable, getExit, getSeatPrices, getTmism } from '@/service/api.js'
	import { renderTicket, ticketCanvasSize, TICKET_BG_SIZE, TICKET_SCALE, TICKET_LOGICAL_SIZE, FONT_FILES, FONT_UITTI, FONT_NUMBER, FONT_TRAINCODE, QR_TARGET } from '@/common/ticket-render.js'
	import { decryptAsset } from '@/common/asset-crypto.js'
	import { getBackgroundPack } from '@/common/ticket-bg-pack.js'
	import { getVectorBackgroundPack } from '@/common/ticket-bg-vector.js'
	import { getTelecode, getPinyin } from '@/common/station.js'
	import { nextTicketSeq, formatTicketNo, peekTicketSeq } from '@/common/ticketNo.js'

	// 票种标记：与票面「孩 / 学 / 网 / 惠」圈标一一对应
	const MARK_OPTIONS = [
		{ key: 'child', label: $t('mark.child') },
		{ key: 'student', label: $t('mark.student') },
		{ key: 'online', label: $t('mark.online') },
		{ key: 'discount', label: $t('mark.discount') }
	]

	// 证件类型：代码与中文名（票面底部号段后显示代码）
	const ID_TYPES = [
		{ code: 'JM', label: $t('idType.jm') },
		{ code: 'NG', label: $t('idType.ng') },
		{ code: 'HZ', label: $t('idType.hz') },
		{ code: 'QT', label: $t('idType.qt') }
	]

	/**
	 * 席别名归一化：去掉末尾的「座」「卧」差异，便于和接口返回的席别名匹配
	 * 例："二等" 与 "二等座" 视为同一席别
	 */
	function seatNameOf(name) {
		return String(name || '').replace(/[\s座卧]$/g, '').trim()
	}

	export default pageAsComponent({
		computed: {
			/**
			 * 预览框：用 padding-bottom 百分比撑出与画布完全一致的宽高比。
			 *
			 * 纯 CSS 计算，不经过 JS 测量、不依赖图片宽高回调：
			 * 宽度跟随父级，高度 = 宽度 × (画布高/画布宽)，盒子比例永远正确。
			 */
			frameStyle() {
				const s = ticketCanvasSize()
				return `padding-bottom:${(s.height / s.width * 100).toFixed(4)}%;`
			},
			/**
			 * 车票背景图：把生成的图片当作 CSS 背景铺满预览框。
			 *
			 * 背景图按盒子尺寸绘制、background-size:100% 100% 铺满，
			 * 不会像 <img>/<image> 那样被内部样式（如 uni-image 的
			 * width/height:100%）或 object-fit 语义影响，因此不可能只显示左上角。
			 */
			ticketBgStyle() {
				if (!this.ticketSrc) return ''
				// data:/blob: URL 里是 base64 或已编码字符，不含引号与换行，可直接内联
				return `background-image:url("${this.ticketSrc}");`
			},
			/**
			 * App / 小程序画布显示尺寸：与 manifest 里 app-plus.canvases 声明的
			 * 逻辑尺寸（800×535）严格一致，否则截取会被裁。
			 * H5 不使用这个组件（走自建原生 canvas，按高清倍率输出）。
			 */
			canvasStyle() {
				return `width:${TICKET_LOGICAL_SIZE.width}px;height:${TICKET_LOGICAL_SIZE.height}px;`
			},
			/** 当前证件类型的中文名 */
			idTypeLabel() {
				const t = ID_TYPES.find(x => x.code === this.form.idType)
				return t ? t.label : ID_TYPES[0].label
			},
			// 仅 RailGo 数据源提供随机车次
			isRailgo() { return currentSource() === 'railgo' }
		},
		watch: {
			/**
			 * 出发站变化 → 自动填充机器码前 5 位（TMISM）
			 *
			 * TMISM 是出票站编码，与票面出发站对应。
			 * 用户手动改过前 5 位的，不覆盖（尊重手工输入）。
			 */
			'form.startStation'(val) {
				this.syncTmism(val)
			}
		},
		data() {
			return {
				markOptions: MARK_OPTIONS,   // 票种标记选项
				generating: false,
				luckyLoading: false,
				saving: false,
				ticketSrc: '',
				bgSrc: '',            // 解密后的底纹 DataURL 缓存
				bgImagePath: '',      // 底图临时路径缓存（App/小程序）
				gateFilling: false,   // 检票口回填中，防重复触发
				timeFilling: false,
				priceFilling: false,   // 票价回填中
				form: {
					// 票号默认 A000001，每生成一张自动 +1，超过 A999999 回到 A000001
					ticketNo: formatTicketNo(nextTicketSeq()),
					startStation: '',
					endStation: '',
					trainNo: '',
					date: '',
					time: '',
					carriageNo: '',
					seatNo: '',
					seatClass: '',
					price: '',
					identity: '',
					name: '',
					ticketSerial: '23795310160122L098453',  // 票面底部号段（可手改）
					idType: 'JM',                            // 证件类型代码
					qrcodeString: '',
					checkinRoom: '',
					marks: { child: false, student: false, online: false, discount: false },
					startStationPY: '',
					endStationPY: ''
				}
			}
		},
		onLoad() {
			const d = new Date()
			this.form.date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
			this.form.qrcodeString = QR_TARGET
		},
		methods: {
			/**
			 * 按站名拉 TMISM 并填到机器码前 5 位
			 *
			 * 机器码结构：[0..4] TMISM + [5..] 售票点/窗口/日期/票号。
			 * 只替换前 5 位，其余原样保留。
			 */
			async syncTmism(station) {
				// 接口只认不带「站」后缀的站名
				const name = String(station || '').trim().replace(/站$/, '')
				if (!name) return
				try {
					const code = await getTmism(name)
					if (!code) return
					// 期间又改了站名则放弃这次结果
					if (String(this.form.startStation || '').trim().replace(/站$/, '') !== name) return
					const cur = String(this.form.ticketSerial || '')
					this.form.ticketSerial = code + cur.slice(5)
				} catch (e) {}
			},
			/**
			 * 在时刻表 stops 里定位「票面始发站」（乘车区间的起点，不是车次全程始发）
			 *
			 * 票面始发/终到是乘车区间，可以是中途站，因此必须按站名在 stops 里精确找，
			 * 不能直接取 stops[0]。找不到时回退首站并返回 fallback 标记。
			 *
			 * @returns {{stop:Object|null, index:number, fallback:boolean}}
			 */
			findBoardStop(d) {
				const stops = (d && d.stops) || []
				if (!stops.length) return { stop: null, index: -1, fallback: false }
				const norm = v => String(v || '').replace(/站$/, '').trim()
				const want = norm(this.form.startStation)
				if (!want) return { stop: stops[0], index: 0, fallback: false }
				for (let i = 0; i < stops.length; i++) {
					if (norm(stops[i].station_name) === want) {
						return { stop: stops[i], index: i, fallback: false }
					}
				}
				return { stop: stops[0], index: 0, fallback: true }
			},

			/**
			 * 回填检票口（乘车区间始发站的检票口）
			 *
			 * 1) 车次+日期 → 时刻表
			 * 2) 按票面始发站在 stops 里定位该站
			 * 3) 站名 → 本地车站表反查电报码（离线）
			 * 4) 车次+电报码 → stationExit 拿检票口
			 */
			async autoFillGate(force) {
				const train = String(this.form.trainNo || '').trim()
				if (!train) return
				// 失焦时已有值不覆盖；点右侧按钮（force=true）时强制重新查询
				if (!force && String(this.form.checkinRoom || '').trim()) return
				if (this.gateFilling) return
				this.gateFilling = true
				try {
					const tt = await getTrainTimeTable(train, this.form.date)
					const d = (tt && tt.code === 0 && tt.data) ? tt.data : null
					if (!d) return
					const { stop, fallback } = this.findBoardStop(d)
					const stationName = (stop && stop.station_name) || ''
					if (!stationName) return
					if (fallback && this.form.startStation) {
						this.toast($t('msg.trainNotStop') + this.form.startStation.replace(/站$/, '') + '站')
						return
					}

					// 站名 → 电报码（本地表，离线）
					const telecode = await getTelecode(String(stationName).replace(/站$/, ''))
					if (!telecode) return

					const res = await getExit(train, telecode)
					if (!res || !res.success || !res.data) {
						this.toast($t('msg.noTicketGate'))
						return
					}
					const gate = this.pickGateText(res.data.entrance)
					if (gate) this.form.checkinRoom = '检票口：' + gate
				} catch (e) {
					// 静默失败，不打扰填表
				} finally {
					this.gateFilling = false
				}
			},
			/** 移动端没有 hover，点图标用 toast 兜底 */
			showIdentityTip() {
				this.toast($t('msg.identityPrivacy2'))
			},
			/** 按车次回填「票面始发站」的发车时间 */
			async autoFillTime() {
				const train = String(this.form.trainNo || '').trim()
				if (!train) {
					this.toast($t('msg.enterTrainNoFirst'))
					return
				}
				if (this.timeFilling) return
				this.timeFilling = true
				try {
					const tt = await getTrainTimeTable(train, this.form.date)
					const d = (tt && tt.code === 0 && tt.data) ? tt.data : null
					if (!d) {
						this.toast($t('msg.trainNotFound'))
						return
					}
					// 取「票面始发站」在 stops 里的发车时间，不是车次全程首站
					const { stop, fallback } = this.findBoardStop(d)
					if (fallback && this.form.startStation) {
						this.toast($t('msg.trainNotStop') + this.form.startStation.replace(/站$/, '') + '站')
						return
					}
					const t = (stop && (stop.depart_time || stop.arrive_time)) || ''
					if (t) this.form.time = t
					else this.toast($t('msg.noDepartTime'))
				} catch (e) {
					this.toast($t('msg.queryFailed'))
				} finally {
					this.timeFilling = false
				}
			},
			/**
			 * 回填票价
			 *
			 * 按「车次 + 发到站 + 日期」查出该区间的席别票价，取票面席别对应的那一档；
			 * 席别匹配不上时沿用该车次最低价。
			 * 孩票按半价计算，学生票按 75 折。
			 */
			async autoFillPrice() {
				const train = String(this.form.trainNo || '').trim()
				const from = String(this.form.startStation || '').trim()
				const to = String(this.form.endStation || '').trim()
				if (!train || !from || !to) {
					this.toast($t('msg.fillTrainAndRoute'))
					return
				}
				if (this.priceFilling) return
				this.priceFilling = true
				try {
					const prices = await getSeatPrices(from, to, train, this.form.date)
					if (!prices.length) {
						this.toast($t('msg.trainNotFound'))
						return
					}
					// 按票面席别名精确匹配；匹配不到就取最低价
					const want = seatNameOf(this.form.seatClass)
					let pick = want ? prices.find((p) => seatNameOf(p.name) === want) : null
					if (!pick) pick = prices.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a), prices[0])
					const base = Number(pick.price)
					if (!(base > 0)) {
						this.toast($t('msg.noPrice'))
						return
					}
					// 票种标记决定折扣：孩票半价，学生票 75 折
					const m = (this.form.marks || {})
					let rate = 1
					if (m.child) rate = 0.5
					else if (m.student) rate = 0.75
					this.form.price = (base * rate).toFixed(1)
					if (!this.form.seatClass) this.form.seatClass = pick.name || ''
				} catch (e) {
					this.toast($t('msg.queryFailed'))
				} finally {
					this.priceFilling = false
				}
			},
			/**
			 * 从 stationExit 的 entrance 数组里提取简洁检票口文本
			 * entrance[0] 形如「16检票口,17检票口,快速进站3厅16、17检票口」
			 * 目标：取出所有「数字+可选字母」的检票口，拼成「16、17」
			 */
			pickGateText(entrance) {
				if (!entrance || !entrance.length) return ''
				const first = String(entrance[0] || '')
				const nums = []
				const re = /(\d{1,3}[A-Za-z]?)检票口/g
				let m
				while ((m = re.exec(first)) !== null) {
					if (nums.indexOf(m[1]) < 0) nums.push(m[1])
				}
				if (nums.length) return nums.join('、')
				// 兜底：去掉「检票口」字样后取第一段
				return first.split(',')[0].replace(/检票口/g, '').trim()
			},
			/** 随机车次：填充车次、始发、终点、发车时间 */
			async pickLuckyTrain() {
				if (this.luckyLoading) return
				this.luckyLoading = true
				try {
					const r = await getLuckyTrain()
					if (!r) {
						this.toast($t('msg.luckyTrainFailed'))
						return
					}
					this.form.trainNo = r.trainNo
					this.form.startStation = r.startStation
					this.form.endStation = r.endStation
					if (r.departTime) this.form.time = r.departTime
					// 检票口随始发站一起回填（清空旧值后强制查询）
					this.form.checkinRoom = ''
					this.gateFilling = false
					await this.autoFillGate(true)
				} finally {
					this.luckyLoading = false
				}
			},
			/** 生成纪念车票：全部在本地 canvas 完成，不请求服务端 */
			/** 切换票种标记（多选）：对应票面「孩 / 学 / 网 / 惠」圈标 */
			toggleMark(key) {
				this.$set(this.form.marks, key, !this.form.marks[key])
			},

			async generateTicket() {
				const f = this.form
				if (!f.startStation || !f.endStation || !f.trainNo || !f.name) {
					this.toast($t('msg.fillRequired'))
					return
				}
				if (this.generating) return
				this.generating = true
				try {
					this.ticketSrc = await this.drawTicket()
					// 生成成功后再把票号推进到下一张，避免失败也占用序号
					this.form.ticketNo = formatTicketNo(nextTicketSeq())
				} catch (e) {
					// 失败原因不吞掉：之前只提示「生成失败」，问题根本无从定位
					const msg = (e && (e.errMsg || e.message)) || String(e || $t('msg.unknownError'))
					console.error('[纪念车票] 生成失败：', e)
					this.toast('生成失败：' + msg)
				} finally {
					this.generating = false
				}
			},

			/**
			 * 取绘制用车票画布（仅 H5）
			 *
			 * 完全自建的原生 canvas，不经过 uni-canvas 组件：
			 * uni-h5 会按 DPR 把画布像素尺寸放大到 1600×1070，而上下文
			 * transform 仍是 1:1，导致内容只画在左上角 1/4，预览便只剩左上角。
			 * 自建画布不挂到可见布局中，像素尺寸与绘制坐标严格一一对应。
			 * @returns {HTMLCanvasElement}
			 */
			getTicketCanvasEl() {
				if (!this._canvasEl) {
					this._canvasEl = document.createElement('canvas')
				}
				return this._canvasEl
			},

			/**
			 * 下载并解密底纹加密包，得到可绘制用的 SVG DataURL
			 *
			 * 底纹不以明文随包分发，运行期解密后仅在内存中使用，不落盘。
			 * 结果缓存，同一页面生命周期内只解密一次。
			 * @returns {Promise<string>} data:image/svg+xml;base64,...
			 */
			/**
			 * 读取底纹加密包（.rbk）原始字节
			 *
			 * App 走本地文件（_www 下随包分发），小程序走文件系统，H5 走 fetch 请求。
			 */
			/** UTF-8 字符串 → base64（各端统一，不依赖 btoa） */
			utf8ToBase64(str) {
				const bytes = []
				for (let i = 0; i < str.length; i++) {
					let c = str.charCodeAt(i)
					if (c < 0x80) bytes.push(c)
					else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f))
					else if (c >= 0xd800 && c <= 0xdbff && i + 1 < str.length) {
						const cp = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00)
						bytes.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f))
					} else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f))
				}
				const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
				let out = ''
				for (let i = 0; i < bytes.length; i += 3) {
					const b0 = bytes[i], b1 = bytes[i + 1], b2 = bytes[i + 2]
					out += B64[b0 >> 2]
					out += B64[((b0 & 3) << 4) | ((b1 || 0) >> 4)]
					out += b1 === undefined ? '=' : B64[((b1 & 15) << 2) | ((b2 || 0) >> 6)]
					out += b2 === undefined ? '=' : B64[b2 & 63]
				}
				return out
			},

			/**
			 * 底纹栅格化倍率
			 *
			 * H5 用高清倍率（票面按 SCALE 超采样输出）；
			 * App / 小程序画布固定为逻辑尺寸，底纹按 1 倍即可。
			 */
			bgRasterScale() {
				// #ifdef H5
				return TICKET_SCALE
				// #endif
				// #ifndef H5
				return 1
				// #endif
			},

			/**
			 * 读取底纹加密包字节
			 *
			 * H5：请求 static/ticket/rail.rbk（SVG 矢量包）
			 * App：使用内嵌在 JS 里的加密包 —— App 端读打包内文件不可靠
			 *      （getFileSystemManager 未实现、plus.io 读 _www 会静默卡住），
			 *      内嵌是最确定的做法，且密文本身也有一定防提取效果。
			 */
			readLocalPack() {
				try {
					let bytes = null
					// #ifdef H5
					// H5 用矢量包：任意缩放清晰
					bytes = getVectorBackgroundPack()
					console.log('[车票] 使用内嵌矢量底纹包，长度:', bytes && bytes.length)
					// #endif
					// #ifndef H5
					// App / 小程序用位图包：原生 canvas 不支持 SVG
					bytes = getBackgroundPack()
					console.log('[车票] 使用内嵌位图底纹包，长度:', bytes && bytes.length)
					// #endif
					return Promise.resolve(bytes)
				} catch (e) {
					return Promise.reject(new Error('底纹包不可用：' + ((e && e.message) || e)))
				}
			},

			loadBgSrc() {
				if (this.bgSrc) return Promise.resolve(this.bgSrc)
				if (this.bgPromise) return this.bgPromise
				this.bgPromise = this.readLocalPack()
					.then(async (data) => {
						// #ifdef H5
						console.log('[车票] H5 开始解密 SVG')
						let rasterScale = 1
						try {
							rasterScale = this.bgRasterScale()
						} catch (e) {
							console.error('[车票] bgRasterScale 失败:', e)
						}
						const targetW = Math.round(TICKET_BG_SIZE.width * rasterScale)
						console.log('[车票] 目标宽度:', targetW, '尺度:', rasterScale)
						const svg = await decryptAsset(data, { width: targetW })
						console.log('[车票] SVG 解密完成，字符数:', svg && svg.length)
						const b64 = this.utf8ToBase64(svg)
						console.log('[车票] base64 完成，长度:', b64 && b64.length)
						this.bgSrc = 'data:image/svg+xml;base64,' + b64
						return this.bgSrc
						// #endif

						// #ifndef H5
						// 二进制模式：底纹是预渲染的 JPEG，不能走文本解码
						console.log('[车票] 解密底纹，原始字节:', data && data.byteLength)
						const bytes = await decryptAsset(data, { binary: true })
						console.log('[车票] 解密完成，位图字节:', bytes && bytes.length)
						const path = await this.writeBgTempFile(bytes)
						console.log('[车票] 底纹临时文件:', path)
						this.bgSrc = path
						return path
						// #endif
					})
					.catch((e) => {
						// 失败不缓存，允许下次重试
						this.bgPromise = null
						throw e
					})
				return this.bgPromise
			},

			/**
			 * 把底纹位图字节写成临时文件，返回本地路径（App / 小程序）
			 *
			 * canvas 绘制和 getImageInfo 都更适合直接用文件路径，
			 * 也不用把 400KB 的 base64 字符串在两端各搬一次。
			 */
			/**
			 * 把位图字节转成 data URL（App / 小程序）
			 *
			 * 不走文件系统：plus.io 在本项目基座上整体不可靠
			 * （读 _www 卡住、写 _doc 也可能卡住），而 400KB 的 base64
			 * 完全在内存里拼装，确定能拿到结果。
			 * canvas 的 drawImage 与 getImageInfo 都接受 data URL。
			 */
			writeBgTempFile(bytes) {
				// #ifdef APP-PLUS
				return new Promise((resolve, reject) => {
					try {
						const arr = bytes instanceof Uint8Array
							? bytes
							: new Uint8Array(bytes)
						// 分块转字符，避免 String.fromCharCode 参数过多导致栈溢出
						let bin = ''
						const CHUNK = 0x8000
						for (let i = 0; i < arr.length; i += CHUNK) {
							bin += String.fromCharCode.apply(null, arr.subarray(i, i + CHUNK))
						}
						const b64 = btoa(bin)
						console.log('[车票] 底纹 dataURL 生成完成，长度:', b64.length)
						resolve('data:image/jpeg;base64,' + b64)
					} catch (e) {
						reject(new Error('底纹转 dataURL 失败：' + ((e && e.message) || e)))
					}
				})
				// #endif

				// #ifdef MP
				return new Promise((resolve, reject) => {
					try {
						const fs = uni.getFileSystemManager()
						const filePath = `${uni.env.USER_DATA_PATH}/ticket_bg.jpg`
						fs.writeFile({
							filePath,
							data: bytes.buffer || bytes,
							success: () => resolve(filePath),
							fail: (err) => reject(err)
						})
					} catch (e) {
						reject(e)
					}
				})
				// #endif
			},

			/**
			 * 把底纹拿到「可直接绘制」的本地图片路径（App / 小程序）
			 *
			 * 底纹已经是预渲染位图（loadBgSrc 解密后写入临时文件），
			 * 这里只需再走一次 getImageInfo 拿到平台认可的路径。
			 */
			/** 选择证件类型（底部选项表，自绘组件 + 系统兜底） */
			async pickIdType() {
				const idx = await this.sheet({
					title: $t('travelTicket.idType'),
					itemList: ID_TYPES.map(t => `${t.label}（${t.code}）`)
				})
				if (typeof idx !== 'number' || idx < 0) return
				this.form.idType = ID_TYPES[idx].code
			},

			/** 站名 → 拼音，表单没填时自动补（离线查本地车站表） */
			async ensurePinyin() {
				const f = this.form
				if (!f.startStationPY && f.startStation) {
					const py = await getPinyin(f.startStation.replace(/站$/, ''))
					if (py) f.startStationPY = py
				}
				if (!f.endStationPY && f.endStation) {
					const py = await getPinyin(f.endStation.replace(/站$/, ''))
					if (py) f.endStationPY = py
				}
			},

			/** 表单 → 渲染参数 */
			buildTicketParams() {
				const f = this.form
				return {
					ticketNo: f.ticketNo,
					checkinRoom: f.checkinRoom
						? (/^检票口/.test(f.checkinRoom) ? f.checkinRoom : $t('station.gateWithValue', { v: f.checkinRoom }))
						: '',
					startStation: f.startStation,
					startStationPY: f.startStationPY,
					trainNo: f.trainNo,
					endStation: f.endStation,
					endStationPY: f.endStationPY,
					date: f.date,
					time: f.time || '00:00',
					carriageNo: f.carriageNo || '01',
					seatNo: f.seatNo || '1',
					seatPosition: '',
					price: f.price || '0',
					identity: f.identity || '',
					name: f.name,
					seatClass: f.seatClass || '二等座',
					ticketMachineId: '',            // 由号段 + 证件类型拼装
					ticketSerial: f.ticketSerial,
					idType: f.idType,
					qrcodeString: f.qrcodeString,
					marks: f.marks || {},           // 票种标记：来自表单多选
					lines: { line1: '', line2: $t('travelTicket.noForReimburse'), line3: null }
				}
			},

			async loadBgImage() {
				if (this.bgImagePath) return this.bgImagePath
				const src = await this.loadBgSrc()
				console.log('[车票] 底纹源就绪:', String(src).slice(0, 40) + '...')
				// App 端 canvas 的 drawImage 直接支持 data URL，
				// 无需再经 getImageInfo 转本地路径（那一步依赖文件系统，
				// 在本项目基座上会静默卡住）。
				// #ifdef APP-PLUS
				if (String(src).indexOf('data:') === 0) {
					this.bgImagePath = src
					return src
				}
				// #endif
				return await new Promise((resolve, reject) => {
					uni.getImageInfo({
						src,
						success: (r) => {
							console.log('[车票] getImageInfo 成功:', r.path)
							this.bgImagePath = r.path
							resolve(r.path)
						},
						fail: (err) => reject(new Error($t('msg.bgParseFailed') + (err && err.errMsg ? '：' + err.errMsg : '')))
					})
				})
			},

			/**
			 * 把表单渲染成车票图片
			 *
			 * H5：原生 canvas → toDataURL
			 * App/小程序：uni.createCanvasContext + canvasToTempFilePath
			 *
			 * ⚠️ canvas 尺寸必须在 manifest 的 app-plus.canvases 里声明，
			 *    否则 App 端按默认尺寸建画布，超出部分会被裁掉（截取不完整）。
			 */
			/**
			 * 注册并等待票面所需字体就绪（仅 H5）
			 *
			 * canvas 的 ctx.font 不会自动触发字体加载：若字体还没加载完就绘制，
			 * 会静默回退到系统字体，票面字体就不对了。因此先 @font-face 注册，
			 * 再用 document.fonts.load() 预加载并等待完成；结果缓存，只做一次。
			 */
			ensureTicketFonts() {
				if (this._fontsReady) return this._fontsReady

				// #ifdef H5
				this._fontsReady = (async () => {
					if (typeof document === 'undefined' || !document.fonts) return
					const loads = []
					for (const family of Object.keys(FONT_FILES)) {
						let url = FONT_FILES[family]
						// 按站点基址解析，兼容子路径部署（线上为 /h5/）
						try { url = new URL(url, document.baseURI).href } catch (e) {}
						try {
							const face = new FontFace(family, `url("${url}")`)
							document.fonts.add(face)
							// 用票面会出现的字符触发加载（含中文与数字）
							loads.push(face.load().then(() => {}).catch(() => {}))
						} catch (e) {
							// 个别环境不支持 FontFace 构造，退回 load()
							loads.push(document.fonts.load(`40px "${family}"`).catch(() => {}))
						}
					}
					await Promise.all(loads)
					// 双保险：等 document.fonts 全部就绪
					if (document.fonts.ready) await document.fonts.ready
					console.log('[车票] H5 字体加载完成')
				})()
				return this._fontsReady
				// #endif

				// #ifndef H5
				// App / 小程序：canvas 的 ctx.font 要靠 uni.loadFontFace 注册，
				// 不注册的话所有字符都会回退到系统字体（票面字体就不对了）。
				// 每个字体单独加载，失败也继续（缺字体时回退，不阻断出票）。
				this._fontsReady = (async () => {
					const families = Object.keys(FONT_FILES)
					await Promise.all(families.map((family) => new Promise((resolve) => {
						// FONT_FILES 里是相对路径（如 static/font/x.ttf），
						// App 端要拼成 /static/... 与 _www 绝对路径依次尝试
						const rel = String(FONT_FILES[family]).replace(/^\//, '')
						const url = '/' + rel
						const candidates = [url, rel, '_www' + url]
						try {
							candidates.push(plus.io.convertLocalFileSystemURL('_www' + url))
						} catch (e) {}
						let idx = 0
						const tryNext = () => {
							if (idx >= candidates.length) {
								console.error('[车票] 字体全部路径失败:', family)
								resolve()
								return
							}
							const src = candidates[idx++]
							try {
								uni.loadFontFace({
									global: true,
									family,
									source: `url("${src}")`,
									success: () => {
										console.log('[车票] 字体加载成功:', family, '←', src)
										resolve()
									},
									fail: (err) => {
										console.warn('[车票] 字体路径失败:', src, err && err.errMsg)
										tryNext()
									}
								})
							} catch (e) {
								console.warn('[车票] loadFontFace 异常:', src, e && e.message)
								tryNext()
							}
						}
						tryNext()
					})))
				})()
				return this._fontsReady
				// #endif
			},

			async drawTicket() {
				await this.ensurePinyin()
				// 字体必须在绘制前就绪：canvas 不会自己触发字体加载
				await this.ensureTicketFonts()
				const params = this.buildTicketParams()
				const size = ticketCanvasSize()

				// #ifdef H5
				const [bgSrc, canvas] = await Promise.all([this.loadBgSrc(), this.getTicketCanvasEl()])
				console.log('[车票] H5 底纹 src 就绪，长度:', String(bgSrc).length, '画布:', !!canvas)
				const bg = await new Promise((resolve, reject) => {
					const img = new Image()
					img.onload = () => {
						console.log('[车票] H5 底纹图片解码完成')
						resolve(img)
					}
					img.onerror = (e) => {
						console.error('[车票] H5 底纹解码失败', e)
						reject(new Error($t('msg.bgDecodeFailed')))
					}
					img.src = bgSrc
				})
				if (!canvas) throw new Error($t('msg.canvasNotReady'))
				// 先设像素尺寸（高清倍率已是最终像素），再取上下文：
				// 设置 width/height 会重置画布状态与变换
				canvas.width = size.width
				canvas.height = size.height
				const ctx2d = canvas.getContext('2d')
				// renderTicket 内部会复位变换并按传入倍率缩放
				renderTicket(ctx2d, bg, params, TICKET_SCALE)
				// 用 JPEG 输出：票面是照片级底纹，PNG 会到 2.7MB，
				// 超长 dataURL 在 App 端 WebView 里渲染迟滞（曾导致预览只显示左上角）
				return canvas.toDataURL('image/jpeg', 0.85)
				// #endif

				// #ifndef H5
				// App / 小程序：画布尺寸固定为逻辑尺寸（manifest 里声明 800×535），
				// 因此不能走 H5 的高清超采样 —— 倍率必须传 1，否则内容被放大到画布外，
				// 且下面的截取范围也必须用逻辑尺寸，否则 canvasToTempFilePath
				// 会要求裁一块比画布还大的区域，回调可能永远不来（表现为死循环卡住）。
				const logical = TICKET_LOGICAL_SIZE
				console.log('[车票] 开始加载底纹图')
				const src = await this.loadBgImage()
				console.log('[车票] 底纹就绪，开始绘制画布')
				const ctx = uni.createCanvasContext('ticketCanvas', this)
				// 预热字体：canvas 只有真正用到字体时才会去取字形，
				// 先给每套字体各设一次，确保后续 fillText 拿到的是自定字体
				// 而不是系统回退（否则票面会出现「部分字是系统字体」）。
				try {
					ctx.font = '12px ' + FONT_UITTI
					ctx.font = '12px ' + FONT_NUMBER
					ctx.font = '12px ' + FONT_TRAINCODE
				} catch (e) {}
				// renderTicket 内部会先复位变换并清屏，按逻辑坐标绘制
				renderTicket(ctx, src, params, 1)
				await new Promise((resolve) => {
					// draw(true, cb) = 清空后重绘，保证只留本次内容
					ctx.draw(true, () => {
						console.log('[车票] draw 回调完成，开始导出')
						resolve()
					})
				})
				return await new Promise((resolve, reject) => {
					uni.canvasToTempFilePath({
						canvasId: 'ticketCanvas',
						fileType: 'jpg',
						quality: 0.92,
						x: 0,
						y: 0,
						width: logical.width,
						height: logical.height,
						destWidth: logical.width,
						destHeight: logical.height,
						success: (res) => {
							console.log('[车票] 导出成功:', res.tempFilePath)
							resolve(res.tempFilePath)
						},
						fail: (err) => {
							console.error('[车票] 导出失败:', err)
							reject(err)
						}
					}, this)
				})
				// #endif
			},

			/**
			 * 保存车票到相册（长按 / 点击图片均可触发）
			 *
			 * 图片是 data:base64 URL，各端处理方式不同：
			 *  - App：写临时文件后调 uni.saveImageToPhotosAlbum
			 *  - H5 ：download 属性触发浏览器下载
			 *  - 小程序：需用户授权相册
			 */
			async saveTicket() {
				if (!this.ticketSrc || this.saving) return
				this.saving = true
				try {
					// #ifdef H5
					const a = document.createElement('a')
					a.href = this.ticketSrc
					a.download = `RailKale-Ticket-${this.form.ticketNo}.jpg`
					document.body.appendChild(a)
					a.click()
					document.body.removeChild(a)
					this.toast($t('msg.downloadStarted'))
					// #endif

					// #ifndef H5
					// 非 H5 平台 canvasToTempFilePath 已给出真实文件路径，直接保存
					const filePath = String(this.ticketSrc).indexOf('data:') === 0
						? await this.writeTempFile()
						: this.ticketSrc
					await this.saveToAlbum(filePath)
					this.toast($t('msg.savedToAlbum'), 'success')
					// #endif
				} catch (err) {
					const msg = (err && (err.errMsg || err.message)) || ''
					if (msg.indexOf('auth deny') >= 0 || msg.indexOf('authorize') >= 0) {
						this.promptAuth()
					} else if (msg.indexOf('cancel') < 0) {
						this.toast($t('msg.saveFailedRetry'))
					}
				} finally {
					this.saving = false
				}
			},

			// base64 车票 → 本地临时文件路径（供 saveImageToPhotosAlbum 使用）
			// App 端用 plus.io 写入 _doc，小程序端用 FileSystemManager
			writeTempFile() {
				return new Promise((resolve, reject) => {
					const base64 = String(this.ticketSrc).split(',')[1] || ''
					if (!base64) return reject(new Error($t('msg.ticketEmpty')))

					// #ifdef APP-PLUS
					plus.io.resolveLocalFileSystemURL('_doc/', (root) => {
						root.getDirectory('RailKale', { create: true }, (dir) => {
							const fname = `ticket_${Date.now()}.jpg`
							dir.getFile(fname, { create: true }, (fileEntry) => {
								fileEntry.createWriter((writer) => {
									writer.onwrite = () => resolve(fileEntry.toLocalURL())
									writer.onerror = reject
									const binary = atob(base64)
									const buf = new ArrayBuffer(binary.length)
									const view = new Uint8Array(buf)
									for (let i = 0; i < binary.length; i++) view[i] = binary.charCodeAt(i)
									writer.write(buf)
								}, reject)
							}, reject)
						}, reject)
					}, reject)
					// #endif

					// #ifdef MP
					uni.getFileSystemManager().writeFile({
						filePath: `${uni.env.USER_DATA_PATH}/ticket_${Date.now()}.jpg`,
						data: base64,
						encoding: 'base64',
						success: (res) => resolve(res.filePath || `${uni.env.USER_DATA_PATH}/ticket.jpg`),
						fail: reject
					})
					// #endif
				})
			},

			saveToAlbum(filePath) {
				return new Promise((resolve, reject) => {
					uni.saveImageToPhotosAlbum({ filePath, success: resolve, fail: reject })
				})
			},

			async pickDate() {
				const v = await this.datePick({ value: this.form.date, title: $t('travel.rideDate') })
				if (v) this.form.date = v
			},

			// 被拒绝授权时引导去设置页开启
			async promptAuth() {
				const res = await this.dialog({
					title: $t('msg.needAlbumPermission'),
					content: $t('msg.ticketNeedAlbum'),
					confirmText: $t('msg.goSettings'),
					cancelText: '取消'
				})
				if (res.confirm) uni.openSetting({})
			}
		}
	})
</script>

<style lang="scss">
	.page { font-family: var(--font); -webkit-font-smoothing: antialiased;
		min-height: 100vh;
		background: #f2f2f7;
		padding: 20rpx;
	}

	.form-card {
		background: #fff;
		border-radius: 20rpx;
		padding: 30rpx;
		box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06);
	}

	.form-row {
		display: flex;
		gap: 20rpx;
	}

	.form-group {
		margin-bottom: 24rpx;
	}

	.form-group.half {
		width: 50%;
	}

	/* 车次输入框 + 随机按钮 */
	.train-input-row { display: flex; align-items: center; gap: 8rpx; }
	.train-input { flex: 1; min-width: 0; }
	.lucky-btn {
		flex-shrink: 0;
		width: 72rpx;
		height: 72rpx;
		border-radius: 12rpx;
		background: var(--theme-soft);
		display: flex;
		align-items: center;
		justify-content: center;
		i { font-size: 30rpx; color: var(--theme-text); }
	}
	.lucky-hover { opacity: 0.6; }

	/* 渲染用画布：不参与视觉，但必须真实存在于布局中且尺寸与绘制一致。
	   App 端不能移出屏幕（离屏后 canvas 可能不渲染），改用透明度隐藏。 */
	/* 画布容器：0 尺寸 + 裁剪，画布再大也不会遮挡或撑开页面 */
	.canvas-holder {
		position: fixed;
		left: -2000px;
		top: 0;
		width: 1px;
		height: 1px;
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

	.label-with-info {
		display: flex;
		align-items: center;
		margin-bottom: 8rpx;
	}
	.label-with-info .form-label { margin-bottom: 0; }
	.info-wrap {
		position: relative;
		display: inline-flex;
		align-items: center;
		margin-left: 8rpx;
	}
	.info-icon { font-size: 24rpx; color: #a0a6ad; }
	/* 悬浮提示：桌面端 hover 显示 */
	.info-tip {
		display: none;
		position: absolute;
		left: 50%;
		bottom: 100%;
		transform: translateX(-50%);
		margin-bottom: 10rpx;
		white-space: nowrap;
		background: rgba(28, 28, 30, 0.9);
		color: #fff;
		font-size: 22rpx;
		line-height: 1.4;
		padding: 8rpx 14rpx;
		border-radius: 8rpx;
		z-index: 20;
		pointer-events: none;
	}
	.info-wrap:hover .info-tip { display: block; }

	.form-label {
		font-size: 24rpx;
		color: #999;
		display: block;
		margin-bottom: 8rpx;
	}
	/* 必填项标记 */
	.req {
		color: #e74c3c;
		margin-left: 4rpx;
	}

	.form-input {
		font-size: 28rpx;
		color: #333;
		padding: 0 16rpx;
		background: #f5f7fa;
		border-radius: 10rpx;
		width: 100%;
		/* uni-app 的 input 需显式高度 */
		height: 80rpx;
		line-height: 80rpx;
		box-sizing: border-box;
	}

	.generate-btn {
		width: 100%;
		background: linear-gradient(135deg, #FF6B35, #E74C3C);
		color: #fff;
		font-size: 30rpx;
		height: 88rpx;
		line-height: 88rpx;
		border-radius: 50rpx;
		margin: 20rpx 0;
		font-weight: bold;
	}

	/* 生成/保存按钮里的图标：内联对齐，别把行高撑开 */
	.generate-btn .icon-inline,
	.save-btn .icon-inline {
		font-size: 28rpx;
		vertical-align: middle;
		margin-right: 10rpx;
	}

	/* 票种标记：可多选的小方块，选中后显示对勾 */
	.mark-row {
		display: flex;
		gap: 20rpx;
		flex-wrap: wrap;
	}
	.mark-chip {
		display: flex;
		align-items: center;
		gap: 10rpx;
		padding: 12rpx 24rpx 12rpx 16rpx;
		border-radius: 12rpx;
		background: #f5f7fa;
		border: 2rpx solid transparent;
	}
	.mark-chip.on {
		background: var(--theme-soft);
		border-color: var(--theme);
	}
	.mark-chip-hover { opacity: 0.65; }
	.mark-box {
		width: 36rpx;
		height: 36rpx;
		border-radius: 6rpx;
		border: 2rpx solid #c7c7cc;
		background: #fff;
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.mark-chip.on .mark-box {
		background: var(--theme);
		border-color: var(--theme);
	}
	.mark-box i {
		font-size: 22rpx;
		color: #fff;
	}
	.mark-char {
		font-size: 28rpx;
		color: #333;
	}
	.mark-chip.on .mark-char { color: var(--theme-text); }

	.ticket-preview {
		margin-top: 30rpx;
		padding: 20rpx;
		background: #fafafa;
		border-radius: 16rpx;
		border: 2rpx dashed #ddd;
	}

	.preview-title {
		text-align: center;
		font-size: 28rpx;
		font-weight: bold;
		color: #333;
		margin-bottom: 16rpx;
	}

	/* 预览框：宽度跟随父级，高度由 padding-bottom 百分比撑出（来自 frameStyle），
	   比例恒等于画布比例。不设 overflow:hidden —— 背景图按盒子绘制，本来就不会溢出。 */
	.ticket-frame {
		position: relative;
		width: 100%;
		height: 0;
		background: #fff;
		border-radius: 12rpx;
		overflow: hidden;
	}
	/* 车票以背景图铺满预览框：background-size:100% 100% 完整铺满。
	   白边已在生成时画进票面（底纹四周内缩 BG_INSET），这里无需再留余量。 */
	.ticket-bg {
		position: absolute;
		left: 0;
		top: 0;
		width: 100%;
		height: 100%;
		background-repeat: no-repeat;
		background-position: center center;
		background-size: 100% 100%;
	}

	.save-hint {
		text-align: center;
		font-size: 22rpx;
		color: #bbb;
		margin-top: 12rpx;
	}
	.save-btn {
		margin-top: 16rpx;
		background: var(--theme);
		color: #fff;
		font-size: 28rpx;
		font-weight: 600;
		height: 80rpx;
		line-height: 80rpx;
		border-radius: 12rpx;
		border: none;
	}
</style>


