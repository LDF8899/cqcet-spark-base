// 任务调度器 - 统一调用各种任务的接口
// 雪花ID生成器
const SnowflakeIdGenerator = class {
    constructor(workerId, dataCenterId) {
        this.workerId = workerId || 1;
        this.dataCenterId = dataCenterId || 1;
        this.sequence = 0;
        this.twepoch = 1420041600000; // 2015-01-01作为基准时间
        this.workerIdBits = 5;
        this.dataCenterIdBits = 5;
        this.sequenceBits = 12;
        this.maxWorkerId = -1 ^ (-1 << this.workerIdBits);
        this.maxDataCenterId = -1 ^ (-1 << this.dataCenterIdBits);
        this.sequenceMask = -1 ^ (-1 << this.sequenceBits);
        this.workerIdShift = this.sequenceBits;
        this.dataCenterIdShift = this.sequenceBits + this.workerIdBits;
        this.timestampLeftShift = this.sequenceBits + this.workerIdBits + this.dataCenterIdBits;
        this.lastTimestamp = -1;
    }

    nextId() {
        let timestamp = Date.now();
        if (timestamp < this.lastTimestamp) {
            throw new Error(`时钟回拨，拒绝生成ID。${this.lastTimestamp - timestamp}ms`);
        }
        if (this.lastTimestamp === timestamp) {
            this.sequence = (this.sequence + 1) & this.sequenceMask;
            if (this.sequence === 0) {
                timestamp = this.tilNextMillis(this.lastTimestamp);
            }
        } else {
            this.sequence = 0;
        }
        this.lastTimestamp = timestamp;
        const id = (
            (BigInt(timestamp - this.twepoch) << BigInt(this.timestampLeftShift)) |
            (BigInt(this.dataCenterId) << BigInt(this.dataCenterIdShift)) |
            (BigInt(this.workerId) << BigInt(this.workerIdShift)) |
            BigInt(this.sequence)
        );
        const idStr = id.toString();
        return idStr.length < 19 ? idStr.padStart(19, '0') : idStr;
    }

    tilNextMillis(lastTimestamp) {
        let timestamp = Date.now();
        while (timestamp <= lastTimestamp) {
            timestamp = Date.now();
        }
        return timestamp;
    }
};

const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);

// 引入其他router模块
const unitHierarchyRouter = require('./unitHierarchy.js');
const collegeStatsRouter = require('./collegeStats.js');
const majorProgressRouter = require('./majorProgress.js');

