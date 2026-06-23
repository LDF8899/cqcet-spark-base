const crypto = require('crypto');

/**
 * 生成题目指纹
 * @param {string} question - 题目内容
 * @param {number} type - 题目类型
 * @param {string} courseId - 课程ID
 * @returns {string} 指纹字符串 (格式: courseId:type:md5)
 */
function generateFingerprint(question, type, courseId = '') {
    // 标准化处理：去多余空格、统一换行符、忽略首尾空格
    const normalized = (question || '')
        .replace(/\r\n/g, '\n')  // 统一换行符
        .replace(/\s+/g, ' ')    // 合并连续空格
        .trim();                 // 去掉首尾空格

    // 计算 MD5
    const md5 = crypto.createHash('md5')
        .update(normalized)
        .digest('hex');

    // 加入课程ID作为指纹的一部分
    return `${courseId}:${type}:${md5}`;
}

// 标准化查询结果
function normalizeResult(result) {
    if (!result) return { rows: [] };
    if (Array.isArray(result)) return { rows: result };
    if (result.rows) return result;
    return { rows: [result] };
}

class SnowflakeIdGenerator {
    constructor(workerId, dataCenterId) {
        this.workerId = workerId || 1;
        this.dataCenterId = dataCenterId || 1;
        this.sequence = 0;
        this.twepoch = 1420041600000;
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
        if (idStr.length < 19) {
            return idStr.padStart(19, '0');
        }
        return idStr;
    }

    tilNextMillis(lastTimestamp) {
        let timestamp = Date.now();
        while (timestamp <= lastTimestamp) {
            timestamp = Date.now();
        }
        return timestamp;
    }
}

