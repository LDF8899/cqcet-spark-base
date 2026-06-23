// 课程相关接口
module.exports = function (app, models, $, db, nm) {

    // 更新课程的iflysse_course_id字段
    // 替代原来的dataset功能：UPDATE sp_course SET iflysse_course_id = '#iflysse_course_id' WHERE id = '#sp_course_id'
    app.get('/v1/course/update_iflysse_id', async function(req, res) {
        try {
            const { sp_course_id, iflysse_course_id } = req.query;

            // 参数校验
            if (!sp_course_id || !iflysse_course_id) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少必要参数：sp_course_id 和 iflysse_course_id'
                });
            }

            // 执行更新操作
            const result = await models.sp_course.updateSync(
                { id: sp_course_id }, // query条件
                { iflysse_course_id: iflysse_course_id } // 要更新的数据
            );

            if (result && result.affectedRows > 0) {
                res.json({
                    code: 200,
                    message: '更新成功',
                    data: result
                });
            } else {
                res.json({
                    code: 404,
                    message: '未找到对应的课程记录或数据未变更'
                });
            }

        } catch (error) {
            console.error('更新课程iflysse_course_id失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });
}