module.exports = function (app, models, $, db, nm) {
    // console.log('[taskScheduler] 模块开始初始化...');

    // 初始化各个router模块
    let unitApi, collegeStatsApi, majorProgressApi;
    
    try {
        unitApi = unitHierarchyRouter(app, models, $, db, nm);
        collegeStatsApi = collegeStatsRouter(app, models, $, db, nm);
        majorProgressApi = majorProgressRouter(app, models, $, db, nm);
        // console.log('[taskScheduler] 所有子模块初始化完成');
    } catch (error) {
        console.error('[taskScheduler] 子模块初始化失败:', error);
    }

    // 1. 单位层级查询任务接口
    app.post("/v1/task/unit-hierarchy", async (req, res) => {
        try {
            console.log('[taskScheduler] 开始执行单位层级查询任务');
            const { schoolUnitId } = req.body;
            
            if (!schoolUnitId) {
                return res.status(400).json({
                    success: false,
                    message: "缺少schoolUnitId参数"
                });
            }

            if (!unitApi || !unitApi.queryUnitHierarchy) {
                return res.status(500).json({
                    success: false,
                    message: "单位层级查询服务不可用"
                });
            }

            const startTime = Date.now();
            const result = await unitApi.queryUnitHierarchy(schoolUnitId);
            const duration = Date.now() - startTime;

            console.log(`[taskScheduler] 单位层级查询任务完成，耗时: ${duration}ms`);
            
            return res.json({
                success: true,
                data: result,
                duration: duration,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('[taskScheduler] 单位层级查询任务失败:', error);
            return res.status(500).json({
                success: false,
                message: "单位层级查询任务执行失败",
                error: error.message
            });
        }
    });

    // 2. 学院统计任务接口
    app.post("/v1/task/college-stats", async (req, res) => {
        try {
            console.log('[taskScheduler] 开始执行学院统计任务');
            const { schoolUnitId } = req.body;
            
            if (!schoolUnitId) {
                return res.status(400).json({
                    success: false,
                    message: "缺少schoolUnitId参数"
                });
            }

            if (!collegeStatsApi || !collegeStatsApi.stats) {
                return res.status(500).json({
                    success: false,
                    message: "学院统计服务不可用"
                });
            }

            const startTime = Date.now();
            const result = await collegeStatsApi.stats(schoolUnitId);
            const duration = Date.now() - startTime;

            console.log(`[taskScheduler] 学院统计任务完成，耗时: ${duration}ms`);
            
            return res.json({
                success: true,
                data: result,
                duration: duration,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('[taskScheduler] 学院统计任务失败:', error);
            return res.status(500).json({
                success: false,
                message: "学院统计任务执行失败",
                error: error.message
            });
        }
    });

    // 3. 专业进度排名任务接口
    app.post("/v1/task/major-progress", async (req, res) => {
        try {
            console.log('[taskScheduler] 开始执行专业进度排名任务');

            if (!majorProgressApi || !majorProgressApi.rankAll) {
                return res.status(500).json({
                    success: false,
                    message: "专业进度排名服务不可用"
                });
            }

            const startTime = Date.now();
            const result = await majorProgressApi.rankAll();
            const duration = Date.now() - startTime;

            console.log(`[taskScheduler] 专业进度排名任务完成，耗时: ${duration}ms`);
            
            return res.json({
                success: true,
                data: result,
                duration: duration,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('[taskScheduler] 专业进度排名任务失败:', error);
            return res.status(500).json({
                success: false,
                message: "专业进度排名任务执行失败",
                error: error.message
            });
        }
    });

    // 4. 综合任务执行接口 - 一次性执行所有任务
    app.post("/v1/task/run-all", async (req, res) => {
        try {
            console.log('[taskScheduler] 开始执行综合任务');
            const { schoolUnitId } = req.body;
            
            if (!schoolUnitId) {
                return res.status(400).json({
                    success: false,
                    message: "缺少schoolUnitId参数"
                });
            }

            const startTime = Date.now();
            const results = {};

            // 1. 执行单位层级查询
            try {
                if (unitApi && unitApi.queryUnitHierarchy) {
                    console.log('[taskScheduler] 执行单位层级查询...');
                    results.unitHierarchy = await unitApi.queryUnitHierarchy(schoolUnitId);
                }
            } catch (error) {
                console.error('[taskScheduler] 单位层级查询失败:', error);
                results.unitHierarchy = { error: error.message };
            }

            // 2. 执行学院统计
            try {
                if (collegeStatsApi && collegeStatsApi.stats) {
                    console.log('[taskScheduler] 执行学院统计...');
                    results.collegeStats = await collegeStatsApi.stats(schoolUnitId);
                }
            } catch (error) {
                console.error('[taskScheduler] 学院统计失败:', error);
                results.collegeStats = { error: error.message };
            }

            // 3. 执行专业进度排名
            try {
                if (majorProgressApi && majorProgressApi.rankAll) {
                    console.log('[taskScheduler] 执行专业进度排名...');
                    results.majorProgress = await majorProgressApi.rankAll();
                }
            } catch (error) {
                console.error('[taskScheduler] 专业进度排名失败:', error);
                results.majorProgress = { error: error.message };
            }

            const duration = Date.now() - startTime;
            console.log(`[taskScheduler] 综合任务完成，总耗时: ${duration}ms`);
            
            return res.json({
                success: true,
                data: results,
                duration: duration,
                timestamp: new Date().toISOString()
            });

        } catch (error) {
            console.error('[taskScheduler] 综合任务执行失败:', error);
            return res.status(500).json({
                success: false,
                message: "综合任务执行失败",
                error: error.message
            });
        }
    });

    // console.log('[taskScheduler] 模块初始化完成');

    // 导出任务执行方法，供脚本调用
    return {
        // 执行单位层级查询任务
        async executeUnitHierarchy(schoolUnitId) {
            if (!unitApi || !unitApi.queryUnitHierarchy) {
                throw new Error('单位层级查询服务不可用');
            }
            return await unitApi.queryUnitHierarchy(schoolUnitId);
        },

        // 执行学院统计任务
        async executeCollegeStats(schoolUnitId) {
            if (!collegeStatsApi || !collegeStatsApi.stats) {
                throw new Error('学院统计服务不可用');
            }
            return await collegeStatsApi.stats(schoolUnitId);
        },

        // 执行专业进度排名任务
        async executeMajorProgress() {
            if (!majorProgressApi || !majorProgressApi.rankAll) {
                throw new Error('专业进度排名服务不可用');
            }
            return await majorProgressApi.rankAll();
        },

        // 执行所有任务
        async executeAll(schoolUnitId) {
            const results = {};
            
            try {
                results.unitHierarchy = await this.executeUnitHierarchy(schoolUnitId);
            } catch (error) {
                results.unitHierarchy = { error: error.message };
            }

            try {
                results.collegeStats = await this.executeCollegeStats(schoolUnitId);
            } catch (error) {
                results.collegeStats = { error: error.message };
            }

            try {
                results.majorProgress = await this.executeMajorProgress();
            } catch (error) {
                results.majorProgress = { error: error.message };
            }

            return results;
        }
    };
};
