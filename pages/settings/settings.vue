<template>
	<view class="settings" :style="themeStyle">

		<!-- 首页布局 -->
		<view class="group">
			<text class="group-title">{{ $t('settings.homeLayout') }}</text>
			<view class="layout-options">
				<view class="layout-option" :class="{ active: homeLayout === 'card' }" @tap="setLayout('card')">
					<view class="layout-preview card-preview">
						<view class="mini-card" v-for="i in 3" :key="i"></view>
					</view>
					<text class="layout-label">{{ $t('settings.layoutCard') }}</text>
				</view>
				<view class="layout-option" :class="{ active: homeLayout === 'custom' }" @tap="setLayout('custom')">
					<view class="layout-preview custom-preview">
						<view class="mini-bigcard" v-for="i in 2" :key="i"></view>
					</view>
					<text class="layout-label">{{ $t('settings.layoutCustom') }}</text>
				</view>
			</view>
		</view>

		<!-- API 源 -->
		<view class="group">
			<view class="group-head">
				<text class="group-title">{{ $t('settings.apiSource') }}</text>
				<text class="own-badge">
					<i class="fas" :class="apiSource === 'railgo' ? 'fa-handshake' : 'fa-shield-halved'"></i>
					<text>{{ apiSource === 'railgo' ? $t('settings.apiThirdParty') : $t('settings.apiOwn') }}</text>
				</text>
			</view>
			<text class="group-desc">{{ apiSource === 'railgo' ? $t('settings.apiDescRailgo') : $t('settings.apiHintOwn') }}</text>
			<view class="api-options">
				<view class="api-option" :class="{ active: apiSource === 'next' }" @tap="setApiSource('next')">
					<view class="api-top">
						<text class="api-name">{{ $t('common.new') }}</text>
						<text class="api-badge">{{ $t('common.recommended') }}</text>
					</view>
					<text class="api-host">next.laide.net.cn</text>
				</view>
				<view class="api-option" :class="{ active: apiSource === 'railgo' }" @tap="setApiSource('railgo')">
					<view class="api-top">
						<text class="api-name">RailGo API</text>
					</view>
					<text class="api-host">rg-api.zenglingkun.cn</text>
				</view>
			</view>
			<!-- RailGo 品牌图：仅在选用 RailGo 数据源时显示 -->
			<view class="railgo-brand" v-if="apiSource === 'railgo'">
				<image
					class="railgo-logo"
					src="@/static/railgo/railgo-data-service.png"
					mode="widthFix"
				></image>
				<text class="railgo-note">{{ $t('home.dataByRailGo') }}</text>
			</view>

			<text class="api-hint">{{ $t('settings.apiHintRailgo') }}</text>
		</view>

		<!-- RailLog 轨记 API -->
		<view class="group">
			<view class="group-head">
				<text class="group-title">{{ $t('settings.railLogApi') }}</text>
				<text class="detect-btn" :class="{ detecting: railLogDetecting }" @tap="detectRailLog">
					{{ railLogDetecting ? $t('settings.railLogDetecting') : $t('settings.railLogDetect') }}
				</text>
			</view>
			<view class="api-options">
				<view class="api-option" :class="{ active: railLogMode === 'direct' }" @tap="setRailLogMode('direct')">
					<view class="api-top">
						<text class="api-name">{{ $t('settings.railLogDirect') }}</text>
						<view class="dot" :class="dotClass('direct')"></view>
					</view>
					<text class="api-desc">{{ $t('settings.railLogDirectDesc') }}</text>
				</view>
				<view class="api-option" :class="{ active: railLogMode === 'proxy' }" @tap="setRailLogMode('proxy')">
					<view class="api-top">
						<text class="api-name">{{ $t('settings.railLogProxy') }}</text>
						<view class="dot" :class="dotClass('proxy')"></view>
					</view>
					<text class="api-desc">{{ $t('settings.railLogProxyDesc') }}</text>
				</view>
			</view>
		</view>

		<!-- 主题 -->
		<view class="group">
			<text class="group-title">{{ $t('settings.theme') }}</text>
			<!-- 主题模式：原版 / Google Material 3 -->
			<view class="theme-mode-options">
				<view class="theme-mode-option" :class="{ active: themeMode === 'classic' }" @tap="setThemeMode('classic')">
					<text>{{ $t('settings.themeClassic') }}</text>
				</view>
				<view class="theme-mode-option" :class="{ active: themeMode === 'google' }" @tap="setThemeMode('google')">
					<text>{{ $t('settings.themeGoogle') }}</text>
				</view>
			</view>
			<text class="group-desc" v-if="themeMode === 'google'">{{ $t('settings.themeGoogleDesc') }}</text>
			<view class="swatches">
				<view class="swatch-wrap" v-for="(c, i) in tonePresets" :key="i">
					<view
						class="swatch"
						:style="{ backgroundColor: c }"
						:class="{ selected: sameColor(c, themeColor) }"
						@tap="setTheme(c)"
					>
						<i v-if="sameColor(c, themeColor)" class="fas fa-check swatch-check"></i>
					</view>
				</view>
			</view>

			<!-- 自定义调色器 -->
			<view class="custom-picker">
				<view class="picker-preview-row">
					<view class="picker-preview" :style="{ backgroundColor: pickerColor }"></view>
					<input class="hex-input" v-model="hexInput" placeholder="#3B7DD8" @confirm="applyHex" @blur="applyHex" />
					<app-button class="picker-confirm" @tap="confirmCustomColor">{{ $t('settings.apply') }}</app-button>
				</view>
				<view class="slider-row">
					<text class="slider-label">{{ $t('settings.hue') }}</text>
					<app-slider :value="hsl.h" :min="0" :max="360" activeColor="#3B7DD8" backgroundColor="#e5e5ea" block-size="20" @change="onHue" @changing="onHue" />
				</view>
				<view class="slider-row">
					<text class="slider-label">{{ $t('settings.saturation') }}</text>
					<app-slider :value="hsl.s" :min="0" :max="100" activeColor="#3B7DD8" backgroundColor="#e5e5ea" block-size="20" @change="onSat" @changing="onSat" />
				</view>
				<view class="slider-row">
					<text class="slider-label">{{ $t('settings.brightness') }}</text>
					<app-slider :value="hsl.l" :min="0" :max="100" activeColor="#3B7DD8" backgroundColor="#e5e5ea" block-size="20" @change="onLight" @changing="onLight" />
				</view>
			</view>
		</view>

		<!-- 语言 -->
		<view class="group">
			<text class="group-title">{{ $t('settings.language') }}</text>
			<view class="lang-options">
				<view
					class="lang-option"
					:class="{ active: localeChoice === '' }"
					@tap="pickLocale('')"
				>
					<text class="lang-name">{{ $t('settings.languageSystem') }}</text>
					<text class="lang-sub">{{ systemLanguageName }}</text>
				</view>
				<view
					class="lang-option"
					:class="{ active: localeChoice === 'zh' }"
					@tap="pickLocale('zh')"
				>
					<text class="lang-name">{{ $t('settings.languageZh') }}</text>
				</view>
				<view
					class="lang-option"
					:class="{ active: localeChoice === 'en' }"
					@tap="pickLocale('en')"
				>
					<text class="lang-name">{{ $t('settings.languageEn') }}</text>
				</view>
			</view>
		</view>

		<!-- 接口密钥 -->
		<view class="group">
			<text class="group-title">{{ $t('settings.apiKeys') }}</text>
			<view class="key-row" v-for="kd in keyDefs" :key="kd.id" @tap="editKey(kd)">
				<view class="key-info">
					<text class="key-label">{{ kd.labelKey ? $t(kd.labelKey) : kd.label }}</text>
					<text class="key-desc">{{ kd.descKey ? $t(kd.descKey) : kd.desc }}</text>
				</view>
				<view class="key-right">
					<text class="key-state" :class="{ custom: keyIsCustom(kd.id) }">{{ keyStateText(kd.id) }}</text>
					<text class="row-arrow">›</text>
				</view>
			</view>
		</view>

		<!-- 自定义卡片 -->
		<view class="group" v-if="homeLayout === 'custom'">
			<view class="card-manage-header">
				<text class="group-title">{{ $t('settings.myCards') }}</text>
				<text class="manage-btn" @tap="goEditor">{{ $t('common.manage') }}</text>
			</view>
			<view class="custom-card-list">
				<view class="custom-card-item" v-for="card in customCards" :key="card.id">
					<view class="cc-icon" :style="{ backgroundColor: card.color }">
						<i class="fas fa-th-large"></i>
					</view>
					<text class="cc-name">{{ card.title || $t('settings.unnamedCard') }}</text>
					<text class="cc-count">{{ card.features.length }} 个功能</text>
				</view>
				<view class="custom-card-item empty" v-if="!customCards.length" @tap="goEditor">
					<i class="fas fa-plus"></i>
					<text class="cc-name">{{ $t('settings.addCard') }}</text>
				</view>
			</view>
		</view>

		<!-- 应用图标：仅 App 端显示 -->
		<view class="group" v-if="showIconGroup">
			<text class="group-title">{{ $t('settings.icon') }}</text>
			<view class="icon-options">
				<view
					class="icon-option"
					:class="{ active: iconId === ic.id, disabled: !iconSupported || !isIconAvailable(ic) }"
					v-for="ic in appIcons"
					:key="ic.id"
					@tap="pickIcon(ic.id)"
				>
					<image class="icon-preview" :src="ic.img" mode="aspectFill"></image>
					<text class="icon-name">{{ ic.name }}</text>
					<text class="icon-lock" v-if="ic.requireAskTietie && !tietieUsed">{{ $t('settings.iconLocked') }}</text>
					<view class="icon-check" v-if="iconId === ic.id"><i class="fas fa-check"></i></view>
				</view>
			</view>
			<text class="icon-hint" v-if="!iconSupported">{{ $t('settings.iconUnsupported') }}</text>
		</view>

		<!-- RailLog 账户 -->
		<view class="group">
			<text class="group-title">{{ $t('raillog.title') }}</text>
			<view class="key-row" @tap="goRailLog">
				<view class="key-info">
					<text class="key-label">{{ $t('raillog.bindAccount') }}</text>
					<text class="key-desc">{{ railBinding ? railBinding.displayName + ' · ' + $t('settings.railLogBound') : $t('settings.railLogDesc') }}</text>
				</view>
				<view class="key-right">
					<text class="key-state" :class="{ custom: !!railBinding }">{{ railBinding ? $t('settings.railLogBound') : $t('settings.railLogUnbound') }}</text>
					<text class="row-arrow">›</text>
				</view>
			</view>
			<text class="advice-tip">{{ $t('settings.railLogWarn') }}</text>
		</view>

		<!-- 版本管理：仅 App 端显示 -->
		<view class="group" v-if="showVersionGroup">
			<view class="group-head">
				<text class="group-title">{{ $t('settings.version') }}</text>
				<text class="own-badge">当前 {{ versionName }} ({{ versionCode }})</text>
			</view>

			<view class="state-tip" v-if="verLoading">{{ $t('settings.versionLoading') }}</view>
			<view class="state-tip error" v-else-if="verError">
				{{ verError }}
				<text class="retry" @tap="loadVersions">{{ $t('common.retry') }}</text>
			</view>

			<template v-else>
				<view
					class="ver-item"
					v-for="v in versionList"
					:key="v.ver"
				>
					<view class="ver-item-head">
						<text class="ver-item-name">{{ v.verName }}</text>
						<!-- 状态标签：NEW / NOW / OLD -->
						<text class="ver-tag" :class="tagOf(v)">{{ tagTextOf(v) }}</text>
					</view>
					<text class="ver-item-log">{{ v.changeLog || $t('settings.versionNoLog') }}</text>

					<!-- 旧版红色警告：安装需先卸载，数据会丢失 -->
					<view class="ver-warn" v-if="showOldWarning(v)">
						<i class="fas fa-triangle-exclamation"></i>
						<text>{{ $t('update.oldWarn') }}</text>
					</view>

					<view class="ver-item-actions">
						<!-- 当前版：不可操作 -->
						<view class="ver-btn disabled" v-if="tagOf(v) === 'now'">{{ $t('settings.versionInUse') }}</view>

						<!-- iOS：只有最新版可跳转商店，其余全部不可点击 -->
						<template v-else-if="iosMode">
							<app-button
								class="ver-btn"
								v-if="tagOf(v) === 'new' && verInstallUrl(v)"
								@tap="jumpStore(v)"
							>{{ $t('update.store') }}</app-button>
							<view class="ver-btn disabled" v-else>{{ $t('update.unsupported') }}</view>
						</template>

						<!-- Android：新版可安装，旧版只下载 -->
						<template v-else>
							<app-button
								class="ver-btn"
								v-if="verAction(v) !== 'none'"
								:disabled="verBusy"
								@tap="doVersionAction(v)"
							>
								<text v-if="verBusy && busyVer === v.ver">{{ busyText }}</text>
								<text v-else-if="tagOf(v) === 'new'">下载并安装</text>
								<text v-else>下载安装包</text>
							</app-button>
							<view class="ver-btn disabled" v-else>不支持安装</view>
							<view class="ver-progress" v-if="verBusy && busyVer === v.ver">
								<view class="ver-progress-bar" :style="{ width: verProgress + '%' }"></view>
							</view>
						</template>
					</view>
				</view>
			</template>
		</view>

		<view class="footer">{{ $t('app.name') }}</view>
		<app-toast ref="toast" />
		<app-modal ref="modal" />
		<app-action-sheet ref="sheet" />
	</view>
