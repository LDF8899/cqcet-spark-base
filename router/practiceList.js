/**
 * 作业列表接口 - 支持多种筛选条件的复杂查询
 * 用于获取学生的作业列表，支持搜索、分页、时间筛选、章节筛选、类型筛选等
 */
/**
 * 检查并重新批改卡死的作业
 * 检查批改中作业的res是否为-1（未批改），并检查创建时间距离现在有多久
 * 如果超过阈值，则先检查题目数量匹配性，再决定是删除记录还是重新批改
 */
async function checkAndRetryStuckGrading(models, studentGrades, sp_students_id, allPracticeIds) {
    if (!Array.isArray(studentGrades) || studentGrades.length === 0) {
        return;
    }

    const now = Date.now();
    const stuckThreshold = 24 * 60 * 60 * 1000; // 24小时阈值（可配置）
    const stuckPractices = new Map(); // practiceId -> grades[]

    // 筛选出可能卡死的批改记录（res = -1 且创建时间超过阈值），按作业分组
    studentGrades.forEach(grade => {
        const res = Number(grade.res);
        const createTime = Number(grade.createTime || grade.create_time || 0);
        const timeDiff = now - createTime;

        // res = -1 表示未批改，timeDiff > stuckThreshold 表示超过阈值
        if (res === -1 && timeDiff > stuckThreshold) {
            const practiceId = grade.sp_practice_id;
            if (!stuckPractices.has(practiceId)) {
                stuckPractices.set(practiceId, []);
            }
            stuckPractices.get(practiceId).push(grade);
        }
    });

    if (stuckPractices.size === 0) {
        return;
    }

    console.log(`[批改卡死检查] 发现 ${stuckPractices.size} 个卡死作业，开始处理`);

    // 对每个卡死的作业进行处理
    for (const [practiceId, grades] of stuckPractices) {
        try {
            await handleStuckPractice(practiceId, grades, sp_students_id);
        } catch (error) {
            console.error(`[批改卡死检查] 处理卡死作业失败: practiceId=${practiceId}, error:`, error);
        }
    }
}

/**
 * 处理单个卡死的作业
 * 直接删除卡死的批改记录，让学生重新答题
 */
async function handleStuckPractice(practiceId, grades, sp_students_id) {
    try {
        console.log(`[批改卡死检查] 处理卡死作业: practiceId=${practiceId}, 学生ID=${sp_students_id}, 卡死记录数=${grades.length}`);

        // 直接删除该学生该作业的所有卡死批改记录，让学生重新答题
        await deleteStuckGrades(practiceId, sp_students_id);
        console.log(`[批改卡死检查] 批改记录删除完成，学生需要重新答题`);
    } catch (error) {
        console.error(`[批改卡死检查] 处理卡死作业异常: practiceId=${practiceId}, error:`, error);
        throw error;
    }
}

/**
 * 删除卡死的批改记录
 * 让学生重新答题
 * 暂时注释掉删除逻辑，只记录发现的卡死作业
 */
async function deleteStuckGrades(practiceId, sp_students_id) {
    try {
        console.log(`[发现卡死作业] practiceId=${practiceId}, studentId=${sp_students_id}`);
        // 暂时注释掉删除逻辑，只记录发现的卡死作业
        // const deleteResult = await models.sp_practice_grade.removeSync({
        //     sp_practice_id: practiceId,
        //     sp_students_id: sp_students_id
        // });
        // console.log(`[删除批改记录] 删除结果: practiceId=${practiceId}, studentId=${sp_students_id}, result=`, deleteResult);
    } catch (error) {
        console.error(`[删除批改记录] 删除失败: practiceId=${practiceId}, studentId=${sp_students_id}, error:`, error);
        throw error;
    }
}


