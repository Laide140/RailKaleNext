/**
 * 功能数据集中定义
 * 首页宫格 / 自定义卡片托盘 / 分区详情页 统一从这里取数据
 */

export const FEATURES = [
	{ id: 'train-query', labelKey: 'feature.trainQuery', icon: 'fa-train', label: '车次查询', path: 'train-query', group: 'travel' },
	{ id: 'timetable', labelKey: 'feature.timetable', icon: 'fa-calendar-alt', label: '时刻表', path: 'timetable', group: 'travel' },
	{ id: 'train-locate', labelKey: 'feature.trainLocate', icon: 'fa-map-marker-alt', label: '实时位置', path: 'train-locate', group: 'travel' },
	{ id: 'train-radar', labelKey: 'feature.trainRadar', icon: 'fa-satellite-dish', label: '列车雷达', path: 'train-radar', group: 'travel' },
	{ id: 'train-status', labelKey: 'feature.trainStatus', icon: 'fa-clock-rotate-left', label: '正晚点查询', path: 'train-status', group: 'travel' },
	{ id: 'speed-test', labelKey: 'feature.speedTest', icon: 'fa-gauge-high', label: '定位测速', path: 'speed-test', group: 'tools' },

	{ id: 'station-screen', labelKey: 'feature.stationScreen', icon: 'fa-desktop', label: '车站大屏', path: 'station-screen', group: 'station' },
	{ id: 'ticket-gate', labelKey: 'feature.ticketGate', icon: 'fa-ticket-alt', label: '检票口', path: 'ticket-gate', group: 'station' },
	{ id: 'traffic-query', labelKey: 'feature.trafficQuery', icon: 'fa-bus', label: '交通查询', path: 'traffic-query', group: 'station' },
	{ id: 'station-code', labelKey: 'feature.stationCode', icon: 'fa-building', label: '车站代码', path: 'station-code', group: 'station' },
	{ id: 'station-area', labelKey: 'feature.stationArea', icon: 'fa-stairs', label: '站台规模', path: 'station-area', group: 'station' },
	{ id: 'sale-time', labelKey: 'feature.saleTime', icon: 'fa-clock', label: '开售时间', path: 'sale-time', group: 'station' },

	{ id: 'emu-query', labelKey: 'feature.emuQuery', icon: 'fa-subway', label: '运用担当', path: 'emu-query', group: 'travel' },
	{ id: 'route-planner', labelKey: 'feature.routePlanner', icon: 'fa-route', label: '算路器', path: 'route-planner', group: 'tools' },
	{ id: 'rail-network-map', labelKey: 'feature.railNetworkMap', icon: 'fa-map', label: '路网地图', path: 'rail-network-map', group: 'tools' },
	{ id: 'souvenir-ticket', labelKey: 'feature.souvenirTicket', icon: 'fa-print', label: '纪念车票', path: 'souvenir-ticket', group: 'tools' },
	{ id: 'train-broadcast', labelKey: 'feature.trainBroadcast', icon: 'fa-bullhorn', label: '列车广播', path: 'train-broadcast', group: 'tools' },
	{ id: 'big-data', labelKey: 'feature.bigData', icon: 'fa-chart-simple', label: '铁路大数据', path: 'big-data', group: 'tools' },
	{ id: 'operation-share', labelKey: 'feature.operationShare', icon: 'fa-camera-retro', label: '运转分享', path: 'operation-share', group: 'tools' },
	{ id: 'ask-tietie', labelKey: 'feature.askTietie', icon: 'fa-wand-magic-sparkles', label: '问铁铁', path: 'ask-tietie', group: 'tools' },
]

export const SECTIONS = [
	{
		id: 'travel',
		title: '列车',
		titleKey: 'section.travel',
		subtitle: '查询列车车次、时刻表、实时位置、列车雷达与正晚点，以及车组担当',
		subtitleKey: 'section.travelDesc',
		icon: 'fa-train',
		features: ['train-query', 'timetable', 'train-locate', 'train-radar', 'train-status', 'emu-query'],
	},
	{
		id: 'station',
		title: '车站',
		titleKey: 'section.station',
		subtitle: '车站信息、大屏、检票口、交通接驳、车站代码与开售时间',
		subtitleKey: 'section.stationDesc',
		icon: 'fa-building',
		features: ['station-screen', 'ticket-gate', 'traffic-query', 'station-code', 'station-area', 'sale-time'],
	},
	{
		id: 'map',
		title: '地图',
		titleKey: 'section.map',
		subtitle: '全国路网可视化，查看线路走向与车次轨迹',
		subtitleKey: 'section.mapDesc',
		icon: 'fa-map',
		// 直接跳路网地图，不再走二级页面
		directPath: 'rail-network-map',
		features: ['rail-network-map'],
	},
	{
		id: 'tools',
		title: '工具',
		titleKey: 'section.tools',
		subtitle: '定位测速、算路器、纪念车票与趣味辅助工具',
		subtitleKey: 'section.toolsDesc',
		icon: 'fa-comment-dots',
		features: ['ask-tietie', 'speed-test', 'route-planner', 'souvenir-ticket', 'train-broadcast', 'big-data', 'operation-share'],
	},
]

/**
 * 按 id 取功能
 */
export function getFeature(id) {
	return FEATURES.find(f => f.id === id)
}

/**
 * 由功能 id 列表解析出完整功能对象
 */
export function getFeaturesByIds(ids) {
	return (ids || [])
		.map(id => getFeature(id))
		.filter(Boolean)
}
