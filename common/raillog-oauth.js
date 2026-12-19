/**
 * RailLog OAuth 2.0 授权（标准授权码流程 + PKCE）
 *
 * 流程（RFC 6749 + RFC 7636 + RFC 8252）：
 *   ① 万花筒生成 code_verifier / code_challenge / state，暂存本地
 *   ② 用系统浏览器打开 RailLog 授权页
 *        GET https://api.raillog.top/oauth/authorize
 *            ?response_type=code&client_id=...&redirect_uri=...&scope=profile
 *            &state=...&code_challenge=...&code_challenge_method=S256
 *   ③ 用户在 RailLog 登录并同意授权
 *   ④ RailLog 回跳 railkale://oauth/callback?code=...&state=...
 *   ⑤ 万花筒把 code + code_verifier 交给自己的服务器
 *        POST /oauth/token → 服务器用 client_secret 换 access_token
 *   ⑥ 服务器调 /oauth/userinfo 取 sub（用户 UUID），返回给万花筒完成绑定
 *
 * 为什么这样能证明「绑定的就是本人」：
 *   授权码只能由 RailLog 服务器签发，且只签发给它已确认登录的用户。
 *   万花筒服务器凭 client_secret 换到的 token，其 sub 必然是该用户本人，
 *   无法伪造他人绑定。token 可撤销，权限也能按 scope 收敛。
 *
 * client_secret 只存在万花筒服务器上，App/H5 都不接触。
 */

import { loadBinding, saveBinding, railLogProxyUrl } from '@/common/raillog.js'
import localConfig from '@/common/config.js'

/** RailLog 授权页基址（用户浏览器访问，注意尾斜杠） */
export const RAILLOG_AUTHORIZE_URL = 'https://www.raillog.top/oauth/'


/** 万花筒服务端基址（用于换取 token） */
const BASE = 'https://next.laide.net.cn/api/v3'

/** RailLog 包名 */
export const RAILLOG_PACKAGE = 'com.deliho.raillog'

/** RailLog 的应用市场地址（未安装时引导下载） */
export const RAILLOG_MARKET = 'market://details?id=com.deliho.raillog'

/** 万花筒自己的 scheme */
export const RK_SCHEME = 'railkale'

/**
 * 回调地址（两套，分别注册）
 *
 * App 用自定义 scheme，由系统把授权页的结果路由回 App；
 * H5 用 HTTPS 地址，浏览器直接跳转到万花筒的 H5 页面。
 * 两者在 RailLog 侧是两个独立的 client，各自精确注册。
 */
export const REDIRECT_URI_APP = 'railkale://oauth/callback'
export const REDIRECT_URI_H5 = 'https://next.laide.net.cn/h5/oauth/callback'

/** 当前平台应使用的回调地址 */
export function getRedirectUri() {
	// #ifdef APP-PLUS
	return REDIRECT_URI_APP
	// #endif
	// #ifndef APP-PLUS
	return REDIRECT_URI_H5
	// #endif
}

/** 兼容旧引用：等同于 App 端回调地址 */
export const REDIRECT_URI = REDIRECT_URI_APP

/** 申请的权限：初期只要 profile（拿到用户 UUID 即可完成绑定） */
export const OAUTH_SCOPE = 'profile'

/**
 * OAuth 客户端 ID
 *
 * 优先取 common/config.js 的 raillog.clientId（本地配置，已被 .gitignore 忽略），
 * 其次是运行期 setClientId 设置的值，最后回落到占位值。
 *
 * client_id 是公开标识（会出现在授权页 URL 里），放客户端没问题；
 * client_secret 是服务端凭据，只配置在万花筒后端环境变量里，客户端绝不持有。
 */
const DEFAULT_CLIENT_ID_APP = 'rk_66f26e934e7bb128'
const DEFAULT_CLIENT_ID_H5 = 'rk_64157f803a36e030'

/** 当前平台的默认 client_id（App 与 H5 是两个独立注册的客户端） */
function defaultClientId() {
	// #ifdef APP-PLUS
	return DEFAULT_CLIENT_ID_APP
	// #endif
	// #ifndef APP-PLUS
	return DEFAULT_CLIENT_ID_H5
	// #endif
}