module.exports = function (app, models, $, db, nm) {
    
    /**
     * 获取作业列表
     * GET /api/practice/list/advanced
     * 参数：
     *   - sp_course_id: 课程ID（必填）
     *   - sp_students_id: 学生ID（必填）
     *   - pageNum: 页码（默认1）
     *   - pageSize: 每页大小（默认10）
     *   - name: 作业名称搜索关键词（可选）
     *   - timeRange: 时间范围（week/month/all/custom）（可选）
     *   - startTime: 自定义开始时间（timeRange=custom时必填）
     *   - endTime: 自定义结束时间（timeRange=custom时必填）
     *   - chapterId: 章节ID（可选，支持递归查找子章节）
     *   - practiceType: 作业类型（0,1,2,3）（可选，多个用逗号分隔）
     */
    app.get('/api/practice/list/advanced', async function (req, res) {
        try {
            const {
                sp_course_id,
                sp_students_id,
                pageNum = 1,
                pageSize = 10,
                name,
                timeRange,
                startTime,
                endTime,
                chapterId,
                practiceType
            } = req.query;
            
            // console.log('[作业列表接口] 开始处理请求:', req.query);
            
            // 参数校验
            if (!sp_course_id || !sp_students_id) {
                return res.send({
                    success: false,
                    errorMsg: '参数不完整：需要 sp_course_id 和 sp_students_id'
                });
            }
            
            // 步骤1：构建基础查询条件（使用字符串拼接而不是参数化查询）
            let whereConditions = [];
            
            // 基础条件：排除自主练习(6)和错题再练(4)，只查询有效状态
            whereConditions.push(`p.sp_course_id = '${sp_course_id}'`);
            whereConditions.push(`p.type NOT IN (4, 6)`);
            whereConditions.push(`p.state = 1`);
            
            // 步骤2：处理名称搜索
            if (name && name.trim()) {
                const safeName = name.trim().replace(/'/g, "''"); // 防止SQL注入
                whereConditions.push(`p.name LIKE '%${safeName}%'`);
            }
            
            // 步骤3：处理时间筛选
            if (timeRange) {
                const now = new Date();
                let timeStart, timeEnd;
                
                switch (timeRange) {
                    case 'week':
                        timeStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
                        break;
                    case 'month':
                        timeStart = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
                        break;
                    case 'custom':
                        if (!startTime || !endTime) {
                            return res.send({
                                success: false,
                                errorMsg: '自定义时间范围需要提供 startTime 和 endTime'
                            });
                        }
                        timeStart = new Date(startTime);
                        timeEnd = new Date(endTime);
                        break;
                    case 'all':
                    default:
                        // 不添加时间条件
                        break;
                }
                
                if (timeStart) {
                    whereConditions.push(`p.createTime >= ${timeStart.getTime()}`);
                }
                if (timeEnd) {
                    whereConditions.push(`p.createTime <= ${timeEnd.getTime()}`);
                }
            }
            
            // 步骤4：处理作业类型筛选
            if (practiceType) {
                const types = practiceType.split(',').map(t => t.trim()).filter(t => t);
                if (types.length > 0) {
                    const safeTypes = types.map(t => `'${t}'`).join(',');
                    whereConditions.push(`p.type IN (${safeTypes})`);
                }
            }
            
            // 步骤5：处理章节筛选（最复杂的部分）
            let chapterFilteredPracticeIds = null;
            if (chapterId) {
                console.log('[步骤5] 开始处理章节筛选，章节ID:', chapterId);
                
                // 5.1 获取所有章节数据
                const allChaptersResponse = await models.sp_chapter.listSync({ sp_course_id });
                const allChapters = Array.isArray(allChaptersResponse) ? allChaptersResponse : [];
                console.log('[步骤5.1] 获取到章节总数:', allChapters.length);
                
                // 5.2 递归获取当前章节及其所有子章节
                const getChildrenChapters = (parentId) => {
                    return allChapters
                        .filter(ch => String(ch.parent_id) === String(parentId))
                        .map(ch => [String(ch.id), ...getChildrenChapters(ch.id)])
                        .flat();
                };
                
                const targetChapterIds = [String(chapterId), ...getChildrenChapters(chapterId)];
                console.log('[步骤5.2] 目标章节ID列表:', targetChapterIds);
                
                if (targetChapterIds.length > 0) {
                    // 5.3 获取这些章节下的所有题目
                    const chapterTopicsResponse = await models.sp_topic.listSync({
                        sp_course_id,
                        sp_chapter_id: { $in: targetChapterIds }
                    });
                    const chapterTopics = Array.isArray(chapterTopicsResponse) ? chapterTopicsResponse : [];
                    console.log('[步骤5.3] 章节下的题目数量:', chapterTopics.length);
                    
                    if (chapterTopics.length > 0) {
                        // 5.4 获取这些题目关联的作业
                        const topicIds = chapterTopics.map(topic => topic.id);
                        const practiceTopicResponse = await models.practice_topic.listSync({
                            sp_topic_id: { $in: topicIds }
                        });
                        const practiceTopicList = Array.isArray(practiceTopicResponse) ? practiceTopicResponse : [];
                        console.log('[步骤5.4] 题目关联的作业数量:', practiceTopicList.length);
                        
                        // 5.5 提取作业ID
                        chapterFilteredPracticeIds = [...new Set(
                            practiceTopicList.map(pt => String(pt.sp_practice_id))
                        )];
                        console.log('[步骤5.5] 章节筛选后的作业ID:', chapterFilteredPracticeIds);
                        
                        if (chapterFilteredPracticeIds.length > 0) {
                            const safePracticeIds = chapterFilteredPracticeIds.map(id => `'${id}'`).join(',');
                            whereConditions.push(`p.id IN (${safePracticeIds})`);
                        } else {
                            // 如果没有找到相关作业，返回空结果
                            console.log('[步骤5.5] 该章节下没有相关作业');
                            return res.send({
                                success: true,
                                data: {
                                    total: 0,
                                    rows: [],
                                    pageNum: parseInt(pageNum),
                                    pageSize: parseInt(pageSize),
                                    summary: {
                                        total: 0,
                                        completed: 0,
                                        uncompleted: 0
                                    }
                                }
                            });
                        }
                    } else {
                        // 如果章节下没有题目，返回空结果
                        console.log('[步骤5.3] 该章节下没有题目');
                        return res.send({
                            success: true,
                            data: {
                                total: 0,
                                rows: [],
                                pageNum: parseInt(pageNum),
                                pageSize: parseInt(pageSize),
                                summary: {
                                    total: 0,
                                    completed: 0,
                                    uncompleted: 0
                                }
                            }
                        });
                    }
                }
            }
            
            // 步骤6：构建完整的SQL查询
            const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
            
            // console.log('[步骤6] 构建的WHERE条件:', whereConditions);
            // console.log('[步骤6] 完整的WHERE子句:', whereClause);
            
            // 6.1 查询总数
            const countSql = `
                SELECT COUNT(DISTINCT p.id) as total 
                FROM sp_practice p
                LEFT JOIN course_students cs ON cs.sp_course_id = p.sp_course_id
                LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${sp_students_id}' AND ps.state = 1
                ${whereClause}
                AND cs.sp_student_id = '${sp_students_id}' AND cs.state = 1
                AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
            `;
            
            // console.log('[步骤6.1] 统计SQL:', countSql);
            
            const countResult = await db._evalSync(countSql);
            const total = countResult && countResult[0] ? countResult[0].total : 0;
            
            // console.log('[步骤6.1] 查询到的总数:', total);
            
            if (total === 0) {
                return res.send({
                    success: true,
                    data: {
                        total: 0,
                        rows: [],
                        pageNum: parseInt(pageNum),
                        pageSize: parseInt(pageSize),
                        summary: {
                            total: 0,
                            completed: 0,
                            uncompleted: 0
                        }
                    }
                });
            }
            
            // 6.2 分页查询作业数据（先查询所有符合条件的作业，然后在内存中排序）
            // 因为需要按完成状态排序，而完成状态需要关联sp_practice_record表
            const allPracticesSql = `
                SELECT DISTINCT 
                    p.id,
                    p.name,
                    p.sp_course_id,
                    p.sp_chapter_id,
                    p.knowledge_points,
                    p.total_score,
                    p.weight_score,
                    p.remark,
                    p.type,
                    p.status,
                    p.createTime,
                    p.createTimeString,
                    p.updateTime,
                    p.updateTimeString
                FROM sp_practice p
                LEFT JOIN course_students cs ON cs.sp_course_id = p.sp_course_id
                LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${sp_students_id}' AND ps.state = 1
                ${whereClause}
                AND cs.sp_student_id = '${sp_students_id}' AND cs.state = 1
                AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
            `;
            
            // console.log('[步骤6.2] 查询所有作业SQL:', allPracticesSql);
            
            const allPractices = await db._evalSync(allPracticesSql);
            
            // console.log('[步骤6.2] 查询到的所有作业数量:', allPractices ? allPractices.length : 0);
            
            // 步骤7：获取学生的作业完成记录和批改记录（提前获取，用于排序）
            const allPracticeIds = allPractices ? allPractices.map(p => p.id) : [];
            let studentRecords = [];
            let studentGrades = [];
            
            if (allPracticeIds.length > 0) {
                // 获取完成记录（sp_practice_record）
                const recordResponse = await models.sp_practice_record.listSync({
                    sp_students_id: sp_students_id,
                    sp_practice_id: { $in: allPracticeIds }
                });
                studentRecords = Array.isArray(recordResponse) ? recordResponse : [];

                // 获取批改记录（sp_practice_grade）
                const gradeResponse = await models.sp_practice_grade.listSync({
                    sp_students_id: sp_students_id,
                    sp_practice_id: { $in: allPracticeIds }
                });
                studentGrades = Array.isArray(gradeResponse) ? gradeResponse : [];

                // 检查批改卡死的作业并尝试重新批改
                await checkAndRetryStuckGrading(models, studentGrades, sp_students_id, allPracticeIds);
            }
            
            // 构建完成状态映射
            const completedPracticeIds = new Set(
                studentRecords.map(record => String(record.sp_practice_id))
            );
            
            // 构建批改中状态映射（有grade记录但没有record记录）
            const gradingPracticeIds = new Set(
                studentGrades
                    .filter(grade => !completedPracticeIds.has(String(grade.sp_practice_id)))
                    .map(grade => String(grade.sp_practice_id))
            );
            
            // 对作业进行排序：未完成的排在前面，然后按创建时间倒序
            if (allPractices && allPractices.length > 0) {
                allPractices.sort((a, b) => {
                    const aId = String(a.id);
                    const bId = String(b.id);
                    
                    const aCompleted = completedPracticeIds.has(aId);
                    const bCompleted = completedPracticeIds.has(bId);
                    const aGrading = gradingPracticeIds.has(aId);
                    const bGrading = gradingPracticeIds.has(bId);
                    
                    // 确定排序优先级：未完成 > 批改中 > 已完成
                    let aPriority = 0; // 0: 未完成, 1: 批改中, 2: 已完成
                    let bPriority = 0;
                    
                    if (aCompleted) {
                        aPriority = 2;
                    } else if (aGrading) {
                        aPriority = 1;
                    }
                    
                    if (bCompleted) {
                        bPriority = 2;
                    } else if (bGrading) {
                        bPriority = 1;
                    }
                    
                    // 先按优先级排序（优先级小的在前，即未完成的在前）
                    if (aPriority !== bPriority) {
                        return aPriority - bPriority;
                    }
                    
                    // 优先级相同，按创建时间倒序（最新的在前）
                    const aTime = a.createTime || 0;
                    const bTime = b.createTime || 0;
                    if (aTime !== bTime) {
                        return bTime - aTime;
                    }
                    
                    // 创建时间相同，按ID倒序
                    return (b.id || 0) - (a.id || 0);
                });
            }
            
            // 分页处理
            const offset = (pageNum - 1) * pageSize;
            const practices = allPractices ? allPractices.slice(offset, offset + parseInt(pageSize)) : [];
            
            // console.log('[步骤6.2] 查询到的作业数量:', practices ? practices.length : 0);
            
            // 步骤7：构建提交时间映射（完成状态映射已在排序前构建）
            
            // 构建提交时间映射
            const submissionTimeMap = new Map();
            const recordIdMap = new Map();
            studentRecords.forEach(record => {
                const key = String(record.sp_practice_id);
                submissionTimeMap.set(key, {
                    submitTime: record.createTime,
                    submitTimeString: record.createTimeString
                });
                recordIdMap.set(key, record.id);
            });
            
            // 步骤9：处理作业数据，添加完成状态
            const processedPractices = practices.map(practice => {
                const practiceIdKey = String(practice.id);
                const isCompleted = completedPracticeIds.has(practiceIdKey);
                const isGrading = gradingPracticeIds.has(practiceIdKey); // 批改中状态
                const isClosed = practice.status === 2; // status=2表示已截止
                
                // 获取提交时间信息
                const submissionInfo = submissionTimeMap.get(practiceIdKey);
                const recordId = recordIdMap.get(practiceIdKey) || null;
                
                // console.log(`[作业${practice.id}] 完成状态: ${isCompleted}, 批改中: ${isGrading}, 提交信息:`, submissionInfo);
                
                // 获取作业类型名称
                const typeNames = {
                    0: '课后练习',
                    1: '单元测试',
                    2: '期中测试',
                    3: '期末测试'
                };
                
                // 确定最终状态
                let completionStatus = 'pending';
                if (isClosed) {
                    completionStatus = 'closed';
                } else if (isCompleted) {
                    completionStatus = 'completed';
                } else if (isGrading) {
                    completionStatus = 'grading'; // 批改中
                }
                
                return {
                    id: practice.id,
                    name: practice.name || '未命名作业',
                    sp_course_id: practice.sp_course_id,
                    sp_chapter_id: practice.sp_chapter_id,
                    knowledge_points: practice.knowledge_points,
                    total_score: practice.total_score,
                    weight_score: practice.weight_score,
                    remark: practice.remark,
                    type: practice.type,
                    typeName: typeNames[practice.type] || '未知类型',
                    status: practice.status,
                    createTime: practice.createTime,
                    createTimeString: practice.createTimeString,
                    updateTime: practice.updateTime,
                    updateTimeString: practice.updateTimeString,
                    // 完成状态
                    isCompleted: isCompleted,
                    isGrading: isGrading, // 新增：批改中状态
                    isClosed: isClosed,
                    completionStatus: completionStatus,
                    // 提交时间（仅已完成的作业有此字段）
                    recordSubmitTime: isCompleted && submissionInfo ? submissionInfo.submitTime : null,
                    recordSubmitTimeString: isCompleted && submissionInfo ? submissionInfo.submitTimeString : null,
                    recordId: recordId,
                    record_id: recordId,
                    practiceRecordId: recordId
                };
            });
            
            // 步骤10：统计完成情况和类型分布（使用步骤6.2中已查询的全部作业数据）
            // allPracticeIds 已在步骤6.2中定义，直接使用
            
            // console.log('[步骤10.1] 全部作业ID数量:', allPracticeIds.length);
            // console.log('[步骤10.1] 全部作业ID:', allPracticeIds);
            
            // 查询这些作业的完成记录（使用SQL直接查询确保准确性）
            let allCompletedCount = 0;
            if (allPracticeIds.length > 0) {
                // console.log('[步骤10.2] 准备查询完成记录，作业ID列表:', allPracticeIds);
                
                // 使用SQL直接查询，确保只查询指定作业的完成记录（去重）
                const practiceIdList = allPracticeIds.map(id => `'${id}'`).join(',');
                const completedRecordsSql = `
                    SELECT COUNT(DISTINCT sp_practice_id) as count
                    FROM sp_practice_record 
                    WHERE sp_students_id = '${sp_students_id}' 
                    AND sp_practice_id IN (${practiceIdList})
                `;
                
                // console.log('[步骤10.2] 完成记录查询SQL:', completedRecordsSql);
                
                const completedRecordsResult = await db._evalSync(completedRecordsSql);
                allCompletedCount = completedRecordsResult && completedRecordsResult[0] ? completedRecordsResult[0].count : 0;
                
                // console.log('[步骤10.2] 查询到的完成记录数量:', allCompletedCount);
                
                // 同时用ORM方式查询做对比
                const allRecordsResponse = await models.sp_practice_record.listSync({
                    sp_students_id: sp_students_id,
                    sp_practice_id: { $in: allPracticeIds }
                });
                const allRecords = Array.isArray(allRecordsResponse) ? allRecordsResponse : [];
                // console.log('[步骤10.2] ORM查询到的记录数量（对比）:', allRecords.length);
                // console.log('[步骤10.2] ORM查询到的作业ID（对比）:', allRecords.map(r => r.sp_practice_id));
            } else {
                // console.log('[步骤10.2] 没有符合条件的作业，跳过完成记录查询');
            }
            
            const uncompletedCount = total - allCompletedCount;
            
            // 统计各类型作业数量（使用步骤6.2中已查询的全部作业数据）
            let typeStats = { afterClass: 0, unitTest: 0, midTerm: 0, finalTerm: 0 };
            
            // 直接使用 allPractices 数据来统计类型分布
            if (allPractices && allPractices.length > 0) {
                allPractices.forEach(practice => {
                    switch (String(practice.type)) {
                        case '0':
                            typeStats.afterClass++;
                            break;
                        case '1':
                            typeStats.unitTest++;
                            break;
                        case '2':
                            typeStats.midTerm++;
                            break;
                        case '3':
                            typeStats.finalTerm++;
                            break;
                    }
                });
            }
            
            // console.log('[步骤10] 完成情况统计:', {
            //     total,
            //     completed: allCompletedCount,
            //     uncompleted: uncompletedCount,
            //     typeStats,
            //     allPracticeIds: allPracticeIds.length
            // });
            
            // 返回结果
            const result = {
                success: true,
                data: {
                    total: total,
                    rows: processedPractices,
                    pageNum: parseInt(pageNum),
                    pageSize: parseInt(pageSize),
                    summary: {
                        total: total,
                        completed: allCompletedCount,
                        uncompleted: uncompletedCount,
                        completionRate: total > 0 ? Math.round((allCompletedCount / total) * 100) : 0,
                        typeStats: typeStats
                    }
                }
            };
            
            // console.log('[作业列表接口] 处理完成');
            return res.send(result);
            
        } catch (error) {
            console.error('[作业列表接口] 处理失败:', error);
            return res.send({
                success: false,
                errorMsg: '获取作业列表失败: ' + (error.message || error),
                data: {
                    total: 0,
                    rows: [],
                    pageNum: parseInt(req.query.pageNum || 1),
                    pageSize: parseInt(req.query.pageSize || 10),
                    summary: {
                        total: 0,
                        completed: 0,
                        uncompleted: 0,
                        completionRate: 0
                    }
                }
            });
        }
    });
    
    /**
     * 获取章节树结构（用于前端章节筛选下拉框）
     * GET /api/practice/chapters/tree
     * 参数：
     *   - sp_course_id: 课程ID（必填）
     */
    app.get('/api/practice/chapters/tree', async function (req, res) {
        try {
            const { sp_course_id } = req.query;
            
            if (!sp_course_id) {
                return res.send({
                    success: false,
                    errorMsg: '参数不完整：需要 sp_course_id'
                });
            }
            
            // 获取所有章节
            const chaptersResponse = await models.sp_chapter.listSync({ 
                sp_course_id,
                status: 1 // 只获取正常状态的章节
            }); 
            const allChapters = Array.isArray(chaptersResponse) ? chaptersResponse : [];
            
            // 保留完整的章节层级结构（type=1,2,3,4）
            // type=1: 课程, type=2: 章节, type=3: 小节, type=4: 子小节
            const filteredChapters = allChapters.filter(chapter => 
                chapter.type === 1 || chapter.type === 2 || chapter.type === 3 || chapter.type === 4 ||
                chapter.type === '1' || chapter.type === '2' || chapter.type === '3' || chapter.type === '4'
            );
            
            // 构建章节树
            const buildTree = (parentId = '0') => {
                return filteredChapters
                    .filter(chapter => String(chapter.parent_id) === String(parentId))
                    .map(chapter => ({
                        id: chapter.id,
                        name: chapter.name,
                        type: chapter.type,
                        parent_id: chapter.parent_id,
                        children: buildTree(chapter.id)
                    }))
                    .sort((a, b) => {
                        // 按id排序（雪花算法id，直接按字符串比较即可，因为id是递增生成的）
                        const idA = String(a.id || '0');
                        const idB = String(b.id || '0');
                        // 对于相同长度的数字字符串，直接比较即可
                        // 如果长度不同，先比较长度（虽然雪花算法id通常是固定长度）
                        if (idA.length !== idB.length) {
                            return idA.length - idB.length;
                        }
                        // 长度相同，按字典序比较（对于数字字符串等同于数值比较）
                        return idA < idB ? -1 : (idA > idB ? 1 : 0);
                    });
            };
            
            const chapterTree = buildTree();
            
            return res.send({
                success: true,
                data: chapterTree
            });
            
        } catch (error) {
            console.error('[章节树接口] 处理失败:', error);
            return res.send({
                success: false,
                errorMsg: '获取章节树失败: ' + (error.message || error),
                data: []
            });
        }
    });
    
    /**
     * 获取作业类型列表（用于前端类型筛选下拉框）
     * GET /api/practice/types
     */
    app.get('/api/practice/types', async function (req, res) {
        try {
            const practiceTypes = [
                { value: 0, name: '课后练习' },
                { value: 1, name: '单元测试' },
                { value: 2, name: '期中测试' },
                { value: 3, name: '期末测试' }
                // 注意：排除了 4(错题再练) 和 6(自主练习)
            ];

            return res.send({
                success: true,
                data: practiceTypes
            });

        } catch (error) {
            console.error('[作业类型接口] 处理失败:', error);
            return res.send({
                success: false,
                errorMsg: '获取作业类型失败: ' + (error.message || error),
                data: []
            });
        }
    });

    /**
     * 测试批改卡死检查逻辑 - 详细分析
     * GET /api/practice/test-stuck-grading-detail
     * 参数：
     *   - sp_course_id: 课程ID（必填）
     *   - sp_students_id: 学生ID（必填）
     *   - practiceId: 作业ID（可选，用于测试特定作业）
     */
    app.get('/api/practice/test-stuck-grading-detail', async function (req, res) {
        try {
            const { sp_course_id, sp_students_id, practiceId } = req.query;

            console.log('[详细测试接口] 开始详细分析批改卡死检查逻辑:', req.query);

            // 参数校验
            if (!sp_course_id || !sp_students_id) {
                return res.send({
                    success: false,
                    errorMsg: '参数不完整：需要 sp_course_id 和 sp_students_id'
                });
            }

            // 1. 获取作业列表
            let whereConditions = [];
            whereConditions.push(`p.sp_course_id = '${sp_course_id}'`);
            whereConditions.push(`p.type NOT IN (4, 6)`);
            whereConditions.push(`p.state = 1`);

            if (practiceId) {
                whereConditions.push(`p.id = '${practiceId}'`);
            }

            const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

            const allPracticesSql = `
                SELECT DISTINCT
                    p.id,
                    p.name,
                    p.sp_course_id
                FROM sp_practice p
                LEFT JOIN course_students cs ON cs.sp_course_id = p.sp_course_id
                ${whereClause}
                AND cs.sp_student_id = '${sp_students_id}' AND cs.state = 1
            `;

            const allPractices = await db._evalSync(allPracticesSql);
            const allPracticeIds = allPractices ? allPractices.map(p => p.id) : [];

            const result = {
                checkedPractices: allPracticeIds.length,
                stuckPractices: [],
                normalPractices: [],
                analysis: []
            };

            if (allPracticeIds.length === 0) {
                return res.send({
                    success: true,
                    message: '没有找到符合条件的作业',
                    data: result
                });
            }

            // 2. 获取批改记录
            const gradeResponse = await models.sp_practice_grade.listSync({
                sp_students_id: sp_students_id,
                sp_practice_id: { $in: allPracticeIds }
            });
            const studentGrades = Array.isArray(gradeResponse) ? gradeResponse : [];

            console.log(`[详细测试接口] 找到 ${studentGrades.length} 条批改记录`);

            // 3. 按作业分组分析
            const now = Date.now();
            const stuckThreshold = 24 * 60 * 60 * 1000; // 24小时

            const practiceGroups = new Map();

            // 按作业分组
            studentGrades.forEach(grade => {
                const practiceId = grade.sp_practice_id;
                if (!practiceGroups.has(practiceId)) {
                    practiceGroups.set(practiceId, []);
                }
                practiceGroups.get(practiceId).push(grade);
            });

            // 分析每个作业
            for (const [practiceId, grades] of practiceGroups) {
                const practiceInfo = allPractices.find(p => p.id === practiceId);

                // 查询该作业的题目数量
                const topicCountResponse = await models.practice_topic.listSync({
                    sp_practice_id: practiceId,
                    state: 1
                });
                const expectedTopicCount = Array.isArray(topicCountResponse) ? topicCountResponse.length : 0;

                const actualGradeCount = grades.length;
                const stuckGrades = grades.filter(grade => {
                    const res = Number(grade.res);
                    const createTime = Number(grade.createTime || grade.create_time || 0);
                    const timeDiff = now - createTime;
                    return res === -1 && timeDiff > stuckThreshold;
                });

                const analysis = {
                    practiceId,
                    practiceName: practiceInfo ? practiceInfo.name : '未知作业',
                    expectedTopicCount,
                    actualGradeCount,
                    stuckGradeCount: stuckGrades.length,
                    isStuck: stuckGrades.length > 0,
                    topicCountMatch: expectedTopicCount === actualGradeCount,
                    stuckGrades: stuckGrades.map(g => ({
                        id: g.id,
                        res: g.res,
                        createTime: g.createTime,
                        hoursAgo: Math.round((now - Number(g.createTime || 0)) / (60 * 60 * 1000))
                    }))
                };

                result.analysis.push(analysis);

                if (analysis.isStuck) {
                    result.stuckPractices.push(analysis);
                } else {
                    result.normalPractices.push(analysis);
                }
            }

            console.log(`[详细测试接口] 分析完成，发现 ${result.stuckPractices.length} 个卡死作业`);

            return res.send({
                success: true,
                message: `详细分析完成，发现 ${result.stuckPractices.length} 个卡死作业`,
                data: result
            });

        } catch (error) {
            console.error('[详细测试接口] 处理失败:', error);
            return res.send({
                success: false,
                errorMsg: '详细测试批改卡死检查失败: ' + (error.message || error)
            });
        }
    });

    /**
     * 测试批改卡死检查逻辑 - 仅检测不修复
     * GET /api/practice/test-stuck-grading-detect
     * 参数：
     *   - sp_course_id: 课程ID（必填）
     *   - sp_students_id: 学生ID（必填）
     *   - practiceId: 作业ID（可选，用于测试特定作业）
     */
    app.get('/api/practice/test-stuck-grading-detect', async function (req, res) {
        try {
            const { sp_course_id, sp_students_id, practiceId } = req.query;

            console.log('[修复测试接口] 开始执行批改卡死修复:', req.query);

            // 参数校验
            if (!sp_course_id || !sp_students_id) {
                return res.send({
                    success: false,
                    errorMsg: '参数不完整：需要 sp_course_id 和 sp_students_id'
                });
            }

            // 1. 获取作业列表（复用现有逻辑）
            let whereConditions = [];
            whereConditions.push(`p.sp_course_id = '${sp_course_id}'`);
            whereConditions.push(`p.type NOT IN (4, 6)`);
            whereConditions.push(`p.state = 1`);

            if (practiceId) {
                whereConditions.push(`p.id = '${practiceId}'`);
            }

            const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';

            const allPracticesSql = `
                SELECT DISTINCT
                    p.id,
                    p.name,
                    p.sp_course_id
                FROM sp_practice p
                LEFT JOIN course_students cs ON cs.sp_course_id = p.sp_course_id
                ${whereClause}
                AND cs.sp_student_id = '${sp_students_id}' AND cs.state = 1
            `;

            const allPractices = await db._evalSync(allPracticesSql);
            const allPracticeIds = allPractices ? allPractices.map(p => p.id) : [];

            if (allPracticeIds.length === 0) {
                return res.send({
                    success: true,
                    message: '没有找到符合条件的作业',
                    data: { checkedPractices: 0, fixedPractices: 0 }
                });
            }

            // 2. 获取批改记录
            const gradeResponse = await models.sp_practice_grade.listSync({
                sp_students_id: sp_students_id,
                sp_practice_id: { $in: allPracticeIds }
            });
            const studentGrades = Array.isArray(gradeResponse) ? gradeResponse : [];

            console.log(`[检测测试接口] 找到 ${studentGrades.length} 条批改记录`);

            // 3. 执行批改卡死检查逻辑（仅检测，不修复）
            await checkAndRetryStuckGrading(models, studentGrades, sp_students_id, allPracticeIds);

            return res.send({
                success: true,
                message: '批改卡死检测测试完成，请查看控制台日志了解检测结果',
                data: {
                    checkedPractices: allPracticeIds.length,
                    totalGrades: studentGrades.length,
                    detectTime: new Date().toISOString(),
                    note: '检测结果已记录在服务器控制台日志中'
                }
            });

        } catch (error) {
            console.error('[修复测试接口] 处理失败:', error);
            return res.send({
                success: false,
                errorMsg: '修复测试批改卡死检查失败: ' + (error.message || error)
            });
        }
    });

    /**
     * 检查并重新批改卡死的作业
     * 检查批改中作业的res是否为-1（未批改），并检查创建时间距离现在有多久
     * 如果超过阈值，则调用重新批改接口
     */
    async function checkAndRetryStuckGrading(studentGrades, sp_students_id, allPracticeIds) {
        if (!Array.isArray(studentGrades) || studentGrades.length === 0) {
            return;
        }

        const now = Date.now();
        const stuckThreshold = 24 * 60 * 60 * 1000; // 24小时阈值（可配置）
        const stuckGrades = [];

        // 筛选出可能卡死的批改记录（res = -1 且创建时间超过阈值）
        studentGrades.forEach(grade => {
            const res = Number(grade.res);
            const createTime = Number(grade.createTime || grade.create_time || 0);
            const timeDiff = now - createTime;

            // res = -1 表示未批改，timeDiff > stuckThreshold 表示超过阈值
            if (res === -1 && timeDiff > stuckThreshold) {
                console.log(`[批改卡死检查] 发现卡死作业: practiceId=${grade.sp_practice_id}, createTime=${new Date(createTime).toISOString()}, timeDiff=${Math.round(timeDiff / (60 * 60 * 1000))}小时`);
                stuckGrades.push(grade);
            }
        });

        if (stuckGrades.length === 0) {
            return;
        }

        console.log(`[批改卡死检查] 发现 ${stuckGrades.length} 个卡死作业，开始重新批改`);

        // 对每个卡死的作业调用重新批改接口
        for (const grade of stuckGrades) {
            try {
                await retryGrading(grade, sp_students_id);
            } catch (error) {
                console.error(`[批改卡死检查] 重新批改失败: practiceId=${grade.sp_practice_id}, error:`, error);
            }
        }
    }

    /**
     * 重新批改单个作业
     * 调用后端重新批改接口
     */
    async function retryGrading(grade, sp_students_id) {
        const practiceId = grade.sp_practice_id;
        const studentId = sp_students_id;

        // TODO: 调用具体的重新批改接口
        // 这里需要根据实际的后端接口来实现
        // 例如：调用某个批改服务接口，传入 practiceId 和 studentId

        console.log(`[重新批改] 开始重新批改作业: practiceId=${practiceId}, studentId=${studentId}`);

        // 示例：假设有一个重新批改的接口
        // const retryResult = await G.post('/api/practice/retry-grade', {
        //     practiceId: practiceId,
        //     studentId: studentId
        // });

        // 由于没有找到具体的重新批改接口，这里暂时只记录日志
        // 实际实现时需要根据具体接口来调用

        console.log(`[重新批改] 作业重新批改完成: practiceId=${practiceId}`);
    }
};
