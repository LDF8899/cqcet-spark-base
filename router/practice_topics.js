module.exports = function (app, models, $, db, nm) {
    // 获取练习题目列表
    app.get('/api/practices/:practiceId/topics', async function (req, res) {
        try {
            const { practiceId } = req.params;

            // 校验参数
            if (!practiceId) {
                return res.status(400).json({
                    error: '练习ID不能为空'
                });
            }

            console.log('获取练习题目列表，practiceId:', practiceId);

            // 执行SQL查询
            const sql = `
                SELECT st.id,
                       st.question,
                       st.options_lev,
                       st.type,
                       st.lev,
                       st.createTime,
                       st.createTimeString,
                       pt.grade
                FROM sp_topic st
                RIGHT JOIN practice_topic pt ON pt.sp_topic_id = st.id
                WHERE pt.sp_practice_id = '${practiceId}'
                ORDER BY pt.id
            `;

            const topics = await db._evalSync(sql);

            // 检查查询结果是否出错
            if (topics && topics.errorMsg) {
                console.error('数据库查询失败:', topics.errorMsg);
                return res.status(500).json({
                    error: '数据库查询失败',
                    message: topics.errorMsg
                });
            }

            // 确保topics是数组
            if (!Array.isArray(topics)) {
                console.error('查询结果不是数组:', topics);
                return res.status(500).json({
                    error: '查询结果格式错误',
                    message: '查询结果不是数组'
                });
            }

            console.log(`查询到 ${topics.length} 道题目`);

            // 处理返回数据，确保格式与前端期望一致
            const processedTopics = topics.map(topic => ({
                id: topic.id,
                question: topic.question,
                options_lev: topic.options_lev,
                type: parseInt(topic.type),
                lev: topic.lev,
                createTime: topic.createTime,
                createTimeString: topic.createTimeString,
                grade: parseInt(topic.grade) || 0
            }));

            // 返回成功结果
            res.json(processedTopics);

        } catch (error) {
            console.error('获取练习题目列表失败:', error);
            res.status(500).json({
                error: '获取题目数据失败',
                message: error.message
            });
        }
    });
};