</template>

<script>
	import { t as $t } from '@/common/i18n.js'

	import { hslToHex, hexToHsl, tint, shade, normalizeHex } from '@/common/color.js'
		import { loadBinding as loadRailBinding } from '@/common/raillog.js'
		import { testRailLogReachable, testProxyReachable } from '@/common/raillog-oauth.js'
	import { setLocale, getLocale, hasManualLocale, systemLocale } from '@/common/i18n.js'
	import {
		isUpdateSupported, isIOS, currentVersionCode, currentVersionName, currentPlatform,
		loadUpdateList, installUrl, versionState, downloadAndInstall, downloadOnly, openStore
	} from '@/common/update.js'
	import { KEY_DEFS } from '@/common/keys.js'
	import {
		APP_ICONS, getCurrentIconId, setAppIcon, isIconSwitchSupported, syncCurrentIcon,
		iconNeedsRailgo, hasRailgo, hasUsedAskTietie
	} from '@/common/app-icon.js'

	export default {
		data() {
			return {
				pickerColor: '#3B7DD8',
				hsl: { h: 210, s: 100, l: 50 },
				hexInput: '#3B7DD8',
				keyDefs: KEY_DEFS,
				iconId: getCurrentIconId(),
				railBinding: null,
				localeChoice: '',   // '' = 跟随系统
				localeTick: 0,      // 变更后触发重渲染
				// 版本管理
				railLogDetecting: false,
				railLogAvail: { direct: null, proxy: null },
				versionCode: 0,
				versionName: '',
				versionList: [],
				verLoading: false,
				verError: '',
				verBusy: false,
				busyVer: 0,
				verProgress: 0,
				busyText: '',
				appIcons: APP_ICONS,
				iconSupported: false,
				railgoInstalled: true,
				tietieUsed: hasUsedAskTietie()
			}
		},
		computed: {
			// 推荐配色：以当前主题色为基准的同色系深浅（保证不引入新色相）
			tonePresets() {
				const base = normalizeHex(this.themeColor)
				return [
					shade(base, 0.45), shade(base, 0.25), base,
					tint(base, 0.25), tint(base, 0.45), tint(base, 0.62)
				]
			},
			/** 系统语言的中文名，用于「跟随系统」下方的说明 */
			systemLanguageName() {
				// 依赖 localeTick 以便切换后刷新
				void this.localeTick
				return systemLocale() === 'zh' ? $t('settings.languageZh') : 'English'
			},
			// 版本管理仅 App 端显示（H5 刷新即可更新，整个功能移除）
			showVersionGroup() {
				return isUpdateSupported()
			},
			iosMode() {
				return isIOS()
			},
			// 图标切换仅 App 端可用（H5 无原生能力）
			showIconGroup() {
				// #ifdef APP-PLUS
				return true
				// #endif
				// #ifndef APP-PLUS
				return false
				// #endif
			},
			homeLayout() { return this.$store.state.settings.homeLayout },
			themeColor() { return this.$store.state.settings.themeColor },
			themeMode() { return this.$store.state.settings.themeMode || 'classic' },
			apiSource() { return this.$store.state.settings.apiSource || 'next' },
			/** RailLog 访问方式：direct / proxy */
			railLogMode() { return this.$store.state.settings.railLogMode || 'direct' },
			customCards() { return this.$store.state.settings.customCards },
			settingsKeys() { return this.$store.state.settings.keys || {} }
		},
		watch: {
			themeColor(v) {
				if (!v) return
				this.pickerColor = v
				this.hsl = hexToHsl(v)
				this.hexInput = v
			}
		},
		onShow() {
			this.tietieUsed = hasUsedAskTietie()
		},
		onLoad() {
			this.localeChoice = hasManualLocale() ? getLocale() : ''
			this.railBinding = loadRailBinding()
			isIconSwitchSupported().then(ok => {
				this.iconSupported = ok
				// 以系统实际状态为准，纠正本地记录
				if (ok) syncCurrentIcon().then(id => { this.iconId = id })
			})
			hasRailgo().then(v => { this.railgoInstalled = v })
			// 版本管理：仅 App 端
			if (isUpdateSupported()) {
				this.versionCode = currentVersionCode()
				this.versionName = currentVersionName() || '—'
				this.loadVersions()
			}
			const tc = this.themeColor
			this.pickerColor = tc
			this.hsl = hexToHsl(tc)
			this.hexInput = tc
		},
		methods: {
			/** 切换 RailLog 访问方式 */
			setRailLogMode(mode) {
				this.$store.commit('setSettings', { railLogMode: mode })
			},

			/** 圆点状态：null 灰 / true 绿 / false 红 */
			dotClass(kind) {
				const v = this.railLogAvail[kind]
				if (v === true) return 'ok'
				if (v === false) return 'bad'
				return ''
			},

			/**
			 * 自动检测：直连和代理各探一次，能直连就直连，否则走代理
			 * 检测结果只更新圆点颜色，不弹窗提示
			 */
			async detectRailLog() {
				if (this.railLogDetecting) return
				this.railLogDetecting = true
				try {
					const direct = await testRailLogReachable()
					this.railLogAvail.direct = direct
					// 代理也探一次（经自有网关，必然比直连稳定）
					let proxy = false
					try { proxy = await testProxyReachable() } catch (e) { proxy = false }
					this.railLogAvail.proxy = proxy
					// 能走直连走直连，否则走代理
					if (direct) this.$store.commit('setSettings', { railLogMode: 'direct' })
					else if (proxy) this.$store.commit('setSettings', { railLogMode: 'proxy' })
				} finally {
					this.railLogDetecting = false
				}
			},
			// 该图标当前能否使用（不看支持与否，只看依赖）
			isIconAvailable(ic) {
				if (ic.requireAskTietie && !this.tietieUsed) return false
				if (ic.requireRailgo) return this.railgoInstalled
				return true
			},
			/**
			 * 切换语言
			 * @param {''|'zh'|'en'} v 空表示跟随系统
			 */
			pickLocale(v) {
				this.localeChoice = v
				setLocale(v)
				this.localeTick++
				// 让依赖 $t 的界面整体重渲染
				this.$forceUpdate()
				const name = v === 'zh' ? $t('settings.languageZh') : (v === 'en' ? 'English' : $t('settings.languageSystem'))
				this.toast('语言：' + name, 'none', 1200)
			},

			/** 打开 RailLog 绑定页 */
			goRailLog() {
				uni.navigateTo({ url: '/pages/raillog/raillog' })
			},

			// ===== 版本管理 =====
			/** 拉取全部版本 */
			async loadVersions() {
				this.verLoading = true
				this.verError = ''
				try {
					this.versionList = await loadUpdateList()
				} catch (e) {
					this.verError = $t('msg.versionListFailed')
				} finally {
					this.verLoading = false
				}
			},

			/** 版本状态：new / now / old */
			tagOf(v) {
				return versionState(v, this.versionCode)
			},
			tagTextOf(v) {
				const st = this.tagOf(v)
				return st === 'new' ? 'NEW' : (st === 'now' ? 'NOW' : 'OLD')
			},

			/** 该版本在本端的可用安装包 */
			verInstallUrl(v) {
				return installUrl(v, currentPlatform())
			},

			/**
			 * 该版本允许的操作
			 * 新版：安装（Android）/ 跳转商店（iOS）
			 * 当前版：无
			 * 旧版：只能下载（Android）；iOS 无
			 */
			verAction(v) {
				const st = this.tagOf(v)
				if (!this.verInstallUrl(v)) return 'none'
				if (st === 'now') return 'none'
				if (st === 'old') return 'download'
				return 'install'
			},

			/** 旧版是否展示「需卸载」红色警告 */
			showOldWarning(v) {
				return this.tagOf(v) === 'old' && !this.iosMode
			},

			/** iOS：跳转 App Store */
			jumpStore(v) {
				openStore(this.verInstallUrl(v))
			},

			/**
			 * 执行版本操作
			 * 新版：下载 → 系统包管理器安装
			 * 旧版：只下载，并提示去系统下载文件夹手动安装
			 */
			async doVersionAction(v) {
				if (this.verBusy) return
				const url = this.verInstallUrl(v)
				if (!url) return
				const act = this.verAction(v)
				if (act === 'none') return

				this.verBusy = true
				this.busyVer = v.ver
				this.verProgress = 0
				this.busyText = $t('msg.downloadPreparing')
				const hooks = {
					onProgress: (p) => {
						this.verProgress = p
						this.busyText = '下载中 ' + p + '%'
					},
					onState: (t) => { this.busyText = t }
				}
				try {
					if (act === 'install') {
						await downloadAndInstall(url, hooks)
						this.toast($t('msg.installOpened'), 'none', 2600)
					} else {
						// 旧版：只下载。新版存在时系统会拒绝降级安装，
						// 因此提示用户去下载文件夹手动处理。
						await downloadOnly(url, hooks)
						this.dialog({
							title: $t('msg.downloadOnlyDone'),
							content: '安装包已下载到系统下载文件夹。若要安装此旧版本，请先卸载当前版本再从下载文件夹安装，个性化数据和缓存将会丢失。',
							showCancel: false,
							confirmText: $t('msg.gotIt')
						})
					}
				} catch (e) {
					this.toast((e && e.message) || $t('msg.operationFailed'))
				} finally {
					this.verBusy = false
					this.busyVer = 0
					this.verProgress = 0
					this.busyText = ''
				}
			},

			// ===== 应用图标 =====
			async pickIcon(id) {
				if (id === this.iconId) return
				if (!this.iconSupported) {
					this.toast('当前版本不支持切换图标')
					return
				}
				const iconDef = APP_ICONS.find(x => x.id === id)
				if (iconDef && iconDef.requireAskTietie && !this.tietieUsed) {
					this.toast($t('msg.iconNeedTietie'))
					return
				}
				// 铁路万花行图标依赖 RailGo，其余图标不需要
				const installed = !iconNeedsRailgo(id) || await hasRailgo()
				this.railgoInstalled = installed
				if (!installed) {
					this.toast($t('msg.iconNeedRailgo'))
					return
				}
				const r = await setAppIcon(id)
				if (r.ok) {
					this.iconId = id
					this.toast($t('msg.iconSwitched'))
				} else {
					this.toast(r.msg || $t('msg.switchFailed'))
				}
			},


			sameColor(a, b) {
				return normalizeHex(a) === normalizeHex(b)
			},
			setLayout(layout) {
				this.$store.commit('setSettings', { homeLayout: layout })
			},
			setApiSource(src) {
				if (src === this.apiSource) return
				if (src === 'railgo') {
					this.dialog({
						title: 'RailGo API',
						content: $t('msg.railgoPartial'),
						confirmText: '确定',
						cancelText: '取消'
					}).then(res => {
						if (res.confirm) {
							this.$store.commit('setSettings', { apiSource: 'railgo' })
							this.toast($t('msg.switchedRailgo'))
						}
					})
					return
				}
				this.$store.commit('setSettings', { apiSource: src })
				this.toast(src === 'next' ? $t('msg.switchedNewApi') : $t('msg.switchedOldApi'))
			},
			/**
			 * 切换界面字体
			 *
			 * 先实际加载并应用，成功后才写入设置 —— 避免字体文件缺失时
			 * 留下一个无效设置，导致下次进页面字体也坏掉。
			 */
			setThemeMode(mode) {
				if (this.themeMode === mode) return
				if (mode === 'google') {
					// 进入 Google 主题：保存原版主题色并换成 MD3 默认种子色
					this.$store.commit('setSettings', {
						themeMode: 'google',
						classicThemeColor: this.themeColor,
						themeColor: '#6750A4'
					})
				} else {
					// 回原版：恢复之前的原版主题色
					const c = this.$store.state.settings.classicThemeColor || '#3B7DD8'
					this.$store.commit('setSettings', { themeMode: 'classic', themeColor: c })
				}
				this.toast(mode === 'google' ? $t('msg.themeGoogleOn') : $t('msg.themeClassicOn'))
			},
			setTheme(color) {
				this.$store.commit('setSettings', { themeColor: color })
				this.pickerColor = color
				this.hsl = hexToHsl(color)
				this.hexInput = color
				this.toast($t('msg.themeUpdated'))
			},
			onHue(e) { this.hsl.h = Number(e.detail.value); this.syncPicker() },
			onSat(e) { this.hsl.s = Number(e.detail.value); this.syncPicker() },
			onLight(e) { this.hsl.l = Number(e.detail.value); this.syncPicker() },
			syncPicker() {
				this.pickerColor = hslToHex(this.hsl.h, this.hsl.s, this.hsl.l)
				this.hexInput = this.pickerColor
			},
			applyHex() {
				const c = this.normalizeHex(this.hexInput)
				if (c) {
					this.pickerColor = c
					this.hsl = hexToHsl(c)
					this.hexInput = c
				}
			},
			confirmCustomColor() {
				this.applyHex()
				this.$store.commit('setSettings', { themeColor: this.pickerColor })
				this.toast($t('msg.themeUpdated'))
			},
			normalizeHex(v) {
				return normalizeHex(v)
			},
			goEditor() {
				uni.navigateTo({ url: '/pages/custom-editor/custom-editor' })
			},
			keyStateText(id) {
				const v = this.settingsKeys[id]
				if (v && v !== 'default' && v !== '') return '自定义'
				return $t('settings.officialDefault')
			},
			keyIsCustom(id) {
				const v = this.settingsKeys[id]
				return !!(v && v !== 'default' && v !== '')
			},
			async editKey(kd) {
				const self = this
				const isCustom = self.keyIsCustom(kd.id)
				const idx = await self.sheet({
					title: kd.label,
					itemList: isCustom
						? [$t('settings.useOfficialDefault'), $t('settings.customKey')]
						: [$t('settings.officialDefault'), $t('settings.customKey')]
				})
				if (idx < 0) return
				if (idx === 0) {
					const keys = { ...self.settingsKeys, [kd.id]: 'default' }
					self.$store.commit('setSettings', { keys })
					self.toast($t('msg.setAsOfficial', { name: kd.label }))
					return
				}
				const m = await self.dialog({
					title: $t('msg.fillKeyFor', { name: kd.label }),
					editable: true,
					placeholderText: $t('settings.pasteApiKey'),
					content: isCustom ? (self.settingsKeys[kd.id] || '') : ''
				})
				if (m.confirm && m.content && m.content.trim()) {
					const keys = { ...self.settingsKeys, [kd.id]: m.content.trim() }
					self.$store.commit('setSettings', { keys })
					self.toast($t('msg.keyUpdated'))
				}
			}
		}
	}
