/**
 * 海报 / 图片保存（参考纪念车票的可用链路）
 *
 * - H5：用已生成好的 dataURL，同步触发 a[download]；文件名只用 ASCII，避免部分浏览器忽略下载。
 * - App：canvasToTempFilePath 直接给出本地路径；若拿到的是 dataURL，先落 _doc 再存相册。
 * - 相册权限被拒时：弹自绘对话框，引导去系统设置。
 */

export function downloadDataUrlH5(src, filename) {
	if (!src) return false
	try {
		const a = document.createElement('a')
		a.href = src
		a.download = filename || 'railkale-poster.jpg'
		a.style.display = 'none'
		document.body.appendChild(a)
		a.click()
		document.body.removeChild(a)
		return true
	} catch (e) {
		return false
	}
}

/** data:image/... → _doc/RailKale/xxx.jpg 的本地路径（App 用） */
export function writeDataUrlTempFile(src, prefix) {
	return new Promise((resolve, reject) => {
		const base64 = String(src || '').split(',')[1] || ''
		if (!base64) return reject(new Error('图片数据为空'))
		// #ifdef APP-PLUS
		try {
			plus.io.resolveLocalFileSystemURL('_doc/', (root) => {
				root.getDirectory('RailKale', { create: true }, (dir) => {
					const fname = (prefix || 'poster') + '_' + Date.now() + '.jpg'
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
		} catch (e) { reject(e) }
		// #endif

		// #ifdef MP
		try {
			const p = `${uni.env.USER_DATA_PATH}/${(prefix || 'poster')}_${Date.now()}.jpg`
			uni.getFileSystemManager().writeFile({
				filePath: p, data: base64, encoding: 'base64',
				success: () => resolve(p), fail: reject
			})
		} catch (e) { reject(e) }
		// #endif
	})
}

export function saveImageToAlbum(filePath) {
	return new Promise((resolve, reject) => {
		uni.saveImageToPhotosAlbum({ filePath, success: resolve, fail: reject })
	})
}

/** 相册权限弹窗 → 跳系统设置 */
export async function promptAlbumAuth(vm) {
	const dialog = vm && (vm.dialog || (o => {
		if (vm.$refs && vm.$refs.modal) return vm.$refs.modal.open(o)
		return Promise.resolve({ confirm: false })
	}))
	const res = await dialog({
		title: '需要相册权限',
		content: '保存图片需要访问相册。请在系统设置中允许 RailKale 使用相册。',
		confirmText: '去设置',
		cancelText: '取消'
	})
	if (res && res.confirm) {
		try { uni.openSetting({}) } catch (e) {}
	}
}

/**
 * 保存图片统一入口。
 * 调用前应尽量已生成好 src（H5 下确保下载由用户点击同步触发）。
 *
 * @param {object} opt { vm, src, filename, toast }
 * @returns {Promise<'h5'|'album'>}
 */
export async function saveImageUniversal(opt) {
	const vm = opt.vm
	const src = opt.src
	const filename = opt.filename || 'railkale-poster.jpg'
	const toast = opt.toast || ((text, icon) => { if (vm && vm.toast) vm.toast(text, icon); else uni.showToast({ title: text, icon: icon || 'none' }) })
	if (!src) throw new Error('图片尚未生成')

	// #ifdef H5
	const ok = downloadDataUrlH5(src, filename)
	if (!ok) throw new Error('下载失败')
	toast('海报已生成，开始下载')
	return 'h5'
	// #endif

	// #ifndef H5
	let filePath = src
	if (String(src).indexOf('data:') === 0) {
		filePath = await writeDataUrlTempFile(src, filename.replace(/\.[^.]+$/, ''))
	}
	try {
		await saveImageToAlbum(filePath)
		toast('已保存到相册', 'success')
		return 'album'
	} catch (err) {
		const msg = String((err && (err.errMsg || err.message)) || '')
		if (msg.indexOf('auth deny') >= 0 || msg.indexOf('authorize') >= 0 || msg.indexOf('permission') >= 0) {
			await promptAlbumAuth(vm)
		} else if (msg.indexOf('cancel') < 0) {
			toast('保存失败，请重试')
		}
		throw err
	}
	// #endif
}
