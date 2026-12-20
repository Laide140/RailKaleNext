/**
 * RailLog 账户绑定
 *
 * RailLog（https://raillog.top）是第三方运转记录站，绑定了账户后，
 * 万花筒的行程页可以同时显示 RailLog 上的行程（只读）。
 *
 * 接口：
 *   GET /api/users/{userId}  返回 { user: {...}, trips: [...] }
 *   GET /api/trips/{tripId}  返回 { user: {...}, trip: {...} }
 *
 * 「行程找回」只需要一条行程 ID，就能拿到它属于哪个账户，
 * 因此这里必须提醒用户：严禁利用他人行程 ID 盗号 —— 详见绑定页的警示框。
 */

const BASE = 'https://api.raillog.top/api'
const STORAGE_KEY = 'raillog_account'

/** 自有代理网关：把 RailLog 资源经国内服务器转发 */
const PROXY_GATEWAY = 'https://next.laide.net.cn/api/v3/raillog-proxy?url='

/**
 * 是否走代理（读设置）
 * @returns {boolean}
 */
function useProxy() {
	try {
		const s = uni.getStorageSync('app_settings')
		const o = typeof s === 'string' ? JSON.parse(s) : (s || {})
		return o.railLogMode === 'proxy'
	} catch (e) {
		return false
	}
}

/**
 * 把 RailLog 地址套上代理
 * @param {string} url
 * @returns {string}
 */
export function railLogProxyUrl(url) {
	return PROXY_GATEWAY + encodeURIComponent(url)
}

/** 读取当前 RailLog 访问模式：direct | proxy */
export function getRailLogMode() {
	try {
		const s = uni.getStorageSync('app_settings')
		const o = typeof s === 'string' ? JSON.parse(s) : (s || {})
		return o.railLogMode || 'direct'
	} catch (e) {
		return 'direct'
	}
}

/** 写入 RailLog 访问模式（direct | proxy） */
export function setRailLogMode(mode) {
	try {
		const raw = uni.getStorageSync('app_settings')
		const o = typeof raw === 'string' ? JSON.parse(raw) : (raw || {})
		o.railLogMode = mode
		uni.setStorageSync('app_settings', JSON.stringify(o))
	} catch (e) {}
}

/** 判断是否是网络层面的失败（用于提示「开启代理」） */
export function isRailLogNetworkError(err) {
	const m = String((err && (err.message || err)) || '')
	return /网络|timeout|超时|请求失败|失败/i.test(m)
}

/**
 * 请求 RailLog 资源（自动按设置决定直连 / 代理）
 * @param {string} url 完整地址
 * @returns {Promise<object>}
 */
export function railLogRequest(url) {
	const target = useProxy() ? railLogProxyUrl(url) : url
	return new Promise((resolve, reject) => {
		uni.request({
			url: target,
			method: 'GET',
			timeout: 15000,
			header: { Accept: 'application/json' },
			success: (res) => {
				if (res.statusCode === 200) resolve(res.data)
				else if (res.statusCode === 404) reject(new Error('未找到'))
				else reject(new Error('请求失败（' + res.statusCode + '）'))
			},
			fail: () => reject(new Error('网络请求失败'))
		})
	})
}

/** 请求超时（毫秒） */
const TIMEOUT = 15000

/**
 * 用户 ID：RailLog 存在两种写法
 *   1) 带连字符的 UUID：632e229a-5801-4f08-b700-ea4dc44600af（36 位）
 *   2) 去连字符的 32 位十六进制：739e69414ee344238ffba9b33c14435a
 * 两种都必须接受，否则部分用户的账户查不出来。
 */