/** 从本地配置文件读 client_id（未配置时返回空串） */
function readConfigClientId() {
	try {
		const o = localConfig || {}
		return (o.raillog && o.raillog.clientId) || ''
	} catch (e) {
		return ''
	}
}

/** 本地保存进行中的授权，供回调时校验 state 与取回 code_verifier */
const PENDING_KEY = 'raillog_oauth_pending'

/** 单次授权的有效期（毫秒）：给用户充足时间登录并确认 */
const PENDING_TTL = 10 * 60 * 1000

/** 运行期覆盖的 client_id */
let clientIdOverride = ''

/**
 * 设置 OAuth 客户端 ID（RailLog 发放后调用）
 * @param {string} id
 */
export function setClientId(id) {
	clientIdOverride = String(id || '').trim()
}

/** 当前生效的 client_id */
export function getClientId() {
	return clientIdOverride || readConfigClientId() || defaultClientId()
}

function request(path, opts) {
	const o = opts || {}
	return new Promise((resolve, reject) => {
		uni.request({
			url: BASE + path,
			method: o.method || 'GET',
			data: o.data,
			header: Object.assign({ 'content-type': 'application/json' }, o.header || {}),
			timeout: 15000,
			success: (res) => {
				const d = res.data
				if (res.statusCode >= 200 && res.statusCode < 300) return resolve(d)
				const msg = (d && (d.msg || d.error_description || d.error)) || ('请求失败（' + res.statusCode + '）')
				reject(new Error(msg))
			},
			fail: () => reject(new Error('网络请求失败'))
		})
	})
}

// ===== PKCE 与随机串 =====

/** 生成 URL 安全的随机串（用于 state 与 code_verifier） */
function randomString(len) {
	const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'
	let s = ''
	try {
		const c = typeof crypto !== 'undefined' ? crypto : null
		if (c && c.getRandomValues) {
			const buf = new Uint8Array(len)
			c.getRandomValues(buf)
			for (let i = 0; i < len; i++) s += chars[buf[i] % chars.length]
			return s
		}
	} catch (e) {}
	for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)]
	return s
}

/** 字节数组 → base64url（无填充） */
function base64Url(bytes) {
	const tbl = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
	let out = ''
	for (let i = 0; i < bytes.length; i += 3) {
		const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0)
		out += tbl[(n >> 18) & 63] + tbl[(n >> 12) & 63]
		out += i + 1 < bytes.length ? tbl[(n >> 6) & 63] : '='
		out += i + 2 < bytes.length ? tbl[n & 63] : '='
	}
	return out.replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
}

/**
 * SHA-256（纯 JS 实现）
 *
 * App 端没有 crypto.subtle（需要安全上下文），所以自己算，
 * 这样 H5 与 App 走同一条代码路径。
 */
function sha256Bytes(msg) {
	const K = [
		0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
		0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
		0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
		0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
		0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
		0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
		0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
		0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
	]
	const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]
	const bytes = []
	for (let i = 0; i < msg.length; i++) bytes.push(msg.charCodeAt(i) & 0xff)
	const bitLen = bytes.length * 8
	bytes.push(0x80)
	while (bytes.length % 64 !== 56) bytes.push(0)
	for (let i = 7; i >= 0; i--) {
		const base = Math.pow(2, i * 8)
		bytes.push(Math.floor(bitLen / base) & 0xff)
	}

	const rotr = (x, n) => ((x >>> n) | (x << (32 - n))) >>> 0
	for (let off = 0; off < bytes.length; off += 64) {
		const w = []
		for (let i = 0; i < 16; i++) {
			w[i] = ((bytes[off + i * 4] << 24) | (bytes[off + i * 4 + 1] << 16) |
				(bytes[off + i * 4 + 2] << 8) | bytes[off + i * 4 + 3]) >>> 0
		}
		for (let i = 16; i < 64; i++) {
			const s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0
			const s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0
			w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0
		}
		let a = H[0], b = H[1], c = H[2], d = H[3]
		let e = H[4], f = H[5], g = H[6], h = H[7]
		for (let i = 0; i < 64; i++) {
			const S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0
			const ch = ((e & f) ^ (~e & g)) >>> 0
			const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0
			const S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0
			const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0
			const t2 = (S0 + maj) >>> 0
			h = g; g = f; f = e; e = (d + t1) >>> 0
			d = c; c = b; b = a; a = (t1 + t2) >>> 0
		}
		H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0
		H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0
		H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0
		H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0
	}
	const out = []
	for (const x of H) out.push((x >>> 24) & 0xff, (x >>> 16) & 0xff, (x >>> 8) & 0xff, x & 0xff)
	return out
}

