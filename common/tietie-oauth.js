/**
 * 问铁铁账号 OAuth 2.0（Authorization Code + PKCE / OIDC）
 *
 * 授权服务器：https://next.laide.net.cn/tietie
 * 公开客户端：railkale_h5 / railkale_app
 *
 * App 回调：railkale://oauth/tietie-callback（App.vue 负责接管 scheme 唤起）
 * H5 回调：https://next.laide.net.cn/h5/oauth/tietie-callback
 *          （nginx 需要 302 到 H5 回调页，见 pages/tietie-oauth-callback）
 */
import { pkceChallenge, openExternalUrl } from '@/common/raillog-oauth.js'

export const TIETIE_BASE = 'https://next.laide.net.cn/tietie'
export const TIETIE_ACCOUNT_URL = TIETIE_BASE + '/'
export const TIETIE_AUTHORIZE_URL = TIETIE_BASE + '/oauth/authorize'
export const TIETIE_SCOPE = 'openid profile tietie.ai tietie.quota offline_access'

const CLIENT_H5 = 'railkale_h5'
const CLIENT_APP = 'railkale_app'
const REDIRECT_H5 = 'https://next.laide.net.cn/h5/oauth/tietie-callback'
const REDIRECT_APP = 'railkale://oauth/tietie-callback'

const AUTH_KEY = 'tietie_auth_v1'
const PENDING_KEY = 'tietie_oauth_pending'
const PENDING_TTL = 10 * 60 * 1000

export function getClientId() {
	// #ifdef APP-PLUS
	return CLIENT_APP
	// #endif
	// #ifndef APP-PLUS
	return CLIENT_H5
	// #endif
}

export function getRedirectUri() {
	// #ifdef APP-PLUS
	return REDIRECT_APP
	// #endif
	// #ifndef APP-PLUS
	return REDIRECT_H5
	// #endif
}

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

function qs(obj) {
	return Object.keys(obj || {})
		.filter(k => obj[k] !== undefined && obj[k] !== null)
		.map(k => encodeURIComponent(k) + '=' + encodeURIComponent(obj[k]))
		.join('&')
}

function requestJson(url, opt) {
	const o = opt || {}
	return new Promise((resolve) => {
		uni.request({
			url,
			method: o.method || 'GET',
			header: Object.assign({ Accept: 'application/json' }, o.header || {}),
			data: o.data,
			timeout: o.timeout || 30000,
			success: (r) => {
				let d = r.data
				if (typeof d === 'string') {
					try { d = JSON.parse(d) } catch (e) { d = null }
				}
				resolve({ statusCode: r.statusCode || 0, data: d })
			},
			fail: () => resolve({ statusCode: 0, data: null })
		})
	})
}

function tokenRequest(form) {
	return requestJson(TIETIE_BASE + '/oauth/token', {
		method: 'POST',
		header: { 'content-type': 'application/x-www-form-urlencoded' },
		data: qs(form),
		timeout: 30000
	})
}

export function loadAuth() {
	try {
		const a = uni.getStorageSync(AUTH_KEY)
		if (a && typeof a === 'object' && a.accessToken) return a
		if (typeof a === 'string' && a) return JSON.parse(a)
	} catch (e) {}
	return null
}

function saveAuth(a) {
	try { uni.setStorageSync(AUTH_KEY, a) } catch (e) {}
	return a
}

export function clearAuthLocal() {
	try { uni.removeStorageSync(AUTH_KEY) } catch (e) {}
}

/** 读取 id_token payload（仅用于本地展示 / 校对外观，不替代签名校验） */
function decodeJwtPayload(token) {
	try {
		const p = String(token || '').split('.')[1]
		if (!p) return null
		let b = p.replace(/-/g, '+').replace(/_/g, '/')
		while (b.length % 4) b += '='
		const bin = typeof atob === 'function' ? atob(b) : ''
		const bytes = new Uint8Array(bin.length)
		for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
		const json = typeof TextDecoder !== 'undefined' ? new TextDecoder().decode(bytes) : decodeURIComponent(escape(bin))
		return JSON.parse(json)
	} catch (e) { return null }
}

