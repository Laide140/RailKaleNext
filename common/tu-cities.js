/**
 * 轨道交通城市列表
 *
 * 只收录地铁（metro）与城际铁路（intercity_rail）覆盖的城市 ——
 * 这是轨道交通产品，公交/BRT 数据不参与。
 * 目前 41 个城市；原数据里「太原」只有公交线路，已排除。
 *
 * 这里只内置城市名（几百字节），具体线路与站点按需下载：
 *   https://next.laide.net.cn/database/TrafArch_TU/{城市}.json
 * 42 个城市合计约 1.1MB，全打包不划算，用户通常只关心一两个城市。
 */

/** 支持的城市 */
export const TU_CITIES = [
	'上海',
	'东莞',
	'乌鲁木齐',
	'佛山',
	'兰州',
	'北京',
	'南京',
	'南昌',
	'南通',
	'厦门',
	'台州',
	'合肥',
	'哈尔滨',
	'嘉兴',
	'大连',
	'天津',
	'宁波',
	'常州',
	'广州',
	'徐州',
	'成都',
	'无锡',
	'昆明',
	'杭州',
	'武汉',
	'沈阳',
	'洛阳',
	'济南',
	'深圳',
	'温州',
	'滁州',
	'福州',
	'绍兴',
	'芜湖',
	'苏州',
	'西安',
	'贵阳',
	'重庆',
	'金华',
	'长沙',
	'青岛'
]

/**
 * 城市数据地址
 * @param {string} city 城市中文名
 */
export function tuCityUrl(city) {
	const c = encodeURIComponent(String(city || '').trim())
	return 'https://next.laide.net.cn/database/TrafArch_TU/' + c + '.json'
}