/**
 * PKCE 的 code_challenge = BASE64URL(SHA256(verifier))
 * @param {string} verifier
 * @returns {string}
 */
export function pkceChallenge(verifier) {
	return base64Url(sha256Bytes(String(verifier || '')))
}

/**
 * 打开外部 URL
 *
 * 授权页必须由系统浏览器承载（RFC 8252）：内嵌 WebView 里用户看不到真实域名，
 * 容易上当。优先用 Android 原生 Intent，plus.runtime.openURL 在部分基座上
 * 对自定义 scheme 支持不稳定。
 *
 * @param {string} url
 */
export function openExternalUrl(url) {
	// #ifdef APP-PLUS
	const os = (plus.os && plus.os.name) || ''
	const attempts = []

	if (os === 'Android') {
		attempts.push(() => {
			const main = plus.android.runtimeMainActivity()
			const Intent = plus.android.importClass('android.content.Intent')
			const Uri = plus.android.importClass('android.net.Uri')
			const intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url))
			intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
			main.startActivity(intent)
		})
		attempts.push(() => plus.runtime.openURL(url, () => {}, () => {}))
		attempts.push(() => { if (typeof location !== 'undefined') location.href = url })
		attempts.push(() => { if (typeof window !== 'undefined') window.open(url, '_system') })
	} else {
		attempts.push(() => plus.runtime.openURL(url, () => {}, () => {}))
		attempts.push(() => { if (typeof location !== 'undefined') location.href = url })
	}

	let lastErr = null
	for (const fn of attempts) {
		try {
			fn()
			return
		} catch (e) {
			lastErr = e
		}
	}
	throw new Error('当前环境无法打开链接' + (lastErr ? '：' + lastErr.message : ''))
	// #endif

	// #ifndef APP-PLUS
	if (typeof window !== 'undefined') window.location.href = url
	// #endif
}

/**
 * 检测 RailLog 是否已安装
 *
 * 未安装时跳转会静默失败，用户会以为程序卡住了。
 * iOS 系统禁止查询其它应用，一律返回 false 以免误拦。
 *
 * @returns {Promise<boolean>}
 */
export function isRailLogInstalled() {
	// #ifdef APP-PLUS
	try {
		if (typeof plus === 'undefined') return Promise.resolve(false)
		if (plus.os && plus.os.name === 'iOS') return Promise.resolve(false)
		// 不传回调直接取同步返回值：传回调的写法在 Android 上可能永不触发（包可见性限制）
		const exist = plus.runtime.isApplicationExist({ pname: RAILLOG_PACKAGE })
		return Promise.resolve(!!exist)
	} catch (e) {
		return Promise.resolve(false)
	}
	// #endif
	// #ifndef APP-PLUS
	return Promise.resolve(false)
	// #endif
}

// ===== 授权流程 =====

/**
 * 构造 RailLog 授权地址
 * @param {{state:string, challenge:string}} p
 * @returns {string}
 */
export function buildAuthorizeUrl(p) {
	const o = p || {}
	const q = [
		'response_type=code',
		'client_id=' + encodeURIComponent(getClientId()),
		'redirect_uri=' + encodeURIComponent(getRedirectUri()),
		'scope=' + encodeURIComponent(OAUTH_SCOPE),
		'state=' + encodeURIComponent(o.state || ''),
		'code_challenge=' + encodeURIComponent(o.challenge || ''),
		'code_challenge_method=S256'
	]
	return RAILLOG_AUTHORIZE_URL + '?' + q.join('&')
}

/**
 * 测试 RailLog 能否直连（当前地区网络是否可达）
 *
 * 用一次 HEAD/GET 探测 api.raillog.top，2 秒内没有响应就认为不可达。
 * 探测失败不代表服务真的挂了 —— 也可能只是本机当前网络环境问题，
 * 所以失败后交给用户选「用代理」还是「取消」。
 *
 * @returns {Promise<boolean>}
 */
