const fs = require('fs')
process.env.NODE_ENV = process.argv[2] ? process.argv[2].replace('-', '') : 'development'
let configPath = `./config.${process.env.NODE_ENV}.js`;
let config = require(fs.existsSync(configPath) ? configPath : './config.js');
let nm = require('./source')
//实体
nm.$.merge(config, require('./entity'))
//初始化
nm.init(config)
let models = nm.models()
if (process.argv[3]) {
	let _models = {}, _args = process.argv[3].split(',')
	for (let i = 0; i < _args.length; i++) {
		if (models[_args[i]]) {
			_models[_args[i]] = models[_args[i]]
		}
	}
	models = _models
}
require('./source/init.js')(models, {
	id: process.argv[3] ? '' : config.unitId,
	java: {
		id: 'com.' + config.unitId,///应用ID
		datbase: config.sql.database///数据库名称
	},
	name: config.unitId,
	menus: [//初始化时超管后台菜单
		{ name: '首页', url: '/pages/index/index' },
		{
			name: '系统设置', children: [
				{ name: '权限管理', url: '/pages/group/list/list' },
				{ name: '菜单管理', url: '/pages/menu/list/list' },
				{ name: '用户管理', url: '/pages/user/list/list' },
				{ name: '单位管理', url: '/pages/unit/list/list' }
			]
		},
		{
			name: '数据可视化', children: [
				{ name: '表单设计', url: '/pages/model/design' },
				{ name: '数据源管理', url: '/pages/data/source' },
				{ name: '模块管理', url: '/pages/pject/pject' },
				{ name: '视图管理', url: '/pages/data/view' },
				{ name: '数据集管理', url: '/pages/data/set' },
				{ name: '任务管理', url: '/pages/job/job' },
				{ name: '任务日志', url: '/pages/logs/logs' }
			]
		}
	]
}, async models => {
	try {
		console.log('开始执行 init_sql_data.js 中的 main 方法...');

		const DB = require('./source/SQLHelper');
		const db = DB(); // 创建数据库连接实例
		const init_sql_data = require('./router/init_sql_data.js')(null, models, nm.$, db, nm);
		const result = await init_sql_data.main();
		console.log('init_sql_data处理结果', result);
		const sync_other_school = require('./router/sync_other_school.js')(null, models, nm.$, db, nm);
		const sync_other_schoolRes = await sync_other_school.main();
		console.log('sync_other_school处理结果', sync_other_schoolRes.length);
		console.log('执行完成，请按ctrl+c终止');
	} catch (error) {
		console.error('执行 init_sql_data.js 出错:', error);
		// 可以选择是否抛出错误，这里选择不抛出，避免初始化流程被中断
	}
})