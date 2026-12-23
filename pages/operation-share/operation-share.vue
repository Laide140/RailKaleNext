<template>
	<view class="page" :style="themeStyle">

		<view class="head">
			<text class="head-title">{{ $t('travel.title') }}</text>
			<view class="head-actions">
				<view class="head-icon-btn" @tap="goTripReport" :title="$t('travel.reportTitle')">
					<i class="fas fa-newspaper"></i>
				</view>
				<view class="head-icon-btn" @tap="goTripMap" :title="$t('travel.mapTitle')">
					<i class="fas fa-map"></i>
				</view>
			</view>
		</view>

		<!-- RailLog 账户：未绑定则引导，已绑定则显示来源与同步状态 -->
		<view class="rail-bar" :class="{ bound: !!railAccount }" @tap="goRailLog">
			<image
				class="rail-avatar"
				v-if="railAccount && railAccount.avatarUrl"
				:src="railAccount.avatarUrl"
				mode="aspectFill"
			></image>
			<i class="fas fa-link rail-icon" v-else></i>
			<view class="rail-text">
				<text class="rail-title" v-if="railAccount">{{ railAccount.displayName }} 的 RailLog 行程</text>
				<text class="rail-title" v-else>{{ $t('raillog.bindAccount') }}</text>
				<text class="rail-sub" v-if="railError">{{ railError }}</text>
				<text class="rail-sub" v-else-if="railSyncing">{{ $t('travel.syncing') }}</text>
				<text class="rail-sub" v-else-if="railAccount">已同步 {{ railTrips.length }} 条，只读不可删除</text>
				<text class="rail-sub" v-else>{{ $t('settings.railLogDesc') }}</text>
			</view>
			<!-- 直连失败：给一个开启代理的入口 -->
			<view class="rail-proxy-btn" v-if="railNeedProxy" @tap.stop="askEnableProxy">
				{{ $t('raillog.enableProxy') }}
			</view>
			<i class="fas fa-chevron-right rail-arrow" v-else></i>
		</view>

		<!-- 全选：仅管理模式显示，位于第一张卡片上方 -->
		<view class="sel-all" v-if="manageMode && travels.length" @tap="toggleSelectAll">
			<view class="checkbox" :class="{ on: allSelected }">
				<i class="fas fa-check" v-if="allSelected"></i>
			</view>
			<text class="sel-all-text">{{ $t('travel.selectAll') }}</text>
			<text class="sel-all-count">{{ selectedIds.length }}/{{ travels.length }}</text>
		</view>

		<!-- 行程列表 -->
		<view class="list" v-if="travels.length">
			<view class="row" v-for="t in travels" :key="t.id">
				<view class="checkbox row-cb" :class="{ on: isSelected(t.id) }" v-if="manageMode" @tap.stop="toggleSelect(t.id)">
					<i class="fas fa-check" v-if="isSelected(t.id)"></i>
				</view>
				<view class="row-card" :class="{ stacked: t.railTwin }">
					<travel-card
						:item="t"
						@open="manageMode ? toggleSelect(t.id) : openTravel(t)"
						@speed="startSpeed"
						@ticket="makeTicket"
						@share="shareTravel"
						@askRemove="askRemoveTravel"
						@edit="editTravel"
					/>
					<!-- 与 RailLog 完全重复：把 RailLog 那张叠在本机卡片下方
					     本机（rk）在上、RailLog（rl）在下，只读、不可选中 -->
					<view class="twin-card" v-if="t.railTwin">
						<travel-card :item="t.railTwin" class="twin-inner" />
					</view>
				</view>
			</view>
		</view>
		<view class="empty" v-else>
			<i class="fas fa-suitcase-rolling empty-icon"></i>
			<text class="empty-text">{{ $t('travel.empty') }}</text>
		</view>

		<!-- 右下角操作：导入 / 添加 -->
		<view class="fab-group" v-if="!manageMode">
			<view class="fab fab-sub" @tap="goScan">
				<i class="fas fa-qrcode"></i>
			</view>
			<view class="fab fab-sub" @tap="importTravels">
				<i class="fas fa-file-import"></i>
			</view>
			<view class="fab" @tap="openAdd">
				<i class="fas fa-plus"></i>
			</view>
		</view>

		<!-- 左下角：管理模式开关 -->
		<view class="fab fab-manage" :class="{ active: manageMode }" @tap="toggleManage">
			<i class="fas fa-bars"></i>
		</view>

		<!-- 管理模式底部操作条：导出 / 删除（纯图标） -->
		<view class="manage-bar" v-if="manageMode">
			<view class="mbar-btn" :class="{ disabled: !selectedIds.length }" @tap="exportSelected">
				<i class="fas fa-file-export"></i>
			</view>
			<view class="mbar-btn danger" :class="{ disabled: !selectedIds.length }" @tap="removeSelected">
				<i class="fas fa-trash-can"></i>
			</view>
		</view>

		<!-- ===== 添加行程浮层 ===== -->
		<view class="sheet-mask" v-if="adding" @tap="closeAdd" @touchmove.stop.prevent="noop">
			<view class="sheet" @tap.stop="noop">
				<view class="sheet-head">
					<text class="sheet-cancel" @tap="closeAdd">{{ $t('common.cancel') }}</text>
					<text class="sheet-title">{{ editingId ? $t('travel.edit') : $t('travel.add') }}</text>
					<text class="sheet-done" :class="{ disabled: !canSubmit }" @tap="submit">{{ $t('common.save') }}</text>
				</view>

				<scroll-view class="sheet-body" scroll-y>
					<!-- 日期 -->
					<view class="field">
						<text class="field-label">{{ $t('travel.date') }}</text>
						<view class="field-value" @tap="pickDate">{{ form.date }}</view>
					</view>

					<!-- 始发站 -->
					<view class="field">
						<text class="field-label">{{ $t('travel.departStation') }}</text>
						<input
							class="field-input"
							v-model="form.start"
							:placeholder="$t('ph.beijingSouth')"
							placeholder-class="ph"
						/>
					</view>

					<!-- 到达站 -->
					<view class="field">
						<text class="field-label">{{ $t('train.arriveStation') }}</text>
						<input
							class="field-input"
							v-model="form.end"
							:placeholder="$t('ph.shanghaiHongqiao')"
							placeholder-class="ph"
						/>
					</view>

					<!-- 车次：调接口给候选，也可自行输入 -->
					<view class="field">
						<text class="field-label">{{ $t('travel.train') }}</text>
						<input
							class="field-input"
							v-model="form.train"
							:placeholder="$t('travel.inputOrPick')"
							placeholder-class="ph"
							@focus="openSuggest"
							@blur="delayCloseSuggest"
						/>
					</view>

					<!-- 车次候选列表 -->
					<view class="suggest" v-if="suggest && trainList.length">
						<scroll-view class="suggest-scroll" scroll-y>
							<view
								class="suggest-item"
								v-for="tr in trainList"
								:key="tr.trainNo"
								hover-class="suggest-hover"
								@tap="pickTrain(tr)"
							>
								<text class="suggest-train">{{ tr.trainNo }}</text>
								<text class="suggest-time">{{ tr.fromTime }} - {{ tr.toTime }}</text>
							</view>
						</scroll-view>
					</view>
					<view class="suggest-hint" v-if="suggest && loadingTrains">
						<text>{{ $t('travel.searchingTrain') }}</text>
					</view>
					<view class="suggest-hint" v-if="suggest && !loadingTrains && !trainList.length && cargoError">
						<text>{{ cargoError }}</text>
					</view>

					<!-- 座席 -->
					<view class="field">
						<text class="field-label">{{ $t('travel.seatType') }}</text>
						<view class="field-value" @tap="pickSeat">{{ form.seatType || $t('travel.selectHint') }}</view>
					</view>
					<view class="field" v-if="form.seatType === '其他'">
						<text class="field-label">{{ $t('travel.seatTypeName') }}</text>
						<input class="field-input" v-model="form.seatTypeCustom" :placeholder="$t('travel.customInput')" placeholder-class="ph" />
					</view>

					<!-- 车厢号 / 座位号 -->
					<view class="field-row">
						<view class="field half">
							<text class="field-label">{{ $t('travel.carNum') }}</text>
							<input class="field-input" v-model="form.carNum" :placeholder="$t('travel.numExample')" placeholder-class="ph" />
						</view>
						<view class="field half">
							<text class="field-label">{{ $t('travel.seatNum') }}</text>
							<input class="field-input" v-model="form.seatNum" :placeholder="$t('travel.numExample2')" placeholder-class="ph" />
						</view>
					</view>

					<!-- 乘车人 -->
					<view class="field">
						<text class="field-label">{{ $t('travel.passenger') }}</text>
						<view class="field-row">
							<input class="field-input name-input" v-model="form.name" :placeholder="$t('travel.name')" placeholder-class="ph" />
							<!-- 从车票导入的行程：可用票码解析出姓名 -->
							<view class="fill-name-btn" v-if="canFillName" @tap="fillNameFromTicket">
								<i class="fas" :class="fillingName ? 'fa-spinner fa-spin' : 'fa-wand-magic-sparkles'"></i>
								<text>{{ $t('travel.fillName') }}</text>
							</view>
						</view>
					</view>

					<!-- 笔记：一段自由文本 -->
					<view class="field">
						<text class="field-label">{{ $t('travel.note') }}</text>
						<textarea
							class="field-textarea"
							v-model="form.note"
							:placeholder="$t('travel.notePlaceholder')"
							placeholder-class="ph"
							maxlength="2000"
						></textarea>
					</view>

					<view class="sheet-pad"></view>
				</scroll-view>
			</view>
		</view>

		<app-toast ref="toast" />
		<app-modal ref="modal" />
		<app-action-sheet ref="sheet" />
		<app-date-picker ref="datePick" />
	</view>
