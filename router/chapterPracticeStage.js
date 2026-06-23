const { getPracticeStages } = require('../utils/practiceStageHelper');

module.exports = function (app, models, $, db, nm) {
  app.get('/api/chapter/practice/stages', async function (req, res) {
    try {
      const { chapterId, sp_students_id: studentId } = req.query;

      if (!chapterId) {
        return res.send({ errorMsg: '缺少章节ID参数 chapterId' });
      }
      if (!studentId) {
        return res.send({ errorMsg: '缺少学生ID参数 sp_students_id' });
      }

      const data = await getPracticeStages(models, db, chapterId, studentId);

      res.send({
        stages: data.stages,
        unlockedLevels: data.unlockedLevels,
        highestUnlockedLevel: data.highestUnlockedLevel
      });
    } catch (error) {
      console.error('[章节自主练习阶段接口] 处理失败:', error);
      res.status(500).send({ errorMsg: error.message || '服务器内部错误' });
    }
  });
};

