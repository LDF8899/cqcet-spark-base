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
    app.post('/v1/sp-practice-grade/create-practice-from-errors', async function (req, res) {
        try {
            console.log(req.body)
            let studentId = req.body.studentId
            let courseId = req.body.courseId
            let unitId = req.body.unitID
            console.log('[DEBUG] 创建错题练习:', studentId, courseId, unitId)
            
            // 参数验证
            if (!studentId || studentId === 'null' || studentId === 'undefined' || studentId.trim() === '') {
                return res.status(400).json({ status: 400, errorMsg: '缺少必要参数：studentId（学生ID）不能为空' });
            }
            if (!courseId || courseId === 'null' || courseId === 'undefined' || courseId.trim() === '') {
                return res.status(400).json({ status: 400, errorMsg: '缺少必要参数：courseId（课程ID）不能为空' });
            }

            // 1. 查询错题记录 - 使用与错题列表接口相同的逻辑
            // 构建子查询条件（用于找到最新答题记录）
            const subQueryConditions = [
                `pg1.sp_students_id = '${studentId}'`,
                `pg1.status = 1`,
                `p1.sp_course_id = '${courseId}'`,
                `p1.state = 1`,
                `(p1.assign_scope = 'all' OR ps1.sp_students_id IS NOT NULL)`
            ];

            // 构建外层查询条件（用于筛选题目）
            const outerConditions = [
                `latest_grade.rn = 1`,
                `latest_grade.res = 0`,
                `t.state = 1`
            ];

            const subQueryWhere = subQueryConditions.join(' AND ');
            const outerWhere = outerConditions.join(' AND ');

            // 使用窗口函数找到每个题目的最新答题记录，然后只查询错误的记录
            const errorTopicsQuery = `
                SELECT 
                    t.id,
                    t.question,
                    t.options_lev,
                    t.answer,
                    t.answer_comment,
                    t.analysis,
                    t.type,
                    t.sp_chapter_id
                FROM (
                    -- 找到每个题目的最新答题记录
                    SELECT 
                        pg1.sp_topic_id,
                        pg1.res,
                        ROW_NUMBER() OVER (PARTITION BY pg1.sp_topic_id ORDER BY pg1.createTime DESC) as rn
                    FROM sp_practice_grade pg1
                    INNER JOIN practice_topic pt1 ON pg1.sp_practice_id = pt1.sp_practice_id AND pg1.sp_topic_id = pt1.sp_topic_id
                    INNER JOIN sp_practice p1 ON pt1.sp_practice_id = p1.id
                    LEFT JOIN practice_student ps1 ON ps1.sp_practice_id = p1.id AND ps1.sp_students_id = '${studentId}' AND ps1.state = 1
                    WHERE ${subQueryWhere}
                ) latest_grade
                INNER JOIN sp_topic t ON latest_grade.sp_topic_id = t.id
                WHERE ${outerWhere}
                ORDER BY latest_grade.rn
                LIMIT 20
            `;

            const errorTopics = await db._evalSync(errorTopicsQuery);
            console.log('[DEBUG] 查询到的错题数量:', errorTopics ? errorTopics.length : 0);
            console.log('[DEBUG] 错题详情:', errorTopics);

            if (!errorTopics || errorTopics.length === 0) {
                return res.status(400).json({ status: 400, errorMsg: "错题本空空如也～" });
            }
            
            // 2. 生成练习信息
            const date = new Date();
            const practiceName = `错题再练${date.getFullYear()}${(date.getMonth()+1).toString().padStart(2,'0')}${date.getDate().toString().padStart(2,'0')}${date.getHours().toString().padStart(2,'0')}${date.getMinutes().toString().padStart(2,'0')}${date.getSeconds().toString().padStart(2,'0')}`;
            console.log(practiceName)
            const practice_id = snowflakeGenerator.nextId();
            try {
                // 5. 创建练习主记录
                r = await db._evalSync(`
                    INSERT INTO sp_practice (id, name, type, sp_course_id, remark, createTime, state, status, unitId, createTimeString, create_by) 
                    VALUES ('${practice_id}', '${practiceName}', 4, '${courseId}', '系统自动生成', ${Date.now()}, 1, 1, '${unitId}', '${date.toISOString().slice(0, 19).replace('T', ' ')}', '${studentId}')
                `)
                console.log(r)
                // 6. 添加练习题关联
                let sortNo = 1;
                for (const topic of errorTopics) {
                    const gradeMap = {
                        1: 1,   // choiceNum
                        2: 1,   // trueNum
                        3: 3,   // dxNum
                        4: 2,   // putNum
                        5: 5    // shortNum
                    };
                    let topic_id = snowflakeGenerator.nextId();
                    await db._evalSync(`
                        INSERT INTO practice_topic (id, sp_practice_id, sp_topic_id, sort_no, grade, createTime, createTimeString, unitId    ) 
                        VALUES ('${topic_id}', '${practice_id}', '${topic.id}', ${sortNo}, ${gradeMap[topic.type]}, ${Date.now()}, '${date.toISOString().slice(0, 19).replace('T', ' ')}', '${unitId}')
                    `)
                    sortNo++;
                }
                // 8. 返回成功响应
                res.json({
                    status: '200',
                    data: {id: practice_id},
                    message: "Practice created successfully."
                });
            } catch (err) {
                throw err;
            }

        } catch (err) {
            console.error('Error creating practice:', err);
            res.status(500).json({
                status: 500,
                errorMsg: `An error occurred while creating practice: ${err.message}`
            });
        }
    });
};