const crypto = require('crypto');
class SnowflakeIdGenerator {
    constructor(workerId, dataCenterId) {
        this.workerId = workerId || 1;
        this.dataCenterId = dataCenterId || 1;
        this.sequence = 0;

        // 2015-01-01 作为基准时间 (与Java版本一致)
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

        // 使用BigInt确保大整数运算正确
        const id = (
            (BigInt(timestamp - this.twepoch) << BigInt(this.timestampLeftShift)) |
            (BigInt(this.dataCenterId) << BigInt(this.dataCenterIdShift)) |
            (BigInt(this.workerId) << BigInt(this.workerIdShift)) |
            BigInt(this.sequence)
        );

        // 确保返回19位正数ID
        const idStr = id.toString();
        if (idStr.length < 19) {
            // 如果不足19位，前面补0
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
    app.post('/v1/practice/matchHomework', async function (req, res) {
        try {
            const { homeworkList, sp_course_id } = req.body;
            console.log('homeworkList', homeworkList, sp_course_id);

            if (!Array.isArray(homeworkList) || !sp_course_id) {
                return res.status(400).send({
                    success: false,
                    message: '请求体必须包含 homeworkList 数组和 sp_course_id'
                });
            }

            // 查询 sp_practice 表
            const sql = `SELECT id, name FROM sp_practice WHERE sp_course_id = ${sp_course_id}`;
            console.log(sql);

            const practices = await db._evalSync(sql);

            if (!practices.length) {
                return res.status(404).send({
                    success: false,
                    message: `未找到课程 ${sp_course_id} 的练习记录`
                });
            }

            // 创建练习名 md5 => id 的映射表
            const nameToIdMap = {};
            practices.forEach(p => {
                const nameMd5 = crypto.createHash('md5')
                    .update(p.name || '')
                    .digest('hex');
                nameToIdMap[nameMd5] = p.id;
            });

            // 匹配 homeworkList
            const processedHomework = homeworkList.map(hw => {
                const practiceNameMd5 = crypto.createHash('md5')
                    .update(hw.practiceName || '')
                    .digest('hex');

                if (nameToIdMap[practiceNameMd5]) {
                    hw.spPracticeId = nameToIdMap[practiceNameMd5]; // 新增 spPracticeId 字段
                } else {
                    hw.spPracticeId = null; // 没匹配到也给 null，避免前端出错
                }
                return hw;
            });

            return res.send({
                success: true,
                data: processedHomework
            });

        } catch (err) {
            console.error('[✘] 匹配 homework 失败:', err);
            return res.status(500).send({
                success: false,
                message: '处理 homeworkList 失败',
                error: err.message
            });
        }
    });

    const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);

    app.post(['/iflysse/practice/grade/batch', '/iflysse/practice/grade/batchSave'], async function (req, res) {
        let grades;

        try {
            grades = req.body;
            if (!Array.isArray(grades)) {
                grades = [grades];
            }
        } catch (err) {
            console.error('解析请求体失败:', err);
            return res.status(400).send({
                success: false,
                message: '请求体格式不正确，必须是JSON数组',
                error: err.message
            });
        }

        // 过滤掉 grade（userAnswerScore）为空的记录（null/undefined/空字符串）
        const validGrades = grades.filter(item => {
            const score = item.userAnswerScore;
            return score !== null && score !== undefined && score !== ''; // 保留非空值
        });

        if (!validGrades.length) {
            return res.send({ success: false, message: '没有有效的成绩数据需要插入' });
        }

        // 验证必需参数（仅对有效数据验证）
        for (const item of validGrades) {
            if (!item.sp_practice_id || !item.sp_topic_id || !item.sp_students_id) {
                return res.send({
                    success: false,
                    message: '缺少必需参数: sp_practice_id, sp_topic_id 或 sp_students_id'
                });
            }
        }

        const now = Date.now();
        const nowStr = new Date(now).toISOString().replace('T', ' ').slice(0, 19);
        const create_by = '';

        const values = validGrades.map(item => {
            const id = snowflakeGenerator.nextId();
            let resValue = 0; // 默认错误

            let userAnswerOrder = item.userAnswerOrder || '';
            let rightOptionOrder = item.rightOptionOrder || '';

            // 统一格式化：rightOptionOrder 用 ; 分隔
            const formattedRight = rightOptionOrder.replace(/[\[\]\s"']/g, '').split(',').join(';'); // e.g. A;B;C
            const rightOptions = formattedRight.split(';').filter(opt => opt); // ["A", "B", "C"]

            // 解析 userAnswerOrder: 可能是字符串 "[A, B, C]"
            const formattedUser = userAnswerOrder.replace(/[\[\]\s"']/g, '').split(',').filter(opt => opt); // ["A", "B", "C"]

            // 判断逻辑（只有在得分非空非0时才判断）
            if (item.userAnswerScore !== null && item.userAnswerScore !== undefined && item.userAnswerScore !== 0) {
                if (rightOptions.length === 1) {
                    // 单选题
                    resValue = (formattedUser[0] === rightOptions[0]) ? 1 : 0;
                } else {
                    // 多选题
                    const userSet = new Set(formattedUser);
                    const rightSet = new Set(rightOptions);

                    const intersection = [...userSet].filter(x => rightSet.has(x));
                    if (intersection.length === rightSet.size && userSet.size === rightSet.size) {
                        resValue = 1; // 完全正确
                    } else if (intersection.length > 0) {
                        resValue = 2; // 部分正确
                    } else {
                        resValue = 0; // 全错
                    }
                }
            }

            return [
                id,
                item.sp_practice_id,
                item.sp_topic_id,
                item.sp_students_id,
                userAnswerOrder,
                formattedRight,
                resValue,
                item.userAnswerScore || 0,
                1,
                0,
                'iflysse',
                1,
                item.unitId,
                now,
                nowStr
            ];
        });


        const valueStrings = values.map(v =>
            `(${v.map(val => typeof val === 'string' ? `'${val.replace(/'/g, "''")}'` : val || 0).join(',')})`
        ).join(',');
        const sql = `
    INSERT INTO cqcetSpark.sp_practice_grade (
        id, sp_practice_id, sp_topic_id, sp_students_id,
        stu_answer, true_answer, res, grade,
        status, is_teacher, remark, state,
        unitId, createTime, createTimeString
    ) VALUES ${valueStrings}`;

        try {
            const result = await db._evalSync(sql);
            console.log('批量插入成绩结果:', result);

            if (result && result.affectedRows === validGrades.length) {
                return res.send({
                    success: true,
                    message: `成功插入 ${result.affectedRows} 条有效成绩记录`,
                    data: result
                });
            } else {
                return res.status(500).send({
                    success: false,
                    message: `数据库操作异常`,
                    error: result
                });
            }
        } catch (err) {
            console.error('批量插入成绩失败:', err);
            return res.status(500).send({
                success: false,
                message: '数据库操作失败',
                error: err.message,
                sql: sql
            });
        }
    });

    app.post(['/iflysse/practice/record/batch', '/iflysse/practice/record/batchSave'], async function (req, res) {
        let records;
        try {
            // 1. 解析请求体并确保是数组
            records = req.body;
            if (!Array.isArray(records)) {
                if (records && typeof records === 'object') {
                    records = [records];
                } else {
                    return res.status(400).send({
                        success: false,
                        message: '请求体必须是JSON数组或对象',
                        receivedType: typeof records
                    });
                }
            }

            // 2. 过滤掉score为0或null的记录
            const validRecords = records.filter(item => {
                return item.score !== 0 && item.score !== null;
            });

            // 3. 验证数据非空
            if (validRecords.length === 0) {
                return res.send({ success: false, message: '没有有效的数据需要插入' });
            }

            // 4. 验证必需字段
            for (const item of validRecords) {
                if (!item.sp_practice_id || item.score === undefined || !item.studentId) {
                    return res.send({
                        success: false,
                        message: '缺少必需参数: sp_practice_id, score 或 studentId'
                    });
                }
            }

            // 5. 生成插入数据
            const now = Date.now();
            const nowStr = new Date(now).toISOString().replace('T', ' ').slice(0, 19);
            const state = 1; // 默认状态

            // 6. 构建批量插入 SQL
            const values = validRecords.map(item => {
                const id = snowflakeGenerator.nextId(); // 生成唯一ID
                return [
                    id,
                    item.sp_practice_id, // sp_practice_id
                    item.score,     // grade (score)
                    '',                  // content (留空)
                    'iflysse',           // remark 
                    1,                   // status (默认1)
                    now,                 // createTime
                    null,                // create_by (留空)
                    nowStr,              // createTimeString
                    now,                 // updateTime
                    nowStr,              // updateTimeString
                    state,               // state
                    null,                // update_by (留空)
                    item.unitId,         // unitId
                    item.studentId       // sp_students_id
                ];
            });

            // 7. 生成 SQL 语句
            const valueStrings = values.map(v =>
                `(${v.map(val => typeof val === 'string' ? `'${val.replace(/'/g, "''")}'` : val || 'NULL').join(',')})`
            ).join(',');

            const sql = `
            INSERT INTO sp_practice_record (
                id, sp_practice_id, grade, content, remark,
                status, createTime, create_by, createTimeString,
                updateTime, updateTimeString, state, update_by,
                unitId, sp_students_id
            ) VALUES ${valueStrings}
        `;

            // 8. 执行 SQL
            const result = await db._evalSync(sql);
            console.log('批量插入记录结果:', result);

            // 9. 返回响应
            if (result && result.affectedRows === validRecords.length) {
                res.send({
                    success: true,
                    message: `成功插入 ${result.affectedRows} 条记录`,
                    data: result
                });
            } else {
                res.status(500).send({
                    success: false,
                    message: `数据库操作异常`,
                    error: result
                });
            }
        } catch (err) {
            console.error('批量插入记录失败:', err);
            res.status(500).send({
                success: false,
                message: '数据库操作失败',
                error: err.message,
                sql: sql // 仅在开发环境返回 SQL 用于调试
            });
        }
    });
};
