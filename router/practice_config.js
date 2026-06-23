module.exports = function (app, models, $, db, nm) {
    // 获取课程自主练习配置
    app.get('/api/course/:courseId/practice_config', async function (req, res) {
        try {
            const { courseId } = req.params;

            if (!courseId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少课程ID' });
            }

            // 查询该课程的所有配置（L1/L2/L3）
            const configs = await models.sp_course_self_practice_config.listSync({
                sp_course_id: courseId
            });

            if (!Array.isArray(configs)) {
                return res.status(500).json({ status: 'error', errorMsg: '查询配置失败' });
            }

            // 按level整理配置
            const configMap = {};
            configs.forEach(config => {
                configMap[`L${config.level}`] = {
                    level: config.level,
                    unlock_threshold: config.unlock_threshold !== undefined ? config.unlock_threshold : 80,
                    type_1_count: config.type_1_count !== undefined ? config.type_1_count : 10,
                    type_2_count: config.type_2_count !== undefined ? config.type_2_count : 10,
                    type_3_count: config.type_3_count !== undefined ? config.type_3_count : 2,
                    type_4_count: config.type_4_count !== undefined ? config.type_4_count : 1,
                    type_5_count: config.type_5_count !== undefined ? config.type_5_count : 1,
                    type_1_score: config.type_1_score !== undefined ? config.type_1_score : 2,
                    type_2_score: config.type_2_score !== undefined ? config.type_2_score : 3,
                    type_3_score: config.type_3_score !== undefined ? config.type_3_score : 3,
                    type_4_score: config.type_4_score !== undefined ? config.type_4_score : 5,
                    type_5_score: config.type_5_score !== undefined ? config.type_5_score : 10
                };
            });

            res.json({
                status: 'success',
                data: configMap
            });

        } catch (error) {
            console.error('获取课程自主练习配置失败:', error);
            res.status(500).json({ status: 'error', errorMsg: error.message });
        }
    });

    // 更新课程自主练习配置
    app.post('/api/course/:courseId/practice_config', async function (req, res) {
        try {
            const { courseId } = req.params;
            const { configs } = req.body; // configs 格式: { L1: {...}, L2: {...}, L3: {...} }

            if (!courseId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少课程ID' });
            }

            if (!configs || typeof configs !== 'object') {
                return res.status(400).json({ status: 'error', errorMsg: '配置数据格式错误' });
            }

            // 首先验证课程是否存在
            const course = await models.sp_course.findSync({ id: courseId });
            if (!course) {
                return res.status(404).json({ status: 'error', errorMsg: '课程不存在' });
            }

            const results = [];
            const levels = [1, 2, 3];

            for (const level of levels) {
                const levelKey = `L${level}`;
                const levelConfig = configs[levelKey];

                if (!levelConfig) {
                    return res.status(400).json({
                        status: 'error',
                        errorMsg: `缺少${levelKey}级别的配置`
                    });
                }

                // 验证配置数据
                const validation = validateConfigData(levelConfig, level);
                if (!validation.valid) {
                    return res.status(400).json({
                        status: 'error',
                        errorMsg: `${levelKey}级别配置错误: ${validation.message}`
                    });
                }

                // 检查是否已存在配置，存在则更新，不存在则插入
                const existingConfig = await models.sp_course_self_practice_config.findSync({
                    sp_course_id: courseId,
                    level: level
                });

                const configData = {
                    sp_course_id: courseId,
                    level: level,
                    unlock_threshold: levelConfig.unlock_threshold !== undefined ? levelConfig.unlock_threshold : getDefaultUnlockThreshold(level),
                    type_1_count: levelConfig.type_1_count !== undefined ? levelConfig.type_1_count : getDefaultQuestionCount(1, level),
                    type_2_count: levelConfig.type_2_count !== undefined ? levelConfig.type_2_count : getDefaultQuestionCount(2, level),
                    type_3_count: levelConfig.type_3_count !== undefined ? levelConfig.type_3_count : getDefaultQuestionCount(3, level),
                    type_4_count: levelConfig.type_4_count !== undefined ? levelConfig.type_4_count : getDefaultQuestionCount(4, level),
                    type_5_count: levelConfig.type_5_count !== undefined ? levelConfig.type_5_count : getDefaultQuestionCount(5, level),
                    type_1_score: levelConfig.type_1_score !== undefined ? levelConfig.type_1_score : 2,
                    type_2_score: levelConfig.type_2_score !== undefined ? levelConfig.type_2_score : 3,
                    type_3_score: levelConfig.type_3_score !== undefined ? levelConfig.type_3_score : 3,
                    type_4_score: levelConfig.type_4_score !== undefined ? levelConfig.type_4_score : 5,
                    type_5_score: levelConfig.type_5_score !== undefined ? levelConfig.type_5_score : 10
                };

                let result;
                if (existingConfig && !existingConfig.errorMsg && !existingConfig.nodata) {
                    // 更新现有配置，使用直接SQL确保所有字段都被正确保存
                    try {
                        const updateTime = Date.now();
                        const updateTimeString = new Date(updateTime).toLocaleString();

                        // 直接构建SQL字符串，避免参数化查询的问题
                        const updateSql = `UPDATE sp_course_self_practice_config SET
                            unlock_threshold = ${configData.unlock_threshold},
                            type_1_count = ${configData.type_1_count},
                            type_2_count = ${configData.type_2_count},
                            type_3_count = ${configData.type_3_count},
                            type_4_count = ${configData.type_4_count},
                            type_5_count = ${configData.type_5_count},
                            type_1_score = ${configData.type_1_score},
                            type_2_score = ${configData.type_2_score},
                            type_3_score = ${configData.type_3_score},
                            type_4_score = ${configData.type_4_score},
                            type_5_score = ${configData.type_5_score},
                            updateTime = ${updateTime},
                            updateTimeString = '${updateTimeString.replace(/'/g, "''")}'
                            WHERE sp_course_id = '${courseId}' AND level = ${level} AND state = 1`;

                        result = await db._evalSync(updateSql);
                        results.push({ level, action: 'update', success: true });
                    } catch (error) {
                        console.error(`更新L${level}配置失败:`, error);
                        results.push({ level, action: 'update', success: false });
                        return res.status(500).json({
                            status: 'error',
                            errorMsg: `保存${levelKey}配置失败: ${error.message}`
                        });
                    }
                } else {
                    // 插入新配置
                    result = await models.sp_course_self_practice_config.insertSync(configData);
                    results.push({ level, action: 'insert', success: !result.errorMsg });
                }

                if (result.errorMsg) {
                    console.error(`保存${levelKey}配置失败:`, result.errorMsg);
                    return res.status(500).json({
                        status: 'error',
                        errorMsg: `保存${levelKey}配置失败: ${result.errorMsg}`
                    });
                }
            }

            res.json({
                status: 'success',
                message: '配置保存成功',
                data: { results }
            });

        } catch (error) {
            console.error('更新课程自主练习配置失败:', error);
            res.status(500).json({ status: 'error', errorMsg: error.message });
        }
    });
};

