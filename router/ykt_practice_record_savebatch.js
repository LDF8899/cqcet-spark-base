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
    const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);

    // 处理批量保存请求
    app.post(['/v1/practice/grade/batch', '/v1/practice/grade/batchSave'], async function (req, res) {
        let grades;
        // console.log('请求体:', req.body);

        try {
            // 处理不同格式的请求体
            grades = req.body;


            // 确保grades是数组
            if (!Array.isArray(grades)) {
                // 如果是对象，转换为数组
                if (grades && typeof grades === 'object' && !Array.isArray(grades)) {
                    grades = [grades];
                } else {
                    return res.status(400).send({
                        success: false,
                        message: '请求体必须是JSON数组或对象',
                        receivedType: typeof grades
                    });
                }
            }
        } catch (err) {
            console.error('解析请求体失败:', err);
            return res.status(400).send({
                success: false,
                message: '请求体格式不正确，必须是JSON数组',
                error: err.message
            });
        }

        if (!Array.isArray(grades) || grades.length === 0) {
            return res.send({ success: false, message: '成绩数据不能为空' });
        }

        // 验证必需参数
        for (const item of grades) {
            if (!item.sp_practice_id || !item.sp_topic_id || !item.sp_students_id) {
                return res.send({
                    success: false,
                    message: '缺少必需参数: sp_practice_id, sp_topic_id 或 sp_students_id'
                });
            }
        }

        const now = Date.now();
        const nowStr = new Date(now).toISOString().replace('T', ' ').slice(0, 19);
        const create_by = ''; // 设置为空字符串

        // 构建批量插入的 SQL
        const values = grades.map(item => {
            const id = snowflakeGenerator.nextId();
            return [
                id,
                item.sp_practice_id,
                item.sp_topic_id,
                item.sp_students_id,
                item.stu_answer || '',
                item.true_answer || '',
                item.res || 0,
                item.grade || 0,
                1, // status
                0, // is_teacher
                'ykt', // remark
                1, // state
                item.unitId || '', // unitId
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
            // console.log('执行SQL:', sql);
            const result = await db._evalSync(sql);
            console.log('批量插入成绩结果:', result);

            if (result && result.affectedRows === grades.length) {
                return res.send({
                    success: true,
                    message: `成功插入 ${result.affectedRows} 条成绩记录`,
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

    // 批量插入 sp_practice_record 成绩记录
    app.post('/v1/practice/record/batchSave', async function (req, res) {
        let records = req.body;

        try {
            if (!Array.isArray(records)) {
                if (records && typeof records === 'object') {
                    records = [records];
                } else {
                    return res.status(400).send({
                        success: false,
                        message: '请求体必须是 JSON 数组或对象',
                        receivedType: typeof records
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

        if (!records || records.length === 0) {
            return res.send({ success: false, message: '提交记录不能为空' });
        }

        // 检查必填字段
        for (const item of records) {
            if (!item.sp_practice_id || !item.sp_students_id || typeof item.grade !== 'number') {
                return res.send({
                    success: false,
                    message: '每项记录必须包含 sp_practice_id、sp_students_id 和 grade（number 类型）'
                });
            }
        }

        const now = Date.now();
        const nowStr = new Date(now).toISOString().replace('T', ' ').slice(0, 19);

        const values = records.map(item => {
            const id = snowflakeGenerator.nextId();
            return [
                `'${id}'`,
                `'${item.sp_practice_id}'`,
                item.grade,
                `'ykt'`,
                1, // status
                now, // createTime
                `'${nowStr}'`,
                1, // state
                `'${item.unitId}'`, // unitId
                `'${item.sp_students_id}'`
            ];
        });

        const sql = `
        INSERT INTO cqcetSpark.sp_practice_record (
            id, sp_practice_id, grade, remark,
            status, createTime, createTimeString,
            state, unitId, sp_students_id
        ) VALUES ${values.map(v => `(${v.join(',')})`).join(',')}
    `;

        try {
            const result = await db._evalSync(sql);
            console.log('[✔] 成绩记录批量插入成功:', result);

            return res.send({
                success: true,
                message: `成功插入 ${result.affectedRows} 条记录`,
                data: result
            });
        } catch (err) {
            console.error('[✘] 插入失败:', err);
            return res.status(500).send({
                success: false,
                message: '数据库执行失败',
                error: err.message,
                sql
            });
        }
    });

};