</script>

<style lang="scss">
	.settings { min-height: 100vh; background: var(--bg); padding: 16px 16px 40px; }

	.group {
		background: var(--card);
		border-radius: 14px;
		padding: 16px;
		margin-bottom: 16px;
	}
	.group-title {
		font-size: 13px;
		font-weight: 600;
		color: var(--secondary);
		text-transform: uppercase;
		letter-spacing: 0.5px;
		display: block;
		margin-bottom: 14px;
	}

	/* ===== API 源 ===== */
	.group-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
	.group-head .group-title { margin-bottom: 0; }
	/* 数据源性质标注（自有 / 第三方） */
	.own-badge {
		display: inline-flex; align-items: center; gap: 5px;
		background: var(--theme-fill);
		color: var(--theme-text);
		font-size: 11px; font-weight: 600;
		border-radius: 20px;
		padding: 3px 10px;
		margin-bottom: 8px;
		i { font-size: 11px; color: var(--theme-text); }
	}
	.group-desc {
		display: block;
		font-size: 12px;
		color: var(--secondary);
		line-height: 1.5;
		margin: 0 0 14px;
	}
	.api-options { display: flex; gap: 8px; }

	/* RailGo 品牌图（横版，选中该数据源时展示） */
	.railgo-brand {
		margin-top: 12px;
		padding: 14px;
		background: var(--card2);
		border-radius: 12px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}
	.railgo-logo {
		width: 100%;
		max-width: 260px;
		border-radius: 8px;
		display: block;
	}
	.railgo-note { font-size: 11px; color: var(--secondary); }
	.api-option {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 4px;
		padding: 12px 10px;
		border-radius: 12px;
		background: var(--card2);
		border: 2px solid transparent;
		transition: border-color 0.2s;
		&.active { border-color: var(--blue); }
	}
	.api-top { display: flex; align-items: center; gap: 4px; }
	.api-name { font-size: 15px; font-weight: 700; color: var(--label); }
	.api-badge {
		font-size: 10px;
		font-weight: 600;
		color: #fff;
		background: #34c759;
		border-radius: 6px;
		padding: 1px 5px;
		&.friend { background: #af52de; }
	}
	.api-host { font-size: 10px; color: var(--secondary); word-break: break-all; }
	.api-hint { display: block; font-size: 11px; color: var(--secondary); margin-top: 10px; line-height: 1.5; }

	/* ===== RailLog API 设置 ===== */
	.detect-btn {
		font-size: 12px;
		font-weight: 600;
		color: var(--blue);
		padding: 4px 10px;
		border-radius: 999px;
		background: var(--theme-soft, rgba(59,125,216,0.12));
	}
	.detect-btn.detecting { opacity: 0.6; }

	/* 状态圆点：默认灰，检测后绿/红 */
	.dot {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: #c7c7cc;
		margin-left: auto;
		flex-shrink: 0;
	}
	.dot.ok { background: #34c759; }
	.dot.bad { background: #ff3b30; }

	.api-desc {
		font-size: 11px;
		color: var(--secondary);
		line-height: 1.4;
	}

	/* ===== Layout ===== */
	.layout-options { display: flex; gap: 10px; }
	.layout-option {
		flex: 1;
		border: 2px solid transparent;
		border-radius: 12px;
		padding: 6px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		transition: border-color 0.2s;
		&.active { border-color: var(--blue); }
	}
	.layout-preview {
		width: 100%;
		height: 68px;
		border-radius: 8px;
		background: var(--card2);
		padding: 6px;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		gap: 5px;
		overflow: hidden;
	}
	.mini-card { height: 14px; border-radius: 3px; background: var(--card); border: 1px solid var(--separator); }
	.grid-preview { flex-direction: row; flex-wrap: wrap; gap: 4px; }
	.mini-icon { width: 22%; height: 18px; border-radius: 3px; background: var(--card); border: 1px solid var(--separator); }
	.mini-bigcard { height: 26px; border-radius: 4px; background: var(--card); border: 1px solid var(--separator); }
	.layout-label { font-size: 13px; color: var(--label); font-weight: 500; }

	/* ===== Swatches ===== */
	/* 主题模式切换 */
	.theme-mode-options { display: flex; gap: 10px; margin: 10px 0 12px; }
	.theme-mode-option {
		flex: 1; text-align: center; padding: 10px 0;
		border-radius: 12px; background: var(--card2); color: var(--secondary);
		font-size: 14px; font-weight: 600; border: 2px solid transparent;
	}
	.theme-mode-option.active { color: var(--theme-text); border-color: var(--theme); background: var(--theme-soft); }
	.swatches { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 16px; }
	.swatch-wrap { width: calc(20% - 10px); display: flex; justify-content: center; }
	.swatch {
		width: 38px; height: 38px;
		border-radius: 50%;
		display: flex; align-items: center; justify-content: center;
		border: 2px solid rgba(0,0,0,0.06);
		box-shadow: 0 2px 6px rgba(0,0,0,0.1);
		&.selected { border: 3px solid #fff; outline: 2px solid var(--blue); }
	}
	.swatch-check { color: #fff; font-size: 14px; text-shadow: 0 1px 2px rgba(0,0,0,0.3); }

	/* ===== Custom Picker ===== */
	.custom-picker {
		background: var(--card2);
		border-radius: 12px;
		padding: 14px;
	}
	.picker-preview-row { display: flex; align-items: center; gap: 10px; margin-bottom: 12px; }
	.picker-preview {
		width: 44px; height: 44px;
		border-radius: 10px;
		border: 2px solid var(--card);
		box-shadow: 0 2px 6px rgba(0,0,0,0.15);
		flex-shrink: 0;
	}
	.hex-input {
		flex: 1;
		font-size: 16px;
		color: var(--label);
		background: var(--card);
		border-radius: 8px;
		padding: 0 12px;
		border: 1px solid var(--separator);
		/* uni-app 的 input 需显式高度 */
		height: 44px;
		line-height: 44px;
		box-sizing: border-box;
	}
	.picker-confirm {
		flex-shrink: 0;
		background: var(--blue);
		color: #fff;
		font-size: 14px;
		font-weight: 600;
		border-radius: 8px;
		padding: 0 16px;
		height: 38px;
		line-height: 38px;
		border: none;
		margin: 0;
	}
	.slider-row { display: flex; align-items: center; gap: 10px; margin-bottom: 6px; }
	.slider-label { font-size: 12px; color: var(--secondary); width: 30px; flex-shrink: 0; }
	.slider-row app-slider { flex: 1; min-width: 0; }

	/* ===== Keys ===== */
	.key-row {
		display: flex; align-items: center; justify-content: space-between;
		padding: 12px 0;
		border-bottom: 0.5px solid var(--separator);
		&:last-child { border-bottom: none; }
	}
	.key-info { display: flex; flex-direction: column; gap: 2px; }
	.key-label { font-size: 15px; color: var(--label); font-weight: 600; }
	.key-desc { font-size: 12px; color: var(--secondary); }
	.key-right { display: flex; align-items: center; gap: 8px; }
	.key-state {
		font-size: 13px; color: var(--secondary);
		&.custom { color: var(--blue); font-weight: 600; }
	}
	.row-arrow { font-size: 20px; color: var(--secondary); font-weight: 300; line-height: 1; }

	/* ===== Custom Cards ===== */
	.card-manage-header { display: flex; justify-content: space-between; align-items: center; }
	.manage-btn { font-size: 15px; color: var(--blue); font-weight: 500; }
	.custom-card-list { display: flex; flex-direction: column; gap: 8px; }
	.custom-card-item {
		display: flex; align-items: center; gap: 12px;
		padding: 10px 12px;
		background: var(--card2);
		border-radius: 10px;
		&.empty { justify-content: center; color: var(--blue); }
	}
	.cc-icon {
		width: 32px; height: 32px; border-radius: 8px;
		display: flex; align-items: center; justify-content: center;
		i { color: #fff; font-size: 14px; }
	}
	.cc-name { font-size: 15px; color: var(--label); font-weight: 500; flex: 1; }
	.cc-count { font-size: 13px; color: var(--secondary); }

	/* 应用图标 */
	.icon-options { display: flex; gap: 12px; }
	.icon-option {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 7px;
		padding: 12px 8px;
		background: var(--card);
		border-radius: 14px;
		border: 1.5px solid transparent;
		position: relative;
	}
	.icon-option.active { border-color: var(--theme); background: var(--theme-soft); }
	.icon-option.disabled { opacity: 0.5; }
	/* 当前启用的图标若因依赖缺失（RailGo 被卸载）而不可用：虚线边框提示 */
	.icon-option.active.disabled { border-style: dashed; }
	.icon-preview {
		width: 62px;
		height: 62px;
		border-radius: 14px;
		box-shadow: 0 2px 8px rgba(0,0,0,0.12);
	}
	.icon-name { font-size: 12.5px; color: var(--label); font-weight: 500; }
	.icon-lock { position: absolute; top: 7px; left: 7px; padding: 1px 5px; border-radius: 5px; background: rgba(30, 35, 45, .55); color: #fff; font-size: 8px; line-height: 1.5; }
	.icon-check {
		position: absolute;
		top: 8px;
		right: 8px;
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: var(--theme);
		display: flex;
		align-items: center;
		justify-content: center;
		i { font-size: 9px; color: #fff; }
	}
	.icon-hint { font-size: 12px; color: var(--secondary); margin-top: 8px; display: block; }

	/* ===== 版本管理 ===== */
	.state-tip { text-align: center; padding: 20px 0; font-size: 13px; color: var(--secondary); }
	.state-tip.error { color: #D64545; }
	.retry { margin-left: 8px; color: var(--theme-text); text-decoration: underline; }

	.ver-item {
		padding: 12px 0;
		border-bottom: 1px solid var(--separator);
	}
	.ver-item:last-child { border-bottom: none; padding-bottom: 4px; }
	.ver-item-head {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 6px;
	}
	.ver-item-name { font-size: 15px; font-weight: 600; color: var(--label); }
	.ver-tag {
		font-size: 10px;
		font-weight: 700;
		letter-spacing: 0.5px;
		padding: 2px 7px;
		border-radius: 5px;
	}
	/* NEW：主题色高亮 */
	.ver-tag.new { background: var(--theme-soft); color: var(--theme-text); }
	/* NOW：绿色表示正在使用 */
	.ver-tag.now { background: rgba(52, 199, 89, 0.15); color: #34C759; }
	/* OLD：灰色 */
	.ver-tag.old { background: rgba(142, 142, 147, 0.15); color: var(--secondary); }

	.ver-item-log {
		display: block;
		font-size: 12px;
		line-height: 1.6;
		color: #6B7280;
		white-space: pre-wrap;
		margin-bottom: 10px;
	}

	/* 旧版安装警告：红底红字 */
	.ver-warn {
		display: flex;
		align-items: flex-start;
		gap: 7px;
		background: rgba(255, 59, 48, 0.08);
		border: 1px solid rgba(255, 59, 48, 0.25);
		border-radius: 9px;
		padding: 9px 11px;
		margin-bottom: 10px;
		font-size: 12px;
		line-height: 1.5;
		color: #D64545;
	}
	.ver-warn i { font-size: 13px; margin-top: 1px; flex-shrink: 0; }

	.ver-item-actions { display: flex; flex-direction: column; gap: 6px; }
	.ver-btn {
		width: 100%;
		height: 38px;
		line-height: 38px;
		border-radius: 9px;
		background: var(--theme);
		color: #fff;
		font-size: 13.5px;
		font-weight: 600;
		border: none;
		padding: 0;
		text-align: center;
	}
	.ver-btn::after { border: none; }
	.ver-btn.disabled {
		background: var(--fill);
		color: var(--secondary);
	}
	.ver-progress {
		height: 3px;
		border-radius: 2px;
		background: var(--fill);
		overflow: hidden;
	}
	.ver-progress-bar {
		height: 100%;
		background: var(--theme);
		transition: width 0.2s ease;
	}

	.footer { text-align: center; padding: 24px 0; font-size: 12px; color: var(--secondary); }

	.advice-tip {
		display: block;
		margin-top: 10px;
		font-size: 12px;
		line-height: 1.6;
		color: #C62B2F;
	}

	/* ===== 语言选项 ===== */
	.lang-options {
		display: flex;
		gap: 10px;
		flex-wrap: wrap;
	}
	.lang-option {
		flex: 1;
		min-width: 96px;
		padding: 12px 10px;
		border-radius: 11px;
		background: var(--fill);
		border: 1.5px solid transparent;
		text-align: center;
	}
	.lang-option.active {
		background: var(--theme-soft);
		border-color: var(--theme);
	}
	.lang-name {
		display: block;
		font-size: 14px;
		font-weight: 600;
		color: var(--label);
	}
	.lang-option.active .lang-name { color: var(--theme-text); }
	.lang-sub {
		display: block;
		margin-top: 3px;
		font-size: 11px;
		color: var(--secondary);
	}
</style>
