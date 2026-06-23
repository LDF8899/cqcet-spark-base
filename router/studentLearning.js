// 学生学习情况查询接口（教师端）
module.exports = function (app, models, $, db, nm) {
  
  // 1. 概览页面 - 获取课程学习统计
  app.get('/v1/students/learning-overview', async function (req, res) {
    try {
      const { sp_course_id } = req.query;
      
      if (!sp_course_id) {
        return res.status(400).json({ code: 400, message: '缺少sp_course_id参数' });
      }

      // 1. 获取课程所有学生
      const courseStudents = await models.course_students.listSync({
        sp_course_id,
        state: 1
      });
      const studentRows = Array.isArray(courseStudents.rows) ? courseStudents.rows : courseStudents;
      const studentIds = studentRows.map(s => s.sp_student_id);
      
      if (studentIds.length === 0) {
        return res.json({
          code: 200,
          data: {
            statistics: {
              video_learning: {
                avg_progress: 0,
                total_videos: 0,
                student_count: 0
              },
              document_learning: {
                avg_progress: 0,
                total_documents: 0,
                student_count: 0
              },
              practice: {
                avg_progress: 0,
                total_required: 0,
                total_completed: 0,
                level2_chapters: 0,
                student_count: 0,
                avg_score: 0
              },
              ai_qa: {
                total_conversations: 0,
                total_tokens: 0,
                user_query_tokens: 0,
                ai_response_tokens: 0,
                avg_tokens_per_student: 0
              }
            },
            students: []
          }
        });
      }

      // 2. 获取所有课程资料（视频和文档）
      const materials = await models.sp_chapter_material.listSync({ sp_course_id });
      const materialRows = Array.isArray(materials.rows) ? materials.rows : materials;
      
      // 区分视频和文档
      const videoTypes = ['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm'];
      const videos = materialRows.filter(m => videoTypes.includes(String(m.type).toLowerCase()));
      const documents = materialRows.filter(m => !videoTypes.includes(String(m.type).toLowerCase()));

      // 3. 获取所有学生的学习记录
      const learningRecords = await models.sp_students_material_record.listSync({
        sp_course_id,
        sp_students_id: { $in: studentIds }
      });
      const recordRows = Array.isArray(learningRecords.rows) ? learningRecords.rows : learningRecords;

      // 4. 获取二级章节（用于自主练习统计）
      const chapters = await models.sp_chapter.listSync({
        sp_course_id,
        type: '2',  // 二级章节
        status: 1
      });
      const chapterRows = Array.isArray(chapters.rows) ? chapters.rows : chapters;
      const level2ChapterCount = chapterRows.length;
      
      // 每个二级章节需要完成3次练习，所以总需求 = 二级章节数 × 3
      const totalPracticeRequired = level2ChapterCount * 3;
      
      // 5. 获取自主练习记录（type=6）- 注意：这里查询所有学生的自主练习用于统计
      const practices = await models.sp_practice.listSync({
        sp_course_id,
        type: '6',
        state: 1
      });
      const practiceRows = Array.isArray(practices.rows) ? practices.rows : practices;
      
      const practiceRecords = await models.sp_practice_record.listSync({
        sp_practice_id: { $in: practiceRows.map(p => p.id) },
        sp_students_id: { $in: studentIds }
      });
      const practiceRecordRows = Array.isArray(practiceRecords.rows) ? practiceRecords.rows : practiceRecords;

      // 6. 获取学生信息
      const students = await models.sp_students.listSync({
        student_id: { $in: studentIds },
        state: 1
      });
      const studentInfoRows = Array.isArray(students.rows) ? students.rows : students;
      const studentMap = {};
      studentInfoRows.forEach(s => {
        studentMap[s.student_id] = s;
      });

      // 7. 统计每个学生的学习情况
      const studentLearningData = studentIds.map(studentId => {
        const studentInfo = studentMap[studentId] || { student_id: studentId, name: '未知' };
        
        // 视频学习统计
        const studentVideoRecords = recordRows.filter(r => 
          r.sp_students_id === studentId && 
          videos.some(v => v.id === r.sp_chapter_material_id)
        );
        const videoCompleted = studentVideoRecords.filter(r => r.learning_status === 2).length;
        const videoInProgress = studentVideoRecords.filter(r => r.learning_status === 1).length;
        const videoNotStarted = videos.length - studentVideoRecords.length;
        const videoProgress = videos.length > 0 ? Math.round((videoCompleted / videos.length) * 100) : 0;

        // 文档学习统计
        const studentDocRecords = recordRows.filter(r => 
          r.sp_students_id === studentId && 
          documents.some(d => d.id === r.sp_chapter_material_id)
        );
        const docCompleted = studentDocRecords.filter(r => r.learning_status === 2).length;
        const docInProgress = studentDocRecords.filter(r => r.learning_status === 1).length;
        const docNotStarted = documents.length - studentDocRecords.length;
        const docProgress = documents.length > 0 ? Math.round((docCompleted / documents.length) * 100) : 0;

        // 自主练习统计：统计有答题记录的练习数量
        const studentCreatedPractices = practiceRows.filter(p => p.create_by === studentId);
        
        // 统计有答题记录的练习ID集合
        const practicesWithRecords = new Set(
          practiceRecordRows
            .filter(r => r.sp_students_id === studentId)
            .map(r => r.sp_practice_id)
        );
        
        // 已完成的练习数 = 学生创建的练习中，有答题记录的数量
        const completedPracticeCount = studentCreatedPractices.filter(p => 
          practicesWithRecords.has(p.id)
        ).length;
        
        // 调试日志
        console.log(`学生 ${studentId}:`);
        console.log(`  - 创建的练习: ${studentCreatedPractices.length}`);
        console.log(`  - 已完成（有记录）: ${completedPracticeCount}`);
        console.log(`  - 总需求: ${totalPracticeRequired}`);
        
        // 进度 = 已完成练习数 / (二级章节数 × 3)
        const practiceProgress = totalPracticeRequired > 0 
          ? Math.round((completedPracticeCount / totalPracticeRequired) * 100) 
          : 0;

        return {
          student_id: studentId,
          student_name: studentInfo.name,
          college: studentInfo.college || '',
          video: {
            total: videos.length,
            completed: videoCompleted,
            inProgress: videoInProgress,
            notStarted: videoNotStarted,
            progress: videoProgress
          },
          document: {
            total: documents.length,
            completed: docCompleted,
            inProgress: docInProgress,
            notStarted: docNotStarted,
            progress: docProgress
          },
          practice: {
            total_required: totalPracticeRequired,  // 总需求 = 二级章节数×3
            completed_count: completedPracticeCount,  // 已完成的练习数
            progress: practiceProgress
          },
          overall_progress: Math.round((videoProgress + docProgress + practiceProgress) / 3)
        };
      });

      // 8. 计算平均进度
      const studentCount = studentLearningData.length;
      const avgVideoProgress = studentCount > 0 
        ? Math.round(studentLearningData.reduce((sum, s) => sum + s.video.progress, 0) / studentCount) 
        : 0;
      const avgDocProgress = studentCount > 0 
        ? Math.round(studentLearningData.reduce((sum, s) => sum + s.document.progress, 0) / studentCount) 
        : 0;
      const avgPracticeProgress = studentCount > 0
        ? Math.round(studentLearningData.reduce((sum, s) => sum + s.practice.progress, 0) / studentCount)
        : 0;
      
      // 计算总完成的练习数
      const totalPracticeCompleted = studentLearningData.reduce((sum, s) => sum + s.practice.completed_count, 0);

      // 转换学生数据格式以匹配前端
      const formattedStudents = studentLearningData.map(student => ({
        student_id: student.student_id,
        student_name: student.student_name,
        college: student.college,
        video_progress: student.video.progress,
        document_progress: student.document.progress,
        practice_progress: student.practice.progress,  // 自主练习进度（百分比）
        practice_completed: student.practice.completed_count,  // 已完成练习数
        practice_required: student.practice.total_required,  // 需要完成的总数
        practice_avg_score: 0,  // TODO: 从sp_practice_grade计算
        ai_qa_count: 0,  // TODO: 对接Python服务
        ai_tokens: 0  // TODO: 对接Python服务
      }));

      res.json({
        code: 200,
        data: {
          statistics: {
            video_learning: {
              avg_progress: avgVideoProgress,  // 平均进度（主要显示）
              total_videos: videos.length,
              student_count: studentCount
            },
            document_learning: {
              avg_progress: avgDocProgress,  // 平均进度（主要显示）
              total_documents: documents.length,
              student_count: studentCount
            },
            practice: {
              avg_progress: avgPracticeProgress,  // 平均进度（主要显示）
              total_required: totalPracticeRequired,  // 每人需要完成的练习数
              total_completed: totalPracticeCompleted,  // 所有学生总共完成的练习数
              level2_chapters: level2ChapterCount,  // 二级章节数
              student_count: studentCount,
              avg_score: 0  // TODO: 从sp_practice_grade计算
            },
            ai_qa: {
              total_conversations: 0,  // TODO: 对接Python服务
              total_tokens: 0,
              user_query_tokens: 0,
              ai_response_tokens: 0,
              avg_tokens_per_student: 0
            }
          },
          students: formattedStudents
        }
      });

    } catch (err) {
      console.error('获取学习概览失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 2. 概览页面 - 获取学习分布数据（用于图表）
  app.get('/v1/students/learning-distribution', async function (req, res) {
    try {
      const { sp_course_id, type } = req.query; // type: video, document, practice
      
      if (!sp_course_id || !type) {
        return res.status(400).json({ code: 400, message: '缺少参数' });
      }

      // 获取课程所有学生
      const courseStudents = await models.course_students.listSync({
        sp_course_id,
        state: 1
      });
      const studentRows = Array.isArray(courseStudents.rows) ? courseStudents.rows : courseStudents;
      const studentIds = studentRows.map(s => s.sp_student_id);

      // 用于存储每个学生的进度百分比
      const studentProgressList = [];

      if (type === 'video' || type === 'document') {
        const materials = await models.sp_chapter_material.listSync({ sp_course_id });
        const materialRows = Array.isArray(materials.rows) ? materials.rows : materials;
        
        const videoTypes = ['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm'];
        const targetMaterials = type === 'video' 
          ? materialRows.filter(m => videoTypes.includes(String(m.type).toLowerCase()))
          : materialRows.filter(m => !videoTypes.includes(String(m.type).toLowerCase()));

        const learningRecords = await models.sp_students_material_record.listSync({
          sp_course_id,
          sp_students_id: { $in: studentIds }
        });
        const recordRows = Array.isArray(learningRecords.rows) ? learningRecords.rows : learningRecords;

        studentIds.forEach(studentId => {
          const studentRecords = recordRows.filter(r => 
            r.sp_students_id === studentId && 
            targetMaterials.some(m => m.id === r.sp_chapter_material_id)
          );
          
          const completed = studentRecords.filter(r => r.learning_status === 2).length;
          const progress = targetMaterials.length > 0 
            ? Math.round((completed / targetMaterials.length) * 100) 
            : 0;
          studentProgressList.push(progress);
        });
      } else if (type === 'practice') {
        const practices = await models.sp_practice.listSync({
          sp_course_id,
          type: '6',
          state: 1
        });
        const practiceRows = Array.isArray(practices.rows) ? practices.rows : practices;
        
        const practiceRecords = await models.sp_practice_record.listSync({
          sp_practice_id: { $in: practiceRows.map(p => p.id) },
          sp_students_id: { $in: studentIds }
        });
        const practiceRecordRows = Array.isArray(practiceRecords.rows) ? practiceRecords.rows : practiceRecords;

        studentIds.forEach(studentId => {
          let completed = 0;
          practiceRows.forEach(practice => {
            const records = practiceRecordRows.filter(r => 
              r.sp_students_id === studentId && r.sp_practice_id === practice.id
            );
            if (records.length >= 3) {
              completed++;
            }
          });
          const progress = practiceRows.length > 0 
            ? Math.round((completed / practiceRows.length) * 100) 
            : 0;
          studentProgressList.push(progress);
        });
      }

      // 按进度区间分组统计
      const ranges = [
        { range: '0-20%', min: 0, max: 20, count: 0 },
        { range: '21-40%', min: 21, max: 40, count: 0 },
        { range: '41-60%', min: 41, max: 60, count: 0 },
        { range: '61-80%', min: 61, max: 80, count: 0 },
        { range: '81-100%', min: 81, max: 100, count: 0 }
      ];

      studentProgressList.forEach(progress => {
        const rangeItem = ranges.find(r => progress >= r.min && progress <= r.max);
        if (rangeItem) {
          rangeItem.count++;
        }
      });

      const distribution = ranges.map(r => ({
        range: r.range,
        count: r.count
      }));

      res.json({ 
        code: 200, 
        data: { distribution } 
      });

    } catch (err) {
      console.error('获取学习分布失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 3. 详情页面 - 视频学习
  app.get('/v1/students/:student_id/video-learning', async function (req, res) {
    try {
      const { student_id } = req.params;
      const { sp_course_id } = req.query;
      
      if (!sp_course_id) {
        return res.status(400).json({ code: 400, message: '缺少sp_course_id参数' });
      }

      // 1. 获取所有视频资料
      const materials = await models.sp_chapter_material.listSync({ sp_course_id });
      const materialRows = Array.isArray(materials.rows) ? materials.rows : materials;
      
      const videoTypes = ['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm'];
      const videos = materialRows.filter(m => videoTypes.includes(String(m.type).toLowerCase()));

      // 2. 获取学生的学习记录
      const learningRecords = await models.sp_students_material_record.listSync({
        sp_course_id,
        sp_students_id: student_id
      });
      const recordRows = Array.isArray(learningRecords.rows) ? learningRecords.rows : learningRecords;

      // 3. 获取章节信息
      const chapters = await models.sp_chapter.listSync({ sp_course_id });
      const chapterRows = Array.isArray(chapters.rows) ? chapters.rows : chapters;
      const chapterMap = {};
      chapterRows.forEach(c => {
        chapterMap[c.id] = c;
      });

      // 4. 获取章节资料关联
      const relations = await models.sp_chapter_material_relation.listSync({ sp_course_id });
      const relationRows = Array.isArray(relations.rows) ? relations.rows : relations;

      // 5. 按章节组织数据
      const chapterData = {};
      
      videos.forEach(video => {
        // 找到该视频所属章节
        const relation = relationRows.find(r => r.sp_chapter_material_id === video.id);
        const chapterId = relation ? relation.sp_chapter_id : null;
        const chapter = chapterId ? chapterMap[chapterId] : null;
        const chapterName = chapter ? chapter.name : '未分类';
        
        if (!chapterData[chapterId || 'unknown']) {
          chapterData[chapterId || 'unknown'] = {
            chapter_id: chapterId,
            chapter_name: chapterName,
            videos: []
          };
        }

        // 查找该视频的学习记录
        const record = recordRows.find(r => r.sp_chapter_material_id === video.id);
        
        chapterData[chapterId || 'unknown'].videos.push({
          material_id: video.id,
          material_name: video.name,
          material_type: video.type,
          learning_status: record ? record.learning_status : 0, // 0未开始, 1进行中, 2已完成
          progress: record ? (record.progress || 0) : 0, // 0-1 小数
          learn_count: record ? (record.learn_count || 0) : 0,
          last_watch_time: record ? record.last_watch_time : null,
          complete_time: record ? record.complete_time : null
        });
      });

      // 6. 统计
      const completed = videos.filter(v => {
        const record = recordRows.find(r => r.sp_chapter_material_id === v.id);
        return record && record.learning_status === 2;
      }).length;
      
      const inProgress = videos.filter(v => {
        const record = recordRows.find(r => r.sp_chapter_material_id === v.id);
        return record && record.learning_status === 1;
      }).length;
      
      const notStarted = videos.length - recordRows.filter(r => 
        videos.some(v => v.id === r.sp_chapter_material_id)
      ).length;

      res.json({
        code: 200,
        data: {
          statistics: {
            total: videos.length,
            completed,
            inProgress,
            notStarted,
            progress: videos.length > 0 ? Math.round((completed / videos.length) * 100) : 0
          },
          chapters: Object.values(chapterData)
        }
      });

    } catch (err) {
      console.error('获取视频学习详情失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 4. 详情页面 - 文档学习
  app.get('/v1/students/:student_id/document-learning', async function (req, res) {
    try {
      const { student_id } = req.params;
      const { sp_course_id } = req.query;
      
      if (!sp_course_id) {
        return res.status(400).json({ code: 400, message: '缺少sp_course_id参数' });
      }

      // 1. 获取所有文档资料
      const materials = await models.sp_chapter_material.listSync({ sp_course_id });
      const materialRows = Array.isArray(materials.rows) ? materials.rows : materials;
      
      const videoTypes = ['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm'];
      const documents = materialRows.filter(m => !videoTypes.includes(String(m.type).toLowerCase()));

      // 2. 获取学生的学习记录
      const learningRecords = await models.sp_students_material_record.listSync({
        sp_course_id,
        sp_students_id: student_id
      });
      const recordRows = Array.isArray(learningRecords.rows) ? learningRecords.rows : learningRecords;

      // 3. 获取章节信息
      const chapters = await models.sp_chapter.listSync({ sp_course_id });
      const chapterRows = Array.isArray(chapters.rows) ? chapters.rows : chapters;
      const chapterMap = {};
      chapterRows.forEach(c => {
        chapterMap[c.id] = c;
      });

      // 4. 获取章节资料关联
      const relations = await models.sp_chapter_material_relation.listSync({ sp_course_id });
      const relationRows = Array.isArray(relations.rows) ? relations.rows : relations;

      // 5. 按章节组织数据
      const chapterData = {};
      
      documents.forEach(doc => {
        const relation = relationRows.find(r => r.sp_chapter_material_id === doc.id);
        const chapterId = relation ? relation.sp_chapter_id : null;
        const chapter = chapterId ? chapterMap[chapterId] : null;
        const chapterName = chapter ? chapter.name : '未分类';
        
        if (!chapterData[chapterId || 'unknown']) {
          chapterData[chapterId || 'unknown'] = {
            chapter_id: chapterId,
            chapter_name: chapterName,
            documents: []
          };
        }

        const record = recordRows.find(r => r.sp_chapter_material_id === doc.id);
        
        chapterData[chapterId || 'unknown'].documents.push({
          material_id: doc.id,
          material_name: doc.name,
          material_type: doc.type,
          learning_status: record ? record.learning_status : 0,
          progress: record ? (record.progress || 0) : 0,
          learn_count: record ? (record.learn_count || 0) : 0,
          complete_time: record ? record.complete_time : null
        });
      });

      // 6. 统计
      const completed = documents.filter(d => {
        const record = recordRows.find(r => r.sp_chapter_material_id === d.id);
        return record && record.learning_status === 2;
      }).length;
      
      const inProgress = documents.filter(d => {
        const record = recordRows.find(r => r.sp_chapter_material_id === d.id);
        return record && record.learning_status === 1;
      }).length;
      
      const notStarted = documents.length - recordRows.filter(r => 
        documents.some(d => d.id === r.sp_chapter_material_id)
      ).length;

      res.json({
        code: 200,
        data: {
          statistics: {
            total: documents.length,
            completed,
            inProgress,
            notStarted,
            progress: documents.length > 0 ? Math.round((completed / documents.length) * 100) : 0
          },
          chapters: Object.values(chapterData)
        }
      });

    } catch (err) {
      console.error('获取文档学习详情失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 5. 详情页面 - 自主练习
  app.get('/v1/students/:student_id/practice-records', async function (req, res) {
    try {
      const { student_id } = req.params;
      const { sp_course_id } = req.query;
      
      if (!sp_course_id) {
        return res.status(400).json({ code: 400, message: '缺少sp_course_id参数' });
      }

      // 1. 查询 type=2 的章节数量，计算练习要求总数
      const level2Chapters = await models.sp_chapter.listSync({
        sp_course_id,
        type: 2,
        state: 1
      });
      const level2ChapterRows = Array.isArray(level2Chapters.rows) ? level2Chapters.rows : level2Chapters;
      const totalRequired = level2ChapterRows.length * 3;  // 每个type=2章节要求做3次练习

      // 2. 获取该学生创建的自主练习（type=6）
      const practices = await models.sp_practice.listSync({
        sp_course_id,
        type: '6',
        state: 1,
        create_by: student_id  // 只查询该学生创建的自主练习
      });
      const practiceRows = Array.isArray(practices.rows) ? practices.rows : practices;
      
      // console.log(`学生 ${student_id} 创建的自主练习数量:`, practiceRows.length);
      // console.log('自主练习详情:', practiceRows.map(p => ({ id: p.id, name: p.name, chapter_id: p.sp_chapter_id })));

      // 2. 获取学生的练习记录
      const practiceRecords = await models.sp_practice_record.listSync({
        sp_practice_id: { $in: practiceRows.map(p => p.id) },
        sp_students_id: student_id
      });
      const recordRows = Array.isArray(practiceRecords.rows) ? practiceRecords.rows : practiceRecords;

      // 3. 获取判题记录
      const grades = await models.sp_practice_grade.listSync({
        sp_practice_id: { $in: practiceRows.map(p => p.id) },
        sp_students_id: student_id
      });
      const gradeRows = Array.isArray(grades.rows) ? grades.rows : grades;

      // 4. 获取章节信息
      const chapters = await models.sp_chapter.listSync({ sp_course_id });
      const chapterRows = Array.isArray(chapters.rows) ? chapters.rows : chapters;
      const chapterMap = {};
      chapterRows.forEach(c => {
        chapterMap[c.id] = c;
      });

      // 5. 按章节组织数据
      const chapterData = {};
      
      // ✅ 首先初始化所有 type=2 的章节（确保所有章节都会显示）
      level2ChapterRows.forEach(chapter => {
        chapterData[chapter.id] = {
          chapter_id: chapter.id,
          chapter_name: chapter.name,
          practices: []
        };
      });
      
      // 然后将练习填充到对应的章节中
      practiceRows.forEach(practice => {
        const chapterId = practice.sp_chapter_id;
        const chapter = chapterId ? chapterMap[chapterId] : null;
        
        // ✅ 只将 type=2 章节的练习添加到章节数据中
        // type=3 的练习不显示在章节列表中，但仍然参与统计
        // ⚠️ 注意：type 可能是字符串或数字，使用 == 进行比较
        if (chapter && chapter.type == 2) {
          // type=2 的章节一定已经在 chapterData 中初始化过了
          if (!chapterData[chapterId]) {
            console.error(`❌ 异常：type=2 章节 ${chapterId} 未在 chapterData 中初始化`);
          }
        } else {
          // type=3 或其他类型的章节，不显示在章节列表中
          // 但后续仍然会参与统计
        }

        // 获取该练习的所有记录
        const practiceRecordList = recordRows.filter(r => r.sp_practice_id === practice.id);
        
        // 计算每次练习的分数
        const attempts = practiceRecordList.map(record => {
          // 获取该记录的判题详情
          const recordGrades = gradeRows.filter(g => g.sp_practice_id === practice.id);
          const totalScore = recordGrades.reduce((sum, g) => sum + (parseFloat(g.grade) || 0), 0);
          const correctCount = recordGrades.filter(g => g.res === 1).length;
          const totalCount = recordGrades.length;
          
          return {
            record_id: record.id,
            score: totalScore,
            correct_count: correctCount,
            total_count: totalCount,
            accuracy: totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0,
            submit_time: record.createTime || record.updateTime,
            status: record.state === 2 ? '已完成' : '进行中'
          };
        });

        // 按分数排序，取最高的三次计算平均分
        const sortedAttempts = [...attempts].sort((a, b) => b.score - a.score);
        const topThree = sortedAttempts.slice(0, 3);
        const bestThreeAvg = topThree.length > 0 
          ? topThree.reduce((sum, a) => sum + a.score, 0) / topThree.length 
          : 0;

        // 判断是否完成（只要有答题记录就算完成）
        const isCompleted = attempts.length > 0;

        const practiceData = {
          practice_id: practice.id,
          practice_name: practice.name,
          total_score: practice.total_score || 100,
          attempts: attempts, // 所有尝试记录
          attempt_count: attempts.length,
          best_three_avg: Math.round(bestThreeAvg * 100) / 100, // 保留两位小数
          is_completed: isCompleted,
          status: isCompleted ? '已完成' : (attempts.length > 0 ? '进行中' : '未开始')
        };

        // 只将 type=2 章节的练习添加到章节列表中
        // ⚠️ 注意：type 可能是字符串或数字，使用 == 进行比较
        if (chapter && chapter.type == 2 && chapterData[chapterId]) {
          chapterData[chapterId].practices.push(practiceData);
        }
      });

      // 6. 统计（统计所有练习，包括 type=3）
      // ✅ 从 practiceRows 重新计算统计数据，而不是从 chapterData 中获取
      // 因为 chapterData 只包含 type=2 章节的练习
      const allPracticesForStats = practiceRows.map(practice => {
        const practiceRecordList = recordRows.filter(r => r.sp_practice_id === practice.id);
        const attempts = practiceRecordList.map(record => {
          const recordGrades = gradeRows.filter(g => g.sp_practice_id === practice.id);
          const totalScore = recordGrades.reduce((sum, g) => sum + (parseFloat(g.grade) || 0), 0);
          return { score: totalScore };
        });
        const sortedAttempts = [...attempts].sort((a, b) => b.score - a.score);
        const topThree = sortedAttempts.slice(0, 3);
        const bestThreeAvg = topThree.length > 0 
          ? topThree.reduce((sum, a) => sum + a.score, 0) / topThree.length 
          : 0;
        const isCompleted = attempts.length > 0;
        
        return {
          is_completed: isCompleted,
          attempt_count: attempts.length,
          best_three_avg: bestThreeAvg
        };
      });

      const completed = allPracticesForStats.filter(p => p.is_completed).length;
      const inProgress = allPracticesForStats.filter(p => !p.is_completed && p.attempt_count > 0).length;
      const notStarted = allPracticesForStats.filter(p => p.attempt_count === 0).length;
      
      // 计算总平均分（基于所有已完成的练习）
      const avgScore = completed > 0 
        ? allPracticesForStats.filter(p => p.is_completed).reduce((sum, p) => sum + p.best_three_avg, 0) / completed
        : 0;

      res.json({
        code: 200,
        data: {
          statistics: {
            total: practiceRows.length,            // 学生创建的练习数
            total_required: totalRequired,          // 要求完成的练习数（type=2章节数×3）
            completed,                              // 已完成的练习数（有答题记录）
            inProgress,
            notStarted,
            avgScore: Math.round(avgScore * 100) / 100
          },
          chapters: Object.values(chapterData)
        }
      });

    } catch (err) {
      console.error('获取自主练习详情失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  // 6. 详情页面 - AI问答记录（代理Python服务）
  app.get('/v1/students/:student_id/ai-conversations', async function (req, res) {
    try {
      const { student_id } = req.params;
      const { sp_course_id, page = 1, pageSize = 10, search } = req.query;
      
      if (!sp_course_id) {
        return res.status(400).json({ code: 400, message: '缺少sp_course_id参数' });
      }

      // TODO: 调用Python服务获取AI对话记录
      // 这里需要确认Python服务的接口路径
      
      // 暂时返回模拟数据结构
      res.json({
        code: 200,
        data: {
          conversations: [],
          total: 0,
          statistics: {
            total_conversations: 0,
            total_tokens: 0,
            user_tokens: 0, // 学生提问Token
            ai_tokens: 0,   // AI回复Token
            avg_tokens: 0
          },
          page: parseInt(page),
          pageSize: parseInt(pageSize)
        },
        message: 'Python服务接口待对接'
      });

    } catch (err) {
      console.error('获取AI对话记录失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

};

