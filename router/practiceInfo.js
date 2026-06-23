const SnowflakeIdGenerator = class {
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

// 标准化查询结果
function normalizeResult(result) {
    if (!result) return { rows: [] };
    if (Array.isArray(result)) return { rows: result };
    if (result.rows) return result;
    return { rows: [result] };
}

module.exports = function (app, models, $, db, nm) {
    // 获取作业详情和题目分类统计
    app.get("/v1/practiceInfo", async (req, res) => {
        try {
            console.log('11111');
            
            const practiceId = req.query.practiceId;
            if (!practiceId) {
                return res.status(400).json({
                    success: false,
                    message: "缺少practiceId参数"
                });
            }

            // 获取作业信息
            const spPractice = await models.sp_practice.findSync({id: practiceId});
            if (!spPractice || spPractice.errorMsg) {
                return res.status(404).json({
                    success: false,
                    message: "未找到指定作业"
                });
            }
            console.log('spPractice', spPractice);
            console.log('开始查询题目类型...');
            
            const result = {
                practice: spPractice,
                list: []
            };

            // 定义题目类型数组
            const topicTypes = [
                {type: 1, title: "选择题"},
                {type: 2, title: "判断题"}, 
                {type: 3, title: "多选题"},
                {type: 4, title: "填空题"},
                {type: 5, title: "简答题"}
            ];

            // 并行查询各类型题目
            const topicPromises = topicTypes.map(async (item) => {
                const sql = `
                    SELECT pt.grade, st.* FROM (
                        SELECT * FROM practice_topic 
                        WHERE sp_practice_id = '${practiceId}'
                    ) AS pt
                    INNER JOIN (
                        SELECT * FROM sp_topic
                        WHERE type = ${item.type} AND state = 1
                    ) AS st ON pt.sp_topic_id = st.id
                `;
                console.log(`开始查询类型${item.type}的题目...`);
                // console.log('执行SQL:', sql);
                const startTime = Date.now();
                try {
                    const topics = await db._evalSync(sql);
                    const duration = Date.now() - startTime;
                    console.log(`类型${item.type}题目查询成功，耗时${duration}ms，结果数:`, topics?.length || 0);
                    
                    const normalized = normalizeResult(topics);
                    if (normalized.rows.length > 0) {
                        const totalGrade = normalized.rows.reduce((sum, topic) => sum + (topic.grade || 0), 0);
                        return {
                            totalGrade,
                            topicList: normalized.rows,
                            title: `${item.title}：【共 ${normalized.rows.length} 题，每题 ${normalized.rows[0].grade}分 ，共 ${totalGrade}分 】`
                        };
                    }
                    return null;
                } catch (err) {
                    console.error(`查询类型${item.type}题目失败:`, err);
                    throw err;
                }
            });

            // 等待所有查询完成
            const topicResults = await Promise.all(topicPromises);
            result.list = topicResults.filter(item => item !== null);

            return res.json({
                success: true,
                data: result,
                message: "获取作业信息成功"
            });
        } catch (error) {
            console.error("获取作业信息失败:", error);
            return res.status(500).json({
                success: false,
                message: "服务器内部错误"
            });
        }
    });

    // 获取指定类型的题目列表
    app.get("/api/model/topicTypeInfo", async (req, res) => {
        try {
            const practiceId = req.query.practiceId;
            const type = req.query.type;
            
            if (!practiceId || !type) {
                return res.status(400).json({
                    success: false,
                    message: "缺少practiceId或type参数"
                });
            }

            const sql = `
                SELECT pt.grade, st.* FROM (
                    SELECT * FROM practice_topic 
                    WHERE sp_practice_id = '${practiceId}'
                ) AS pt
                INNER JOIN (
                    SELECT * FROM sp_topic
                    WHERE type = ${parseInt(type)} AND state = 1
                ) AS st ON pt.sp_topic_id = st.id
            `;
            const topics = await db._evalSync(sql);

            const normalized = normalizeResult(topics);
            return res.json({
                success: true,
                data: normalized.rows,
                message: "获取题目列表成功"
            });
        } catch (error) {
            console.error("获取题目列表失败:", error);
            return res.status(500).json({
                success: false,
                message: "服务器内部错误"
            });
        }
    });
};