module.exports = function (app, models, $, db, nm) {
    const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);


    // 批量校验与新增题目（仅返回problem_id映射，不保存到数据库）
    app.post('/v1/topic/batchValidateAndAdd', async function (req, res) {
        let topics;
        try {
            topics = req.body;
            if (!Array.isArray(topics)) {
                if (topics && typeof topics === 'object') {
                    topics = [topics];
                } else {
                    return res.status(400).send({
                        success: false,
                        message: '请求体必须是JSON数组或对象',
                        receivedType: typeof topics
                    });
                }
            }
        } catch (err) {
            return res.status(400).send({
                success: false,
                message: '请求体格式错误',
                error: err.message
            });
        }

        if (!topics || topics.length === 0) {
            return res.send({ success: false, message: '题目数据不能为空' });
        }

        // 验证必需参数（保留problem_id校验，仅用于映射）
        for (const topic of topics) {
            if (!topic.question || !topic.type || !topic.sp_course_id || !topic.problem_id) {
                return res.send({
                    success: false,
                    message: '每道题目必须包含question、type、sp_course_id和problem_id字段'
                });
            }
        }

        const now = Date.now();
        const nowStr = new Date(now).toISOString().replace('T', ' ').slice(0, 19);

        // 1. 计算指纹（不包含problem_id）
        const fingerprints = topics.map(topic =>
            generateFingerprint(topic.question, topic.type, topic.sp_course_id)
        );

        console.log('计算得到的指纹:', fingerprints);

        // 检查现有题目
        const sqlCheck = `SELECT id, fingerprint FROM sp_topic WHERE fingerprint IN ('${fingerprints.join("','")}')`;
        const existingTopics = await db._evalSync(sqlCheck);
        console.log('数据库中已存在的题目:', existingTopics);

        // 建立映射表（不涉及problem_id）
        const fingerprintToIdMap = {};
        existingTopics.forEach(t => {
            fingerprintToIdMap[t.fingerprint] = t.id;
        });

        // 保存所有problem_id到sp_topic_id的映射
        const allProblemIdMappings = [];

        // 用于去重的指纹集合
        const processedFingerprints = new Set();

        // 记录每个指纹对应的sp_topic_id
        const fingerprintToTopicId = new Map();

        topics.forEach(topic => {
            const fp = generateFingerprint(topic.question, topic.type, topic.sp_course_id);
            let sp_topic_id = null;

            // 检查数据库中是否已存在
            if (fingerprintToIdMap[fp]) {
                sp_topic_id = fingerprintToIdMap[fp];
            }
            // 检查本次请求中是否已处理过
            else if (fingerprintToTopicId.has(fp)) {
                sp_topic_id = fingerprintToTopicId.get(fp);
            }
            // 否则这是一个全新的题目
            else {
                // 生成新的sp_topic_id
                sp_topic_id = snowflakeGenerator.nextId();
                // 记录这个指纹对应的sp_topic_id
                fingerprintToTopicId.set(fp, sp_topic_id);
            }

            // 保存这个problem_id到sp_topic_id的映射
            allProblemIdMappings.push({
                sp_topic_id,
                problem_id: topic.problem_id
            });

            // 如果这是一个新题目且还未处理过，添加到待插入列表
            if (!processedFingerprints.has(fp)) {
                processedFingerprints.add(fp);
            }
        });

        // 准备需要插入的新题目
        const newTopics = Array.from(fingerprintToTopicId.entries()).map(([fp, sp_topic_id]) => {
            // 找到该指纹对应的第一个题目作为插入数据
            const topic = topics.find(t => generateFingerprint(t.question, t.type, t.sp_course_id) === fp);
            return {
                id: sp_topic_id,
                fingerprint: fp,
                question: topic.question,
                type: topic.type,
                options_lev: topic.options_lev || '',
                answer: topic.answer || '',
                analysis: topic.analysis || '',
                lev: topic.lev || 1,
                unitId: topic.unitId || '',
                sp_course_id: topic.sp_course_id
            };
        });

        // 2. 批量插入新题目
        const values = newTopics.map(topic => [
            `'${topic.id}'`,
            `'${topic.fingerprint.replace(/'/g, "''")}'`,
            `'${topic.question.replace(/'/g, "''")}'`,
            topic.type,
            `'${topic.options_lev}'`,
            `'${topic.answer}'`,
            `'${topic.analysis}'`,
            topic.lev,
            1, // status
            now, // createTime
            `'${nowStr}'`,
            1, // state
            `'${topic.unitId}'`,
            `'${topic.sp_course_id}'`
        ]);

        console.log('准备插入的新题目数据:', values);

        try {
            let result = null;

            if (newTopics.length > 0) {
                const sql = `
                INSERT INTO sp_topic (
                    id, fingerprint, question, type,
                    options_lev, answer, analysis, lev,
                    status, createTime, createTimeString,
                    state, unitId, sp_course_id
                ) VALUES ${values.map(v => `(${v.join(',')})`).join(',')}
            `;
                result = await db._evalSync(sql);
                console.log('insert result:', result);
            }
            console.log('数据库操作结果:', result);

            // 3. 返回完整的problem_id映射
            const problemIdMapping = Object.fromEntries(
                allProblemIdMappings.map(item => [item.problem_id, item.sp_topic_id])
            );

            return res.send({
                success: true,
                message: `成功处理 ${topics.length} 道题目，生成 ${processedFingerprints.size} 个唯一题目`,
                data: {
                    topicItems: allProblemIdMappings,
                    problemIdMapping,
                    insertedCount: newTopics.length,
                    existingCount: existingTopics.length,
                    duplicateCount: topics.length - processedFingerprints.size
                }
            });
        } catch (err) {
            console.error('[✘] 批量添加题目失败:', err);
            return res.status(500).send({
                success: false,
                message: '数据库操作失败',
                error: err.message,
                failedProblemIds: newTopics.map(t => t.problem_id)
            });
        }
    });


    // 为原来没有 fingerprint 的题目添加上fingerprint
    app.post('/v1/topic/fixFingerprint', async function (req, res) {
        try {
            // 从请求中获取课程ID
            const { sp_course_id } = req.body;

            if (!sp_course_id) {
                return res.status(400).send({
                    success: false,
                    message: '必须提供sp_course_id参数'
                });
            }

            // 查询指定课程ID且没有fingerprint的题目
            const topics = await db._evalSync(`
                SELECT t.id, t.question, t.type, t.sp_course_id 
                FROM sp_topic t 
                WHERE (t.fingerprint IS NULL OR t.fingerprint = '') AND t.sp_course_id = '${sp_course_id}'
            `);

            if (!topics || topics.length === 0) {
                return res.send({
                    success: true,
                    message: `课程ID ${sp_course_id} 下的所有题目已存在fingerprint，无需更新`
                });
            }

            let successCount = 0;
            let skippedCount = 0;

            const duplicateDetails = [];
            for (const topic of topics) {
                // 使用指定的课程ID生成指纹
                const fp = generateFingerprint(topic.question, topic.type, sp_course_id);

                try {
                    await db._evalSync(`
                        UPDATE sp_topic 
                        SET fingerprint = '${fp}'
                        WHERE id = '${topic.id}'
                    `);
                    successCount++;
                } catch (err) {
                    if (err.message.includes('Duplicate entry')) {
                        const existingId = await db._evalSync(`
                            SELECT id FROM sp_topic 
                            WHERE fingerprint = '${fp}' LIMIT 1
                        `);
                        duplicateDetails.push({
                            currentId: topic.id,
                            existingId: existingId[0]?.id,
                            fingerprint: fp
                        });
                        skippedCount++;
                        continue;
                    } else {
                        throw err;
                    }
                }
            }


            const result = {
                success: true,
                message: `课程ID ${sp_course_id}: 成功更新 ${successCount} 道题目的fingerprint, 跳过 ${skippedCount} 道题目`,
                data: {
                    successCount,
                    skippedCount,
                    duplicateDetails: duplicateDetails.length > 0 ? duplicateDetails : undefined
                }
            };
            return res.send(result);
        } catch (err) {
            console.error('[✘] fingerprint 批量更新失败:', err);
            return res.status(500).send({
                success: false,
                message: '数据库操作失败',
                error: err.message
            });
        }
    });

    // 根据学校unitId更新所有课程下题目的fingerprint
    app.post('/v1/topic/fixFingerprintBySchool', async function (req, res) {
        try {
            const { schoolUnitId } = req.body;
            if (!schoolUnitId) {
                return res.status(400).send({
                    success: false,
                    message: '必须提供schoolUnitId参数'
                });
            }

            console.log('[开始] 查询学校:', schoolUnitId);
            let responseSent = false;

            // 1. 查询学校
            var schools = await models.unit.listSync(
                { unitId: schoolUnitId, level: 1, state: 1 },
                { projection: { id: 1, name: 1, unitId: 1 } }
            );
            console.log('[查询] 学校:', schools);

            schools = normalizeResult(schools);

            if (!schools.rows || schools.rows.length === 0) {
                if (!responseSent) {
                    responseSent = true;
                    return res.status(404).json({
                        success: false,
                        message: '未找到学校'
                    });
                }
                return;
            }

            const school = schools.rows[0];
            console.log('[处理] 学校:', school.name, 'unitId:', school.unitId);

            // 2. 查询学校下的学院
            var colleges = await models.unit.listSync(
                { parentUnitId: school.unitId, level: 2, state: 1 },
                { projection: { id: 1, name: 1, unitId: 1, parentUnitId: 1 } }
            );
            colleges = normalizeResult(colleges);

            if (!colleges.rows || colleges.rows.length === 0) {
                if (!responseSent) {
                    responseSent = true;
                    return res.send({
                        success: true,
                        message: `学校 ${school.name} 下没有学院`,
                        data: []
                    });
                }
                return;
            }

            console.log('[结果] 找到', colleges.rows.length, '个学院');

            const allResults = [];
            let totalSuccess = 0;
            let totalSkipped = 0;

            // 3. 处理每个学院下的专业和课程
            for (const college of colleges.rows) {
                console.log('[处理] 学院:', college.name, 'unitId:', college.unitId);

                // 查询学院下的专业
                var majors = await models.unit.listSync(
                    { parentUnitId: college.unitId, level: 3, state: 1 },
                    { projection: { id: 1, name: 1, unitId: 1, parentUnitId: 1 } }
                );
                majors = normalizeResult(majors);

                if (!majors.rows || majors.rows.length === 0) {
                    continue;
                }

                console.log('[结果] 找到', majors.rows.length, '个专业');

                // 4. 处理每个专业下的课程
                for (const major of majors.rows) {
                    console.log('[处理] 专业:', major.name, 'unitId:', major.unitId);

                    // 查询专业下的课程
                    var courses = await models.sp_course.listSync(
                        { unitId: major.unitId, state: 1 },
                        { projection: { id: 1, name: 1, major: 1, type: 1, status: 1, grade: 1 } }
                    );
                    courses = normalizeResult(courses);

                    if (!courses.rows || courses.rows.length === 0) {
                        continue;
                    }

                    console.log('[结果] 找到', courses.rows.length, '门课程');

                    // 5. 为每门课程更新fingerprint
                    for (const course of courses.rows) {
                        console.log('[处理] 课程:', course.name, 'ID:', course.id);
                        
                        try {
                            const result = await db._evalSync(`
                                SELECT COUNT(*) as count 
                                FROM sp_topic 
                                WHERE (fingerprint IS NULL OR fingerprint = '') 
                                AND sp_course_id = '${course.id}'
                            `);
                            
                            if (result[0].count === 0) {
                                console.log(`课程 ${course.name} 没有需要更新的题目`);
                                continue;
                            }

                            // 查询需要更新的题目
                            const topics = await db._evalSync(`
                                SELECT id, question, type, sp_course_id 
                                FROM sp_topic 
                                WHERE (fingerprint IS NULL OR fingerprint = '') 
                                AND sp_course_id = '${course.id}'
                            `);

                            let affectedRows = 0;
                            for (const topic of topics) {
                                const fp = generateFingerprint(topic.question, topic.type, topic.sp_course_id);
                                
                                try {
                                    const updateResult = await db._evalSync(`
                                        UPDATE sp_topic 
                                        SET fingerprint = '${fp}'
                                        WHERE id = '${topic.id}'
                                    `);
                                    if (updateResult.affectedRows > 0) {
                                        affectedRows++;
                                    }
                                } catch (err) {
                                    console.error(`更新题目 ${topic.id} 失败:`, err);
                                }
                            }

                            console.log(`课程 ${course.name} 更新了 ${affectedRows} 道题目`);

                            allResults.push({
                                courseId: course.id,
                                courseName: course.name,
                                successCount: affectedRows,
                                skippedCount: result[0].count - affectedRows
                            });

                            totalSuccess += affectedRows;
                            totalSkipped += (result[0].count - affectedRows);
                        } catch (err) {
                            console.error(`处理课程 ${course.name} 失败:`, err);
                            allResults.push({
                                courseId: course.id,
                                courseName: course.name,
                                error: err.message
                            });
                        }
                    }
                }
            }

            return res.send({
                success: true,
                message: `学校 ${school.name} 下所有课程题目指纹更新完成`,
                data: {
                    totalSuccess,
                    totalSkipped,
                    details: allResults
                }
            });
        } catch (err) {
            console.error('[✘] 按学校更新fingerprint失败:', err);
            return res.status(500).send({
                success: false,
                message: '服务器错误',
                error: err.message
            });
        }
    });
};
