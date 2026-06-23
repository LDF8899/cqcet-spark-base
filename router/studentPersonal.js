// 学生个人中心 API - 学习情况、知识掌握度、课程总分
module.exports = function (app, models, $, db, nm) {

    // 🔧 引入章节进度计算模块
    const chapterProgressModule = require('./chapterProgress');
    chapterProgressModule(app, models, $, db, nm);

    // 🔧 引入 chapter 模块以使用 student_chapter 函数
    const chapterModule = require('./chapter');
    chapterModule(app, models, $, db, nm);

    /**
     * 获取学生所有课程的学习情况
     * GET /v1/student/personal/learning-courses
     * 参数：student_id - 学生学号
     * 成绩规则：知识点掌握度50% + 自主练习正确率20% + 签到5% + 自主答题5% + 作业完成20%
     */
    app.get('/v1/student/personal/learning-courses', async function (req, res) {
        try {
            const { student_id } = req.query;

            if (!student_id) {
                return res.status(400).json({ code: 400, message: '缺少 student_id 参数' });
            }

            // 1. 查询学生基本信息
            const student = await models.sp_students.findSync({ student_id: student_id, state: 1 });
            if (student.errorMsg || !student || (Array.isArray(student) && student.length === 0)) {
                return res.status(404).json({ code: 404, message: '学生不存在' });
            }
            const studentData = Array.isArray(student) ? student[0] : student;

            // 2. 查询学生关联的所有课程
            const courseStudents = await models.course_students.listSync({
                sp_student_id: student_id,
                state: 1
            });

            const courseList = Array.isArray(courseStudents) ? courseStudents : (courseStudents.rows || []);

            if (courseList.length === 0) {
                return res.json({
                    code: 200,
                    message: 'success',
                    data: {
                        student: {
                            student_id: studentData.student_id,
                            name: studentData.name,
                            college: studentData.college,
                            major: studentData.major
                        },
                        courses: [],
                        totalCourses: 0
                    }
                });
            }

            const courseIds = courseList.map(cs => cs.sp_course_id);

            // 3. 查询课程信息
            const courses = await models.sp_course.listSync({
                id: { $in: courseIds },
                state: 1
            }, {
                projection: { id: 1, name: 1, remark: 1, unitId: 1 }
            });

            const courseArray = Array.isArray(courses) ? courses : (courses.rows || []);

            // 4. 🔧 实时计算每门课程的进度和掌握度
            console.log('🔧 开始实时计算课程进度 - 学生ID:', student_id, '课程数量:', courseArray.length);

            const coursesWithRealTimeData = [];

            for (const course of courseArray) {
                try {
                    // 4.1 获取章节进度（包含 courseProgress）
                    let courseProgress = 0;
                    let masteryDegree = 0;

                    try {
                        const progressResult = await chapterProgressModule.getChapterStudentProgress({
                            sp_course_id: course.id,
                            sp_students_id: student_id
                        });

                        if (progressResult && !progressResult.noChapters) {
                            courseProgress = progressResult.courseProgress || 0;
                            console.log(`  ✓ 课程 ${course.name} 完成度: ${courseProgress}%`);
                        } else {
                            console.log(`  ⚠ 课程 ${course.name} 没有章节数据`);
                        }
                    } catch (error) {
                        console.error(`  ✗ 获取课程 ${course.name} 进度失败:`, error.message);
                    }

                    // 4.2 获取知识点掌握度（使用 /v1/students/chapter 接口相同的方法）
                    try {
                        // 学生得分
                        let studentGrade = array2Object(await db._evalSync(`
                select avg(students_topic_grade.grade) as grade,sp_topic.sp_chapter_id from
                (SELECT avg(grade) as grade,sp_topic_id 
                FROM sp_practice_grade 
                where sp_students_id = '${student_id}' and state = 1
                group by sp_topic_id) as students_topic_grade
                left join sp_topic 
                on sp_topic.id = students_topic_grade.sp_topic_id
                where sp_topic.sp_course_id = '${course.id}'
                group by sp_topic.sp_chapter_id;`),
                            'sp_chapter_id')
                        // 知识点出题分
                        let chapterGrade = array2Object(await db._evalSync(`
                SELECT s_c.id sp_chapter_id, IFNULL(s_g.grade, 1) AS grade
                FROM sp_chapter AS s_c
                LEFT JOIN (
                    SELECT sp_topic.sp_chapter_id, AVG(practice_topic.grade) AS grade
                    FROM practice_topic
                    LEFT JOIN sp_topic ON sp_topic.id = practice_topic.sp_topic_id
                    LEFT JOIN sp_practice ON sp_practice.id = practice_topic.sp_practice_id
                    LEFT JOIN sp_practice_grade
                        ON sp_practice_grade.sp_practice_id = practice_topic.sp_practice_id
                        AND sp_practice_grade.sp_topic_id = practice_topic.sp_topic_id
                        AND sp_practice_grade.sp_students_id = '${student_id}'
                        AND sp_practice_grade.state = 1
                    WHERE sp_topic.sp_course_id = '${course.id}'
                        AND sp_practice.type IN ('0', '1', '2', '3', '6')
                        AND ((sp_practice.create_by = '${student_id}' AND sp_practice.type IN ('4', '6'))
                        OR sp_practice.type NOT IN ('4', '6'))
                        AND (sp_practice_grade.id IS NOT NULL OR sp_practice_grade.res = '-1')
                    GROUP BY sp_topic.sp_chapter_id
                ) AS s_g ON s_g.sp_chapter_id = s_c.id
                WHERE s_c.sp_course_id = '${course.id}' AND s_c.state = 1;`),
                            'sp_chapter_id')
                        let chapter = await models.sp_chapter.listSync({ sp_course_id: course.id }, { sort: { id: 1 } })
                        const chapterData = await computScore(chapter, studentGrade, chapterGrade)

                        if (chapterData && Array.isArray(chapterData)) {
                            // 找到根节点（type=1）的 score 作为掌握度
                            const rootNode = chapterData.find(node => node.type == 1);
                            if (rootNode && rootNode.score !== undefined) {
                                masteryDegree = rootNode.score;
                                console.log(`  ✓ 课程 ${course.name} 掌握度: ${masteryDegree}%`);
                            }
                        }
                    } catch (error) {
                        console.error(`  ✗ 获取课程 ${course.name} 掌握度失败:`, error.message);
                    }

                    // 4.3 获取各维度数据
                    const practiceStats = await getStudentPracticeStats(models, student_id, [course.id]);
                    const signInStats = await getStudentSignInStats(models, student_id, [course.id]);
                    const selfAnswerStats = await getStudentSelfAnswerStats(models, student_id, [course.id]);
                    const homeworkStats = await getStudentHomeworkStats(models, student_id, [course.id]);

                    const practiceAccuracy = practiceStats[course.id]?.accuracy || 0;
                    const signInScore = signInStats[course.id]?.score || 0;
                    const selfAnswerScore = selfAnswerStats[course.id]?.score || 0;
                    const homeworkCompletion = homeworkStats[course.id]?.completion || 0;

                    // 4.4 计算总分（与学生详情页一致）
                    // 🔧 修改：masteryDegree 已经是 0-100 的值，不需要除以 100
                    const mastery = masteryDegree;  // 已经是 0-100 的百分比
                    const completion = courseProgress;  // 已经是 0-100 的百分比

                    let totalScore = (mastery / 100) * 0.5 +
                        (practiceAccuracy / 100) * 0.2 +
                        (signInScore / 100) * 0.05 +
                        (selfAnswerScore / 100) * 0.05 +
                        (homeworkCompletion / 100) * 0.2;

                    totalScore = Math.min(100, Math.max(0, totalScore * 100));

                    coursesWithRealTimeData.push({
                        course_id: course.id,
                        course_name: course.name,
                        course_remark: course.remark || '',
                        completion_degree: Math.round((completion || 0) * 100) / 100,
                        mastery_degree: Math.round((mastery || 0) * 100) / 100,
                        practice_accuracy: Math.round((practiceAccuracy || 0) * 100) / 100,
                        sign_in_score: Math.round((signInScore || 0) * 100) / 100,
                        self_answer_score: Math.round((selfAnswerScore || 0) * 100) / 100,
                        homework_completion: Math.round((homeworkCompletion || 0) * 100) / 100,
                        total_score: Math.round(totalScore),
                        state: 1
                    });


                } catch (error) {
                    console.error(`处理课程 ${course.name} 失败:`, error);
                    // 即使出错也添加默认数据
                    coursesWithRealTimeData.push({
                        course_id: course.id,
                        course_name: course.name,
                        course_remark: course.remark || '',
                        completion_degree: 0,
                        mastery_degree: 0,
                        practice_accuracy: 0,
                        sign_in_score: 0,
                        self_answer_score: 0,
                        homework_completion: 0,
                        total_score: 0,
                        state: 1
                    });
                }
            }

            console.log('✅ 实时计算完成，返回', coursesWithRealTimeData.length, '门课程');

            res.json({
                code: 200,
                message: 'success',
                data: {
                    student: {
                        student_id: studentData.student_id,
                        name: studentData.name,
                        college: studentData.college,
                        major: studentData.major
                    },
                    courses: coursesWithRealTimeData,
                    totalCourses: coursesWithRealTimeData.length
                }
            });

        } catch (err) {
            console.error('获取学生学习情况失败:', err);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
        }
    });

    // 数组转对象辅助函数
    function array2Object(arr, key) {
        let obj = {}
        if (Array.isArray(arr)) {
            arr.forEach(item => {
                if (item && item[key]) {
                    obj[item[key]] = item
                }
            })
        }
        return obj
    }

    // 计算得分
    async function computScore(chapter, studentGrade, chapterGrade) {
        // 构建知识节点树
        let chapterObj = {} // 知识点对象
        let maxType = 0
        for (let i = 0; i < chapter.length; i++) {
            chapter[i].index = i
            chapterObj[chapter[i].id] = chapter[i]
            if (chapter[i].type > maxType) maxType = chapter[i].type
            chapter[i].totalGrade = chapterGrade[chapter[i].id]
            && chapterGrade[chapter[i].id].grade ? chapterGrade[chapter[i].id].grade : 0
            chapter[i].grade = studentGrade[chapter[i].id]
            && studentGrade[chapter[i].id].grade ? studentGrade[chapter[i].id].grade : 0
        }

        chapter.sort((a, b) => b.type - a.type)
        // 从叶子节点开始反向更新得分
        for (let i = 0; i < chapter.length; i++) {
            let parent = chapterObj[chapter[i].parent_id]
            if (parent) {
                parent.totalGrade += chapter[i].totalGrade
                parent.grade += chapter[i].grade
            }
        }
        chapter.sort((a, b) => {
            a.score = !a.totalGrade ? 0 : parseInt(a.grade / a.totalGrade * 100)
            a.score = a.score > 100 ? 100 : a.score
            return a.type - b.type
        })
        return chapter
    }


  /**
   * 获取学生知识掌握度分析
   * GET /v1/student/personal/mastery-analysis
   * 参数：student_id
   */
  app.get('/v1/student/personal/mastery-analysis', async function (req, res) {
    try {
      const { student_id } = req.query;

      if (!student_id) {
        return res.status(400).json({ code: 400, message: '缺少 student_id 参数' });
      }

      // 1. 先获取学生已选课程
      const courseStudents = await models.course_students.listSync({
        sp_student_id: student_id,
        state: 1
      });

      const courseList = Array.isArray(courseStudents) ? courseStudents : (courseStudents.rows || []);
      const courseIds = courseList.map(cs => cs.sp_course_id);

      if (courseIds.length === 0) {
        return res.json({
          code: 200,
          message: 'success',
          data: {
            average_mastery: 0,
            total_courses: 0,
            mastery_levels: {
              excellent: 0,
              good: 0,
              passed: 0,
              failed: 0
            },
            courses: []
          }
        });
      }

      const progressList = await models.sp_students_course_progress.listSync({
        sp_student_id: student_id,
        sp_course_id: { $in: courseIds },
        state: 1
      });

      const progressArray = Array.isArray(progressList) ? progressList : (progressList.rows || []);

      if (progressArray.length === 0) {
        return res.json({
          code: 200,
          message: 'success',
          data: {
            average_mastery: 0,
            total_courses: courseIds.length,
            mastery_levels: {
              excellent: 0,
              good: 0,
              passed: 0,
              failed: 0
            },
            courses: []
          }
        });
      }

      const courses = await models.sp_course.listSync({
        id: { $in: progressArray.map(p => p.sp_course_id) },
        state: 1
      }, {
        projection: { id: 1, name: 1 }
      });

      const courseArray = Array.isArray(courses) ? courses : (courses.rows || []);
      const courseNameMap = {};
      courseArray.forEach(c => {
        courseNameMap[c.id] = c.name;
      });

      let totalMastery = 0;
      const masteryLevels = {
        excellent: 0,
        good: 0,
        passed: 0,
        failed: 0
      };

      const coursesWithMastery = progressArray.map(p => {
        const mastery = parseFloat(p.mastery_degree) || 0;
        totalMastery += mastery;

        if (mastery >= 90) masteryLevels.excellent++;
        else if (mastery >= 80) masteryLevels.good++;
        else if (mastery >= 60) masteryLevels.passed++;
        else masteryLevels.failed++;

        return {
          course_id: p.sp_course_id,
          course_name: courseNameMap[p.sp_course_id] || p.course_name || '',
          mastery_degree: Math.round(mastery * 100) / 100
        };
      });

      const averageMastery = progressArray.length > 0 ? totalMastery / progressArray.length : 0;

      res.json({
        code: 200,
        message: 'success',
        data: {
          average_mastery: Math.round(averageMastery * 100) / 100,
          total_courses: progressArray.length,
          mastery_levels: masteryLevels,
          courses: coursesWithMastery
        }
      });

    } catch (err) {
      console.error('获取知识掌握度分析失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });

  /**
   * 获取学生学习总体统计
   * GET /v1/student/personal/stats
   * 参数：student_id
   */


    app.get('/v1/student/personal/stats', async function (req, res) {
        try {
            const { student_id } = req.query;

            if (!student_id) {
                return res.status(400).json({ code: 400, message: '缺少 student_id 参数' });
            }

            const courseStudents = await models.course_students.listSync({
                sp_student_id: student_id,
                state: 1
            });

            const courseList = Array.isArray(courseStudents) ? courseStudents : (courseStudents.rows || []);
            const courseCount = courseList.length;
            const courseIds = courseList.map(cs => cs.sp_course_id);

            if (courseIds.length === 0) {
                return res.json({
                    code: 200,
                    message: 'success',
                    data: {
                        total_courses: 0,
                        total_chapters: 0,
                        finished_chapters: 0,
                        total_study_hours: 0,
                        pending_homework: 0,
                        completed_homework: 0,
                        selection_answer_count: 0,
                        average_completion: 0,
                        average_mastery: 0,
                        total_score: 0
                    }
                });
            }

            const stats = {
                total_courses: courseCount,
                total_chapters: 0,
                finished_chapters: 0,
                total_study_hours: 0,
                pending_homework: 0,
                completed_homework: 0,
                quiz_answer_count: 0,
                selection_answer_count: 0,
                average_completion: 0,
                average_mastery: 0,
                total_score: 0
            };

            // 🔧 修改：实时计算每门课程的完成度和掌握度
            console.log('📊 统计概览 - 开始实时计算课程进度 - 学生ID:', student_id, '课程数量:', courseIds.length);

            const courses = await models.sp_course.listSync({
                id: { $in: courseIds },
                state: 1
            }, {
                projection: { id: 1, name: 1 }
            });

            const courseArray = Array.isArray(courses) ? courses : (courses.rows || []);
            let totalCompletion = 0;
            let totalMastery = 0;

            for (const course of courseArray) {
                try {
                    // 1. 获取完成度
                    let courseProgress = 0;
                    try {
                        const progressResult = await chapterProgressModule.getChapterStudentProgress({
                            sp_course_id: course.id,
                            sp_students_id: student_id
                        });
                        if (progressResult && !progressResult.noChapters) {
                            courseProgress = progressResult.courseProgress || 0;
                        }
                    } catch (error) {
                        console.error(`  ✗ 获取课程 ${course.name} 进度失败:`, error.message);
                    }

                    // 2. 获取掌握度
                    let masteryDegree = 0;
                    try {
                        let studentGrade = array2Object(await db._evalSync(`
                select avg(students_topic_grade.grade) as grade,sp_topic.sp_chapter_id from
                (SELECT avg(grade) as grade,sp_topic_id 
                FROM sp_practice_grade 
                where sp_students_id = '${student_id}' and state = 1
                group by sp_topic_id) as students_topic_grade
                left join sp_topic 
                on sp_topic.id = students_topic_grade.sp_topic_id
                where sp_topic.sp_course_id = '${course.id}'
                group by sp_topic.sp_chapter_id;`),
                            'sp_chapter_id')
                        let chapterGrade = array2Object(await db._evalSync(`
                SELECT s_c.id sp_chapter_id, IFNULL(s_g.grade, 1) AS grade
                FROM sp_chapter AS s_c
                LEFT JOIN (
                    SELECT sp_topic.sp_chapter_id, AVG(practice_topic.grade) AS grade
                    FROM practice_topic
                    LEFT JOIN sp_topic ON sp_topic.id = practice_topic.sp_topic_id
                    LEFT JOIN sp_practice ON sp_practice.id = practice_topic.sp_practice_id
                    LEFT JOIN sp_practice_grade
                        ON sp_practice_grade.sp_practice_id = practice_topic.sp_practice_id
                        AND sp_practice_grade.sp_topic_id = practice_topic.sp_topic_id
                        AND sp_practice_grade.sp_students_id = '${student_id}'
                        AND sp_practice_grade.state = 1
                    WHERE sp_topic.sp_course_id = '${course.id}'
                        AND sp_practice.type IN ('0', '1', '2', '3', '6')
                        AND ((sp_practice.create_by = '${student_id}' AND sp_practice.type IN ('4', '6'))
                        OR sp_practice.type NOT IN ('4', '6'))
                        AND (sp_practice_grade.id IS NOT NULL OR sp_practice_grade.res = '-1')
                    GROUP BY sp_topic.sp_chapter_id
                ) AS s_g ON s_g.sp_chapter_id = s_c.id
                WHERE s_c.sp_course_id = '${course.id}' AND s_c.state = 1;`),
                            'sp_chapter_id')
                        let chapter = await models.sp_chapter.listSync({ sp_course_id: course.id }, { sort: { id: 1 } })
                        const chapterData = await computScore(chapter, studentGrade, chapterGrade)

                        if (chapterData && Array.isArray(chapterData)) {
                            const rootNode = chapterData.find(node => node.type == 1);
                            if (rootNode && rootNode.score !== undefined) {
                                masteryDegree = rootNode.score;
                            }
                        }
                    } catch (error) {
                        console.error(`  ✗ 获取课程 ${course.name} 掌握度失败:`, error.message);
                    }

                    totalCompletion += courseProgress;
                    totalMastery += masteryDegree;

                    console.log(`  ✓ 课程 ${course.name}: 完成度=${courseProgress}%, 掌握度=${masteryDegree}%`);
                } catch (error) {
                    console.error(`处理课程 ${course.name} 失败:`, error);
                }
            }

            // 计算平均值
            if (courseArray.length > 0) {
                stats.average_completion = Math.round((totalCompletion / courseArray.length) * 100) / 100;
                stats.average_mastery = Math.round((totalMastery / courseArray.length) * 100) / 100;
                stats.total_score = Math.round((stats.average_mastery * 0.5 + stats.average_completion * 0.5));
            }

            console.log('✅ 统计概览 - 实时计算完成，平均完成度:', stats.average_completion, '平均掌握度:', stats.average_mastery);

            // 查询真实的章节数量和已完成章节数
            if (courseIds.length > 0) {
                try {
                    // 1. 查询所有章节
                    const allChaptersData = await models.sp_chapter.listSync({
                        sp_course_id: { $in: courseIds },
                        status: 1
                    });

                    const chapterArray = Array.isArray(allChaptersData) ? allChaptersData : (allChaptersData.rows || []);
                    stats.total_chapters = chapterArray.length;

                    // 2. 查询章节资料关联
                    const relations = await db._evalSync(`
              SELECT DISTINCT sp_chapter_id FROM sp_chapter_material_relation
              WHERE sp_course_id IN (${courseIds.map(id => `'${id}'`).join(',')})
              AND state = 1
            `);

                    const chapterIdsWithMaterials = new Set(relations.map(r => r.sp_chapter_id));

                    // 3. 查询学生已完成的学习资料
                    const completedMaterials = await db._evalSync(`
              SELECT DISTINCT sp_chapter_material_id FROM sp_students_material_record
              WHERE sp_students_id = '${student_id}'
              AND sp_course_id IN (${courseIds.map(id => `'${id}'`).join(',')})
              AND state = 1
              AND (learning_status = 2 OR progress >= 90)
            `);

                    const completedMaterialIds = new Set(completedMaterials.map(r => r.sp_chapter_material_id));

                    // 4. 查询学生已完成的作业（排除错题再练 type=4）

                    const allPractices = await models.sp_practice.listSync({
                        sp_course_id: { $in: courseIds },
                        state: 1
                    });

                    const practiceArray = Array.isArray(allPractices) ? allPractices : (allPractices.rows || []);

                    // 过滤掉错题再练（type=4）
                    const homeworkArray = practiceArray.filter(p => p.type !== '4' && p.type !== 4);

                    const practiceIds = homeworkArray.map(p => p.id);
                    const totalPractices = practiceIds.length;

                    let completedPracticeCount = 0;
                    if (practiceIds.length > 0) {
                        const completedRecords = await models.sp_practice_record.listSync({
                            sp_students_id: student_id,
                            sp_practice_id: { $in: practiceIds }
                        });

                        const recordsArray = Array.isArray(completedRecords)
                            ? completedRecords
                            : (completedRecords && completedRecords.rows ? completedRecords.rows : []);

                        const completedPracticeIds = new Set();
                        if (recordsArray.length > 0) {
                            recordsArray.forEach(record => {
                                if (record.sp_practice_id) {
                                    completedPracticeIds.add(record.sp_practice_id);
                                }
                            });
                        }
                        completedPracticeCount = completedPracticeIds.size;

                    }
                    stats.completed_homework = completedPracticeCount;
                    stats.pending_homework = totalPractices - completedPracticeCount;

                    // 5. 统计已完成章节数

                    const [relationsData, materialsData, recordsData] = await Promise.all([
                        db._evalSync(`
                SELECT * FROM sp_chapter_material_relation
                WHERE sp_course_id IN (${courseIds.map(id => `'${id}'`).join(',')})
                AND state = 1
              `),
                        db._evalSync(`
                SELECT * FROM sp_chapter_material
                WHERE sp_course_id IN (${courseIds.map(id => `'${id}'`).join(',')})
                AND state = 1
              `),
                        db._evalSync(`
                SELECT * FROM sp_students_material_record
                WHERE sp_students_id = '${student_id}'
                AND sp_course_id IN (${courseIds.map(id => `'${id}'`).join(',')})
                AND state = 1
              `)
                    ]);

                    const relationArray = Array.isArray(relationsData) ? relationsData : [];
                    const materialsArray = Array.isArray(materialsData) ? materialsData : [];
                    const recordsArrayForChapters = Array.isArray(recordsData) ? recordsData : [];

                    const chapterIdSet = new Set(chapterArray.map(c => String(c.id)));

                    const chapterToMaterialIds = {};
                    relationArray.forEach(rel => {
                        const chapterId = String(rel.sp_chapter_id);
                        const materialId = String(rel.sp_chapter_material_id);
                        if (chapterIdSet.has(chapterId)) {
                            chapterToMaterialIds[chapterId] = chapterToMaterialIds[chapterId] || [];
                            chapterToMaterialIds[chapterId].push(materialId);
                        }
                    });

                    const videoTypes = new Set(['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm']);
                    const materialTypeMap = new Map();
                    materialsArray.forEach(m => {
                        if (m && m.id) {
                            const materialId = String(m.id);
                            let type = (m.type || '').toLowerCase().trim();
                            if (type.startsWith('.')) {
                                type = type.slice(1);
                            }
                            if (!type && m.file_url) {
                                const parts = m.file_url.split('.');
                                type = parts.length > 1 ? parts.pop().toLowerCase() : '';
                            }
                            const category = videoTypes.has(type) ? 'video' : 'document';
                            materialTypeMap.set(materialId, { type: category, rawType: type });
                        }
                    });

                    const completedMaterialsList = recordsArrayForChapters
                        .filter(r => {
                            const status = parseInt(r.learning_status || 0);
                            const progress = parseInt(r.progress || 0);
                            return status === 2 || progress >= 90;
                        })
                        .map(r => {
                            const materialId = String(r.sp_chapter_material_id);
                            return {
                                materialId,
                                type: materialTypeMap.get(materialId)?.type
                            };
                        });

                    // 查询自主练习统计数据
                    const practiceStats = {};
                    if (homeworkArray.length > 0) {
                        const practiceRecords = await models.sp_practice_record.listSync({
                            sp_students_id: student_id,
                            sp_practice_id: { $in: homeworkArray.map(p => p.id) }
                        });
                        const practiceRecordsArray = Array.isArray(practiceRecords) ? practiceRecords : (practiceRecords.rows || []);

                        homeworkArray.forEach(practice => {
                            if (practice.sp_chapter_id) {
                                const chapterId = String(practice.sp_chapter_id);
                                if (!practiceStats[chapterId]) {
                                    practiceStats[chapterId] = { totalPractice: 0, completedPractice: 0 };
                                }
                                practiceStats[chapterId].totalPractice++;

                                const completedRecord = practiceRecordsArray.find(r => String(r.sp_practice_id) === String(practice.id));
                                if (completedRecord) {
                                    practiceStats[chapterId].completedPractice++;
                                }
                            }
                        });
                    }

                    // 查询课程作业统计数据
                    const homeworkStatsMap = new Map();
                    const courseHomeworks = await models.sp_practice.listSync({
                        sp_course_id: { $in: courseIds },
                        type: { $in: ['1', '2', '3'] },
                        state: 1
                    });
                    const courseHomeworkArray = Array.isArray(courseHomeworks) ? courseHomeworks : (courseHomeworks.rows || []);

                    if (courseHomeworkArray.length > 0) {
                        const courseHomeworkIds = courseHomeworkArray.map(h => h.id);
                        const homeworkRecords = await models.sp_practice_record.listSync({
                            sp_students_id: student_id,
                            sp_practice_id: { $in: courseHomeworkIds }
                        });
                        const homeworkRecordsArray = Array.isArray(homeworkRecords) ? homeworkRecords : (homeworkRecords.rows || []);

                        courseHomeworkArray.forEach(homework => {
                            if (homework.sp_chapter_id) {
                                const chapterId = String(homework.sp_chapter_id);
                                if (!homeworkStatsMap.has(chapterId)) {
                                    homeworkStatsMap.set(chapterId, { totalHomework: 0, answeredHomework: 0 });
                                }
                                homeworkStatsMap.get(chapterId).totalHomework++;

                                const answeredRecord = homeworkRecordsArray.find(r => String(r.sp_practice_id) === String(homework.id));
                                if (answeredRecord) {
                                    homeworkStatsMap.get(chapterId).answeredHomework++;
                                }
                            }
                        });
                    }

                    const completedChapterIds = new Set();
                    chapterArray.forEach(chapter => {
                        const chapterId = String(chapter.id);
                        const materialIds = chapterToMaterialIds[chapterId] || [];

                        let totalVideo = 0, learnedVideo = 0;
                        let totalDocument = 0, learnedDocument = 0;

                        materialIds.forEach(mId => {
                            const materialInfo = materialTypeMap.get(mId);
                            if (!materialInfo) return;

                            if (materialInfo.type === 'video') {
                                totalVideo++;
                                if (completedMaterialsList.some(r => r.materialId === mId)) {
                                    learnedVideo++;
                                }
                            } else {
                                totalDocument++;
                                if (completedMaterialsList.some(r => r.materialId === mId)) {
                                    learnedDocument++;
                                }
                            }
                        });

                        const practiceInfo = practiceStats[chapterId] || { totalPractice: 0, completedPractice: 0 };
                        const hasPracticeRequirement = practiceInfo.totalPractice > 0;
                        const practiceProgress = hasPracticeRequirement ? (practiceInfo.completedPractice / practiceInfo.totalPractice) : 0;

                        const homeworkInfo = homeworkStatsMap.get(chapterId) || { totalHomework: 0, answeredHomework: 0 };
                        const hasHomework = homeworkInfo.totalHomework > 0;
                        const homeworkProgress = hasHomework ? (homeworkInfo.answeredHomework / homeworkInfo.totalHomework) : 0;

                        const videoProgress = totalVideo > 0 ? (learnedVideo / totalVideo) : 0;
                        const documentProgress = totalDocument > 0 ? (learnedDocument / totalDocument) : 0;

                        const hasVideo = totalVideo > 0;
                        const hasDocument = totalDocument > 0;

                        const typeCount = (hasPracticeRequirement ? 1 : 0) + (hasVideo ? 1 : 0) + (hasDocument ? 1 : 0) + (hasHomework ? 1 : 0);
                        const weight = typeCount > 0 ? (1 / typeCount) : 0;

                        let chapterProgress = 0;
                        const onlyHasPractice = hasPracticeRequirement && !hasVideo && !hasDocument && !hasHomework;

                        if (onlyHasPractice) {
                            chapterProgress = practiceProgress;
                        } else if (typeCount > 0) {
                            if (hasPracticeRequirement) {
                                chapterProgress += practiceProgress * weight;
                            }
                            if (hasVideo) {
                                chapterProgress += videoProgress * weight;
                            }
                            if (hasDocument) {
                                chapterProgress += documentProgress * weight;
                            }
                            if (hasHomework) {
                                chapterProgress += homeworkProgress * weight;
                            }
                        }

                        if (chapterProgress >= 1.0) {
                            completedChapterIds.add(chapterId);
                        }
                    });

                    stats.finished_chapters = completedChapterIds.size;

                } catch (err) {
                    console.error('查询章节完成情况失败:', err.message);
                    stats.finished_chapters = 0;
                }
            }

            try {
                const quizAnswerCount = await db._evalSync(`          SELECT COUNT(*) as count 
          FROM quiz_student_answer 
          WHERE student_id = '${student_id}'
        `);

                if (quizAnswerCount && quizAnswerCount.length > 0) {
                    stats.quiz_answer_count = quizAnswerCount[0].count || 0;
                }
            } catch (err) {
                console.error('查询抢答次数失败:', err.message);
                stats.quiz_answer_count = 0;
            }
            // 查询被抽中回答问题次数（从 quiz_selection_record 表中统计）
            try {
                let selectionAnswerCount = 0;

                // 处理 student_id，去除前后空格
                const cleanStudentId = String(student_id).trim();

                // 直接使用确定的表名进行查询
                const countResult = await db._evalSync(`
                SELECT COUNT(*) as count 
                FROM quiz_selection_record 
                WHERE student_id = '${cleanStudentId}'
            `);

                if (countResult && countResult.length > 0) {
                    selectionAnswerCount = countResult[0].count || 0;
                }

                stats.selection_answer_count = selectionAnswerCount;

            } catch (err) {
                console.error('查询回答问题次数失败:', err.message);
                stats.selection_answer_count = 0;
            }

            res.json({
                code: 200,
                message: 'success',
                data: stats
            });

        } catch (err) {
            console.error('获取学习统计失败:', err);
            console.error('错误堆栈:', err.stack);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
        }
    });


    /**
   * 获取单门课程总分
   * GET /v1/student/course/score
   * 参数：student_id, course_id
   * 成绩规则：知识点掌握度50% + 自主练习正确率20% + 签到5% + 自主答题5% + 作业完成20%
   */
  app.get('/v1/student/course/score', async function (req, res) {
    try {
      const { student_id, course_id } = req.query;

      if (!student_id || !course_id) {
        return res.status(400).json({ code: 400, message: '缺少 student_id 或 course_id 参数' });
      }

      const progress = await models.sp_students_course_progress.findSync({
        sp_student_id: student_id,
        sp_course_id: course_id
      });

      const progressData = (progress && !progress.errorMsg && Array.isArray(progress) && progress.length > 0)
        ? progress[0]
        : (progress && !progress.errorMsg ? progress : null);

      const mastery = progressData ? (parseFloat(progressData.mastery_degree) || 0) : 0;

      const practiceStats = await getStudentPracticeStats(models, student_id, [course_id]);
      const signInStats = await getStudentSignInStats(models, student_id, [course_id]);
      const selfAnswerStats = await getStudentSelfAnswerStats(models, student_id, [course_id]);
      const homeworkStats = await getStudentHomeworkStats(models, student_id, [course_id]);

      const practiceAccuracy = practiceStats[course_id]?.accuracy || 0;
      const signInScore = signInStats[course_id]?.score || 0;
      const selfAnswerScore = selfAnswerStats[course_id]?.score || 0;
      const homeworkCompletion = homeworkStats[course_id]?.completion || 0;

      let totalScore = mastery * 0.5 +
                       practiceAccuracy * 0.2 +
                       signInScore * 0.05 +
                       selfAnswerScore * 0.05 +
                       homeworkCompletion * 0.2;

      totalScore = Math.min(100, Math.max(0, totalScore));

      res.json({
        code: 200,
        message: 'success',
        data: {
          course_id: course_id,
          total_score: Math.round(totalScore),
          mastery_degree: Math.round(mastery * 100) / 100,
          practice_accuracy: Math.round(practiceAccuracy * 100) / 100,
          sign_in_score: Math.round(signInScore * 100) / 100,
          self_answer_score: Math.round(selfAnswerScore * 100) / 100,
          homework_completion: Math.round(homeworkCompletion * 100) / 100
        }
      });

    } catch (err) {
      console.error('获取课程总分失败:', err);
      res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
    }
  });
    /**
     * 获取单门课程总分
     * GET /v1/student/course/score
     * 参数：student_id, course_id
     * 成绩规则：知识点掌握度50% + 自主练习正确率20% + 签到5% + 自主答题5% + 作业完成20%
     */
    app.get('/v1/student/course/score', async function (req, res) {
        try {
            const { student_id, course_id } = req.query;

            if (!student_id || !course_id) {
                return res.status(400).json({ code: 400, message: '缺少 student_id 或 course_id 参数' });
            }

            const progress = await models.sp_students_course_progress.findSync({
                sp_student_id: student_id,
                sp_course_id: course_id
            });

            const progressData = (progress && !progress.errorMsg && Array.isArray(progress) && progress.length > 0)
                ? progress[0]
                : (progress && !progress.errorMsg ? progress : null);

            const mastery = progressData ? (parseFloat(progressData.mastery_degree) || 0) : 0;

            const practiceStats = await getStudentPracticeStats(models, student_id, [course_id]);
            const signInStats = await getStudentSignInStats(models, student_id, [course_id]);
            const selfAnswerStats = await getStudentSelfAnswerStats(models, student_id, [course_id]);
            const homeworkStats = await getStudentHomeworkStats(models, student_id, [course_id]);

            const practiceAccuracy = practiceStats[course_id]?.accuracy || 0;
            const signInScore = signInStats[course_id]?.score || 0;
            const selfAnswerScore = selfAnswerStats[course_id]?.score || 0;
            const homeworkCompletion = homeworkStats[course_id]?.completion || 0;

            let totalScore = mastery * 0.5 +
                practiceAccuracy * 0.2 +
                signInScore * 0.05 +
                selfAnswerScore * 0.05 +
                homeworkCompletion * 0.2;

            totalScore = Math.min(100, Math.max(0, totalScore));

            res.json({
                code: 200,
                message: 'success',
                data: {
                    course_id: course_id,
                    total_score: Math.round(totalScore),
                    mastery_degree: Math.round(mastery * 100) / 100,
                    practice_accuracy: Math.round(practiceAccuracy * 100) / 100,
                    sign_in_score: Math.round(signInScore * 100) / 100,
                    self_answer_score: Math.round(selfAnswerScore * 100) / 100,
                    homework_completion: Math.round(homeworkCompletion * 100) / 100
                }
            });

        } catch (err) {
            console.error('获取课程总分失败:', err);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
        }
    });

    /**
     * 获取学生作业详情列表
     * GET /v1/student/homework/detail
     * 参数：student_id
     */
    app.get('/v1/student/homework/detail', async function (req, res) {
        try {
            const { student_id } = req.query;

            if (!student_id) {
                return res.status(400).json({ code: 400, message: '缺少 student_id 参数' });
            }



            // 1. 查询学生的所有课程
            const courseStudents = await models.course_students.listSync({
                sp_student_id: student_id,
                state: 1
            });

            const courseList = Array.isArray(courseStudents) ? courseStudents : (courseStudents.rows || []);
            const courseIds = courseList.map(cs => cs.sp_course_id);

            if (courseIds.length === 0) {
                return res.json({
                    code: 200,
                    message: 'success',
                    data: {
                        total: 0,
                        completedCount: 0,
                        pendingCount: 0,
                        homeworkList: []
                    }
                });
            }

            // 2. 查询所有作业（排除自主练习 type=6 和 错题再练 type=4）
            const allPractices = await models.sp_practice.listSync({
                sp_course_id: { $in: courseIds },
                state: 1
            });

            const practiceArray = Array.isArray(allPractices) ? allPractices : (allPractices.rows || []);

// 过滤掉错题再练（type=4）
            const homeworkArray = practiceArray.filter(p => p.type !== '4' && p.type !== 4);

            if (homeworkArray.length === 0) {
                return res.json({
                    code: 200,
                    message: 'success',
                    data: {
                        total: 0,
                        completedCount: 0,
                        pendingCount: 0,
                        homeworkList: []
                    }
                });
            }

            // 3. 查询学生已完成的作业记录
            const practiceIds = homeworkArray.map(p => p.id);
            const completedRecords = await models.sp_practice_record.listSync({
                sp_students_id: student_id,
                sp_practice_id: { $in: practiceIds }
            });

            const recordsArray = Array.isArray(completedRecords) ? completedRecords : (completedRecords.rows || []);

            // 去重，获取已完成的作业 ID
            const completedPracticeIds = new Set();
            const completedPracticeMap = {};
            recordsArray.forEach(record => {
                const practiceId = record.sp_practice_id;
                if (!completedPracticeIds.has(practiceId)) {
                    completedPracticeIds.add(practiceId);
                    completedPracticeMap[practiceId] = record;
                }
            });

            // 4. 查询课程和章节信息
            const courses = await models.sp_course.listSync({
                id: { $in: courseIds },
                state: 1
            }, {
                projection: { id: 1, name: 1 }
            });

            const courseArray = Array.isArray(courses) ? courses : (courses.rows || []);
            const courseMap = {};
            courseArray.forEach(c => {
                courseMap[c.id] = c.name;
            });

            // 查询章节信息
            const chapterIds = practiceArray
                .filter(p => p.sp_chapter_id)
                .map(p => p.sp_chapter_id);

            let chapterMap = {};
            if (chapterIds.length > 0) {
                const chapters = await models.sp_chapter.listSync({
                    id: { $in: chapterIds },
                    status: 1
                });
                const chapterArray = Array.isArray(chapters) ? chapters : (chapters.rows || []);
                chapterArray.forEach(c => {
                    chapterMap[c.id] = c.name;
                });
            }

// ==================== 新增开始 ====================
// 查询所有作业的总分（从 practice_topic 表计算）
            const practiceTopicMap = {};
            if (practiceIds.length > 0) {
                try {
                    const practiceTopics = await db._evalSync(`
            SELECT sp_practice_id, SUM(CAST(grade AS DECIMAL(10,2))) as total_score
            FROM practice_topic
            WHERE sp_practice_id IN (${practiceIds.map(id => `'${id}'`).join(',')})
            GROUP BY sp_practice_id
        `);

                    if (practiceTopics && practiceTopics.length > 0) {
                        practiceTopics.forEach(pt => {
                            practiceTopicMap[pt.sp_practice_id] = parseFloat(pt.total_score) || 0;
                        });
                    }
                } catch (err) {
                    console.error('查询作业总分失败:', err.message);
                }
            }
// ==================== 新增结束 ====================

// 5. 组装作业列表
            const homeworkList = homeworkArray.map(practice => {

                const isCompleted = completedPracticeIds.has(practice.id);
                const completedRecord = completedPracticeMap[practice.id];

                // 获取作业类型名称
                let typeName = '未知';
                const typeMap = {
                    '0': '课后练习',
                    '1': '单元测试',
                    '2': '期中测试',
                    '3': '期末测试',
                    '4': '错题再练',
                    '6': '自主练习'
                };
                typeName = typeMap[String(practice.type)] || '未知';

                // 获取得分
                let score = 0;
                if (isCompleted && completedRecord) {
                    // Deleted:score = parseFloat(completedRecord.score) || 0;
                    score = parseFloat(completedRecord.grade) || 0;
                }

                // 获取完成时间
                let completedTime = '';
                if (isCompleted && completedRecord) {
                    // Deleted:completedTime = completedRecord.updateTime || completedRecord.createTime || '';
                    completedTime = completedRecord.updateTimeString || completedRecord.createTimeString || '';
                }


                // 计算得分百分比（自主练习使用）
                let scorePercent = 0;
// 优先使用从 practice_topic 表计算的实际总分
                let totalScore = practiceTopicMap[practice.id] || parseFloat(practice.total_score) || 100;
                if (isCompleted && completedRecord && totalScore > 0) {
                    scorePercent = Math.round((score / totalScore) * 100);
                }


                return {
                    id: practice.id,
                    name: practice.name,
                    courseName: courseMap[practice.sp_course_id] || '未知课程',
                    chapterName: chapterMap[practice.sp_chapter_id] || '',
                    typeName: typeName,
                    totalScore: totalScore,
                    score: score,
                    scorePercent: scorePercent,
                    isCompleted: isCompleted,
                    completedTime: completedTime,
                    type: practice.type,
                    recordId: isCompleted && completedRecord ? completedRecord.id : null  // ✅ 新增这一行
                };

            });

            const completedCount = completedPracticeIds.size;
            const pendingCount = homeworkArray.length - completedCount;


            res.json({
                code: 200,
                message: 'success',
                data: {
                    total: homeworkArray.length,
                    completedCount: completedCount,
                    pendingCount: pendingCount,
                    homeworkList: homeworkList
                }
            });

        } catch (err) {
            console.error('获取作业详情失败:', err);
            console.error('错误堆栈:', err.stack);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
        }
    });



};

/**
 * 获取学生自主练习统计（每个课程的正确率）
 * 使用最高正确率的平均值，与学生详情页保持一致
 */
async function getStudentPracticeStats(models, studentId, courseIds) {
  const result = {};

  try {
    const practiceRecords = await models.sp_practice_record.listSync({
      sp_students_id: studentId,
      sp_course_id: { $in: courseIds }
    });

    const records = Array.isArray(practiceRecords) ? practiceRecords : (practiceRecords.rows || []);

    // 按课程分组，记录每个练习的最高正确率
    const coursePracticeMap = {};
    records.forEach(record => {
      const courseId = record.sp_course_id;
      const practiceId = record.sp_practice_id;
      const score = parseFloat(record.score) || 0;
      const maxScore = parseFloat(record.total_score) || 100;
      const accuracy = (score / maxScore) * 100;

      if (!coursePracticeMap[courseId]) {
        coursePracticeMap[courseId] = {};
      }

      // 记录每个练习的最高正确率
      if (!coursePracticeMap[courseId][practiceId] ||
          coursePracticeMap[courseId][practiceId] < accuracy) {
        coursePracticeMap[courseId][practiceId] = accuracy;
      }
    });

    // 计算每个课程的平均最高正确率
    for (const [courseId, practices] of Object.entries(coursePracticeMap)) {
      const practiceAccuracies = Object.values(practices);
      if (practiceAccuracies.length > 0) {
        const avgAccuracy = practiceAccuracies.reduce((sum, acc) => sum + acc, 0) / practiceAccuracies.length;
        result[courseId] = {
          accuracy: avgAccuracy
        };
      } else {
        result[courseId] = { accuracy: 0 };
      }
    }

    courseIds.forEach(courseId => {
      if (!result[courseId]) {
        result[courseId] = { accuracy: 0 };
      }
    });

  } catch (err) {
    console.error('获取自主练习统计失败:', err);
    courseIds.forEach(courseId => {
      result[courseId] = { accuracy: 0 };
    });
  }

  return result;
}

/**
 * 获取学生签到统计
 * 签到得分 = min(100, 签到次数 / 30 * 100)
 */
async function getStudentSignInStats(models, studentId, courseIds) {
  const result = {};
  const MAX_SIGN_IN = 30;

  try {
    let signInRecords = null;

    if (models.sp_sign_in) {
      signInRecords = await models.sp_sign_in.listSync({
        sp_student_id: studentId,
        sp_course_id: { $in: courseIds },
        state: 1
      });
    } else if (models.sp_attendance) {
      signInRecords = await models.sp_attendance.listSync({
        sp_student_id: studentId,
        sp_course_id: { $in: courseIds },
        state: 1
      });
    } else if (models.sign_in_record) {
      signInRecords = await models.sign_in_record.listSync({
        student_id: studentId,
        course_id: { $in: courseIds },
        state: 1
      });
    }

    const records = signInRecords && (Array.isArray(signInRecords) ? signInRecords : (signInRecords.rows || [])) || [];

    const courseSignCount = {};
    records.forEach(record => {
      const courseId = record.sp_course_id || record.course_id;
      if (courseId) {
        courseSignCount[courseId] = (courseSignCount[courseId] || 0) + 1;
      }
    });

    for (const [courseId, count] of Object.entries(courseSignCount)) {
      const score = Math.min(100, (count / MAX_SIGN_IN) * 100);
      result[courseId] = { score, count };
    }

    courseIds.forEach(courseId => {
      if (!result[courseId]) {
        result[courseId] = { score: 0, count: 0 };
      }
    });

  } catch (err) {
    console.error('获取签到统计失败:', err);
    courseIds.forEach(courseId => {
      result[courseId] = { score: 0, count: 0 };
    });
  }

  return result;
}

/**
 * 获取学生自主回答问题统计
 * 答题得分 = min(100, 答题次数 / 50 * 100)
 */
async function getStudentSelfAnswerStats(models, studentId, courseIds) {
  const result = {};
  const MAX_ANSWER = 50;

  try {
    let answerRecords = null;

    if (models.sp_answer_record) {
      answerRecords = await models.sp_answer_record.listSync({
        sp_student_id: studentId,
        sp_course_id: { $in: courseIds },
        state: 1
      });
    } else if (models.sp_question_record) {
      answerRecords = await models.sp_question_record.listSync({
        student_id: studentId,
        course_id: { $in: courseIds },
        state: 1
      });
    } else if (models.self_answer_record) {
      answerRecords = await models.self_answer_record.listSync({
        student_id: studentId,
        course_id: { $in: courseIds }
      });
    }

    const records = answerRecords && (Array.isArray(answerRecords) ? answerRecords : (answerRecords.rows || [])) || [];

    const courseAnswerCount = {};
    records.forEach(record => {
      const courseId = record.sp_course_id || record.course_id;
      if (courseId) {
        courseAnswerCount[courseId] = (courseAnswerCount[courseId] || 0) + 1;
      }
    });

    for (const [courseId, count] of Object.entries(courseAnswerCount)) {
      const score = Math.min(100, (count / MAX_ANSWER) * 100);
      result[courseId] = { score, count };
    }

    courseIds.forEach(courseId => {
      if (!result[courseId]) {
        result[courseId] = { score: 0, count: 0 };
      }
    });

  } catch (err) {
    console.error('获取自主答题统计失败:', err);
    courseIds.forEach(courseId => {
      result[courseId] = { score: 0, count: 0 };
    });
  }

  return result;
}

/**
 * 获取学生作业完成统计
 * 作业完成率 = 已完成作业数 / 总作业数 * 100
 */
async function getStudentHomeworkStats(models, studentId, courseIds) {
  const result = {};

  try {
    // 统计所有作业（不限制类型）
    const allPractices = await models.sp_practice.listSync({
      sp_course_id: { $in: courseIds },
      state: 1
    });

    const practiceArray = Array.isArray(allPractices) ? allPractices : (allPractices.rows || []);

    // 按课程统计作业总数
    const courseTotalPractices = {};
    practiceArray.forEach(p => {
      courseTotalPractices[p.sp_course_id] = (courseTotalPractices[p.sp_course_id] || 0) + 1;
    });

    // 查询学生已完成的作业
    const practiceIds = practiceArray.map(p => p.id);
    let completedRecords = null;

    if (practiceIds.length > 0) {
      completedRecords = await models.sp_practice_record.listSync({
        sp_students_id: studentId,
        sp_practice_id: { $in: practiceIds }
      });
    }

    const completedArray = completedRecords && (Array.isArray(completedRecords) ? completedRecords : (completedRecords.rows || [])) || [];

    // 按课程统计已完成作业数（去重）
    const courseCompletedMap = {};
    const completedPracticeSet = new Set();

    completedArray.forEach(record => {
      const practiceId = record.sp_practice_id;
      if (!completedPracticeSet.has(practiceId)) {
        completedPracticeSet.add(practiceId);
        const practice = practiceArray.find(p => p.id === practiceId);
        if (practice) {
          const courseId = practice.sp_course_id;
          courseCompletedMap[courseId] = (courseCompletedMap[courseId] || 0) + 1;
        }
      }
    });

    // 计算每个课程的作业完成率
    for (const courseId of courseIds) {
      const total = courseTotalPractices[courseId] || 0;
      const completed = courseCompletedMap[courseId] || 0;
      const completion = total > 0 ? (completed / total) * 100 : 0;
      result[courseId] = {
        completion: Math.min(100, completion),
        total,
        completed
      };
    }



  } catch (err) {
    console.error('获取作业统计失败:', err);
    courseIds.forEach(courseId => {
      result[courseId] = { completion: 0, total: 0, completed: 0 };
    });
  }

  return result;
}