const UUID_RE = /^([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|[0-9a-fA-F]{32})$/

/** 统一的 GET 请求（按设置决定直连或代理） */
function get(path) {
	return railLogRequest(BASE + path)
}

/** 校验用户 ID 格式 */
export function isValidUserId(id) {
	return UUID_RE.test(String(id || '').trim())
}

/**
 * 按用户 ID 查询账户信息（含行程）
 * @param {string} userId
 * @returns {Promise<{user:object, trips:Array}>}
 */
export async function fetchUser(userId) {
	const id = String(userId || '').trim()
	if (!isValidUserId(id)) throw new Error('用户 ID 格式不正确（应为 UUID）')
	const d = await get('/users/' + encodeURIComponent(id))
	if (!d || !d.user || !d.user.id) throw new Error('该用户 ID 不存在')
	return { user: d.user, trips: Array.isArray(d.trips) ? d.trips : [] }
}

/**
 * 按行程 ID 查询它所属的账户
 * @param {string|number} tripId
 * @returns {Promise<{user:object, trip:object}>}
 */
export async function fetchTripOwner(tripId) {
	const id = String(tripId || '').trim()
	if (!id || !/^\d+$/.test(id)) throw new Error('行程 ID 应为数字')
	const d = await get('/trips/' + encodeURIComponent(id))
	if (!d || !d.user || !d.user.id) throw new Error('该行程 ID 不存在')
	return { user: d.user, trip: d.trip || null }
}

/**
 * 行程找回的校验
 *
 * 用行程 ID 拿到归属账户后，要求用户填写的账号名与邮箱与之一致，
 * 防止「拿到别人的行程 ID 就直接绑定成自己的」。
 *
 * @param {object} user API 返回的账户对象
 * @param {string} name 用户填写的账号名
 * @param {string} email 用户填写的邮箱（可留空）
 * @returns {{ok:boolean, msg?:string}}
 */
export function verifyOwner(user, name, email) {
	const inputName = String(name || '').trim()
	const inputEmail = String(email || '').trim()
	if (!inputName) return { ok: false, msg: '请填写账号名' }
	const realName = String(user.displayName || '').trim()
	if (inputName !== realName) {
		return { ok: false, msg: '账号名与该行程的归属账户不一致' }
	}
	// 邮箱：账户设置过邮箱则必须精确匹配；账户没有邮箱时留空即可
	const realEmail = String(user.email || '').trim()
	if (realEmail) {
		if (!inputEmail) {
			return { ok: false, msg: '该账户已绑定邮箱，请填写以完成核验' }
		}
		if (inputEmail.toLowerCase() !== realEmail.toLowerCase()) {
			return { ok: false, msg: '邮箱与该行程的归属账户不一致' }
		}
	} else if (inputEmail) {
		// 账户没邮箱却填了邮箱，说明信息对不上，同样拒绝
		return { ok: false, msg: '该账户未设置邮箱，请留空后重试' }
	}
	return { ok: true }
}

// ────────────────────────── 绑定状态 ──────────────────────────

/**
 * 读取已绑定的账户
 * @returns {{id:string, displayName:string, avatarUrl:string, email:string, boundAt:number}|null}
 */
export function loadBinding() {
	try {
		const raw = uni.getStorageSync(STORAGE_KEY)
		if (!raw) return null
		const o = typeof raw === 'string' ? JSON.parse(raw) : raw
		if (!o || !o.id) return null
		return o
	} catch (e) {
		return null
	}
}

/** 保存绑定（只存少量展示字段，不存行程） */
export function saveBinding(user) {
	const rec = {
		id: String(user.id),
		displayName: String(user.displayName || ''),
		avatarUrl: String(user.avatarUrl || ''),
		email: String(user.email || ''),
		boundAt: Date.now()
	}
	try {
		uni.setStorageSync(STORAGE_KEY, JSON.stringify(rec))
	} catch (e) {}
	try { uni.$emit('raillog-changed') } catch (e) {}
	return rec
}

/** 解除绑定 */
export function clearBinding() {
	try { uni.removeStorageSync(STORAGE_KEY) } catch (e) {}
	try { uni.$emit('raillog-changed') } catch (e) {}
}

/** 是否已绑定 */
export function isBound() {
	return !!loadBinding()
}

// ────────────────────────── 行程转换 ──────────────────────────

/**
 * RailLog 行程 → 万花筒行程卡片结构
 *
 * travel-card 组件用的字段是 train/start/end/model/seatType/carNum/seatNum/name/date/departTime，
 * 这里把 RailLog 的字段映射过去；并打上 source='raillog' 与只读标记。
 *
 * @param {object} t RailLog 行程
 * @returns {object}
 */
export function toTravelShape(t) {
	const dep = String(t.departureTime || '')
	const date = dep.slice(0, 10)
	const time = dep.slice(11, 16)
	// seatNumber 形如「8车1B号」，拆成车厢号与座位号
	const seat = String(t.seatNumber || '')
	let carNum = ''
	let seatNum = ''
	const m = /^(\d+)\s*车\s*(.+)$/.exec(seat)
	if (m) {
		carNum = m[1]
		seatNum = m[2].replace(/号$/, '')
	} else {
		seatNum = seat.replace(/号$/, '')
	}
	return {
		// 用固定前缀避免与本机行程 id 冲突
		id: 'rl_' + (t.ticketId != null ? t.ticketId : ''),
		source: 'raillog',
		readonly: true,
		ticketId: t.ticketId,
		train: String(t.trainNumber || ''),
		start: String(t.fromStation || ''),
		end: String(t.toStation || ''),
		model: String(t.rollingStock || ''),
		seatType: String(t.seatType || ''),
		carNum,
		seatNum,
		name: '',
		date,
		departTime: time,
		mileageKm: t.mileageKm,
		price: t.price,
		companyName: String(t.companyName || ''),
		notes: t.notes || '',
		createdAt: Date.parse(t.createdAt) || Date.parse(dep) || 0,
		gps: {}
	}
}

/**
 * 本地行程 + RailLog 行程合并，按时间倒序
 * @param {Array} localList 本机行程
 * @param {Array} railTrips RailLog 原始行程
 * @returns {Array}
 */
export function mergeTravels(localList, railTrips) {
	const mine = (localList || []).slice()
	const theirs = (railTrips || []).map(toTravelShape).filter((x) => x.train || x.start)
	const all = mine.concat(theirs)
	all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
	return all
}

/**
 * 拉取已绑定账户的全部行程（已转换成卡片结构）
 * @returns {Promise<{account:object|null, trips:Array}>}
 */
export async function fetchBoundTrips() {
	const acc = loadBinding()
	if (!acc) return { account: null, trips: [] }
	try {
		const { user, trips } = await fetchUser(acc.id)
		// 账户信息可能在 RailLog 那边改过，顺手刷新展示字段
		if (user.displayName !== acc.displayName || user.avatarUrl !== acc.avatarUrl) {
			saveBinding(user)
		}
		return { account: user, trips: trips.map(toTravelShape) }
	} catch (e) {
		return { account: acc, trips: [], error: e.message || '获取 RailLog 行程失败' }
	}
}
