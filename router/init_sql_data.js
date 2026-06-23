module.exports = function (app, models, $, db, nm) {

    async function main() {
        const jsCode = `// 1. 引入各 router
const unitRouter = require('./unitHierarchy.js');
const courseProgressRouter = require('./courseProgress.js');
const collegeStatsRouter = require('./collegeStats.js');
const majorProgressRouter = require('./majorProgress.js');
const weatherRouter = require('./weather.js');
const sync_other_schoolRouter = require('./sync_other_school.js');

// 2. 初始化
const unitApi = unitRouter(app, models, $, db, nm);
const courseProgressApi = courseProgressRouter(app, models, $, db, nm);
const collegeStatsApi = collegeStatsRouter(app, models, $, db, nm);
const majorProgressApi = majorProgressRouter(app, models, $, db, nm);
const weatherApi = weatherRouter(app, models, $, db, nm);
const sync_other_school = sync_other_schoolRouter(app, models, $, db, nm);

// 3. 主流程
async function main() {
    try {
        const result = await unitApi.queryUnitHierarchy('cqcetSpark');
        
        if (collegeStatsApi.stats) {
            await collegeStatsApi.stats('cqcetSpark');
        }
        
        if (majorProgressApi.rankAll) {
            await majorProgressApi.rankAll();
        }
        
        if (weatherApi.updateWeather) {
            await weatherApi.updateWeather('cqcetSpark');
        }
        if (sync_other_school.main) {
            await sync_other_school.main();
        }

        
        return 'OK';
    } catch (e) {
        return 'ERROR';
    }
}

// 4. 自动执行
await main();`
        const escapedJsCode = jsCode.replace(/'/g, "''");
        let res = await db._evalSync(`
                UPDATE job 
                SET file = '${escapedJsCode}',
                    cron = '10 4 * * *',
                    status = 1
                where id = '1944959657940488192'
            `);
        return res;
    }
    return {
        main
    };
};