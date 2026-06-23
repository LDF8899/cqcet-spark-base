module.exports = function (app, models, $, db, nm) {
    // 获取题目关联信息
    app.get('/api/topic/associations', async function (req, res) {
        try {
            const { topicId } = req.query;

            if (!topicId) {
                return res.status(400).json({
                    success: false,
                    errorMsg: '缺少题目ID参数'
                });
            }

            // 1. 查询该题目关联的所有作业（通过practice_topic表）
            const practiceTopics = await models.practice_topic.listSync({
                sp_topic_id: topicId,
                state: 1 // 只查询未删除的记录
            });

            if (!practiceTopics || practiceTopics.length === 0) {
                return res.json({
                    success: true,
                    topicId: topicId,
                    practices: [],
                    totalGradeCount: 0,
                    totalRecordCount: 0,
                    totalPracticeTopicCount: 0
                });
            }

            // 2. 获取所有关联的作业ID
            const practiceIds = practiceTopics.map(pt => pt.sp_practice_id);

            // 3. 查询作业详情
            const practices = await models.sp_practice.listSync({
                id: { $in: practiceIds },
                state: 1 // 只查询未删除的作业
            });

            // 4. 为每个作业统计学生完成记录数
            const practicesWithCounts = await Promise.all(
                practices.map(async (practice) => {
                    // 查询该作业该题目的学生答题记录数
                    const gradeRecords = await models.sp_practice_grade.listSync({
                        sp_practice_id: practice.id,
                        sp_topic_id: topicId,
                        state: 1 // 只查询未删除的记录
                    });
                    const gradeCount = Array.isArray(gradeRecords) ? gradeRecords.length : 0;

                    // 查询该作业的答题记录数（所有题目）
                    const recordRecords = await models.sp_practice_record.listSync({
                        sp_practice_id: practice.id,
                        state: 1 // 只查询未删除的记录
                    });
                    const recordCount = Array.isArray(recordRecords) ? recordRecords.length : 0;

                    return {
                        id: practice.id,
                        name: practice.name || '未命名作业',
                        type: practice.type,
                        studentCount: gradeCount,
                        totalRecords: recordCount
                    };
                })
            );

            // 5. 检查是否存在自主练习且有学生答题记录的情况
            const selfStudyPractices = practicesWithCounts.filter(p => p.type == 6); // type=6 是自主练习
            let hasSelfStudyProgressWarning = false;

            if (selfStudyPractices.length > 0) {
                // 检查这些自主练习是否有学生的答题记录
                for (const practice of selfStudyPractices) {
                    if (practice.studentCount > 0) {
                        hasSelfStudyProgressWarning = true;
                        break;
                    }
                }
            }

            // 6. 计算总数
            const totalGradeCount = practicesWithCounts.reduce((sum, p) => sum + p.studentCount, 0);
            const totalRecordCount = practicesWithCounts.reduce((sum, p) => sum + p.totalRecords, 0);

            res.json({
                success: true,
                topicId: topicId,
                practices: practicesWithCounts,
                totalGradeCount: totalGradeCount,
                totalRecordCount: totalRecordCount,
                totalPracticeTopicCount: practiceTopics.length,
                hasSelfStudyProgressWarning: hasSelfStudyProgressWarning
            });

        } catch (error) {
            console.error('获取题目关联信息失败:', error);
            res.status(500).json({
                success: false,
                errorMsg: '获取题目关联信息失败'
            });
        }
    });

    // 删除题目及关联记录
    app.post('/api/topic/delete-with-relations', async function (req, res) {
        try {
            const {
                topicId,
                deleteGrades = false,
                deleteRecords = false,
                deletePracticeTopics = false,
                deletePractices = false
            } = req.body;

            if (!topicId) {
                return res.status(400).json({
                    success: false,
                    errorMsg: '缺少题目ID参数'
                });
            }

            let deletedCounts = {
                grades: 0,
                records: 0,
                practiceTopics: 0,
                practices: 0,
                topic: 0
            };

            // 获取该题目关联的所有作业ID（用于后续删除操作）
            const practiceTopics = await models.practice_topic.listSync({
                sp_topic_id: topicId,
                state: 1 // 只查询未删除的关联
            });
            const practiceIds = practiceTopics ? practiceTopics.map(pt => pt.sp_practice_id) : [];

            // 1. 删除学生答题成绩 (sp_practice_grade) - 引用了practice_id和topic_id
            if (deleteGrades && practiceIds.length > 0) {
                // 查询要删除的答题成绩记录
                const gradesToDelete = await models.sp_practice_grade.listSync({
                    sp_topic_id: topicId,
                    sp_practice_id: { $in: practiceIds },
                    state: 1 // 只删除未删除的记录
                });

                if (gradesToDelete && gradesToDelete.length > 0) {
                    // 使用 removeSync 进行逻辑删除
                    for (const grade of gradesToDelete) {
                        await models.sp_practice_grade.removeSync({ id: grade.id });
                    }
                    deletedCounts.grades = gradesToDelete.length;
                }
            }

            // 2. 删除答题记录 (sp_practice_record) - 引用了practice_id
            if (deleteRecords && practiceIds.length > 0) {
                // 查询要删除的答题记录
                const recordsToDelete = await models.sp_practice_record.listSync({
                    sp_practice_id: { $in: practiceIds },
                    state: 1 // 只删除未删除的记录
                });

                if (recordsToDelete && recordsToDelete.length > 0) {
                    // 使用 removeSync 进行逻辑删除
                    for (const record of recordsToDelete) {
                        await models.sp_practice_record.removeSync({ id: record.id });
                    }
                    deletedCounts.records = recordsToDelete.length;
                }
            }

            // 3. 删除作业-题目关联 (practice_topic) - 引用了practice_id和topic_id
            if (deletePracticeTopics) {
                // 查询要删除的作业-题目关联记录
                const practiceTopicsToDelete = await models.practice_topic.listSync({
                    sp_topic_id: topicId,
                    state: 1 // 只删除未删除的记录
                });

                if (practiceTopicsToDelete && practiceTopicsToDelete.length > 0) {
                    // 使用 removeSync 进行逻辑删除
                    for (const pt of practiceTopicsToDelete) {
                        await models.practice_topic.removeSync({ id: pt.id });
                    }
                    deletedCounts.practiceTopics = practiceTopicsToDelete.length;
                }
            }

            // 4. 删除作业 (sp_practice) - 可能被practice_topic引用
            if (deletePractices && practiceIds.length > 0) {
                // 检查这些作业是否还有其他题目关联（除了当前要删除的题目）
                const remainingTopics = await models.practice_topic.listSync({
                    sp_practice_id: { $in: practiceIds },
                    sp_topic_id: { $ne: topicId }, // 不等于当前题目ID
                    state: 1 // 只考虑未删除的关联
                });

                // 只删除没有其他题目关联的作业
                const safePracticeIds = practiceIds.filter(practiceId =>
                    !remainingTopics.some(rt => rt.sp_practice_id === practiceId)
                );

                if (safePracticeIds.length > 0) {
                    // 查询要删除的作业
                    const practicesToDelete = await models.sp_practice.listSync({
                        id: { $in: safePracticeIds },
                        state: 1 // 只删除未删除的作业
                    });

                    if (practicesToDelete && practicesToDelete.length > 0) {
                        // 使用 removeSync 进行逻辑删除
                        for (const practice of practicesToDelete) {
                            await models.sp_practice.removeSync({ id: practice.id });
                        }
                        deletedCounts.practices = practicesToDelete.length;
                    }
                }
            }

            // 5. 最后删除题目本身 (sp_topic)
            await models.sp_topic.removeSync({ id: topicId });
            deletedCounts.topic = 1;

            res.json({
                success: true,
                message: '删除成功',
                deletedCounts: deletedCounts
            });

        } catch (error) {
            console.error('删除题目及关联记录失败:', error);
            res.status(500).json({
                success: false,
                errorMsg: '删除失败，请重试'
            });
        }
    });
};