function buildAuthFromToken(t, prev) {
	const data = t || {}
	const idp = decodeJwtPayload(data.id_token) || {}
	const old = prev || {}
	return {
		accessToken: data.access_token || old.accessToken || '',
		refreshToken: data.refresh_token || old.refreshToken || '',
		idToken: data.id_token || old.idToken || '',
		tokenType: data.token_type || 'Bearer',
		scope: data.scope || old.scope || TIETIE_SCOPE,
		expiresAt: Date.now() + (Number(data.expires_in || 1800) * 1000),
		clientId: old.clientId || getClientId(),
		redirectUri: old.redirectUri || getRedirectUri(),
		user: {
			sub: idp.sub || (old.user && old.user.sub) || '',
			name: idp.name || (old.user && old.user.name) || '',
			username: idp.preferred_username || (old.user && old.user.username) || ''
		},
		quota: old.quota || null,
		updatedAt: Date.now()
	}
}

function parseQuery(url) {
	const s = String(url || '')
	const i = s.indexOf('?')
	if (i < 0) return {}
	const hash = s.indexOf('#', i)
	const q = s.slice(i + 1, hash >= 0 ? hash : s.length)
	const out = {}
	q.split('&').forEach((kv) => {
		if (!kv) return
		const p = kv.indexOf('=')
		const k = decodeURIComponent(p >= 0 ? kv.slice(0, p) : kv)
		const v = decodeURIComponent((p >= 0 ? kv.slice(p + 1) : '').replace(/\+/g, ' '))
		out[k] = v
	})
	return out
}

/** 解析回调 URL，供页面与 App.vue 判断 */
export function parseCallback(url) {
	const q = parseQuery(url)
	if (!q.code && !q.error) return null
	return {
		code: q.code || '',
		state: q.state || '',
		error: q.error || '',
		errorDescription: q.error_description || ''
	}
}

export function isTietieCallback(url) {
	return String(url || '').indexOf('railkale://oauth/tietie-callback') === 0
		|| String(url || '').indexOf('/oauth/tietie-callback') >= 0
}

/** 启动授权：用系统浏览器打开 tietie 授权页 */
export async function startAuth() {
	const verifier = randomString(64)
	const state = randomString(24)
	const nonce = randomString(24)
	const redirectUri = getRedirectUri()
	const clientId = getClientId()
	const pending = { verifier, state, nonce, redirectUri, clientId, createdAt: Date.now() }
	try { uni.setStorageSync(PENDING_KEY, pending) } catch (e) {}
	const url = TIETIE_AUTHORIZE_URL + '?' + qs({
		response_type: 'code',
		client_id: clientId,
		redirect_uri: redirectUri,
		scope: TIETIE_SCOPE,
		state,
		nonce,
		code_challenge: pkceChallenge(verifier),
		code_challenge_method: 'S256'
	})
	try {
		openExternalUrl(url)
		return { ok: true }
	} catch (e) {
		return { ok: false, msg: (e && e.message) || '无法打开授权页' }
	}
}

/** 用用户资料 / verify 更新本地账号与额度 */
export async function refreshProfileAndQuota() {
	let auth = loadAuth()
	if (!auth || !auth.accessToken) return null

	const fetchProfile = async (a) => {
		const u = await requestJson(TIETIE_BASE + '/oauth/userinfo', {
			header: { Authorization: 'Bearer ' + a.accessToken }
		})
		if (u.data && u.data.sub) {
			a.user = {
				sub: u.data.sub,
				name: u.data.name || a.user.name || '',
				username: u.data.preferred_username || a.user.username || ''
			}
		}
		return u.statusCode || 0
	}
	const fetchVerify = async (a) => {
		return requestJson(TIETIE_BASE + '/api/v3/tietie/verify', {
			method: 'POST',
			header: { Authorization: 'Bearer ' + a.accessToken }
		})
	}

	let sc = await fetchProfile(auth)
	if (sc === 401) {
		// access_token 可能过期：先尝试用 refresh_token 换新，再重试，不直接踢登录
		const next = await refreshAccessToken()
		if (!next) return loadAuth()   // 瞬时网络失败：保留本地登录态
		auth = next
		sc = await fetchProfile(auth)
		if (sc === 401) { clearAuthLocal(); return null }
	}

	let v = await fetchVerify(auth)
	if (v && v.statusCode === 401) {
		const next = await refreshAccessToken()
		if (!next) return loadAuth()
		auth = next
		v = await fetchVerify(auth)
	}
	if (!v || v.statusCode === 401) { clearAuthLocal(); return null }
	if (v.data && v.data.ok) {
		auth.quota = {
			balanceMicro: v.data.balanceMicro,
			balanceYuan: v.data.balanceYuan,
			todaySpentMicro: v.data.todaySpentMicro,
			dailyLimitMicro: v.data.dailyLimitMicro,
			balanceOk: !!v.data.balanceOk,
			quotaOk: !!v.data.quotaOk,
			status: v.data.status || 'active'
		}
	}
	saveAuth(auth)
	return auth
}

