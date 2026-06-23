/**
 * 章节作业数据接口
 * 用于获取指定章节及其子章节的作业信息
 */
module.exports = function (app, models, $, db, nm) {

    /**
     * 获取章节作业概览数据
     * GET /api/chapter/homework/summary
     * 参数：
     *   - sp_course_id: 课程ID（必填）
     *   - chapterId: 章节ID（必填）
     *   - sp_students_id: 学生ID（必填）
     */
    app.get('/api/chapter/homework/summary', async function (req, res) {
        try {
            const { sp_course_id, chapterId, sp_students_id } = req.query;

            // console.log('[章节作业接口] 开始处理请求:', { sp_course_id, chapterId, sp_students_id });

            // 参数校验
            if (!sp_course_id || !chapterId || !sp_students_id) {
                return res.send({
                    errorMsg: '参数不完整：需要 sp_course_id, chapterId, sp_students_id'
                });
            }

            // 步骤1：获取当前章节及其所有后代章节ID
            // console.log('[步骤1] 获取章节树结构...');
            const chapterRes = await models.sp_chapter.listSync({ sp_course_id });
            const allChapters = Array.isArray(chapterRes) ? chapterRes : [];
            // console.log('[步骤1] 获取到章节总数:', allChapters.length);
            // console.log('[步骤1] 当前章节ID (原始):', chapterId, '类型:', typeof chapterId);

            // 递归获取子章节（注意：需要处理ID类型匹配问题）
            const getChildren = (pid) => {
                // 同时匹配字符串和数字类型
                return allChapters
                    .filter(x => String(x.parent_id) === String(pid) || x.parent_id === pid)
                    .map(x => [x.id, ...getChildren(x.id)])
                    .flat();
            };

            // 将章节ID统一转换为字符串，便于后续比较
            const allChapterIds = [String(chapterId), ...getChildren(chapterId).map(id => String(id))];
            // console.log('[步骤1] 当前章节及其子章节ID列表:', allChapterIds);
            // console.log('[步骤1] 章节ID数量:', allChapterIds.length);

            // 步骤2：获取课程下所有作业
            // console.log('[步骤2] 获取课程下所有作业...');
            const allPracticesResponse = await models.sp_practice.listSync({ sp_course_id });
            const allPractices = Array.isArray(allPracticesResponse) ? allPracticesResponse : [];
            // console.log('[步骤2] 获取到作业总数:', allPractices.length);

            // 步骤3：过滤有效作业（排除type为4或6的，以及status为2的）
            // console.log('[步骤3] 过滤有效作业...');
            const validPractices = allPractices.filter(practice => {
                const statusValue = practice.status == null ? null : Number(practice.status);
                const isValid = !['4', '6'].includes(String(practice.type)) && statusValue !== 2;
                if (!isValid) {
                    // console.log(`[步骤3] 过滤掉作业: id=${practice.id}, type=${practice.type}, status=${practice.status}`);
                }
                return isValid;
            });
            // console.log('[步骤3] 有效作业数量:', validPractices.length);

            if (validPractices.length === 0) {
                // console.log('[步骤3] 没有有效作业，返回空结果');
                return res.send({
                    summary: {
                        total: 0,
                        totalAnswered: 0,
                        totalUnanswered: 0,
                        totalClosed: 0,
                        status: '暂无'
                    },
                    homeworkList: [],
                    debug: {
                        step: '步骤3',
                        message: '没有有效作业'
                    }
                });
            }

            // 步骤3.5：检查学生是否在课程中，并过滤分配给该学生的作业
            // console.log('[步骤3.5] 检查学生课程关联和作业分配...');
            const courseStudentsResponse = await models.course_students.listSync({
                sp_course_id,
                sp_student_id: sp_students_id,
                state: 1
            });
            const courseStudents = Array.isArray(courseStudentsResponse) ? courseStudentsResponse : [];
            
            if (courseStudents.length === 0) {
                // console.log('[步骤3.5] 学生不在课程中，返回空结果');
                return res.send({
                    summary: {
                        total: 0,
                        totalAnswered: 0,
                        totalUnanswered: 0,
                        totalClosed: 0,
                        status: '暂无'
                    },
                    homeworkList: [],
                    debug: {
                        step: '步骤3.5',
                        message: '学生不在课程中'
                    }
                });
            }

            // 获取分配给该学生的作业ID列表
            const practiceStudentResponse = await models.practice_student.listSync({
                sp_students_id
            });
            const practiceStudentList = Array.isArray(practiceStudentResponse) ? practiceStudentResponse : [];
            const assignedPracticeIds = new Set(practiceStudentList.map(ps => String(ps.sp_practice_id)));
            // console.log('[步骤3.5] 分配给该学生的作业ID:', Array.from(assignedPracticeIds));

            // 过滤作业：只保留发布范围为"全部学生"或分配给该学生的作业
            const assignedPractices = validPractices.filter(practice => {
                const practiceId = String(practice.id);
                const isAssigned = practice.assign_scope === 'all' || assignedPracticeIds.has(practiceId);
                if (!isAssigned) {
                    // console.log(`[步骤3.5] 作业 ${practiceId} 未分配给该学生，过滤掉`);
                }
                return isAssigned;
            });
            // console.log('[步骤3.5] 分配给该学生的作业数量:', assignedPractices.length);

            if (assignedPractices.length === 0) {
                // console.log('[步骤3.5] 没有分配给该学生的作业，返回空结果');
                return res.send({
                    summary: {
                        total: 0,
                        totalAnswered: 0,
                        totalUnanswered: 0,
                        totalClosed: 0,
                        status: '暂无'
                    },
                    homeworkList: [],
                    debug: {
                        step: '步骤3.5',
                        message: '没有分配给该学生的作业'
                    }
                });
            }

            // 步骤4：获取有效作业关联的题目ID（关键：使用$in操作符）
            // console.log('[步骤4] 获取作业-题目关联关系...');
            const validPracticeIds = assignedPractices.map(practice => practice.id);
            // console.log('[步骤4] 有效作业ID列表:', validPracticeIds);
            // console.log('[步骤4] 有效作业ID数量:', validPracticeIds.length);

            const practiceTopicResponse = await models.practice_topic.listSync({
                sp_practice_id: { $in: validPracticeIds }
            });
            const practiceTopicList = Array.isArray(practiceTopicResponse) ? practiceTopicResponse : [];
            // console.log('[步骤4] 获取到作业-题目关联记录数:', practiceTopicList.length);
            if (practiceTopicList.length > 0) {
                // console.log('[步骤4] 关联记录示例:', practiceTopicList.slice(0, 3).map(item => ({
                //     sp_practice_id: item.sp_practice_id,
                //     sp_topic_id: item.sp_topic_id
                // })));
            }

            if (practiceTopicList.length === 0) {
                // console.log('[步骤4] 没有作业-题目关联，返回空结果');
                return res.send({
                    summary: {
                        total: 0,
                        totalAnswered: 0,
                        totalUnanswered: 0,
                        totalClosed: 0,
                        status: '暂无'
                    },
                    homeworkList: [],
                    debug: {
                        step: '步骤4',
                        message: '没有作业-题目关联'
                    }
                });
            }

            // 步骤5：构建作业-题目映射（topic_id -> practice_id）
            // console.log('[步骤5] 构建作业-题目映射...');
            const practiceTopicMap = new Map();
            let skippedCount = 0;
            practiceTopicList.forEach(item => {
                if (item.sp_topic_id && item.sp_practice_id) {
                    const topicId = String(item.sp_topic_id);
                    const practiceId = String(item.sp_practice_id);
                    if (!practiceTopicMap.has(topicId)) {
                        practiceTopicMap.set(topicId, new Set());
                    }
                    practiceTopicMap.get(topicId).add(practiceId);
                } else {
                    skippedCount++;
                    // console.log(`[步骤5] 跳过无效关联记录:`, item);
                }
            });
            // console.log('[步骤5] 映射表大小(Topic数量):', practiceTopicMap.size);
            // console.log('[步骤5] 跳过的无效记录数:', skippedCount);
            if (practiceTopicMap.size > 0) {
                const sampleEntries = Array.from(practiceTopicMap.entries())
                    .slice(0, 3)
                    .map(([topicId, practiceIds]) => [topicId, Array.from(practiceIds)]);
                // console.log('[步骤5] 映射表示例:', sampleEntries);
            }

            // 步骤6：获取课程下所有题目
            // console.log('[步骤6] 获取课程下所有题目...'); 
            const courseTopicsResponse = await models.sp_topic.listSync({ sp_course_id });
            const allTopics = Array.isArray(courseTopicsResponse) ? courseTopicsResponse : [];
            // console.log('[步骤6] 获取到题目总数:', allTopics.length);

            // 步骤7：关联作业ID到题目，并过滤掉无效关联和当前章节的题目
            // console.log('[步骤7] 关联题目到作业，过滤章节...');
            // console.log('[步骤7] 章节ID列表:', allChapterIds);
            // console.log('[步骤7] 题目总数:', allTopics.length);
            // console.log('[步骤7] 作业-题目映射表大小:', practiceTopicMap.size);

            const courseTopicsWithPractice = allTopics
                .map(topic => {
                    const topicId = String(topic.id);
                    return {
                        ...topic,
                        sp_practice_ids: practiceTopicMap.has(topicId)
                            ? Array.from(practiceTopicMap.get(topicId))
                            : []
                    };
                })
                .filter(topic => {
                    const hasPractice = topic.sp_practice_ids.length > 0;
                    const inChapter = allChapterIds.includes(String(topic.sp_chapter_id));
                    if (!hasPractice) {
                        // console.log(`[步骤7] 题目 ${topic.id} 没有关联作业，过滤掉`);
                    } else if (!inChapter) {
                        // console.log(`[步骤7] 题目 ${topic.id} 不在当前章节 (章节ID: ${topic.sp_chapter_id})，过滤掉`);
                    }
                    return hasPractice && inChapter;
                });
            // console.log('[步骤7] 当前章节有关联作业的题目数:', courseTopicsWithPractice.length);
            if (courseTopicsWithPractice.length > 0) {
                // console.log('[步骤7] 题目关联的作业ID:', [
                //     ...new Set(courseTopicsWithPractice.flatMap(t => t.sp_practice_ids))
                // ]);
            }

            if (courseTopicsWithPractice.length === 0) {
                // console.log('[步骤7] 当前章节没有有关联作业的题目，返回空结果');
                return res.send({
                    summary: {
                        total: 0,
                        totalAnswered: 0,
                        totalUnanswered: 0,
                        totalClosed: 0,
                        status: '暂无'
                    },
                    homeworkList: [],
                    debug: {
                        step: '步骤7',
                        message: '当前章节没有有关联作业的题目'
                    }
                });
            }

            // 步骤8：查询学生已答题记录和批改记录
            // console.log('[步骤8] 查询学生答题记录...');
            const studentPracticeRecordResponse = await models.sp_practice_record.listSync({
                sp_students_id: sp_students_id
            });
            const studentPracticeRecords = Array.isArray(studentPracticeRecordResponse)
                ? studentPracticeRecordResponse
                : [];
            // console.log('[步骤8] 学生答题记录数:', studentPracticeRecords.length);

            // 查询批改记录（sp_practice_grade）
            const studentPracticeGradeResponse = await models.sp_practice_grade.listSync({
                sp_students_id: sp_students_id
            });
            const studentPracticeGrades = Array.isArray(studentPracticeGradeResponse)
                ? studentPracticeGradeResponse
                : [];

            const practiceRecordMap = new Map();
            const answeredPracticeIds = new Set();
            const gradingPracticeIds = new Set(); // 批改中的作业ID集合

            studentPracticeRecords.forEach(record => {
                const practiceId = String(record.sp_practice_id);
                if (!practiceRecordMap.has(practiceId)) {
                    practiceRecordMap.set(practiceId, record);
                }
                if (Number(record.state || 0) === 1) {
                    answeredPracticeIds.add(practiceId);
                }
            });

            // 构建批改中状态：有grade记录但没有record记录（或record状态不是1）
            studentPracticeGrades.forEach(grade => {
                const practiceId = String(grade.sp_practice_id);
                // 如果有grade记录，但没有完成的record记录，则认为是批改中
                if (!answeredPracticeIds.has(practiceId)) {
                    gradingPracticeIds.add(practiceId);
                }
            });
            // console.log('[步骤8] 已答题的作业ID:', Array.from(answeredPracticeIds));
            // console.log('[步骤8] 批改中的作业ID:', Array.from(gradingPracticeIds));

            // 步骤9：从题目数据中提取作业ID，构建作业列表（只显示有关联题目的作业）
            // console.log('[步骤9] 从题目数据中提取作业ID...');
            const practiceIdSet = new Set();
            courseTopicsWithPractice.forEach(topic => {
                topic.sp_practice_ids.forEach(pid => practiceIdSet.add(String(pid)));
            });
            // console.log('[步骤9] 提取到的作业ID数量:', practiceIdSet.size);

            // 步骤10：从有效作业中筛选出有关联题目的作业
            // 注意：题目已经在步骤7中过滤为当前章节的了，所以这里不需要再检查作业的sp_chapter_id
            // 因为一个作业可能关联多个章节的题目，只要题目在当前章节，就应该显示这个作业
                // console.log('[步骤10] 筛选有关联题目的作业...');
            // console.log('[步骤10] 作业ID集合:', Array.from(practiceIdSet));
            // console.log('[步骤10] 有效作业列表:', assignedPractices.map(p => ({ id: p.id, name: p.name, sp_chapter_id: p.sp_chapter_id })));

            const practicesWithTopics = assignedPractices.filter(p => {
                const practiceId = String(p.id);
                const hasTopics = practiceIdSet.has(practiceId);
                if (!hasTopics) {
                    // console.log(`[步骤10] 作业 ${practiceId} (${p.name}) 没有关联题目，过滤掉`);
                }
                return hasTopics;
            });
            // console.log('[步骤10] 筛选后的作业数量:', practicesWithTopics.length);
            // console.log('[步骤10] 筛选后的作业列表:', practicesWithTopics.map(p => ({ id: p.id, name: p.name, sp_chapter_id: p.sp_chapter_id })));

            if (practicesWithTopics.length === 0) {
                // console.log('[步骤10] 没有符合条件的作业，返回空结果');
                // console.log('[步骤10] 调试信息:', {
                //     practiceIdSetSize: practiceIdSet.size,
                //     practiceIdSet: Array.from(practiceIdSet),
                //     assignedPracticesCount: assignedPractices.length,
                //     assignedPracticeIds: assignedPractices.map(p => String(p.id))
                // });
                return res.send({
                    summary: {
                        total: 0,
                        totalAnswered: 0,
                        totalUnanswered: 0,
                        totalClosed: 0,
                        status: '暂无'
                    },
                    homeworkList: [],
                    debug: {
                        step: '步骤10',
                        message: '没有符合条件的作业',
                        practiceIdSetSize: practiceIdSet.size,
                        practiceIdSet: Array.from(practiceIdSet),
                        validPracticesCount: validPractices.length,
                        validPracticeIds: validPractices.map(p => String(p.id)),
                        courseTopicsWithPracticeCount: courseTopicsWithPractice.length
                    }
                });
            }

            // 步骤11：统计作业完成情况（基于题目维度判断）
            //  console.log('[步骤11] 统计作业完成情况...');
            let totalAnswered = 0;
            let totalUnanswered = 0;
            let totalClosed = 0;
            const now = new Date().getTime();

            const homeworkList = practicesWithTopics.map(p => {
                const practiceId = String(p.id);
                const statusValue = p.status == null ? null : Number(p.status);
                // 判断作业是否已完成：只要有一个题目已答，视为作业已完成
                const isAnswered = answeredPracticeIds.has(practiceId);
                // 判断是否在批改中：有grade记录但没有完成的record记录
                const isGrading = gradingPracticeIds.has(practiceId);
                // sp_practice表没有end_time字段，仅当status为2时视为已截止
                const isClosed = statusValue === 2;

                if (isClosed) {
                    totalClosed++;
                } else if (isAnswered) {
                    totalAnswered++;
                } else if (isGrading) {
                    // 批改中的作业不计入未完成，单独统计
                    totalUnanswered++;
                } else {
                    totalUnanswered++;
                }

                const matchedRecord = practiceRecordMap.get(practiceId);
                const recordId = matchedRecord && Number(matchedRecord.state || 0) === 1
                    ? matchedRecord.id
                    : null;

                // 确定最终状态
                let status = 'todo';
                if (isClosed) {
                    status = 'closed';
                } else if (isAnswered) {
                    status = 'done';
                } else if (isGrading) {
                    status = 'grading'; // 批改中
                }

                return {
                    id: p.id,
                    title: p.name || '未命名作业',
                    description: p.remark || '',
                    createTime: p.createTime,
                    endTime: null, // sp_practice表没有end_time字段
                    status: status,
                    isGrading: isGrading, // 新增：批改中状态
                    practiceId: practiceId,
                    type: p.type,
                    statusValue: p.status,
                    recordId: recordId,
                    record_id: recordId
                };
            });

            const total = practicesWithTopics.length;
            const status = total === 0 ? '暂无' :
                (totalAnswered === total ? '已完成' :
                    (totalAnswered > 0 ? '进行中' : '未开始'));

            // console.log('[步骤11] 统计完成:', {
            //     total,
            //     totalAnswered,
            //     totalUnanswered,
            //     totalClosed,
            //     status
            // });

            const result = {
                summary: {
                    total,
                    totalAnswered,
                    totalUnanswered,
                    totalClosed,
                    status
                },
                homeworkList: homeworkList,
                debug: {
                    step: '完成',
                    chapterIds: allChapterIds,
                    assignedPracticeCount: assignedPractices.length,
                    practiceTopicCount: practiceTopicList.length,
                    topicsWithPracticeCount: courseTopicsWithPractice.length,
                    answeredPracticeCount: answeredPracticeIds.size,
                    finalPracticeCount: practicesWithTopics.length
                }
            };

            // console.log('[章节作业接口] 处理完成，返回结果');
            return res.send(result);

        } catch (error) {
            // console.error('[章节作业接口] 处理失败:', error);
            return res.send({
                errorMsg: '获取作业数据失败: ' + (error.message || error),
                summary: {
                    total: 0,
                    totalAnswered: 0,
                    totalUnanswered: 0,
                    totalClosed: 0,
                    status: '暂无'
                },
                homeworkList: []
            });
        }
    });


    app.get('/api/selfStudy/practice/list', async function (req, res) {
        try {
      const {
        sp_course_id,
        sp_students_id,
        chapterId,
        pageNum = 1,
        pageSize = 10,
        difficulty = '',
        sortField = 'createTime',
        sortOrder = 'desc'
      } = req.query;

            if (!sp_course_id || !sp_students_id) {
                return res.send({
                    success: false,
                    errorMsg: '参数不完整：需要 sp_course_id, sp_students_id'
                });
            }

            const practiceQuery = {
                sp_course_id,
                type: 6,
                create_by: sp_students_id
            };

            if (difficulty) {
                practiceQuery.difficulty = difficulty;
            }

      const practicesResponse = await models.sp_practice.listSync(practiceQuery);
      let practices = Array.isArray(practicesResponse) ? practicesResponse : [];

      if (chapterId) {
        const chapterRes = await models.sp_chapter.listSync({ sp_course_id });
        const chapters = Array.isArray(chapterRes) ? chapterRes : [];
        const chapterSet = new Set();
        const getChildren = (pid) => {
          chapters.forEach(ch => {
            if (String(ch.parent_id) === String(pid)) {
              chapterSet.add(String(ch.id));
              getChildren(ch.id);
            }
          });
        };
        chapterSet.add(String(chapterId));
        getChildren(chapterId);
        practices = practices.filter(p => chapterSet.has(String(p.sp_chapter_id)));
      }

      if (practices.length === 0) {
                return res.send({
                    success: true,
                    data: {
                        list: [],
                        total: 0,
                        pageNum: Number(pageNum),
                        pageSize: Number(pageSize),
                        summary: {
                            total: 0,
                            completed: 0,
                            pending: 0
                        }
                    }
                });
            }

      const practiceIds = practices.map(p => p.id).filter(Boolean);
            let practiceRecords = [];

            if (practiceIds.length > 0) {
                practiceRecords = await models.sp_practice_record.listSync({
                    sp_students_id,
                    sp_practice_id: { $in: practiceIds }
                }) || [];
            }

            const recordMap = new Map();
            practiceRecords.forEach(record => {
                const practiceId = String(record.sp_practice_id);
                if (!recordMap.has(practiceId)) {
                    recordMap.set(practiceId, []);
                }
                recordMap.get(practiceId).push(record);
            });

            const stageLabelMap = {
                1: '初始',
                2: '进阶',
                3: '高级'
            };

            const difficultyMap = {
                1: 'easy',
                2: 'medium',
                3: 'hard'
            };

            const normalizedList = practices.map(practice => {
                const practiceId = String(practice.id);
                const relatedRecords = recordMap.get(practiceId) || [];
                const completedRecord = relatedRecords.find(rec => Number(rec.state || 0) === 1);
                const latestRecord = relatedRecords
                    .slice()
                    .sort((a, b) => {
                        const aTime = Number(a.updateTime || a.update_time || a.createTime || a.create_time || 0);
                        const bTime = Number(b.updateTime || b.update_time || b.createTime || b.create_time || 0);
                        return bTime - aTime;
                    })[0];

                const displayRecord = completedRecord || latestRecord || null;
                const score = displayRecord && displayRecord.grade != null ? Number(displayRecord.grade) : null;
                const completed = !!completedRecord;
                const levelMatch = String(practice.name || '').match(/L(\d+)/i);
                const inferredLevel = levelMatch ? Number(levelMatch[1]) : null;
                const stageLabel = inferredLevel ? (stageLabelMap[inferredLevel] || `第${inferredLevel}阶段`) : '';
                const inferredDifficulty = inferredLevel ? difficultyMap[inferredLevel] : null;

                return {
                    id: practice.id,
                    name: practice.name || '未命名练习',
                    difficulty: practice.difficulty || inferredDifficulty || '',
                    createTime: practice.createTime || practice.create_time || null,
                    status: Number(practice.status),
                    completed,
                    score,
                    recordId: completedRecord ? completedRecord.id : null,
                    level: inferredLevel,
                    stageLabel
                };
            });

            const difficultyOrder = { easy: 1, medium: 2, hard: 3 };
            const normalizedSortField = ['createTime', 'difficulty', 'score'].includes(sortField) ? sortField : 'createTime';
            const orderFactor = sortOrder === 'asc' ? 1 : -1;

            normalizedList.sort((a, b) => {
                const getValue = (item) => {
                    if (normalizedSortField === 'difficulty') {
                        const key = String(item.difficulty || '').toLowerCase();
                        return difficultyOrder[key] || 99;
                    }
                    if (normalizedSortField === 'score') {
                        return item.score != null ? Number(item.score) : -Infinity;
                    }
                    return item.createTime ? Number(item.createTime) : 0;
                };

                const aValue = getValue(a);
                const bValue = getValue(b);
                if (aValue === bValue) return 0;
                return aValue > bValue ? orderFactor : -orderFactor;
            });

            const total = normalizedList.length;
            const size = Math.max(1, Number(pageSize) || 10);
            const currentPage = Math.max(1, Number(pageNum) || 1);
            const startIndex = (currentPage - 1) * size;
            const endIndex = startIndex + size;
            const pagedList = normalizedList.slice(startIndex, endIndex);

            const completedCount = normalizedList.filter(item => item.completed).length;
            const summary = {
                total,
                completed: completedCount,
                pending: total - completedCount
            };

            return res.send({
                success: true,
                data: {
                    list: pagedList,
                    total,
                    pageNum: currentPage,
                    pageSize: size,
                    summary
                }
            });
        } catch (error) {
            console.error('[自学] 获取自主练习列表失败:', error);
            return res.send({
                success: false,
                errorMsg: error.message || '获取自主练习列表失败'
            });
        }
    });


    app.get('/api/course/homework/summary', async function (req, res) {
        try {
            const { sp_course_id, sp_students_id } = req.query;
            if (!sp_course_id || !sp_students_id) {
                return res.send({ errorMsg: '参数不完整：需要 sp_course_id, sp_students_id' });
            }

            // 获取课程所有作业
            const allPracticesResponse = await models.sp_practice.listSync({ sp_course_id });
            const allPractices = Array.isArray(allPracticesResponse) ? allPracticesResponse : [];

            // 过滤有效作业（排除 type 为 4/6）
            const validPractices = allPractices.filter(practice => {
                return !['4', '6'].includes(String(practice.type)) && practice.status !== 2;
            });

            if (validPractices.length === 0) {
                return res.send({
                    summary: { total: 0, totalAnswered: 0, totalUnanswered: 0, totalClosed: 0, status: '暂无' },
                    homeworkList: []
                });
            }

            // 检查学生是否在课程中
            const courseStudentsResponse = await models.course_students.listSync({
                sp_course_id,
                sp_student_id: sp_students_id,
                state: 1
            });
            const courseStudents = Array.isArray(courseStudentsResponse) ? courseStudentsResponse : [];
            
            if (courseStudents.length === 0) {
                return res.send({
                    summary: { total: 0, totalAnswered: 0, totalUnanswered: 0, totalClosed: 0, status: '暂无' },
                    homeworkList: []
                });
            }

            // 获取分配给该学生的作业ID列表
            const practiceStudentResponse = await models.practice_student.listSync({
                sp_students_id
            });
            const practiceStudentList = Array.isArray(practiceStudentResponse) ? practiceStudentResponse : [];
            const assignedPracticeIds = new Set(practiceStudentList.map(ps => String(ps.sp_practice_id)));

            // 过滤作业：只保留发布范围为"全部学生"或分配给该学生的作业
            const assignedPractices = validPractices.filter(practice => {
                const practiceId = String(practice.id);
                return practice.assign_scope === 'all' || assignedPracticeIds.has(practiceId);
            });

            if (assignedPractices.length === 0) {
                return res.send({
                    summary: { total: 0, totalAnswered: 0, totalUnanswered: 0, totalClosed: 0, status: '暂无' },
                    homeworkList: []
                });
            }

            const validPracticeIds = assignedPractices.map(p => p.id);
            const practiceTopicResponse = await models.practice_topic.listSync({
                sp_practice_id: { $in: validPracticeIds }
            });
            const practiceTopicList = Array.isArray(practiceTopicResponse) ? practiceTopicResponse : [];

            if (practiceTopicList.length === 0) {
                return res.send({
                    summary: { total: 0, totalAnswered: 0, totalUnanswered: 0, totalClosed: 0, status: '暂无' },
                    homeworkList: []
                });
            }

            // 构建 practiceId 集合（只保留有关联题目的作业）
            const practiceIdSet = new Set(practiceTopicList.map(item => String(item.sp_practice_id)).filter(Boolean));

            const practicesWithTopics = assignedPractices.filter(p => practiceIdSet.has(String(p.id)));

            if (practicesWithTopics.length === 0) {
                return res.send({
                    summary: { total: 0, totalAnswered: 0, totalUnanswered: 0, totalClosed: 0, status: '暂无' },
                    homeworkList: []
                });
            }

            // 查询学生答题记录
            const studentPracticeRecordResponse = await models.sp_practice_record.listSync({
                sp_students_id: sp_students_id
            });
            const studentPracticeRecords = Array.isArray(studentPracticeRecordResponse) ? studentPracticeRecordResponse : [];
            const answeredPracticeIds = new Set(studentPracticeRecords.map(r => String(r.sp_practice_id)));

            // 统计
            let totalAnswered = 0, totalUnanswered = 0, totalClosed = 0;
            const homeworkList = practicesWithTopics.map(p => {
                const practiceId = String(p.id);
                const isAnswered = answeredPracticeIds.has(practiceId);
                const isClosed = p.status === 2;
                if (isClosed) totalClosed++;
                else if (isAnswered) totalAnswered++;
                else totalUnanswered++;

                return {
                    id: p.id,
                    title: p.name || '未命名作业',
                    status: isClosed ? 'closed' : (isAnswered ? 'done' : 'todo'),
                    practiceId: practiceId,
                    type: p.type,
                    statusValue: p.status
                };
            });

            const total = practicesWithTopics.length;
            const status = total === 0 ? '暂无' : (totalAnswered === total ? '已完成' : (totalAnswered > 0 ? '进行中' : '未开始'));

            return res.send({
                summary: { total, totalAnswered, totalUnanswered, totalClosed, status },
                homeworkList
            });

        } catch (error) {
            return res.send({
                errorMsg: '获取课程作业概览失败: ' + (error.message || error),
                summary: { total: 0, totalAnswered: 0, totalUnanswered: 0, totalClosed: 0, status: '暂无' },
                homeworkList: []
            });
        }
    });

    /**
     * 调试接口：分步骤获取数据
     * GET /api/chapter/homework/debug
     */
    app.get('/api/chapter/homework/debug', async function (req, res) {
        try {
            const { sp_course_id, chapterId, sp_students_id, step } = req.query;

            if (!sp_course_id || !chapterId) {
                return res.send({ errorMsg: '需要 sp_course_id 和 chapterId' });
            }

            const result = { step: step || 'all' };

            // 步骤1：获取章节
            if (!step || step === '1') {
                const chapterRes = await models.sp_chapter.listSync({ sp_course_id });
                const allChapters = Array.isArray(chapterRes) ? chapterRes : [];
                const getChildren = (pid) => {
                    return allChapters
                        .filter(x => x.parent_id === pid)
                        .map(x => [x.id, ...getChildren(x.id)])
                        .flat();
                };
                const allChapterIds = [chapterId, ...getChildren(chapterId)];
                result.step1 = {
                    allChapters: allChapters.length,
                    chapterIds: allChapterIds
                };
            }

            // 步骤2：获取作业
            if (!step || step === '2') {
                const allPractices = await models.sp_practice.listSync({ sp_course_id });
                result.step2 = {
                    allPractices: Array.isArray(allPractices) ? allPractices.length : 0,
                    practices: Array.isArray(allPractices) ? allPractices : []
                };
            }

            // 步骤3：过滤有效作业
            if (!step || step === '3') {
                const allPractices = await models.sp_practice.listSync({ sp_course_id });
                const validPractices = Array.isArray(allPractices)
                    ? allPractices.filter(p => !['4', '6'].includes(String(p.type)) && p.status !== 2)
                    : [];
                result.step3 = {
                    validPractices: validPractices.length,
                    practices: validPractices
                };
            }

            // 步骤4：获取作业-题目关联
            if (!step || step === '4') {
                const allPractices = await models.sp_practice.listSync({ sp_course_id });
                const validPractices = Array.isArray(allPractices)
                    ? allPractices.filter(p => !['4', '6'].includes(String(p.type)) && p.status !== 2)
                    : [];
                const validPracticeIds = validPractices.map(p => p.id);
                const practiceTopicList = await models.practice_topic.listSync({
                    sp_practice_id: { $in: validPracticeIds }
                });
                result.step4 = {
                    validPracticeIds: validPracticeIds,
                    practiceTopicCount: Array.isArray(practiceTopicList) ? practiceTopicList.length : 0,
                    practiceTopics: Array.isArray(practiceTopicList) ? practiceTopicList : []
                };
            }

            return res.send(result);

        } catch (error) {
            console.error('[调试接口] 处理失败:', error);
            return res.send({
                errorMsg: '调试失败: ' + (error.message || error)
            });
        }
    });
};

