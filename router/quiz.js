// router/quiz.js
module.exports = function(app, models, $, db, nm) {

  console.log('✅ Quiz 路由模块开始注册');

  // 重要：在注册路由之前，先添加免验证中间件
  console.log('✅ Quiz 路由模块开始注册');

  // 重要：在注册路由之前，先添加免验证中间件
  app.use('/api/quiz', (req, res, next) => {
    console.log('\n========================================');
    console.log('🔓 Quiz 中间件：跳过 token 验证');
    console.log('   请求路径:', req.path);
    console.log('   请求方法:', req.method);
    console.log('   Content-Type:', req.headers['content-type']);
    req.unitId = 'all';
    console.log('========================================\n');
    next();
  });

  /**
   * POST /api/quiz/publish - 发布抢答
   */
  app.post('/api/quiz/publish', async (req, res) => {
    console.log('========================================');
    console.log('📝 收到发布请求');
    console.log('请求头:', JSON.stringify(req.headers, null, 2));
    console.log('----------------------------------------');
    console.log('请求体:', JSON.stringify(req.body, null, 2));
    console.log('----------------------------------------');
    console.log('请求体类型:', typeof req.body);
    console.log('请求体键值:', Object.keys(req.body || {}));
    console.log('Content-Type:', req.headers['content-type']);
    console.log('========================================\n');

    try {
      if (!req.body || Object.keys(req.body).length === 0) {
        console.error('❌ 请求体为空！');
        return res.status(400).json({
          success: false,
          message: '请求体不能为空，请检查前端发送的数据'
        });
      }

      const {title, content, options, correctAnswer, countdown, score, scoreMode, answerType, courseId} = req.body;

      if (!title || !content) {
        return res.status(400).json({
          success: false,
          message: '标题、内容不能为空'
        });
      }


      let optionsStr = '[]';
      if (options) {
        if (Array.isArray(options)) {
          optionsStr = JSON.stringify(options);
        } else if (typeof options === 'string') {
          if (options.startsWith('[')) {
            try {
              JSON.parse(options);
              optionsStr = options;
            } catch (e) {
              optionsStr = JSON.stringify([options]);
            }
          } else if (options.includes(',')) {
            optionsStr = JSON.stringify(options.split(',').map(o => o.trim()));
          } else {
            optionsStr = JSON.stringify([options]);
          }
        }
      }

      const countdownNum = parseInt(countdown) || 30;
      const scoreNum = parseInt(score) || 10;
      const id = `quiz_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

      const sql = `        INSERT INTO quiz (id, title, content, options, correct_answer,
                                             countdown, score, status, created_at, score_mode, answer_type, course_id)
                           VALUES ('${id}',
                                   '${(title || '').replace(/'/g, "\\'")}',
                                   '${(content || '').replace(/'/g, "\\'")}',
                                   '${(optionsStr || '').replace(/'/g, "\\'")}',
                                   '${(correctAnswer || '').replace(/'/g, "\\'")}',
                                   ${countdownNum},
                                   ${scoreNum},
                                   'pending',
                                   NOW(),
                                   '${scoreMode || 'fixed'}',
                                   '${answerType || 'written'}',
                                   '${courseId || ''}')
      `;

      console.log('执行 SQL:', sql);
      console.log('📝 存储的正确答案（保持原始大小写）:', correctAnswer);
      console.log('📝 课程 ID:', courseId);


      // 使用 Promise 包装确保执行完成
      await new Promise((resolve, reject) => {
        db._eval(sql, (result) => {
          if (result.errorMsg) {
            console.error('❌ SQL 执行错误:', result.errorMsg);
            reject(new Error(result.errorMsg));
          } else {
            console.log('✅ 插入结果:', result);
            resolve(result);
          }
        });
      });

      console.log(`✅ 发布成功，ID: ${id}`);


      console.log(`✅ 发布成功，ID: ${id}`);

      res.json({
        success: true,
        message: '抢答发布成功！已保存到数据库',
        data: {
          id,
          title,
          content,
          correctAnswer,
          countdown: countdownNum,
          score: scoreNum,
          scoreMode: scoreMode || 'fixed',
          options: optionsStr,
          courseId: courseId || ''
        }
      });

    } catch (err) {
      console.error('❌ 发布失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '发布失败：' + err.message,
        error: err.stack
      });
    }
  });


  app.post('/api/quiz/start', async (req, res) => {
    console.log('\n========================================');
    console.log('🚀 开始抢答');
    console.log('========================================\n');

    try {
      const {quizId} = req.body;

      if (!quizId) {
        return res.status(400).json({
          success: false,
          message: '缺少抢答 ID'
        });
      }

      const updateSql = `        UPDATE quiz
                                 SET status     = 'active',
                                     started_at = NOW(),
                                     is_paused  = 0,
                                     paused_at  = NULL
                                 WHERE id = '${quizId}'
      `;

      await db._evalSync(updateSql);

      const selectSql = `SELECT *
                         FROM quiz
                         WHERE id = '${quizId}'`;
      const quizData = await db._evalSync(selectSql);

      if (!quizData || quizData.length === 0) {
        return res.status(404).json({
          success: false,
          message: '抢答不存在'
        });
      }

      const quiz = quizData[0];

      // ===================== 计算剩余时间 =====================
      quiz.remaining_time = parseInt(quiz.countdown) || 30;
      // ======================================================

      console.log(`✅ 抢答已开始：${quizId}`);
      res.json({
        success: true,
        message: '抢答已开始',
        data: quiz
      });
    } catch (err) {
      console.error('❌ 开始抢答失败:', err);
      res.status(500).json({
        success: false,
        message: '开始抢答失败：' + err.message
      });
    }
  });




  app.post('/api/quiz/pause-countdown', async (req, res) => {
    console.log('\n========================================');
    console.log('⏸️ 暂停倒计时');
    console.log('========================================\n');

    try {
      const { quizId } = req.body;
      if (!quizId) {
        return res.status(400).json({ success: false, message: '缺少抢答 ID' });
      }

      const getSql = `SELECT * FROM quiz WHERE id = '${quizId}'`;
      const quizData = await db._evalSync(getSql);
      if (!quizData || quizData.length === 0) {
        return res.status(404).json({ success: false, message: '抢答不存在' });
      }

      const quiz = quizData[0];

      let remaining = parseInt(quiz.countdown) || 30;

      if (quiz.started_at && quiz.started_at !== '0000-00-00 00:00:00') {
        const start = new Date(quiz.started_at).getTime();
        const now = Date.now();
        const elapsed = Math.floor((now - start) / 1000);

        if (quiz.remaining_time !== null && quiz.remaining_time !== undefined && quiz.remaining_time > 0) {
          remaining = Math.max(0, quiz.remaining_time - elapsed);
          console.log(`📊 暂停计算 - 保存时间=${quiz.remaining_time}秒, started_at=${quiz.started_at}, 已过=${elapsed}秒, 剩余=${remaining}秒`);
        } else {
          remaining = Math.max(0, (quiz.countdown || 30) - elapsed);
          console.log(`📊 暂停计算(首次) - 总时间=${quiz.countdown}, 已过=${elapsed}秒, 剩余=${remaining}秒`);
        }
      }

      const updateSql = `
      UPDATE quiz
      SET is_paused = 1, 
          paused_at = NOW(), 
          remaining_time = ${remaining}
      WHERE id = '${quizId}' AND status = 'active'
    `;
      await db._evalSync(updateSql);

      const newData = await db._evalSync(getSql);
      console.log(`✅ 暂停成功，剩余时间: ${remaining}秒`);
      res.json({ success: true, message: '倒计时已暂停', data: newData[0] });

    } catch (err) {
      console.error('❌ 暂停倒计时失败:', err);
      res.status(500).json({ success: false, message: '暂停倒计时失败：' + err.message });
    }
  });


  /**
   * POST /api/quiz/resume-countdown - 继续倒计时
   */
  app.post('/api/quiz/resume-countdown', async (req, res) => {
    console.log('\n========================================');
    console.log('▶️ 继续倒计时');
    console.log('========================================\n');

    try {
      const { quizId } = req.body;
      if (!quizId) {
        return res.status(400).json({ success: false, message: '缺少抢答 ID' });
      }

      // 1. 获取当前抢答数据
      const getSql = `SELECT * FROM quiz WHERE id = '${quizId}'`;
      const quizData = await db._evalSync(getSql);

      if (!quizData || quizData.length === 0) {
        return res.status(404).json({ success: false, message: '抢答不存在' });
      }

      const quiz = quizData[0];
      // 直接使用保存的剩余时间，不做任何计算
      const savedRemainingTime = quiz.remaining_time || parseInt(quiz.countdown) || 30;

      console.log(`📊 恢复: 使用保存的剩余时间 = ${savedRemainingTime}秒`);

      // 2. 清除暂停状态，重置 started_at 为当前时间
      const updateSql = `
        UPDATE quiz
        SET is_paused = 0,
            paused_at = NULL,
            started_at = NOW(),
            remaining_time = ${savedRemainingTime}
        WHERE id = '${quizId}' AND status = 'active'
      `;
      await db._evalSync(updateSql);

      // 3. 返回数据，remaining_time 直接使用保存的值
      const newQuizData = await db._evalSync(getSql);
      const updatedQuiz = newQuizData[0];
      updatedQuiz.remaining_time = savedRemainingTime;

      console.log(`✅ 继续成功，剩余时间: ${savedRemainingTime}秒`);
      res.json({
        success: true,
        message: '倒计时已继续',
        data: updatedQuiz
      });

    } catch (err) {
      console.error('❌ 继续倒计时失败:', err);
      res.status(500).json({ success: false, message: '继续倒计时失败：' + err.message });
    }
  });



  function escapeRegExp(str) {
    if (!str) return '';
    return String(str);
  }

  function safeString(str) {
    if (!str) return '';
    var s = String(str);
    s = s.replace(/</g, '&lt;');
    s = s.replace(/>/g, '&gt;');
    s = s.replace(/"/g, '&quot;');
    s = s.replace(/'/g, '&#39;');
    return s;
  }



  app.post('/api/quiz/active', async (req, res) => {
    console.log('\n========================================');
    console.log('📊 获取活跃抢答');


    try {
      const sql = `SELECT *
                 FROM quiz
                 WHERE status = 'active'
                 ORDER BY started_at DESC LIMIT 1`;
      const activeQuiz = await db._evalSync(sql);

      if (!activeQuiz || activeQuiz.length === 0) {
        return res.json({ success: true, data: null });
      }

      const quiz = activeQuiz[0];
      let remaining_time = parseInt(quiz.countdown) || 30;

      if (quiz.started_at && quiz.started_at !== '0000-00-00 00:00:00') {
        try {
          if (quiz.is_paused == 1) {
            remaining_time = quiz.remaining_time || 0;
            console.log(`📊 暂停状态，使用保存的剩余时间: ${remaining_time}秒`);
          } else {
            const savedRemaining = quiz.remaining_time || (quiz.countdown || 30);
            const start = new Date(quiz.started_at).getTime();
            const now = Date.now();
            const elapsedSinceResume = Math.floor((now - start) / 1000);
            remaining_time = Math.max(0, savedRemaining - elapsedSinceResume);
            console.log(`📊 继续状态 - 保存时间=${savedRemaining}秒, 已过=${elapsedSinceResume}秒, 剩余=${remaining_time}秒`);
          }
        } catch (e) {
          console.error('计算剩余时间失败:', e);
        }
      }

      // 安全处理返回的数据 - 对所有字符串字段进行清理
      const safeQuiz = {
        id: safeString(quiz.id),
        title: safeString(quiz.title),
        content: safeString(quiz.content),
        countdown: quiz.countdown,
        score: quiz.score,
        status: safeString(quiz.status),
        started_at: quiz.started_at,
        is_paused: quiz.is_paused,
        remaining_time: remaining_time,
        answer_type: safeString(quiz.answer_type || 'written'),
        correct_answer: safeString(quiz.correct_answer)
      };

      console.log('返回安全处理后的数据');
      res.json({ success: true, data: safeQuiz });
    } catch (err) {
      console.error('获取活跃抢答失败:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  });
  // 原第 192-300 行替换为以下代码：
  app.post('/api/quiz/submit', async (req, res) => {
    console.log('\n========================================');
    console.log('📝 收到学生抢答');
    console.log('========================================\n');

    try {
      const {quizId, studentId, studentName, answer, answerTime, courseId} = req.body;

      console.log('接收到的数据:', {quizId, studentId, studentName, answer, answerTime, courseId});

      if (!quizId || !studentId || !answer) {
        console.log('缺少必填字段');
        return res.status(400).json({
          success: false,
          message: '缺少必填字段'
        });
      }

      const quizCheckSql = `SELECT *
                            FROM quiz
                            WHERE id = '${quizId}'
                              AND status = 'active'`;
      console.log('检查抢答 SQL:', quizCheckSql);
      const quizData = await db._evalSync(quizCheckSql);
      console.log('抢答检查结果:', quizData);

      if (!quizData || quizData.length === 0) {
        console.log('抢答不存在或已结束');
        return res.status(400).json({
          success: false,
          message: '抢答不存在或已结束'
        });
      }

      const existCheckSql = `SELECT *
                             FROM quiz_student_answer
                             WHERE quiz_id = '${quizId}'
                               AND student_id = '${studentId}'`;
      console.log('检查重复 SQL:', existCheckSql);
      const existed = await db._evalSync(existCheckSql);
      console.log('重复检查结果:', existed);

      if (existed && existed.length > 0) {
        console.log('重复抢答');
        return res.status(400).json({
          success: false,
          message: '你已经抢答过了，不能重复提交'
        });
      }


      const quiz = quizData[0];
      const correctAnswer = quiz.correct_answer || '';
      const baseScore = quiz.score || 0;
      const scoreMode = quiz.score_mode || 'fixed';
      const countdown = quiz.countdown || 30;
      const answerType = quiz.answer_type || 'written';
      const quizCourseId = quiz.course_id || courseId || '';

      let isCorrect = 0;
      let studentScore = 0;

      if (answerType === 'oral') {
        console.log('🎤 口述题，等待老师手动判定，不自动批改');
        isCorrect = 0;
        studentScore = 0;
      } else {
        // 书面题自动批改 - 严格区分大小写
        const correctAnswers = correctAnswer.split(',').map(a => a.trim()).filter(a => a.length > 0);
        const studentAnswer = answer.trim();

        console.log('📝 批改对比（严格区分大小写）');
        console.log('   正确答案列表:', correctAnswers);
        console.log('   学生答案:', studentAnswer);

        // 严格匹配，区分大小写
        if (correctAnswers.includes(studentAnswer)) {
          isCorrect = 1;
          if (scoreMode === 'decreasing') {
            const remainingTime = Math.max(0, countdown - (answerTime || 0));
            const ratio = remainingTime / countdown;
            studentScore = Math.round(baseScore * (0.5 + 0.5 * ratio));
          } else {
            studentScore = baseScore;
          }
          console.log('✅ 答案正确');
        } else {
          isCorrect = 2;
          studentScore = 0;
          console.log('❌ 答案错误（大小写不匹配也算错误）');
        }
      }


      const answerId = `answer_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
      const insertSql = `        INSERT INTO quiz_student_answer (id, quiz_id, course_id, student_id,
                                                                  student_name,
                                                                  answer, answer_time, submitted_at, is_correct,
                                                                  score, graded_at)
                                 VALUES ('${answerId}',
                                         '${quizId}',
                                         '${quizCourseId}',
                                         '${studentId}',
                                         '${(studentName || '').replace(/'/g, "\\'")}',
                                         '${(answer || '').replace(/'/g, "\\'")}',
                                         ${answerTime || 0},
                                         NOW(),
                                         ${isCorrect},
                                         ${studentScore},
                                         NOW())
      `;


      console.log('执行插入 SQL:', insertSql);

      const insertResult = await new Promise((resolve, reject) => {
        db.connect((connection) => {
          connection.query(insertSql, (err, result) => {
            connection.release();
            if (err) {
              console.error('❌ SQL 执行错误:', err);
              console.error('错误详情:', err.sqlMessage);
              reject(new Error(err.sqlMessage || '数据库执行失败'));
            } else {
              console.log('✅ 插入成功:', result);
              console.log('影响行数:', result.affectedRows);
              resolve(result);
            }
          });
        }, (error) => {
          console.error('❌ 数据库连接失败:', error);
          reject(new Error('数据库连接失败'));
        });
      });

      const resultText = isCorrect === 1 ? '正确' : '错误';
      console.log(`✅ 学生抢答成功：${studentName} (${studentId}) - ${resultText} - 得分：${studentScore}`);
      res.json({
        success: true,
        message: '抢答成功！',
        data: {
          answerId,
          quizId,
          courseId: quizCourseId,
          studentId,
          studentName,
          answer,
          answerTime,
          isCorrect,
          score: studentScore
        }
      });
    } catch (err) {
      console.error('❌ 提交抢答失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '提交抢答失败：' + err.message,
        error: err.toString()
      });
    }
  });


  /**
   * POST /api/quiz/end - 结束抢答并批改
   */
  // 原第 306-399 行替换为以下代码：
  app.post('/api/quiz/end', async (req, res) => {
    console.log('\n========================================');
    console.log('🏁 结束抢答');
    console.log('========================================\n');

    try {
      const {quizId} = req.body;

      if (!quizId) {
        return res.status(400).json({
          success: false,
          message: '缺少抢答 ID'
        });
      }

      const quizSql = `SELECT *
                       FROM quiz
                       WHERE id = '${quizId}'`;
      const quizData = await db._evalSync(quizSql);

      if (!quizData || quizData.length === 0) {
        return res.status(404).json({
          success: false,
          message: '抢答不存在'
        });
      }

      const answersSql = `SELECT *
                          FROM quiz_student_answer
                          WHERE quiz_id = '${quizId}'
                          ORDER BY answer_time ASC`;
      const answers = await db._evalSync(answersSql);

      const updateQuizSql = `
        UPDATE quiz
        SET status   = 'ended',
            ended_at = NOW()
        WHERE id = '${quizId}'
      `;
      await db._evalSync(updateQuizSql);

      console.log(`✅ 抢答已结束，共 ${answers ? answers.length : 0} 份答案`);
      res.json({
        success: true,
        message: '抢答已结束',
        data: {
          quizId,
          totalAnswers: answers ? answers.length : 0
        }
      });
    } catch (err) {
      console.error('❌ 结束抢答失败:', err);
      res.status(500).json({
        success: false,
        message: '结束抢答失败：' + err.message
      });
    }
  });
  app.get('/api/quiz/student-records', async (req, res) => {

    try {
      const { studentId, courseId, isCorrect } = req.query;

      if (!studentId) {
        return res.status(400).json({
          success: false,
          message: '缺少学生ID参数'
        });
      }

      let whereConditions = [`qsa.student_id = '${studentId}'`];

      if (courseId) {
        whereConditions.push(`qsa.course_id = '${courseId}'`);
      }

      if (isCorrect !== undefined && isCorrect !== '') {
        whereConditions.push(`qsa.is_correct = ${isCorrect}`);
      }

      const whereClause = whereConditions.join(' AND ');

      const sql = `
                SELECT
                    qsa.id,
                    qsa.quiz_id,
                    qsa.course_id,
                    qsa.student_id,
                    qsa.student_name,
                    qsa.answer,
                    qsa.answer_time,
                    qsa.score,
                    qsa.is_correct,
                    qsa.submitted_at,
                    qsa.graded_at,
                    q.title as quiz_title,
                    q.content as quiz_content,
                    q.correct_answer,
                    c.name as course_name
                FROM quiz_student_answer qsa
                         LEFT JOIN quiz q ON qsa.quiz_id = q.id
                         LEFT JOIN sp_course c ON qsa.course_id = c.id
                WHERE ${whereClause}
                ORDER BY qsa.submitted_at DESC
                    LIMIT 100
            `;


      const records = await db._evalSync(sql);


      const statsSql = `
                SELECT
                    COUNT(*) as total_count,
                    SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as correct_count,
                    SUM(CASE WHEN is_correct = 2 THEN 1 ELSE 0 END) as wrong_count
                FROM quiz_student_answer
                WHERE student_id = '${studentId}'
            `;

      const stats = await db._evalSync(statsSql);
      const statsData = stats && stats.length > 0 ? stats[0] : {};

      const coursesSql = `
                SELECT DISTINCT
                    c.id,
                    c.name
                FROM quiz_student_answer qsa
                         INNER JOIN sp_course c ON qsa.course_id = c.id
                WHERE qsa.student_id = '${studentId}'
                ORDER BY c.name
            `;

      const courses = await db._evalSync(coursesSql);

      res.json({
        success: true,
        data: {
          records: records || [],
          totalCount: parseInt(statsData.total_count) || 0,
          correctCount: parseInt(statsData.correct_count) || 0,
          wrongCount: parseInt(statsData.wrong_count) || 0,
          courses: courses || []
        }
      });
    } catch (err) {
      console.error('❌ 获取学生抢答记录失败:', err);
      res.status(500).json({
        success: false,
        message: '获取抢答记录失败：' + err.message
      });
    }
  });

  /**
   * GET /api/quiz/selection-records - 获取学生回答问题记录列表
   */
  app.get('/api/quiz/selection-records', async (req, res) => {
    console.log('\n========================================');
    console.log('🙋 获取学生回答问题记录');
    console.log('========================================');

    try {
      const { studentId, courseId } = req.query;

      if (!studentId) {
        return res.status(400).json({
          success: false,
          message: '缺少学生ID参数'
        });
      }

      let whereConditions = [`qsr.student_id = '${studentId}'`];

      if (courseId) {
        whereConditions.push(`qsr.course_id = '${courseId}'`);
      }

      const whereClause = whereConditions.join(' AND ');

      const sql = `
                SELECT
                    qsr.id,
                    qsr.course_id,
                    qsr.student_id,
                    qsr.student_name,
                    qsr.type,
                    qsr.score,
                    qsr.reason,
                    qsr.create_time,
                    c.name as course_name
                FROM quiz_selection_record qsr
                         LEFT JOIN sp_course c ON qsr.course_id = c.id
                WHERE ${whereClause}
                ORDER BY qsr.create_time DESC
                    LIMIT 100
            `;


      console.log('📝 执行 SQL:', sql);
      const records = await db._evalSync(sql);
      console.log('📦 查询结果数量:', records ? records.length : 0);

      const statsSql = `
        SELECT 
          COUNT(*) as total_count,
          COALESCE(SUM(score), 0) as total_score
        FROM quiz_selection_record
        WHERE student_id = '${studentId}'
      `;

      const stats = await db._evalSync(statsSql);
      const statsData = stats && stats.length > 0 ? stats[0] : {};

      const coursesSql = `
        SELECT DISTINCT
          c.id,
          c.name
        FROM quiz_selection_record qsr
        INNER JOIN sp_course c ON qsr.course_id = c.id
        WHERE qsr.student_id = '${studentId}'
        ORDER BY c.name
      `;

      const courses = await db._evalSync(coursesSql);

      res.json({
        success: true,
        data: {
          records: Array.isArray(records) ? records : [],
          totalCount: parseInt(statsData.total_count) || 0,
          totalScore: parseInt(statsData.total_score) || 0,
          courses: Array.isArray(courses) ? courses : []
        }
      });

    } catch (err) {
      console.error('❌ 获取学生回答问题记录失败:', err);
      res.status(500).json({
        success: false,
        message: '获取回答问题记录失败：' + err.message
      });
    }
  });



  /**
   * POST /api/quiz/grade-answer - 批改单个答案
   */
  app.post('/api/quiz/grade-answer', async (req, res) => {
    console.log('\n========================================');
    console.log('📝 批改答案');
    console.log('========================================\n');

    try {
      const {answerId, isCorrect, score} = req.body;

      if (!answerId) {
        return res.status(400).json({
          success: false,
          message: '缺少答案 ID'
        });
      }

      const updateSql = `
        UPDATE quiz_student_answer
        SET is_correct = ${isCorrect},
            score      = ${score || 0},
            graded_at  = NOW()
        WHERE id = '${answerId}'
      `;

      await db._evalSync(updateSql);

      console.log(`✅ 批改成功：${answerId} - 正确：${isCorrect} - 得分：${score}`);
      res.json({
        success: true,
        message: '批改成功',
        data: {
          answerId,
          isCorrect,
          score
        }
      });
    } catch (err) {
      console.error('❌ 批改失败:', err);
      res.status(500).json({
        success: false,
        message: '批改失败：' + err.message
      });
    }
  });
  // app.post('/api/quiz/clear-course-data', async (req, res) => {
  //   console.log('\n========================================');
  //   console.log('🗑️ 清空课程抢答数据');
  //   console.log('========================================\n');
  //
  //   try {
  //     const { courseId } = req.body;
  //
  //     if (!courseId) {
  //       return res.status(400).json({
  //         success: false,
  //         message: '缺少课程 ID'
  //       });
  //     }
  //
  //     // 先删除抢答记录
  //     const deleteAnswersSql = `        DELETE qsa
  //       FROM quiz_student_answer qsa
  //       INNER JOIN quiz q ON qsa.quiz_id = q.id
  //       INNER JOIN course_students cs ON qsa.student_id = cs.sp_student_id
  //       WHERE cs.sp_course_id = '${courseId}'
  //     `;
  //
  //     // 再删除抢答题目
  //     const deleteQuizzesSql = `        DELETE q
  //       FROM quiz q
  //       INNER JOIN course_students cs ON q.created_by = cs.sp_teacher_id
  //       WHERE cs.sp_course_id = '${courseId}'
  //     `;
  //
  //     console.log('删除抢答记录 SQL:', deleteAnswersSql);
  //     console.log('删除抢答题目 SQL:', deleteQuizzesSql);
  //
  //     const deleteAnswersResult = await db._evalSync(deleteAnswersSql);
  //     const deleteQuizzesResult = await db._evalSync(deleteQuizzesSql);
  //
  //     const answersDeleted = deleteAnswersResult && deleteAnswersResult.affectedRows ? deleteAnswersResult.affectedRows : 0;
  //     const quizzesDeleted = deleteQuizzesResult && deleteQuizzesResult.affectedRows ? deleteQuizzesResult.affectedRows : 0;
  //
  //     console.log(`✅ 清空完成：删除 ${answersDeleted} 条抢答记录，${quizzesDeleted} 道抢答题目`);
  //
  //     res.json({
  //       success: true,
  //       message: '清空成功',
  //       data: {
  //         answersDeleted,
  //         quizzesDeleted
  //       }
  //     });
  //   } catch (err) {
  //     console.error('❌ 清空数据失败:', err);
  //     console.error('错误堆栈:', err.stack);
  //     res.status(500).json({
  //       success: false,
  //       message: '清空数据失败：' + err.message,
  //       error: err.stack
  //     });
  //   }
  // });

  /**
   * POST /api/quiz/clear-all - 清空所有抢答记录（包括抢答题目和学生答案）
   */
  app.post('/api/quiz/clear-all', async (req, res) => {
    console.log('\n========================================');
    console.log('🗑️ 清空所有抢答数据');
    console.log('========================================\n');

    try {
      // 先删除所有学生答案记录
      const deleteAnswersSql = `DELETE
                                FROM quiz_student_answer`;
      const deleteAnswersResult = await db._evalSync(deleteAnswersSql);
      const answersDeleted = deleteAnswersResult && deleteAnswersResult.affectedRows ? deleteAnswersResult.affectedRows : 0;

      // 再删除所有抢答题目
      const deleteQuizzesSql = `DELETE
                                FROM quiz`;
      const deleteQuizzesResult = await db._evalSync(deleteQuizzesSql);
      const quizzesDeleted = deleteQuizzesResult && deleteQuizzesResult.affectedRows ? deleteQuizzesResult.affectedRows : 0;

      console.log(`✅ 清空完成：删除 ${answersDeleted} 条抢答记录，${quizzesDeleted} 道抢答题目`);

      res.json({
        success: true,
        message: '已清空所有抢答记录',
        data: {
          answersDeleted,
          quizzesDeleted
        }
      });
    } catch (err) {
      console.error('❌ 清空数据失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '清空数据失败：' + err.message,
        error: err.stack
      });
    }
  });