/** 处理 OAuth 回调：校验 state → code 换 token → userinfo → verify */
export async function completeAuth(url) {
	const cb = parseCallback(url)
	if (!cb) return { ok: false, msg: '授权回调无效' }
	if (cb.error) return { ok: false, msg: cb.errorDescription || cb.error }
	const pending = (() => { try { return uni.getStorageSync(PENDING_KEY) || null } catch (e) { return null } })()
	if (!pending || !pending.state || pending.state !== cb.state) {
		return { ok: false, msg: '授权状态已失效，请重新登录' }
	}
	if (!pending.verifier || Date.now() - (pending.createdAt || 0) > PENDING_TTL) {
		try { uni.removeStorageSync(PENDING_KEY) } catch (e) {}
		return { ok: false, msg: '授权已过期，请重新登录' }
	}
	const r = await tokenRequest({
		grant_type: 'authorization_code',
		code: cb.code,
		redirect_uri: pending.redirectUri,
		client_id: pending.clientId,
		code_verifier: pending.verifier
	})
	if (r.statusCode !== 200 || !r.data || !r.data.access_token) {
		return { ok: false, msg: (r.data && (r.data.error_description || r.data.error)) || '登录失败，请重试' }
	}
	const auth = buildAuthFromToken(r.data)
	auth.user.sub = auth.user.sub || (decodeJwtPayload(auth.idToken) || {}).sub || ''
	saveAuth(auth)
	try { uni.removeStorageSync(PENDING_KEY) } catch (e) {}
	await refreshProfileAndQuota()
	return { ok: true, user: auth.user }
}

/** 用 refresh_token 换新 token（轮换）；同一时刻只允许一个刷新请求 */
let _refreshPromise = null
export function refreshAccessToken() {
	if (_refreshPromise) return _refreshPromise
	_refreshPromise = (async () => {
		const auth = loadAuth()
		if (!auth) return null
		if (!auth.refreshToken) { clearAuthLocal(); return null }
		const r = await tokenRequest({
			grant_type: 'refresh_token',
			refresh_token: auth.refreshToken,
			client_id: auth.clientId || getClientId()
		})
		if (r && r.statusCode === 200 && r.data && r.data.access_token) {
			const next = buildAuthFromToken(r.data, auth)
			saveAuth(next)
			return next
		}
		// 只有服务端明确拒绝时才清登录态；断网、超时、5xx、限流等瞬时错误
		// 一律保留本地 auth（否则 App 切屏/恢复网络抖动会把用户踢下线）。
		const sc = Number((r && r.statusCode) || 0)
		if (sc === 400 || sc === 401) clearAuthLocal()
		return null
	})().finally(() => { _refreshPromise = null })
	return _refreshPromise
}

/** 返回可用的 access_token；过期前自动刷新 */
export async function getAccessToken() {
	let auth = loadAuth()
	if (!auth) return ''
	if (!auth.accessToken) return ''
	if (auth.expiresAt && auth.expiresAt - Date.now() > 30000) return auth.accessToken
	const next = await refreshAccessToken()
	if (next) return next.accessToken
	// 瞬时刷新失败时不清登录态：沿用现有 token 让请求去试，失败再按 401 处理
	const cur = loadAuth()
	return cur && cur.accessToken ? cur.accessToken : ''
}

export async function logoutAuth() {
	const auth = loadAuth()
	if (auth && auth.accessToken) {
		try {
			await requestJson(TIETIE_BASE + '/oauth/revoke', {
				method: 'POST',
				header: { 'content-type': 'application/x-www-form-urlencoded' },
				data: qs({ token: auth.accessToken, token_type_hint: 'access_token' })
			})
			if (auth.refreshToken) {
				await requestJson(TIETIE_BASE + '/oauth/revoke', {
					method: 'POST',
					header: { 'content-type': 'application/x-www-form-urlencoded' },
					data: qs({ token: auth.refreshToken, token_type_hint: 'refresh_token' })
				})
			}
		} catch (e) {}
	}
	clearAuthLocal()
}