</template>

<script>
	import pageAsComponent from '@/common/page-as-component.js'
	import { t as $t } from '@/common/i18n.js'

	import TravelCard from '@/components/travel-card/travel-card.vue'
	import { SEAT_TYPES, loadTravels, addTravel, removeTravel, updateTravel, travelFileContent, shortDate, setRailTravels, getTicketMeta } from '@/common/travel.js'
	import { ticketDecode } from '@/service/api.js'
	import { isBound, fetchBoundTrips, getRailLogMode, setRailLogMode, isRailLogNetworkError } from '@/common/raillog.js'
	import { parseImport, tripKey } from '@/common/travel-import.js'
	import { getTrains, getTrainInfoByDate, carModelOf, todayStr } from '@/service/api.js'

	export default pageAsComponent({
		components: { TravelCard },
		data() {
			return {
				travels: [],          // 合并后的列表（本机 + RailLog）
				localTravels: [],     // 仅本机行程
				railTrips: [],        // RailLog 行程（只读）
				railAccount: null,    // 已绑定的 RailLog 账户
				railSyncing: false,
				railError: '',
				railNeedProxy: false,
				adding: false,
				loadingTrains: false,
				cargoError: '',
				trainList: [],
				suggest: false,
				form: this.blankForm(),
				editingId: '',   // 非空表示正在编辑该行程
				fillingName: false, // 正在解析票码取姓名
				manageMode: false,   // 管理模式：卡片左侧出多选框
				selectedIds: []      // 已勾选的行程 id
			}
		},
		computed: {
			/** 编辑一条由车票导入的行程时，才给「自动填充姓名」 */
			canFillName() {
				if (!this.editingId) return false
				const m = getTicketMeta(this.editingId) || {}
				return /^\d{144}$/.test(String(m.raw || ''))
			},
			/** 是否已全选（本地行程才可选，RailLog 只读） */
			allSelected() {
				const ids = this.selectableIds
				return !!ids.length && ids.every((id) => this.selectedIds.indexOf(id) >= 0)
			},
			/** 可勾选的行程 id 列表（排除 RailLog 只读行程） */
			selectableIds() {
				return this.travels.filter((t) => t.source !== 'raillog' && !t.readonly).map((t) => t.id)
			},
			canSubmit() {
				const f = this.form
				return !!(f.train && f.start && f.end && f.seatType && f.name)
			}
		},
		onShow() {
			this.reloadTravels()
			// 首次进入或解绑/换绑后，重新拉一次 RailLog 行程
			this.syncRailTrips()
			// 扫码结果带过来的预填数据
			this.applyScanPrefill()
		},
		methods: {
			noop() {},

			// ===== 管理模式 =====
			toggleManage() {
				this.manageMode = !this.manageMode
				if (!this.manageMode) this.selectedIds = []
			},
			isSelected(id) {
				return this.selectedIds.indexOf(id) >= 0
			},
			toggleSelect(id) {
				const i = this.selectedIds.indexOf(id)
				if (i >= 0) this.selectedIds.splice(i, 1)
				else this.selectedIds.push(id)
			},
			toggleSelectAll() {
				if (this.allSelected) this.selectedIds = []
				else this.selectedIds = this.selectableIds.slice()
			},

			/** 批量导出：把选中的行程包成一个 .travels 文件（JSON 数组） */
			async exportSelected() {
				if (!this.selectedIds.length) return
				const list = this.travels.filter((t) => this.selectedIds.indexOf(t.id) >= 0)
				// 每条转成 .travel 的字段结构，整体作为数组
				const arr = list.map((t) => JSON.parse(travelFileContent(t)))
				const content = JSON.stringify(arr, null, 2)
				const name = `railkale_${Date.now().toString(36)}.travels`

				// #ifdef APP-PLUS
				const ok = await this.saveFileApp(name, content)
				if (!ok) this.toast($t('msg.saveFailed'))
				// #endif

				// #ifdef H5
				this.downloadH5(name, content)
				// #endif
			},

			/** 批量删除：确认后逐条移除 */
			async removeSelected() {
				if (!this.selectedIds.length) return
				const n = this.selectedIds.length
				const r = await this.dialog({
					title: $t('travel.removeSelected'),
					content: $t('travel.removeSelectedConfirm', { n }),
					destructive: true
				})
				if (!r.confirm) return
				for (const id of this.selectedIds.slice()) {
					try { removeTravel(id) } catch (e) {}
				}
				this.selectedIds = []
				this.reloadTravels()
				this.toast($t('msg.deleted', { n }))
			},
			/** 应用扫码页带来的预填（只填一次） */
			applyScanPrefill() {
				let pre = null
				try { pre = uni.getStorageSync('scan_prefill') } catch (e) {}
				if (!pre) return
				try { uni.removeStorageSync('scan_prefill') } catch (e) {}
				this.editingId = null
				const f = this.blankForm()
				if (pre.date) f.date = pre.date
				if (pre.train) f.train = pre.train
				if (pre.carNum) f.carNum = pre.carNum
				this.form = f
				this.adding = true
			},
			/** 扫码导入行程 */
			goScan() {
				uni.navigateTo({ url: '/pages/scan-ticket/scan-ticket' })
			},
			blankForm() {
				return {
					date: todayStr(),
					start: '',
					end: '',
					train: '',
					seatType: '',
					seatTypeCustom: '',
					carNum: '',
					seatNum: '',
					name: '',
					departTime: '',
					note: ''
				}
			},
			/**
			 * 导入行程
			 *
			 * 支持 RailTrack 历史导出和万花筒 .travel 文件。
			 * H5 用隐藏 input 选文件；App 用系统文件选择器。
			 */
			async importTravels() {
				let text = ''
				try {
					text = await this.pickFileText()
				} catch (e) {
					this.toast((e && e.message) || $t('msg.readFileFailed'))
					return
				}
				if (!text) return // 用户取消

				const r = parseImport(text)
				if (!r.ok) {
					this.toast(r.msg || $t('msg.unrecognizedFile'))
					return
				}

				// 去重：同车次 + 同日期 + 同起终站 视为重复
				const exists = new Set(loadTravels().map(tripKey))
				const fresh = r.trips.filter((t) => !exists.has(tripKey(t)))
				const skipped = r.trips.length - fresh.length

				if (!fresh.length) {
					this.toast($t('travel.importAllExist', { n: r.trips.length }))
					return
				}

				const srcLabel = r.source === 'railtrack' ? 'RailTrack' : '万花筒'
				const msg = skipped
					? $t('travel.importFromSkip', { source: srcLabel, n: fresh.length, m: skipped })
					: $t('travel.importFrom', { source: srcLabel, n: fresh.length })
				const c = await this.dialog({
					title: $t('travel.importConfirm2'),
					content: msg,
					confirmText: '导入',
					cancelText: '取消'
				})
				if (!c.confirm) return

				// 标记导入渠道：RailTrack 导入的行程带 source，卡片上显示徽章；
				// 万花筒格式（.travel）与本软件内创建的不标记。
				const src = r.source === 'railtrack' ? 'railtrack' : ''
				for (const t of fresh) {
					addTravel(src ? Object.assign({}, t, { source: src }) : t)
				}
				this.reloadTravels()
				this.toast($t('travel.importDone', { n: fresh.length }), 'success')
			},

			/**
			 * 选择文件并读取文本
			 * @returns {Promise<string>} 空串表示用户取消
			 */
			pickFileText() {
				// #ifdef H5
				return new Promise((resolve, reject) => {
					const input = document.createElement('input')
					input.type = 'file'
					// .travel 没有标准 MIME，用任意文件 + 后缀过滤
					input.accept = '.json,.travel,.travels,application/json,text/plain'
					input.style.display = 'none'
					document.body.appendChild(input)
					let done = false
					const cleanup = () => {
						try { document.body.removeChild(input) } catch (e) {}
					}
					input.onchange = () => {
						done = true
						const f = input.files && input.files[0]
						if (!f) {
							cleanup()
							resolve('')
							return
						}
						const reader = new FileReader()
						reader.onload = () => {
							cleanup()
							resolve(String(reader.result || ''))
						}
						reader.onerror = () => {
							cleanup()
							reject(new Error($t('msg.readFileFailed')))
						}
						reader.readAsText(f)
					}
					// 用户取消时不会触发 change，靠窗口焦点回来自行结束
					window.addEventListener('focus', () => {
						setTimeout(() => {
							if (!done) {
								cleanup()
								resolve('')
							}
						}, 400)
					}, { once: true })
					input.click()
				})
				// #endif

				// #ifndef H5
				return new Promise((resolve, reject) => {
					try {
						plus.io.chooseFile(
							{ title: $t('travel.pickFile'), filetypes: ['json', 'travel', 'travels'], multiple: false },
							(files) => {
								if (!files || !files.length) {
									resolve('')
									return
								}
								const path = files[0].path || files[0]
								plus.io.resolveLocalFileSystemURL(path, (entry) => {
									entry.file((file) => {
										const reader = new plus.io.FileReader()
										reader.onloadend = (e) => resolve(String(e.target.result || ''))
										reader.onerror = () => reject(new Error($t('msg.readFileFailed')))
										reader.readAsText(file, 'utf-8')
									}, () => reject(new Error($t('msg.readFileFailed'))))
								}, () => reject(new Error($t('msg.cannotOpenFile'))))
							},
							() => resolve('')
						)
					} catch (e) {
						reject(new Error($t('msg.filePickUnsupported')))
					}
				})
				// #endif
			},

			openAdd() {
				this.form = this.blankForm()
				this.trainList = []
				this.cargoError = ''
				this.suggest = false
				this.adding = true
			},
			closeAdd() {
				this.adding = false
				this.suggest = false
				this.editingId = ''
			},
			async pickDate() {
				const v = await this.datePick({ value: this.form.date, title: $t('travel.rideDate') })
				if (v) {
					this.form.date = v
					// 日期变了，之前的候选车次作废
					this.trainList = []
				}
			},
			openSuggest() {
				this.suggest = true
				this.loadTrains()
			},
			// 失焦时留出点击时间；点列表外空白也会关闭
			delayCloseSuggest() {
				setTimeout(() => { this.suggest = false }, 180)
			},
			/** 拉当天两站之间的车次，按车次号去重 */
			async loadTrains() {
				const { start, end, date } = this.form
				if (!start || !end) {
					this.cargoError = $t('msg.fillBothStations')
					this.trainList = []
					return
				}
				this.loadingTrains = true
				this.cargoError = ''
				try {
					const res = await getTrains(start, end, date)
					const list = (res && res.trains) || []
					const seen = {}
					const out = []
					for (const t of list) {
						const no = t && t.trainNo
						if (!no || seen[no]) continue
						seen[no] = true
						out.push(t)
					}
					this.trainList = out
					if (!out.length) this.cargoError = $t('msg.noTrainFillManually')
				} catch (e) {
					this.trainList = []
					this.cargoError = $t('msg.trainQueryFailedFill')
				} finally {
					this.loadingTrains = false
				}
			},
			pickTrain(tr) {
				this.form.train = tr.trainNo
				this.form.departTime = tr.fromTime || ''
				this.suggest = false
			},
			async pickSeat() {
				const idx = await this.sheet({ title: $t('travel.pickSeat'), itemList: SEAT_TYPES })
				if (idx < 0) return
				this.form.seatType = SEAT_TYPES[idx]
			},
			async submit() {
				if (!this.canSubmit) {
					this.toast($t('msg.fillTravelFields'))
					return
				}
				// 车型取该车次当天的担当车组（用于卡片右下角）
				let model = ''
				try {
					const info = await getTrainInfoByDate(this.form.train, this.form.date)
					if (info && info.trainSet) model = carModelOf(info.trainSet)
				} catch (e) {}

				const seatType = this.form.seatType === $t('idType.qt')
					? (this.form.seatTypeCustom || $t('idType.qt'))
					: this.form.seatType

				const payload = {
					train: String(this.form.train).trim().toUpperCase(),
					start: this.form.start.trim(),
					end: this.form.end.trim(),
					model,
					seatType,
					carNum: String(this.form.carNum || '').trim(),
					seatNum: String(this.form.seatNum || '').trim(),
					name: this.form.name.trim(),
					date: this.form.date,
					departTime: this.form.departTime || '',
					note: String(this.form.note || '').trim()
				}

				if (this.editingId) {
					// 编辑：保留原有 gps 等字段，只覆盖表单内容
					updateTravel(this.editingId, payload)
					this.reloadTravels()
					this.adding = false
					this.editingId = ''
					this.toast($t('msg.travelUpdated'), 'success')
					return
				}

				addTravel(Object.assign({ gps: {} }, payload))
				this.reloadTravels()
				this.adding = false
				this.toast($t('msg.travelAdded'), 'success')
			},

			/** 打开 RailLog 绑定页 */
			goRailLog() {
				uni.navigateTo({ url: '/pages/raillog/raillog' })
			},

			/**
			 * 重新计算列表：本机行程 + RailLog 行程，按时间倒序合并
			 *
			 * RailLog 行程带 source='raillog'，卡片上会显示来源标记且不可删除。
			 */
			reloadTravels() {
				this.localTravels = loadTravels()
				const rails = this.railTrips || []
				// RailLog 行程若与某条本机行程完全重复，就挂到那条上、
				// 不单独成行，界面上两张卡片叠放（本机在上、RailLog 在下）
				const usedRail = {}
				const locals = this.localTravels.map((t) => {
					for (let i = 0; i < rails.length; i++) {
						if (usedRail[i]) continue
						if (this.sameTravel(t, rails[i])) {
							usedRail[i] = true
							return Object.assign({}, t, { railTwin: rails[i] })
						}
					}
					return t
				})
				const rest = rails.filter((r, i) => !usedRail[i])
				const all = locals.concat(rest)
				all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
				this.travels = all
				// 供车票/分享按 id 回查 RailLog 行程
				setRailTravels(rails)
			},

			/**
			 * 判断两条行程是否完全重复
			 *
			 * 规则：RailLog 侧存在的字段，本机行程都要有，且值相同。
			 * 空字段不参与比较（RailLog 常缺票价、座位号等）。
			 * 日期、车次、起终站必须一致，否则视为不同行程。
			 */
			sameTravel(a, b) {
				if (!a || !b) return false
				const norm = (v) => String(v == null ? '' : v).trim()
				// 关键字段必须完全相同
				const key = ['date', 'train', 'start', 'end']
				for (const k of key) {
					const av = norm(a[k])
					const bv = norm(b[k])
					if (!av || !bv || av !== bv) return false
				}
				// 其余字段：RailLog 有值才比对
				const others = ['departTime', 'seatType', 'carNum', 'seatNum', 'price']
				for (const k of others) {
					const bv = norm(b[k]).replace(/\s*(元|号)$/, '')
					if (!bv) continue
					const av = norm(a[k]).replace(/\s*(元|号)$/, '')
					if (av !== bv) return false
				}
				return true
			},

			/**
			 * 同步 RailLog 行程
			 *
			 * 未绑定则不请求；失败只提示不打断（不影响本机行程展示）。
			 */
			async syncRailTrips() {
				if (!isBound()) {
					if (this.railTrips.length) {
						this.railTrips = []
						this.railAccount = null
						this.reloadTravels()
					}
					return
				}
				if (this.railSyncing) return
				this.railSyncing = true
				this.railError = ''
				this.railNeedProxy = false
				try {
					const r = await fetchBoundTrips()
					this.railAccount = r.account
					this.railTrips = r.trips || []
					this.railError = r.error || ''
					// 直连失败且当前是直连模式：给「开启代理」入口
					if (r.error && getRailLogMode() !== 'proxy' && isRailLogNetworkError(r.error)) {
						this.railNeedProxy = true
					}
					this.reloadTravels()
				} catch (e) {
					this.railError = (e && e.message) || $t('msg.raillogTripsFailed')
					if (getRailLogMode() !== 'proxy' && isRailLogNetworkError(e)) {
						this.railNeedProxy = true
					}
				} finally {
					this.railSyncing = false
				}
			},

			/**
			 * 直连 RailLog 失败 → 询问是否开启代理
			 * 确认后切到代理模式并重新同步
			 */
			async askEnableProxy() {
				const ok = await this.dialog({
					title: $t('raillog.enableProxyTitle'),
					content: $t('raillog.enableProxyContent', { service: $t('raillog.serviceTrips') }),
					hint: $t('raillog.enableProxyHint'),
					confirmText: $t('raillog.continue'),
					showCancel: true,
					actionsColumn: false
				})
				if (!ok) return
				setRailLogMode('proxy')
				this.railNeedProxy = false
				await this.syncRailTrips()
			},

			/** 左滑后点删除：在页面里弹确认框（页面才有 app-modal 挂载点） */
			async askRemoveTravel(item) {
				if (!item) return
				// RailLog 行程由对方站点管理，本地只读
				if (item.source === 'raillog' || item.readonly) {
					this.toast($t('msg.raillogReadonly'))
					return
				}
				const ok = await this.dialog({
					title: $t('travel.deleteConfirm'),
					content: $t('travel.deleteAsk', { start: item.start, end: item.end, train: item.train })
				})
				if (!ok.confirm) return
				removeTravel(item.id)
				this.reloadTravels()
				this.toast($t('msg.travelDeleted'))
			},

			/** 右上角：乘车报告 */
			goTripReport() {
				uni.navigateTo({ url: '/pages/trip-report/trip-report' })
			},
			/** 右上角：行程地图 */
			goTripMap() {
				uni.navigateTo({ url: '/pages/trip-map/trip-map' })
			},

			/** 点击卡片：进入行程详情（完整信息 + 笔记 + GPS 轨迹地图） */
			openTravel(item) {
				if (!item) return
				uni.navigateTo({
					url: `/pages/travel-detail/travel-detail?travelId=${encodeURIComponent(item.id)}`
				})
			},

			/**
			 * 用票码解析乘客姓名（psg_name）
			 * 解析完填入姓名栏并自动返回编辑页
			 */
			async fillNameFromTicket() {
				if (this.fillingName) return
				const m = getTicketMeta(this.editingId) || {}
				const raw = String(m.raw || '')
				if (!/^\d{144}$/.test(raw)) {
					this.toast($t('travel.fillNameNoCode'))
					return
				}
				this.fillingName = true
				try {
					const r = await ticketDecode(raw)
					const psg = (r && r.data && typeof r.data === 'object') ? r.data : {}
					const name = String(psg.psg_name || psg.psgName || (r && (r.psg_name || r.psgName || r.name)) || '').trim()
					if (!name) {
						this.toast($t('travel.fillNameFailed'))
						return
					}
					this.form.name = name
					this.toast($t('travel.fillNameOk'))
				} catch (e) {
					this.toast($t('travel.fillNameFailed'))
				} finally {
					this.fillingName = false
				}
			},

			/**
			 * 编辑行程
			 *
			 * 复用添加浮层：打开时把已有内容填进表单，提交时改为更新。
			 * RailLog 行程只读，不能编辑。
			 */
			async editTravel(item) {
				if (!item) return
				if (item.source === 'raillog' || item.readonly) {
					this.toast($t('msg.raillogNoEdit'))
					return
				}
				this.editingId = item.id
				this.form = {
					date: item.date || todayStr(),
					start: item.start || '',
					end: item.end || '',
					train: item.train || '',
					seatType: item.seatType || '',
					seatTypeCustom: '',
					carNum: item.carNum || '',
					seatNum: item.seatNum || '',
					name: item.name || '',
					departTime: item.departTime || '',
					note: item.note || ''
				}
				this.trainList = []
				this.cargoError = ''
				this.suggest = false
				this.adding = true
			},
			/** 测速：带上行程 id 进入测速页 */
			startSpeed(item) {
				if (!item) return
				uni.navigateTo({
					url: `/pages/speed-test/speed-test?travelId=${encodeURIComponent(item.id)}&train=${encodeURIComponent(item.train || '')}`
				})
			},
			/** 行程车票：独立页面，只带行程 id */
			makeTicket(item) {
				if (!item) return
				uni.navigateTo({
					url: `/pages/travel-ticket/travel-ticket?travelId=${encodeURIComponent(item.id)}`
				})
			},
			/** 分享：把 .travel 内容存到本机 */
			async shareTravel(item) {
				if (!item) return
				const content = travelFileContent(item)
				const name = `${item.train || 'travel'}_${shortDate(item.date).replace('.', '')}.travel`

				// #ifdef APP-PLUS
				const ok = await this.saveFileApp(name, content)
				if (!ok) this.toast($t('msg.saveFailed'))
				return
				// #endif

				// #ifdef H5
				this.downloadH5(name, content)
				return
				// #endif

				uni.setClipboardData({
					data: content,
					success: () => this.toast($t('msg.travelCopied'))
				})
			},
			// App 端写文件后用系统对话框选择保存位置
			async saveFileApp(name, content) {
				return new Promise((resolve) => {
					try {
						plus.io.resolveLocalFileSystemURL('_doc/travel/', (entry) => {
							entry.getFile(name, { create: true }, (fileEntry) => {
								fileEntry.createWriter((writer) => {
									writer.onwrite = () => {
										// 交给系统保存面板，让用户选存储位置
										uni.showModal({
											title: $t('msg.exportDone'),
											content: $t('msg.fileGenerated', { path: fileEntry.fullPath }),
											showCancel: false
										})
										resolve(true)
									}
									writer.onerror = () => resolve(false)
									writer.write(content)
								}, () => resolve(false))
							}, () => resolve(false))
						}, () => resolve(false))
					} catch (e) {
						resolve(false)
					}
				})
			},
			// H5 端用 Blob 触发下载
			downloadH5(name, content) {
				try {
					const blob = new Blob([content], { type: 'application/json' })
					const url = URL.createObjectURL(blob)
					const a = document.createElement('a')
					a.href = url
					a.download = name
					document.body.appendChild(a)
					a.click()
					document.body.removeChild(a)
					setTimeout(() => URL.revokeObjectURL(url), 2000)
					this.toast($t('msg.downloadStarted'))
				} catch (e) {
					this.toast($t('msg.saveFailed'))
				}
			}
		}
	})