/**
 * 测试代理是否可用（经自有网关访问 RailLog）
 * @returns {Promise<boolean>}
 */
export function testProxyReachable() {
	return new Promise((resolve) => {
		let settled = false
		const done = (ok) => {
			if (settled) return
			settled = true
			resolve(ok)
		}
		setTimeout(() => done(false), 3000)
		try {
			uni.request({
				url: railLogProxyUrl('https://api.raillog.top/'),
				method: 'GET',
				timeout: 2500,
				success: (r) => done(r && r.statusCode >= 200 && r.statusCode < 500),
				fail: () => done(false)
			})
		} catch (e) {
			done(false)
		}
	})
}

export function testRailLogReachable() {
	return new Promise((resolve) => {
		let settled = false
		const done = (ok) => {
			if (settled) return
			settled = true
			resolve(ok)
		}
		// 兜底：2.5 秒没结果就判定不可达
		setTimeout(() => done(false), 2500)
		try {
			uni.request({
				url: 'https://api.raillog.top/',
				method: 'HEAD',
				timeout: 2000,
				success: () => done(true),
				fail: () => done(false)
			})
		} catch (e) {
			done(false)
		}
	})
}

/**
 * 发起授权：生成 PKCE 参数并把用户送到 RailLog 授权页
 *
 * @returns {Promise<{state:string, url:string}>}
 */
export async function startAuth(opts) {
	// RFC 7636：verifier 取 43–128 个 URL 安全字符
	const verifier = randomString(64)
	const state = randomString(32)
	const challenge = pkceChallenge(verifier)
	const pending = {
		state,
		verifier,
		clientId: getClientId(),
		redirectUri: getRedirectUri(),
		ts: Date.now()
	}
	try {
		uni.setStorageSync(PENDING_KEY, JSON.stringify(pending))
	} catch (e) {
		throw new Error('无法保存授权状态')
	}

	let url = buildAuthorizeUrl({ state, challenge })
	// 是否走代理由调用方决定（页面层先探测再弹窗确认）
	if (opts && opts.useProxy) url = railLogProxyUrl(url)

	try {
		openExternalUrl(url)
	} catch (e) {
		clearPending()
		throw new Error('无法打开授权页：' + (e && e.message ? e.message : e))
	}
	return { state, url }
}

/**
 * 取当前进行中的授权（超时则自动作废）
 * @returns {{state:string, verifier:string, ts:number}|null}
 */
export function getPending() {
	try {
		const raw = uni.getStorageSync(PENDING_KEY)
		if (!raw) return null
		const o = typeof raw === 'string' ? JSON.parse(raw) : raw
		if (!o || !o.state || !o.verifier) return null
		if (Date.now() - (o.ts || 0) > PENDING_TTL) {
			clearPending()
			return null
		}
		return o
	} catch (e) {
		return null
	}
}

/** 清除进行中的授权 */
export function clearPending() {
	try { uni.removeStorageSync(PENDING_KEY) } catch (e) {}
}

/**
 * 解析回调地址
 *
 * @param {string} url 如 railkale://oauth/callback?code=xxx&state=yyy
 * @returns {{code:string, state:string, error:string, errorDescription:string}|null}
 */
export function parseCallback(url) {
	const s = String(url || '')
	// H5 回调有两种形态：
	//   ① https://.../h5/oauth/callback?code=...   （RailLog 登记地址，由 nginx 302）
	//   ② https://.../h5/#/pages/oauth-callback/oauth-callback?code=... （hash 路由）
	// App 回调是 railkale://oauth/callback?code=...
	const isH5 = s.indexOf(REDIRECT_URI_H5) === 0 || s.indexOf('#/pages/oauth-callback/oauth-callback') >= 0
	if (!isH5 && s.indexOf(REDIRECT_URI_APP) !== 0) return null
	const q = {}
	const qi = s.indexOf('?')
	if (qi >= 0) {
		for (const pair of s.slice(qi + 1).split('&')) {
			if (!pair) continue
			const eq = pair.indexOf('=')
			const k = eq >= 0 ? pair.slice(0, eq) : pair
			const v = eq >= 0 ? pair.slice(eq + 1) : ''
			try {
				q[decodeURIComponent(k)] = decodeURIComponent(v)
			} catch (e) {
				q[k] = v
			}
		}
	}
	return {
		code: q.code || '',
		state: q.state || '',
		error: q.error || '',
		errorDescription: q.error_description || ''
	}
}

