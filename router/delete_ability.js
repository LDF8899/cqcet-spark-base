module.exports = function (app, models, $, db, nm) {
    app.delete('/kk/sp_course_ability', async function (req, res) {
        try {
            const id = req.query.id; // 用 query 方式接参数

            if (!id) {
                return res.json({ errorMsg: '缺少ID参数' });
            }

            const sql = `DELETE FROM sp_course_ability WHERE id = '${id}'`;
            await db._evalSync(sql); // 改这里

            res.json({ errorMsg: '' });
        } catch (err) {
            console.error("删除失败：", err);
            res.json({ errorMsg: '服务器错误' });
        }
    });
};