</script>

<style lang="scss">
	.page {
		min-height: 100vh;
		background: var(--bg);
		padding: 20px 16px 96px;
		box-sizing: border-box;
	}
	.head { margin-bottom: 16px; display: flex; align-items: center; justify-content: space-between; }
	.head-actions { display: flex; align-items: center; gap: 8px; }
	.head-icon-btn {
		width: 38px; height: 38px; border-radius: 50%;
		display: flex; align-items: center; justify-content: center;
		color: var(--theme-text); background: var(--theme-soft);
	}
	.head-icon-btn i { font-size: 18px; }
	.head-title { font-size: 22px; font-weight: 700; color: var(--label); }
	.head-sub { display: block; margin-top: 4px; font-size: 13px; color: var(--secondary); }

	.list { position: relative; z-index: 1; display: flex; flex-direction: column; gap: 12px; }

	.empty {
		display: flex; flex-direction: column; align-items: center; gap: 10px;
		padding: 80px 0;
	}
	.empty-icon { font-size: 34px; color: var(--secondary); }
	.empty-text { font-size: 14px; color: var(--secondary); }

	/* 悬浮添加按钮 */
	/* 右下角按钮组：导入在上，添加在下 */
	/* ===== 管理模式 ===== */
	.fab-manage {
		position: fixed; left: 20px;
		bottom: calc(var(--floatbar-h, 0px) + 20px);
		width: 54px; height: 54px; border-radius: 50%;
		background: var(--card);
		display: flex; align-items: center; justify-content: center;
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
		/* 必须独立合成层：Android WebView 里普通 fixed 元素会被
		   滚动中的卡片重绘盖住，表现为「按钮没置顶、一滚就被压到下面」 */
		transform: translateZ(0);
		will-change: transform;
		z-index: 2000;
		i { font-size: 20px; color: var(--text); }
		&.active { background: var(--theme); i { color: #fff; } }
	}
	.sel-all {
		display: flex; align-items: center; gap: 10px;
		padding: 10px 4px 8px;
	}
	.sel-all-text { flex: 1; font-size: 14px; color: var(--text); }
	.sel-all-count { font-size: 12px; color: var(--secondary); }
	.checkbox {
		width: 22px; height: 22px; flex: 0 0 22px;
		border-radius: 6px;
		border: 2px solid var(--border, rgba(0,0,0,.2));
		display: flex; align-items: center; justify-content: center;
		background: var(--card);
		&.on { background: var(--theme); border-color: var(--theme); }
		i { font-size: 12px; color: #fff; }
	}
	.row {
		display: flex; align-items: center; gap: 8px;
	}
	.row-cb { margin-right: 2px; }
	.row-card { flex: 1; min-width: 0; }
	/* ===== 与 RailLog 重复的行程：两张卡片叠放 ===== */
	/* rk 卡片压在上面，rl 卡片从下方露出一整张，二者有一小段重叠，
	   这样既能看出「是两条记录」，也能看清 rl 的内容 */
	.row-card.stacked { position: relative; display: flex; flex-direction: column; }
	.row-card.stacked > .card-swipe {
		position: relative;
		z-index: 1;
		box-shadow: 0 4px 14px rgba(0, 0, 0, .10);
	}
	.twin-card {
		position: relative;
		z-index: 0;
		margin-top: -16px;
		transform: scale(0.965);
		transform-origin: top center;
		opacity: .96;
	}
	.manage-bar {
		position: fixed; left: 0; right: 0; bottom: 0;
		display: flex; align-items: center; justify-content: center; gap: 48px;
		padding: 12px 0 calc(12px + env(safe-area-inset-bottom));
		background: var(--card);
		box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.08);
		z-index: 901;
	}
	.mbar-btn {
		width: 48px; height: 48px; border-radius: 50%;
		display: flex; align-items: center; justify-content: center;
		background: var(--bg);
		i { font-size: 20px; color: var(--text); }
		&.danger i { color: #D92B2B; }
		&.disabled { opacity: .35; }
	}
	.fab-group {
		/* 固定悬浮在切换条之上：--floatbar-h 由 section-detail 注入，
		   单独打开本页时变量未定义，回退 0 */
		position: fixed; right: 20px;
		bottom: calc(var(--floatbar-h, 0px) + 20px);
		display: flex; flex-direction: column; align-items: center; gap: 12px;
		z-index: 900;
	}
	.fab {
		width: 54px; height: 54px; border-radius: 50%;
		background: var(--theme);
		display: flex; align-items: center; justify-content: center;
		box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18);
		i { font-size: 22px; color: #fff; }
	}
	/* 导入按钮：次要样式，小一号 */
	.fab-sub {
		width: 44px; height: 44px;
		background: var(--card);
		border: 1px solid var(--separator);
		box-shadow: 0 3px 10px rgba(0, 0, 0, 0.12);
		i { font-size: 17px; color: var(--theme-text); }
	}

	/* ===== 添加行程浮层 ===== */
	.sheet-mask {
		position: fixed; left: 0; top: 0; right: 0; bottom: 0;
		background: rgba(0, 0, 0, 0.35);
		display: flex; flex-direction: column; justify-content: flex-end;
		z-index: 990;
	}
	.sheet {
		background: var(--card);
		border-radius: 18px 18px 0 0;
		max-height: 88vh;
		display: flex;
		flex-direction: column;
	}
	.sheet-head {
		display: flex; align-items: center; justify-content: space-between;
		padding: 14px 16px;
		border-bottom: 1px solid var(--separator);
	}
	.sheet-cancel { font-size: 15px; color: var(--secondary); }
	.sheet-title { font-size: 16px; font-weight: 600; color: var(--label); }
	.sheet-done { font-size: 15px; font-weight: 600; color: var(--theme-text); }
	.sheet-done.disabled { color: var(--secondary); }
	.sheet-body { padding: 6px 16px 0; }
	.sheet-pad { height: 24px; }

	.field {
		padding: 12px 0;
		border-bottom: 1px solid var(--separator);
	}
	.field-row { display: flex; gap: 14px; }
	.field.half { flex: 1; }
	.field-label {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		margin-bottom: 6px;
	}
	.field-input {
		width: 100%;
		height: 26px;
		font-size: 16px;
		color: var(--label);
		box-sizing: border-box;
	}
	/* 姓名行：输入框自撑满 + 自动填充按钮 */
	.name-input { flex: 1; min-width: 0; }
	.fill-name-btn {
		display: flex;
		align-items: center;
		gap: 5px;
		flex-shrink: 0;
		font-size: 12px;
		font-weight: 600;
		color: var(--theme);
		background: var(--theme-soft, rgba(59,125,216,0.12));
		padding: 5px 10px;
		border-radius: 999px;
		i { font-size: 11px; }
	}
		.field-textarea {
		width: 100%;
		height: 90px;
		font-size: 15px;
		line-height: 1.6;
		color: var(--label);
		box-sizing: border-box;
	}
	.field-value {
		font-size: 16px;
		color: var(--label);
		height: 26px;
		line-height: 26px;
	}
	.ph { color: var(--secondary); }

	/* 车次候选 */
	.suggest {
		border: 1px solid var(--theme-border);
		border-radius: 12px;
		margin-top: 8px;
		overflow: hidden;
	}
	.suggest-scroll { max-height: 190px; }
	.suggest-item {
		display: flex; align-items: center; justify-content: space-between;
		padding: 11px 14px;
		border-bottom: 1px solid var(--separator);
	}
	.suggest-item:last-child { border-bottom: none; }
	.suggest-hover { background: var(--fill); }
	.suggest-train { font-size: 15px; font-weight: 600; color: var(--theme-text); }
	.suggest-time { font-size: 12px; color: var(--secondary); font-variant-numeric: tabular-nums; }
	.suggest-hint {
		margin-top: 8px;
		font-size: 12px;
		color: var(--secondary);
		text-align: center;
	}

	/* ===== RailLog 账户条 ===== */
	.rail-bar {
		display: flex;
		align-items: center;
		gap: 12px;
		background: var(--card);
		border-radius: 14px;
		padding: 14px;
		margin-bottom: 16px;
	}
	.rail-bar.bound { border-left: 3px solid var(--theme); }
	.rail-avatar {
		width: 38px;
		height: 38px;
		border-radius: 50%;
		flex-shrink: 0;
		background: var(--fill);
	}
	.rail-icon {
		width: 38px;
		height: 38px;
		line-height: 38px;
		text-align: center;
		border-radius: 50%;
		background: var(--theme-soft);
		color: var(--theme-text);
		font-size: 15px;
		flex-shrink: 0;
	}
	.rail-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
	.rail-title { font-size: 14px; font-weight: 600; color: var(--label); }
	.rail-sub { font-size: 12px; color: var(--secondary); }
	.rail-proxy-btn {
		font-size: 12px;
		font-weight: 600;
		color: #fff;
		background: var(--theme);
		padding: 5px 12px;
		border-radius: 999px;
		white-space: nowrap;
		flex-shrink: 0;
	}
	.rail-arrow { font-size: 12px; color: var(--secondary); flex-shrink: 0; }
</style>