// ... existing code ...


  /**
   * GET /api/quiz/:quizId/answers - 获取抢答列表
   */
  app.get('/api/quiz/:quizId/answers', async (req, res) => {
    console.log('\n========================================');
    console.log('📋 获取抢答答案列表');
    console.log('========================================');
    console.log('🔍 请求参数 quizId:', req.params.quizId);

    try {
      const {quizId} = req.params;
      console.log('📝 执行 SQL:', `SELECT *
                                  FROM quiz_student_answer
                                  WHERE quiz_id = '${quizId}'
                                  ORDER BY answer_time ASC`);

      const sql = `
        SELECT *
        FROM quiz_student_answer
        WHERE quiz_id = '${quizId}'
        ORDER BY answer_time ASC
      `;

      const answers = await db._evalSync(sql);
      console.log('📦 查询结果:', answers);
      console.log('📦 答案数量:', answers ? answers.length : 0);

      res.json({
        success: true,
        data: answers || []
      });
    } catch (err) {
      console.error('❌ 获取抢答列表失败:', err);
      res.status(500).json({
        success: false,
        message: '获取抢答列表失败：' + err.message
      });
    }
  });
// ... existing code ...


  /**
   * GET /api/health - 健康检查
   */
  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      status: 'ok',
      message: 'Server is running',
      timestamp: new Date().toISOString()
    });
  });

  /**
   * GET /api/test-quiz - 测试接口
   */
  app.get('/api/test-quiz', (req, res) => {
    res.json({
      success: true,
      message: 'Quiz 路由测试成功',
      timestamp: new Date().toISOString()
    });
  });


  /**
   * GET /api/quiz/list - 获取抢答列表（支持多条件筛选）
   */
  app.get('/api/quiz/list', async (req, res) => {
    try {
      const {keyword, studentName, startDate, endDate} = req.query;

      let whereConditions = [];
      let joinClause = '';
      let selectFields = 'q.*';

      // 关键词搜索（标题和内容）
      if (keyword && keyword.trim()) {
        const escapedKeyword = keyword.trim().replace(/'/g, "\\'");
        whereConditions.push(`(q.title LIKE '%${escapedKeyword}%' OR q.content LIKE '%${escapedKeyword}%')`);
      }

      // 学生姓名搜索 - 只有当有学生姓名筛选时才 JOIN
      if (studentName && studentName.trim()) {
        const escapedStudentName = studentName.trim().replace(/'/g, "\\'");
        joinClause = ` INNER JOIN quiz_student_answer qsa ON q.id = qsa.quiz_id`;
        whereConditions.push(`qsa.student_name LIKE '%${escapedStudentName}%'`);
        selectFields = `q.*, 
               GROUP_CONCAT(DISTINCT qsa.student_name SEPARATOR ', ') as student_names,
               COUNT(qsa.id) as answer_count`;
      } else {
        // 没有学生姓名筛选时，使用子查询获取学生信息
        selectFields = `q.*,
               (SELECT GROUP_CONCAT(DISTINCT qsa2.student_name SEPARATOR ', ') 
                FROM quiz_student_answer qsa2 
                WHERE qsa2.quiz_id = q.id) as student_names,
               (SELECT COUNT(*) 
                FROM quiz_student_answer qsa3 
                WHERE qsa3.quiz_id = q.id) as answer_count`;
      }

      // 时间范围筛选
      if (startDate) {
        whereConditions.push(`q.created_at >= '${startDate}'`);
      }
      if (endDate) {
        const endDateTime = `${endDate} 23:59:59`;
        whereConditions.push(`q.created_at <= '${endDateTime}'`);
      }

      const whereClause = whereConditions.length > 0
          ? ' WHERE ' + whereConditions.join(' AND ')
          : '';

      const sql = `
        SELECT ${selectFields}
        FROM quiz q
          ${joinClause} ${whereClause}
        GROUP BY q.id
        ORDER BY q.created_at DESC
          LIMIT 100
      `;

      console.log('执行筛选 SQL:', sql);
      const list = await db._evalSync(sql);

      // ===================== 给每个 quiz 计算剩余时间 =====================
      const processedList = (list || []).map(quiz => {
        let remaining_time = parseInt(quiz.countdown) || 30;

        if (quiz.started_at && quiz.started_at !== '0000-00-00 00:00:00') {
          try {
            if (quiz.is_paused == 1) {
              remaining_time = quiz.remaining_time || 0;
            } else {
              if (quiz.remaining_time !== null && quiz.remaining_time !== undefined && quiz.remaining_time > 0) {
                remaining_time = Math.max(0, quiz.remaining_time);
              } else {
                const now = Math.floor(Date.now() / 1000);
                const start = new Date(quiz.started_at).getTime() / 1000;
                const elapsed = now - start;
                remaining_time = Math.max(0, quiz.countdown - elapsed);
              }
            }
          } catch (e) {
            console.error('计算剩余时间失败:', e);
          }
        }

        // 安全处理每个字段
        return {
          id: safeString(quiz.id),
          title: safeString(quiz.title),
          content: safeString(quiz.content),
          countdown: quiz.countdown,
          score: quiz.score,
          status: safeString(quiz.status),
          started_at: quiz.started_at,
          is_paused: quiz.is_paused,
          remaining_time: remaining_time,
          answer_type: safeString(quiz.answer_type || 'written'),
          correct_answer: safeString(quiz.correct_answer),
          student_names: safeString(quiz.student_names),
          answer_count: quiz.answer_count
        };
      });

      res.json({
        success: true,
        data: processedList
      });
    } catch (err) {
      console.error('获取列表失败:', err);
      res.status(500).json({
        success: false,
        message: err.message
      });
    }
  });


  app.get('/api/quiz/course-students', async (req, res) => {
    console.log('\n========================================');
    console.log('👥 获取课程学生列表');
    console.log('========================================\n');

    try {
      const courseId = req.query.sp_course_id || '';

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: '缺少课程 ID 参数'
        });
      }

      const sql = `        SELECT cs.sp_student_id              AS student_id,
                                  COALESCE(st.name, '未知学生') AS student_name
                           FROM course_students cs
                                  LEFT JOIN sp_students st ON cs.sp_student_id = st.student_id
                           WHERE cs.sp_course_id = '${courseId}'
                             AND cs.state = 1
                           ORDER BY st.name ASC
      `;

      console.log('执行 SQL:', sql);
      const students = await db._evalSync(sql);

      if (students && students.errorMsg) {
        console.error('❌ SQL 执行错误:', students.errorMsg);
        throw new Error(students.errorMsg);
      }

      console.log(`✅ 获取到 ${students ? students.length : 0} 名学生`);

      res.json({
        success: true,
        data: students || []
      });

    } catch (err) {
      console.error('❌ 获取学生列表失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '获取学生列表失败：' + err.message,
        error: err.toString()
      });
    }
  });
  app.get('/api/quiz/score-board', async (req, res) => {
    console.log('\n========================================');
    console.log('🏆 获取学生分数排行榜');
    console.log('========================================\n');

    try {
      const courseId = req.query.courseId || '';
      const studentName = req.query.studentName || '';
      const startDate = req.query.startDate || '';
      const endDate = req.query.endDate || '';

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: '缺少课程 ID 参数'
        });
      }

      // 获取课程所有学生
      const studentsSql = `        SELECT cs.sp_student_id              AS student_id,
                                          COALESCE(st.name, '未知学生') AS student_name
                                   FROM course_students cs
                                          LEFT JOIN sp_students st ON cs.sp_student_id = st.student_id
                                   WHERE cs.sp_course_id = '${courseId}'
                                     AND cs.state = 1
      `;

      const students = await db._evalSync(studentsSql);

      if (!students || students.length === 0) {
        return res.json({
          success: true,
          data: []
        });
      }

      const studentIds = students.map(s => `'${s.student_id}'`).join(',');

      // 从 quiz_student_answer 表中统计每个学生的抢答数据
      let quizWhereConditions = [`student_id IN (${studentIds})`];

      if (startDate) {
        quizWhereConditions.push(`submitted_at >= '${startDate}'`);
      }

      if (endDate) {
        const endDateTime = `${endDate} 23:59:59`;
        quizWhereConditions.push(`submitted_at <= '${endDateTime}'`);
      }

      if (studentName && studentName.trim()) {
        const escapedName = studentName.trim().replace(/'/g, "\\'");
        quizWhereConditions.push(`student_name LIKE '%${escapedName}%'`);
      }

      const quizWhereClause = quizWhereConditions.join(' AND ');

      const quizSql = `        SELECT student_id,
                                      student_name,
                                      COUNT(*)                                        as selection_count,
                                      SUM(score)                                      as total_score,
                                      SUM(CASE WHEN is_correct = 1 THEN 1 ELSE 0 END) as correct_count,
                                      SUM(CASE WHEN is_correct = 2 THEN 1 ELSE 0 END) as wrong_count
                               FROM quiz_student_answer
                               WHERE ${quizWhereClause}
                               GROUP BY student_id, student_name
                               ORDER BY total_score DESC, selection_count DESC LIMIT 100
      `;

      console.log('执行 SQL:', quizSql);
      const quizRankings = await db._evalSync(quizSql);

      if (quizRankings && quizRankings.errorMsg) {
        console.error('❌ SQL 执行错误:', quizRankings.errorMsg);
        throw new Error(quizRankings.errorMsg);
      }

      // 合并所有学生（包括没有抢答记录的）
      const studentMap = {};
      students.forEach(s => {
        studentMap[s.student_id] = {
          student_id: s.student_id,
          student_name: s.student_name,
          selection_count: 0,
          total_score: 0,
          correct_count: 0,
          wrong_count: 0
        };
      });

      // 更新有记录的学生数据
      if (quizRankings && quizRankings.length > 0) {
        quizRankings.forEach(r => {
          if (studentMap[r.student_id]) {
            studentMap[r.student_id] = {
              student_id: r.student_id,
              student_name: r.student_name,
              selection_count: r.selection_count || 0,
              total_score: r.total_score || 0,
              correct_count: r.correct_count || 0,
              wrong_count: r.wrong_count || 0
            };
          }
        });
      }

      const result = Object.values(studentMap).sort((a, b) => b.total_score - a.total_score);

      console.log(`✅ 获取到 ${result.length} 名学生排行`);

      res.json({
        success: true,
        data: result
      });

    } catch (err) {
      console.error('❌ 获取分数排行榜失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '获取分数排行榜失败：' + err.message,
        error: err.toString()
      });
    }
  });  app.post('/api/quiz/update-selection-score', async (req, res) => {
    console.log('\n========================================');
    console.log('🔄 更新抽选加分记录');
    console.log('========================================\n');

    try {
      const {recordId, newScore, reason} = req.body;

      if (!recordId || newScore === undefined) {
        return res.status(400).json({
          success: false,
          message: '缺少必要参数'
        });
      }

      const updateSql = `        UPDATE quiz_selection_record
                                 SET score  = ${parseInt(newScore)},
                                     reason = '${(reason || '').replace(/'/g, "\\'")}'
                                 WHERE id = '${recordId}'
      `;

      console.log('执行 SQL:', updateSql);

      await new Promise((resolve, reject) => {
        db._eval(updateSql, (result) => {
          if (result.errorMsg) {
            console.error('❌ SQL 执行错误:', result.errorMsg);
            reject(new Error(result.errorMsg));
          } else {
            console.log('✅ 更新成功:', result);
            resolve(result);
          }
        });
      });

      res.json({
        success: true,
        message: '更新成功'
      });

    } catch (err) {
      console.error('❌ 更新失败:', err);
      res.status(500).json({
        success: false,
        message: '更新失败：' + err.message
      });
    }
  });

  /**
   * GET /api/quiz/selection-records - 获取抽选加分记录列表
   */
  app.get('/api/quiz/selection-records', async (req, res) => {
    console.log('\n========================================');
    console.log('📋 获取抽选加分记录列表');
    console.log('========================================\n');

    try {
      const courseId = req.query.courseId || '';
      const studentName = req.query.studentName || '';
      const type = req.query.type || '';
      const startDate = req.query.startDate || '';
      const endDate = req.query.endDate || '';

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: '缺少课程 ID 参数'
        });
      }

      let whereConditions = [`course_id = '${courseId}'`];

      if (studentName && studentName.trim()) {
        const escapedName = studentName.trim().replace(/'/g, "\\'");
        whereConditions.push(`student_name LIKE '%${escapedName}%'`);
      }

      if (type && type.trim()) {
        whereConditions.push(`type = '${type.trim()}'`);
      }

      if (startDate) {
        whereConditions.push(`create_time >= '${startDate}'`);
      }

      if (endDate) {
        const endDateTime = `${endDate} 23:59:59`;
        whereConditions.push(`create_time <= '${endDateTime}'`);
      }

      const whereClause = whereConditions.join(' AND ');

      const sql = `
        SELECT *
        FROM quiz_selection_record
        WHERE ${whereClause}
        ORDER BY create_time DESC
          LIMIT 200
      `;

      console.log('执行 SQL:', sql);
      const records = await db._evalSync(sql);

      if (records && records.errorMsg) {
        console.error('❌ SQL 执行错误:', records.errorMsg);
        throw new Error(records.errorMsg);
      }

      console.log(`✅ 获取到 ${records ? records.length : 0} 条记录`);

      res.json({
        success: true,
        data: records || []
      });

    } catch (err) {
      console.error('❌ 获取抽选记录失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '获取抽选记录失败：' + err.message,
        error: err.toString()
      });
    }
  });
  app.post('/api/quiz/clear-course-data', async (req, res) => {
    console.log('\n========================================');
    console.log('🗑️ 清空课程抢答数据');
    console.log('========================================\n');

    try {
      const {courseId} = req.body;

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: '缺少课程 ID 参数'
        });
      }

      console.log('📝 课程 ID:', courseId);

      // 获取该课程的所有学生 ID
      const studentsSql = `
        SELECT sp_student_id
        FROM course_students
        WHERE sp_course_id = '${courseId}'
          AND state = 1
      `;

      const students = await db._evalSync(studentsSql);
      let answersDeleted = 0;

      if (students && students.length > 0) {
        const studentIds = students.map(s => `'${s.sp_student_id}'`).join(',');

        // 删除这些学生的抢答记录
        const deleteAnswersSql = `
          DELETE
          FROM quiz_student_answer
          WHERE student_id IN (${studentIds})
        `;

        console.log('删除抢答记录 SQL:', deleteAnswersSql);
        const answersResult = await db._evalSync(deleteAnswersSql);
        answersDeleted = answersResult.affectedRows || 0;
        console.log(`✅ 删除了 ${answersDeleted} 条抢答记录`);
      }

      res.json({
        success: true,
        message: '清空成功',
        data: {
          answersDeleted: answersDeleted,
          quizzesDeleted: 0
        }
      });

    } catch (err) {
      console.error('❌ 清空数据失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '清空数据失败：' + err.message,
        error: err.toString()
      });
    }
  });


  // ... existing code ...

  /**
   * GET /api/quiz/course-students - 获取课程学生列表
   */
  // app.get('/api/quiz/course-students', async (req, res) => {
  //   console.log('\n========================================');
  //   console.log('👥 获取课程学生列表');
  //   console.log('========================================\n');
  //
  //   try {
  //     const courseId = req.query.sp_course_id || '';
  //
  //     if (!courseId) {
  //       return res.status(400).json({
  //         success: false,
  //         message: '缺少课程 ID 参数'
  //       });
  //     }
  //
  //     const sql = `
  //       SELECT
  //         cs.sp_student_id AS student_id,
  //         COALESCE(st.name, '未知学生') AS student_name
  //       FROM course_students cs
  //       LEFT JOIN sp_students st ON cs.sp_student_id = st.student_id
  //       WHERE cs.sp_course_id = '${courseId}'
  //         AND cs.state = 1
  //       ORDER BY st.name ASC
  //     `;
  //
  //     console.log('执行 SQL:', sql);
  //     const students = await db._evalSync(sql);
  //
  //     if (students && students.errorMsg) {
  //       console.error('❌ SQL 执行错误:', students.errorMsg);
  //       throw new Error(students.errorMsg);
  //     }
  //
  //     console.log(`✅ 获取到 ${students ? students.length : 0} 名学生`);
  //
  //     res.json({
  //       success: true,
  //       data: students || []
  //     });
  //
  //   } catch (err) {
  //     console.error('❌ 获取学生列表失败:', err);
  //     console.error('错误堆栈:', err.stack);
  //     res.status(500).json({
  //       success: false,
  //       message: '获取学生列表失败：' + err.message,
  //       error: err.toString()
  //     });
  //   }
  // });

  /**
   * POST /api/quiz/random-select - 随机抽取学生
   */
  app.post('/api/quiz/random-select', async (req, res) => {
    console.log('\n========================================');
    console.log('🎲 随机抽取学生');
    console.log('========================================\n');

    try {
      const {courseId} = req.body;

      if (!courseId) {
        return res.status(400).json({
          success: false,
          message: '缺少课程 ID 参数'
        });
      }

      // 获取课程所有学生
      const studentsSql = `
        SELECT cs.sp_student_id              AS student_id,
               COALESCE(st.name, '未知学生') AS student_name
        FROM course_students cs
               LEFT JOIN sp_students st ON cs.sp_student_id = st.student_id
        WHERE cs.sp_course_id = '${courseId}'
          AND cs.state = 1
      `;

      const students = await db._evalSync(studentsSql);

      if (!students || students.length === 0) {
        return res.status(404).json({
          success: false,
          message: '课程中没有学生'
        });
      }

      // 随机抽取一名学生
      const randomIndex = Math.floor(Math.random() * students.length);
      const selectedStudent = students[randomIndex];

      console.log(`✅ 随机抽中：${selectedStudent.student_name} (${selectedStudent.student_id})`);

      res.json({
        success: true,
        message: '随机抽取成功',
        data: {
          student: selectedStudent,
          totalStudents: students.length
        }
      });

    } catch (err) {
      console.error('❌ 随机抽取失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '随机抽取失败：' + err.message,
        error: err.toString()
      });
    }
  });

  /**
   * POST /api/quiz/manual-select - 手动指定学生
   */
  app.post('/api/quiz/manual-select', async (req, res) => {
    console.log('\n========================================');
    console.log('🎯 手动指定学生');
    console.log('========================================\n');

    try {
      const {courseId, studentId} = req.body;

      if (!courseId || !studentId) {
        return res.status(400).json({
          success: false,
          message: '缺少课程 ID 或学生 ID 参数'
        });
      }

      // 验证学生是否在课程中
      const verifySql = `
        SELECT cs.sp_student_id              AS student_id,
               COALESCE(st.name, '未知学生') AS student_name
        FROM course_students cs
               LEFT JOIN sp_students st ON cs.sp_student_id = st.student_id
        WHERE cs.sp_course_id = '${courseId}'
          AND cs.sp_student_id = '${studentId}'
          AND cs.state = 1
      `;

      const student = await db._evalSync(verifySql);

      if (!student || student.length === 0) {
        return res.status(404).json({
          success: false,
          message: '该学生不在课程中'
        });
      }

      console.log(`✅ 手动指定：${student[0].student_name} (${student[0].student_id})`);

      res.json({
        success: true,
        message: '指定成功',
        data: {
          student: student[0]
        }
      });

    } catch (err) {
      console.error('❌ 指定学生失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '指定学生失败：' + err.message,
        error: err.toString()
      });
    }
  });

  /**
   * POST /api/quiz/adjust-score - 调整学生分数（加分/减分）
   */
  app.post('/api/quiz/adjust-score', async (req, res) => {
    console.log('\n========================================');
    console.log('💯 调整学生分数');
    console.log('========================================\n');

    try {
      const {quizId, studentId, adjustScore, reason} = req.body;

      if (!quizId || !studentId || adjustScore === undefined) {
        return res.status(400).json({
          success: false,
          message: '缺少必要参数'
        });
      }

      // 查找学生的抢答记录
      const answerSql = `
        SELECT *
        FROM quiz_student_answer
        WHERE quiz_id = '${quizId}'
          AND student_id = '${studentId}'
        ORDER BY submitted_at DESC LIMIT 1
      `;

      const answer = await db._evalSync(answerSql);

      if (!answer || answer.length === 0) {
        return res.status(404).json({
          success: false,
          message: '未找到该学生的抢答记录'
        });
      }

      const currentScore = answer[0].score || 0;
      const newScore = Math.max(0, currentScore + parseInt(adjustScore));
      const scoreChange = newScore - currentScore;

      // 更新分数
      const updateSql = `
        UPDATE quiz_student_answer
        SET score     = ${newScore},
            graded_at = NOW()
        WHERE id = '${answer[0].id}'
      `;

      await db._evalSync(updateSql);

      console.log(`✅ 分数调整：${answer[0].student_name} - 原分数：${currentScore}，调整：${scoreChange > 0 ? '+' : ''}${scoreChange}，新分数：${newScore}`);

      res.json({
        success: true,
        message: '分数调整成功',
        data: {
          studentName: answer[0].student_name,
          originalScore: currentScore,
          adjustedScore: scoreChange,
          newScore: newScore,
          reason: reason || ''
        }
      });

    } catch (err) {
      console.error('❌ 分数调整失败:', err);
      console.error('错误堆栈:', err.stack);
      res.status(500).json({
        success: false,
        message: '分数调整失败：' + err.message,
        error: err.toString()
      });
    }
  });
  app.post('/api/quiz/selection-score', async (req, res) => {
    console.log('\n========================================');
    console.log('🎯 记录抽选加分');
    console.log('========================================\n');

    try {
      const {courseId, studentId, studentName, type, score, reason} = req.body;

      if (!courseId || !studentId || score === undefined) {
        return res.status(400).json({
          success: false,
          message: '缺少必要参数'
        });
      }

      const recordId = `selection_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

      const insertSql = `        INSERT INTO quiz_selection_record (id, course_id, student_id, student_name,
                                                                    type, score, reason, create_time)
                                 VALUES ('${recordId}',
                                         '${courseId}',
                                         '${studentId}',
                                         '${(studentName || '').replace(/'/g, "\\'")}',
                                         '${type || 'random'}',
                                         ${parseInt(score) || 0},
                                         '${(reason || '').replace(/'/g, "\\'")}',
                                         NOW())
      `;

      console.log('执行 SQL:', insertSql);

      await new Promise((resolve, reject) => {
        db._eval(insertSql, (result) => {
          if (result.errorMsg) {
            console.error('❌ SQL 执行错误:', result.errorMsg);
            reject(new Error(result.errorMsg));
          } else {
            console.log('✅ 插入成功:', result);
            resolve(result);
          }
        });
      });

      console.log(`✅ 记录成功：${studentName} ${score >= 0 ? '+' : ''}${score}分`);

      res.json({
        success: true,
        message: '记录成功',
        data: {
          id: recordId,
          courseId,
          studentId,
          studentName,
          score,
          type
        }
      });

    } catch (err) {
      console.error('❌ 记录抽选加分失败:', err);
      res.status(500).json({
        success: false,
        message: '记录失败：' + err.message
      });
    }
  });


  app.get('/api/quiz/:id', async (req, res) => {
    console.log('\n========================================');
    console.log('📋 获取抢答详情');
    console.log('========================================\n');

    try {
      const { id } = req.params;
      const sql = `SELECT * FROM quiz WHERE id = '${id}'`;
      const quizData = await db._evalSync(sql);

      if (!quizData || quizData.length === 0) {
        return res.status(404).json({
          success: false,
          message: '抢答不存在'
        });
      }

      const quiz = quizData[0];

      // 安全处理返回的数据
      const safeQuiz = {
        id: quiz.id,
        title: safeString(quiz.title),
        content: safeString(quiz.content),
        options: quiz.options,
        correct_answer: safeString(quiz.correct_answer),
        countdown: quiz.countdown,
        score: quiz.score,
        status: quiz.status,
        created_at: quiz.created_at,
        started_at: quiz.started_at,
        ended_at: quiz.ended_at,
        score_mode: quiz.score_mode,
        answer_type: quiz.answer_type,
        course_id: quiz.course_id,
        is_paused: quiz.is_paused,
        remaining_time: quiz.remaining_time
      };

      res.json({
        success: true,
        data: safeQuiz
      });
    } catch (err) {
      console.error('获取抢答详情失败:', err);
      res.status(500).json({
        success: false,
        message: '获取抢答详情失败：' + err.message
      });
    }
  });
  /**
   * GET /api/quiz/score-board - 获取学生分数排行榜
   */


  console.log('\n✅ 所有接口已注册完成:');
  console.log('   POST http://localhost:3001/api/quiz/publish');
  console.log('   POST http://localhost:3001/api/quiz/start');
  console.log('   POST http://localhost:3001/api/quiz/submit');
  console.log('   POST http://localhost:3001/api/quiz/end');
  console.log('   POST http://localhost:3001/api/quiz/clear-course-data');
  console.log('   POST http://localhost:3001/api/quiz/selection-score');
  console.log('   POST http://localhost:3001/api/quiz/update-selection-score');
  console.log('   GET  http://localhost:3001/api/quiz/selection-records');
  console.log('   GET  http://localhost:3001/api/quiz/score-board');
  console.log('   GET  http://localhost:3001/api/quiz/:quizId/answers');
  console.log('   GET  http://localhost:3001/api/quiz/list');
  console.log('   GET  http://localhost:3001/api/quiz/active');
  console.log('   GET  http://localhost:3001/api/quiz/course-students');
  console.log('   POST http://localhost:3001/api/quiz/random-select');
  console.log('   POST http://localhost:3001/api/quiz/manual-select');
  console.log('   POST http://localhost:3001/api/quiz/adjust-score');
  console.log('   POST http://localhost:3001/api/quiz/pause-countdown');
  console.log('   POST http://localhost:3001/api/quiz/resume-countdown');

  console.log('========================================\n');

};