// 验证配置数据
function validateConfigData(config, level) {
    // 验证解锁阈值（0-100之间）
    if (config.unlock_threshold !== undefined) {
        if (typeof config.unlock_threshold !== 'number' ||
            config.unlock_threshold < 0 || config.unlock_threshold > 100) {
            return { valid: false, message: '解锁阈值必须是0-100之间的数字' };
        }
    }

    // 验证题型数量（必须是非负整数）
    const questionTypes = [1, 2, 3, 4, 5];
    for (const type of questionTypes) {
        const countKey = `type_${type}_count`;
        const scoreKey = `type_${type}_score`;

        if (config[countKey] !== undefined) {
            if (typeof config[countKey] !== 'number' || config[countKey] < 0 ||
                !Number.isInteger(config[countKey])) {
                return { valid: false, message: `${countKey}必须是非负整数` };
            }
        }

        if (config[scoreKey] !== undefined) {
            if (typeof config[scoreKey] !== 'number' || config[scoreKey] <= 0) {
                return { valid: false, message: `${scoreKey}必须是正数` };
            }
        }
    }

    return { valid: true };
}

// 获取默认解锁阈值
function getDefaultUnlockThreshold(level) {
    const defaults = { 1: 80, 2: 85, 3: 90 };
    return defaults[level] || 80;
}

// 获取默认题型数量
function getDefaultQuestionCount(type, level) {
    // L1: 10,10,2,1,1
    // L2/L3: 稍微减少一些难度
    const defaults = {
        1: { 1: 10, 2: 10, 3: 2, 4: 1, 5: 1 },
        2: { 1: 8, 2: 8, 3: 2, 4: 1, 5: 1 },
        3: { 1: 6, 2: 6, 3: 1, 4: 1, 5: 1 }
    };
    return defaults[level]?.[type] || 1;
}
