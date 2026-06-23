/**
 * 统一任务管理器
 * 实现一个接口来执行复合数据统计任务
 */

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

module.exports = function (app, models, $, db, nm) {
    
    // 1. 引入各 router
    const unitRouter = require('./unitHierarchy.js');
    const courseProgressRouter = require('./courseProgress.js');
    const collegeStatsRouter = require('./collegeStats.js');
    const majorProgressRouter = require('./majorProgress.js');
    const weatherRouter = require('./weather.js');

    // 2. 初始化各个API模块
    const unitApi = unitRouter(app, models, $, db, nm);
    const courseProgressApi = courseProgressRouter(app, models, $, db, nm);
    const collegeStatsApi = collegeStatsRouter(app, models, $, db, nm);
    const majorProgressApi = majorProgressRouter(app, models, $, db, nm);
    const weatherApi = weatherRouter(app, models, $, db, nm);

    // 3. 主流程执行函数
    async function executeMainTask(schoolUnitId = 'cqcetSpark') {
        const taskId = snowflakeGenerator.nextId();
        const startTime = Date.now();
        
        try {
            console.log(`[任务 ${taskId}] 开始执行统一数据统计任务，学校ID: ${schoolUnitId}`);
            
            const results = {
                taskId: taskId,
                schoolUnitId: schoolUnitId,
                startTime: new Date(startTime).toISOString(),
                steps: {}
            };
            
            // 步骤1: 查询单位层级结构
            console.log(`[任务 ${taskId}] 步骤1: 查询单位层级结构`);
            try {
                const unitResult = await unitApi.queryUnitHierarchy(schoolUnitId);
                results.steps.unitHierarchy = {
                    success: unitResult.success || false,
                    data: unitResult.data || null,
                    message: unitResult.message || null,
                    timestamp: new Date().toISOString()
                };
                console.log(`[任务 ${taskId}] 步骤1完成: 层级结构查询${unitResult.success ? '成功' : '失败'}`);
            } catch (error) {
                console.error(`[任务 ${taskId}] 步骤1失败:`, error);
                results.steps.unitHierarchy = {
                    success: false,
                    error: error.message,
                    timestamp: new Date().toISOString()
                };
            }
            
            // 步骤2: 执行学院统计
            console.log(`[任务 ${taskId}] 步骤2: 执行学院统计`);
            try {
                if (collegeStatsApi.stats) {
                    const statsResult = await collegeStatsApi.stats(schoolUnitId);
                    results.steps.collegeStats = {
                        success: true,
                        data: statsResult,
                        timestamp: new Date().toISOString()
                    };
                    console.log(`[任务 ${taskId}] 步骤2完成: 学院统计执行成功`);
                } else {
                    results.steps.collegeStats = {
                        success: false,
                        message: 'collegeStatsApi.stats 方法不存在',
                        timestamp: new Date().toISOString()
                    };
                }
            } catch (error) {
                console.error(`[任务 ${taskId}] 步骤2失败:`, error);
                results.steps.collegeStats = {
                    success: false,
                    error: error.message,
                    timestamp: new Date().toISOString()
                };
            }
            
            // 步骤3: 执行专业排名
            console.log(`[任务 ${taskId}] 步骤3: 执行专业排名`);
            try {
                if (majorProgressApi.rankAll) {
                    const rankResult = await majorProgressApi.rankAll();
                    results.steps.majorProgress = {
                        success: true,
                        data: rankResult,
                        timestamp: new Date().toISOString()
                    };
                    console.log(`[任务 ${taskId}] 步骤3完成: 专业排名执行成功`);
                } else {
                    results.steps.majorProgress = {
                        success: false,
                        message: 'majorProgressApi.rankAll 方法不存在',
                        timestamp: new Date().toISOString()
                    };
                }
            } catch (error) {
                console.error(`[任务 ${taskId}] 步骤3失败:`, error);
                results.steps.majorProgress = {
                    success: false,
                    error: error.message,
                    timestamp: new Date().toISOString()
                };
            }
            
            // 步骤4: 更新天气数据
            console.log(`[任务 ${taskId}] 步骤4: 更新天气数据`);
            try {
                if (weatherApi.updateWeather) {
                    const weatherResult = await weatherApi.updateWeather(schoolUnitId);
                    results.steps.weather = {
                        success: true,
                        data: weatherResult,
                        timestamp: new Date().toISOString()
                    };
                    console.log(`[任务 ${taskId}] 步骤4完成: 天气数据更新成功`);
                } else {
                    results.steps.weather = {
                        success: false,
                        message: 'weatherApi.updateWeather 方法不存在',
                        timestamp: new Date().toISOString()
                    };
                }
            } catch (error) {
                console.error(`[任务 ${taskId}] 步骤4失败:`, error);
                results.steps.weather = {
                    success: false,
                    error: error.message,
                    timestamp: new Date().toISOString()
                };
            }

            // 汇总结果
            const endTime = Date.now();
            const allStepsSuccess = Object.values(results.steps).every(step => step.success);
            
            results.endTime = new Date(endTime).toISOString();
            results.duration = endTime - startTime;
            results.durationSeconds = Math.round(results.duration / 1000);
            results.overallSuccess = allStepsSuccess;
            results.summary = {
                totalSteps: Object.keys(results.steps).length,
                successfulSteps: Object.values(results.steps).filter(step => step.success).length,
                failedSteps: Object.values(results.steps).filter(step => !step.success).length
            };

            console.log(`[任务 ${taskId}] 任务完成: 总体${allStepsSuccess ? '成功' : '部分失败'}, 耗时: ${results.durationSeconds}秒`);
            
            return {
                success: allStepsSuccess,
                message: allStepsSuccess ? '统一数据统计任务执行成功' : '统一数据统计任务部分失败',
                data: results
            };
            
        } catch (error) {
            const endTime = Date.now();
            console.error(`[任务 ${taskId}] 任务执行失败:`, error);
            
            return {
                success: false,
                message: '统一数据统计任务执行失败',
                error: error.message,
                data: {
                    taskId: taskId,
                    schoolUnitId: schoolUnitId,
                    startTime: new Date(startTime).toISOString(),
                    endTime: new Date(endTime).toISOString(),
                    duration: endTime - startTime,
                    errorDetails: error.stack
                }
            };
        }
    }

    // 定义统一任务执行接口
    if (app && typeof app.get === 'function') {
        app.get("/v1/task/execute", async (req, res) => {
            try {
                console.log('收到统一任务执行请求，参数:', req.query);
                
                const { schoolUnitId } = req.query;
                const targetSchoolId = schoolUnitId || 'cqcetSpark'; // 默认值
                
                console.log(`开始执行统一数据统计任务，学校ID: ${targetSchoolId}`);
                
                const result = await executeMainTask(targetSchoolId);
                
                if (result.success) {
                    res.json(result);
                } else {
                    res.status(500).json(result);
                }
                
            } catch (error) {
                console.error("统一任务执行失败:", error);
                res.status(500).json({
                    success: false,
                    message: "服务器内部错误",
                    error: error.message
                });
            }
        });
    }

    // 导出主要方法
    return {
        executeMainTask,
        main: executeMainTask  // 提供别名，方便直接调用
    };
}; 