/**
 * 处理授权回调：校验 state → 用 code 换令牌 → 完成绑定
 *
 * code 换 token 在万花筒服务器完成（client_secret 不下发），
 * 客户端只递交 code 与 code_verifier。
 *
 * @param {string} url 回调地址
 * @returns {Promise<{ok:boolean, account?:object, msg?:string}>}
 */
export async function completeAuth(url) {
	console.log('[RailLog] completeAuth url:', url)
	const cb = parseCallback(url)
	if (!cb) {
		console.log('[RailLog] 回调地址不匹配:', url)
		return { ok: false, msg: '' }
	}
	console.log('[RailLog] 回调参数:', { code: cb.code ? cb.code.slice(0, 8) + '…' : '', state: cb.state, error: cb.error })
	if (cb.error) {
		clearPending()
		return { ok: false, msg: cb.errorDescription || cb.error }
	}
	const pending = getPending()
	if (!pending) {
		console.log('[RailLog] 无进行中的授权')
		return { ok: false, msg: '授权已过期，请重新发起' }
	}
	console.log('[RailLog] pending state:', pending.state)
	// state 必须完全一致，否则可能是 CSRF
	if (cb.state !== pending.state) {
		console.log('[RailLog] state 不匹配')
		clearPending()
		return { ok: false, msg: '授权校验失败，请重新发起' }
	}
	if (!cb.code) return { ok: false, msg: '未收到授权码' }

	let data = null
	try {
		data = await request('/oauth/token', {
			method: 'POST',
			data: {
				grant_type: 'authorization_code',
				code: cb.code,
				code_verifier: pending.verifier,
				redirect_uri: pending.redirectUri,
				client_id: pending.clientId
			}
		})
	} catch (e) {
		console.log('[RailLog] 换令牌失败:', e && e.message)
		return { ok: false, msg: (e && e.message) || '换取令牌失败' }
	}

	// 令牌响应只有 accessToken / refreshToken / expiresIn 等，不含用户身份。
	// 由万花筒服务端拿 accessToken 调 /api/oauth/userinfo 取 sub，
	// 这里只需解析服务端最终交给客户端的字段。
	console.log('[RailLog] 服务端返回:', JSON.stringify(data))
	const sub = data && data.sub
	if (!sub) return { ok: false, msg: '令牌未关联用户' }

	const user = {
		id: sub,
		displayName: data.name || '',
		avatarUrl: data.picture || '',
		email: data.email || ''
	}
	const account = saveBinding(user)
	clearPending()
	return { ok: true, account }
}

/**
 * 判断某个 URL 是否是 OAuth 回调
 * @param {string} url
 */
export function isOAuthCallback(url) {
	const u = String(url || '')
	return u.indexOf(REDIRECT_URI_APP) === 0
		|| u.indexOf(REDIRECT_URI_H5) === 0
		|| u.indexOf('#/pages/oauth-callback/oauth-callback') >= 0
}

/** 当前是否已绑定 RailLog */
export function hasBinding() {
	return !!loadBinding()
}

/**
 * 取消绑定
 *
 * 标准 OAuth 下还应该调 /oauth/revoke 撤销令牌，
 * 这里只清本地绑定；撤销由服务器在解绑接口里处理。
 */
export async function unlinkAccount() {
	// 带上当前绑定的 sub，服务端据此查出保存的 access_token 去 RailLog 撤销。
	// 撤销失败也照常清本地绑定：用户点了解绑就该解绑，不能被上游卡住。
	const b = loadBinding()
	const sub = (b && b.id) || ''
	try {
		await request('/oauth/unlink', { method: 'POST', data: { sub } })
	} catch (e) {}
	try {
		const { clearBinding } = await import('@/common/raillog.js')
		clearBinding()
	} catch (e) {}
}
