/**
 * 同步课程进度路由
 * 提供异步接口来重新计算和更新课程中所有学生的进度
 */

module.exports = function (app, models, $, db, nm) {
    const exports = {};

    // 雪花算法ID生成器
    const SnowflakeIdGenerator = class {
        constructor(workerId, dataCenterId) {
            this.workerId = workerId || 1;
            this.dataCenterId = dataCenterId || 1;
            this.sequence = 0;

            // 2015-01-01 作为基准时间 (与Java版本一致)
            this.twepoch = 1420041600000;

            this.workerIdBits = 5;
            this.dataCenterIdBits = 5;
            this.sequenceBits = 12;

            this.maxWorkerId = -1 ^ (-1 << this.workerIdBits);
            this.maxDataCenterId = -1 ^ (-1 << this.dataCenterIdBits);
            this.sequenceMask = -1 ^ (-1 << this.sequenceBits);

            this.workerIdShift = this.sequenceBits;
            this.dataCenterIdShift = this.sequenceBits + this.workerIdBits;
            this.timestampLeftShift = this.sequenceBits + this.workerIdBits + this.dataCenterIdBits;
            this.lastTimestamp = -1;
        }

        nextId() {
            let timestamp = Date.now();

            if (timestamp < this.lastTimestamp) {
                throw new Error(`时钟回拨，拒绝生成ID。${this.lastTimestamp - timestamp}ms`);
            }

            if (this.lastTimestamp === timestamp) {
                this.sequence = (this.sequence + 1) & this.sequenceMask;
                if (this.sequence === 0) {
                    timestamp = this.tilNextMillis(this.lastTimestamp);
                }
            } else {
                this.sequence = 0;
            }

            this.lastTimestamp = timestamp;

            // 使用BigInt确保大整数运算正确
            const id = (
                (BigInt(timestamp - this.twepoch) << BigInt(this.timestampLeftShift)) |
                (BigInt(this.dataCenterId) << BigInt(this.dataCenterIdShift)) |
                (BigInt(this.workerId) << BigInt(this.workerIdShift)) |
                BigInt(this.sequence)
            );

            // 确保返回19位正数ID
            const idStr = id.toString();
            if (idStr.length < 19) {
                // 如果不足19位，前面补0
                return idStr.padStart(19, '0');
            }
            return idStr;
        }

        tilNextMillis(lastTimestamp) {
            let timestamp = Date.now();
            while (timestamp <= lastTimestamp) {
                timestamp = Date.now();
            }
            return timestamp;
        }
    };

    const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);

    // 全局任务队列，用于控制并发同步任务
    const syncTaskQueue = [];
    let isProcessingTask = false;

    // 任务队列处理函数
    async function processTaskQueue() {
        if (isProcessingTask || syncTaskQueue.length === 0) {
            return;
        }

        isProcessingTask = true;

        while (syncTaskQueue.length > 0) {
            const task = syncTaskQueue.shift();
            try {
                console.log(`开始执行同步任务: ${task.taskId}`);
                await task.handler();
                console.log(`同步任务完成: ${task.taskId}`);
            } catch (error) {
                console.error(`同步任务失败: ${task.taskId}`, error);
            }
        }

        isProcessingTask = false;
    }

    // 添加任务到队列
    function addSyncTask(taskId, handler) {
        return new Promise((resolve, reject) => {
            syncTaskQueue.push({
                taskId,
                handler: async () => {
                    try {
                        const result = await handler();
                        resolve(result);
                    } catch (error) {
                        reject(error);
                    }
                }
            });

            // 启动队列处理
            setImmediate(() => {
                processTaskQueue();
            });
        });
    }

    // 学生章节得分计算函数
    async function student_chapter(studentId, courseId) {
        //学生得分
        let studentGrade = array2Object(await db._evalSync(`
            select avg(students_topic_grade.grade) as grade,sp_topic.sp_chapter_id from
            (SELECT avg(grade) as grade,sp_topic_id
            FROM sp_practice_grade
            where sp_students_id = '${studentId}' and state = 1
            group by sp_topic_id) as students_topic_grade
            left join sp_topic
            on sp_topic.id = students_topic_grade.sp_topic_id
            where sp_topic.sp_course_id = '${courseId}'
            group by sp_topic.sp_chapter_id;`),
            'sp_chapter_id')
        //知识点出题分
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
                    AND sp_practice_grade.sp_students_id = '${studentId}'
                    AND sp_practice_grade.state = 1
                WHERE sp_topic.sp_course_id = '${courseId}'
                    AND sp_practice.type IN ('0', '1', '2', '3', '6')
                    AND ((sp_practice.create_by = '${studentId}' AND sp_practice.type IN ('4', '6'))
                    OR sp_practice.type NOT IN ('4', '6'))
                    AND (sp_practice_grade.id IS NOT NULL OR sp_practice_grade.res = '-1')
                GROUP BY sp_topic.sp_chapter_id
            ) AS s_g ON s_g.sp_chapter_id = s_c.id
            WHERE s_c.sp_course_id = '${courseId}' AND s_c.state = 1;`),
            'sp_chapter_id')
        let chapter = await models.sp_chapter.listSync({ sp_course_id: courseId }, { sort: { id: 1 } })
        return await computScore(chapter, studentGrade, chapterGrade)
    }

    // 计算得分
    async function computScore(chapter, studentGrade, chapterGrade) {
        //构建知识节点树
        let chapterObj = {}//知识点对象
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
        //从叶子节点开始反向更新得分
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

    /**
     * 获取课程学生进度表的最后更新时间
     * @param {string} spCourseId - 课程ID
     * @returns {Promise<number|null>} 最后更新时间戳
     */
    async function getLastUpdateTime(spCourseId) {
        try {
            const result = await models.sp_students_course_progress.listSync(
                {
                    sp_course_id: spCourseId,
                    state: 1
                },
                {
                    projection: { updateTime: 1 },
                    sort: { updateTime: -1 },
                    limit: 1
                }
            );

            if (result && result.length > 0 && result[0].updateTime) {
                return Number(result[0].updateTime);
            }

            return null;
        } catch (error) {
            console.error(`获取课程 ${spCourseId} 最后更新时间失败:`, error);
            return null;
        }
    }

    /**
     * 检查课程进度是否需要更新
     * @param {string} spCourseId - 课程ID
     * @param {number} maxAgeMs - 最大年龄（毫秒），默认1小时
     * @returns {Promise<Object>} 检查结果
     */
    async function checkCourseProgressUpdateNeeded(spCourseId, maxAgeMs = 60 * 60 * 1000) {
        try {
            const lastUpdateTime = await getLastUpdateTime(spCourseId);
            const now = Date.now();
            const needsUpdate = !lastUpdateTime || (now - lastUpdateTime) > maxAgeMs;

            return {
                lastUpdateTime: lastUpdateTime,
                needsUpdate: needsUpdate,
                ageMs: lastUpdateTime ? now - lastUpdateTime : null,
                maxAgeMs: maxAgeMs
            };
        } catch (error) {
            console.error(`检查课程 ${spCourseId} 更新需求失败:`, error);
            return {
                lastUpdateTime: null,
                needsUpdate: true, // 出错时默认需要更新
                error: error.message
            };
        }
    }

    /**
     * 批量计算并更新课程中所有学生的进度
     * @param {string} spCourseId - 课程ID
     * @param {Object} options - 可选参数
     * @param {boolean} options.forceUpdate - 是否强制更新所有记录（不检查时间）
     * @param {number} options.batchSize - 批量处理大小，默认20
     * @param {boolean} options.updateMasteryDegree - 是否更新掌握度，默认true
     * @param {string} unitId - 数据隔离字段，从请求头获取
     * @returns {Promise<Object>} 处理结果
     */
    async function recalcCourseStudentsProgress(spCourseId, options = {}, unitId = '') {
        const { forceUpdate = false, batchSize = 20, updateMasteryDegree = true } = options;

        try {
            console.log(`[开始] 重新计算课程 ${spCourseId} 的学生进度`);

            // 检查课程是否存在
            const courseInfo = await models.sp_course.findSync({ id: spCourseId, state: 1 });
            if (!courseInfo) {
                throw new Error(`课程 ${spCourseId} 不存在或已删除`);
            }

            // 获取课程下的所有学生（通过course_students关联表）
            const courseStudents = await models.course_students.listSync(
                { sp_course_id: spCourseId, state: 1 },
                { projection: { sp_student_id: 1 } }
            );

            if (!courseStudents || courseStudents.length === 0) {
                console.log(`课程 ${spCourseId} 没有学生`);
                return {
                    success: true,
                    data: {
                        courseId: spCourseId,
                        processed: 0,
                        message: '该课程没有学生'
                    }
                };
            }

            // 获取学生详细信息
            const studentIds = courseStudents.map(cs => cs.sp_student_id);
            const students = await models.sp_students.listSync(
                { student_id: { $in: studentIds }, state: 1 },
                { projection: { student_id: 1, name: 1 } }
            );

            if (!students || students.length === 0) {
                console.log(`课程 ${spCourseId} 没有学生`);
                return {
                    success: true,
                    data: {
                        courseId: spCourseId,
                        processed: 0,
                        message: '该课程没有学生'
                    }
                };
            }

            console.log(`课程 ${spCourseId} 共有 ${students.length} 名学生`);

            // 如果不强制更新，检查最后更新时间
            if (!forceUpdate) {
                const lastUpdateTime = await getLastUpdateTime(spCourseId);
                const oneHourAgo = Date.now() - 60 * 60 * 1000;

                if (lastUpdateTime && lastUpdateTime > oneHourAgo) {
                    console.log(`课程 ${spCourseId} 在一小时内已更新，跳过`);
                    return {
                        success: true,
                        data: {
                            courseId: spCourseId,
                            processed: 0,
                            skipped: true,
                            message: '最近一小时内已更新'
                        }
                    };
                }
            }

            // 引入chapterProgress模块来获取进度计算逻辑
            const chapterProgress = require('./chapterProgress')(app, models, $, db, nm);

            // 批量处理学生进度
            const allProgress = [];
            const totalStudents = students.length;
            let processedCount = 0;

            for (let i = 0; i < totalStudents; i += batchSize) {
                const batch = students.slice(i, i + batchSize);
                console.log(`处理批次 ${Math.floor(i / batchSize) + 1}/${Math.ceil(totalStudents / batchSize)}, 学生数: ${batch.length}`);

                // 串行处理每个批次中的学生，避免并发数据库连接过多1
                const batchResults = [];
                for (const student of batch) {
                    try {
                        console.log(`处理学生 ${student.student_id} (${student.name || ''})`);

                        // 获取学生章节进度（包含课程总进度）
                        const progress = await chapterProgress.getChapterStudentProgress({
                            sp_course_id: spCourseId,
                            sp_students_id: student.student_id
                        });

                        if (progress.noChapters) {
                            // 课程没有章节，返回默认进度
                            batchResults.push({
                                studentId: student.student_id,
                                progress: {
                                    courseProgress: 0,
                                    masteryDegree: 0
                                }
                            });
                            continue;
                        }

                        // 获取掌握度数据
                        let masteryDegree = 0;
                        if (updateMasteryDegree) {
                            try {
                                // 调用student_chapter函数计算掌握度
                                const studentChapterData = await student_chapter(student.student_id, spCourseId);
                                // console.log('studentChapterData for mastery:', studentChapterData);

                                if (Array.isArray(studentChapterData)) {
                                    const masteryData = studentChapterData.filter(item =>
                                        item?.type === "1" && item?.score !== undefined
                                    );
                                    masteryDegree = masteryData.length > 0 ?
                                        Number(masteryData[0].score) : 0;
                                }
                            } catch (error) {
                                console.error(`获取学生${student.student_id}掌握度失败:`, error);
                            }
                        }

                        batchResults.push({
                            studentId: student.student_id,
                            progress: {
                                courseProgress: progress.courseProgress || 0,
                                masteryDegree: masteryDegree
                            }
                        });

                    } catch (error) {
                        console.error(`计算学生 ${student.student_id} 进度失败:`, error);
                        batchResults.push({
                            studentId: student.student_id,
                            progress: {
                                courseProgress: 0,
                                masteryDegree: 0
                            },
                            error: error.message
                        });
                    }
                }
                const validProgress = batchResults.filter(Boolean);
                allProgress.push(...validProgress);
                processedCount += validProgress.length;

                console.log(`批次完成，已处理 ${processedCount}/${totalStudents} 名学生`);
            }

            // 删除该课程已有进度（全库物理删除）
            console.log(`删除课程 ${spCourseId} 的旧进度记录（物理删除）`);
            try {
                await models.sp_students_course_progress.removeSync({ sp_course_id: spCourseId }, { real: true });
                console.log(`删除完成：课程 ${spCourseId} 的旧进度已移除`);
            } catch (error) {
                console.error(`删除课程 ${spCourseId} 旧进度失败:`, error);
            }

            // 分批次保存学生进度，避免数据库连接数过多
            if (allProgress.length > 0) {
                console.log(`开始分批次保存 ${allProgress.length} 名学生的进度数据`);

                // 一次性获取课程信息，避免每次循环都查询
                const courseInfo = await models.sp_course.findSync({ id: spCourseId, state: 1 });
                const courseGrade = courseInfo?.grade || '';

                const saveBatchSize = 10; // 每批保存10个学生
                const totalBatches = Math.ceil(allProgress.length / saveBatchSize);

                for (let i = 0; i < totalBatches; i++) {
                    const batch = allProgress.slice(i * saveBatchSize, (i + 1) * saveBatchSize);
                    console.log(`保存批次 ${i + 1}/${totalBatches}, 学生数: ${batch.length}`);

                    // 串行保存每个批次中的学生进度，避免并发数据库连接过多
                    for (const progress of batch) {
                        try {
                            console.log(`保存学生 ${progress.studentId} 的进度`);

                            const now = Date.now();
                            const nowDate = new Date(now);
                            const nowString = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')} ${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}:${String(nowDate.getSeconds()).padStart(2, '0')}`;

                            // 准备数据并直接插入新记录（因为前面已删除所有旧记录）
                            await models.sp_students_course_progress.insertSync({
                                id: snowflakeGenerator.nextId(),
                                sp_course_id: spCourseId,
                                sp_student_id: progress.studentId,
                                sp_student_name: '', // 可以后续查询填充
                                completion_degree: progress.progress.courseProgress,
                                mastery_degree: progress.progress.masteryDegree,
                                createTime: now,
                                createTimeString: nowString,
                                updateTime: now,
                                updateTimeString: nowString,
                                state: 1,
                                unitId: unitId, // 从请求头获取的数据隔离字段
                                grade: courseGrade // 从课程信息获取年级
                            });
                        } catch (error) {
                            console.error(`保存学生 ${progress.studentId} 进度失败:`, error);
                        }
                    }

                    // 批次间添加小延迟，避免数据库压力过大
                    if (i < totalBatches - 1) {
                        await new Promise(resolve => setTimeout(resolve, 100));
                    }
                }

                console.log(`进度数据保存完成`);
            }

            console.log(`[完成] 课程 ${spCourseId} 学生进度重新计算完成，处理了 ${processedCount} 名学生`);

            return {
                success: true,
                data: {
                    courseId: spCourseId,
                    processed: processedCount,
                    totalStudents: totalStudents
                }
            };

        } catch (error) {
            console.error(`重新计算课程 ${spCourseId} 学生进度失败:`, error);
            return {
                success: false,
                message: error.message,
                error: error.message
            };
        }
    }

    /**
     * GET /api/sync/courseProgress/status
     * 检查课程进度是否需要更新
     * 查询参数: sp_course_id - 课程ID
     */
    app.get('/api/sync/courseProgress/status', async (req, res) => {
        try {
            const { sp_course_id } = req.query;

            if (!sp_course_id) {
                return res.status(400).json({
                    success: false,
                    message: '缺少必要参数: sp_course_id'
                });
            }

            console.log(`检查课程 ${sp_course_id} 进度更新状态`);

            // 检查更新需求
            const checkResult = await checkCourseProgressUpdateNeeded(sp_course_id);

            return res.json({
                success: true,
                data: {
                    sp_course_id: sp_course_id,
                    lastUpdateTime: checkResult.lastUpdateTime,
                    needsUpdate: checkResult.needsUpdate,
                    ageMs: checkResult.ageMs,
                    maxAgeMs: checkResult.maxAgeMs
                }
            });

        } catch (error) {
            console.error('检查课程进度状态失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '检查进度状态失败',
                error: error.message
            });
        }
    });

    /**
     * POST /api/sync/courseProgress
     * 异步触发重新计算课程中所有学生的进度
     * 请求体: { sp_course_id: string, options?: { forceUpdate?: boolean, batchSize?: number } }
     * forceUpdate: true 表示强制更新，不检查时间限制
     */
    app.post('/api/sync/courseProgress', async (req, res) => {
        try {
            const { sp_course_id, options = {} } = req.body;

            if (!sp_course_id) {
                return res.status(400).json({
                    success: false,
                    message: '缺少必要参数: sp_course_id'
                });
            }

            // 从请求头获取unitId
            const unitId = req.headers['unitId'] || req.headers['unitid'] || req.headers['unit-id'] || '';

            // 检查队列中是否已有相同课程的任务
            const hasExistingTask = syncTaskQueue.some(task => task.taskId === `sync-${sp_course_id}`);
            if (hasExistingTask) {
                return res.status(409).json({
                    success: false,
                    message: `课程 ${sp_course_id} 的同步任务正在队列中，请稍后再试`
                });
            }

            // 检查是否正在处理任务
            if (isProcessingTask) {
                return res.status(429).json({
                    success: false,
                    message: '系统正在处理其他同步任务，请稍后再试',
                    queueLength: syncTaskQueue.length
                });
            }

            const taskId = `sync-${sp_course_id}-${Date.now()}`;

            console.log(`添加进度同步任务到队列: ${taskId}`);

            // 添加任务到队列
            addSyncTask(taskId, async () => {
                console.log(`开始执行进度同步任务: ${taskId}`);
                const result = await recalcCourseStudentsProgress(sp_course_id, options, unitId);

                if (result.success) {
                    console.log(`课程 ${sp_course_id} 学生进度计算完成:`, result.data);
                } else {
                    console.error(`课程 ${sp_course_id} 学生进度计算失败:`, result.message);
                }

                return result;
            }).catch(error => {
                console.error(`进度同步任务执行失败: ${taskId}`, error);
            });

            // 立即返回202接受状态，表示任务已加入队列
            res.status(202).json({
                success: true,
                message: `进度同步任务已加入队列，当前队列长度: ${syncTaskQueue.length + (isProcessingTask ? 1 : 0)}`,
                data: {
                    taskId: taskId,
                    sp_course_id: sp_course_id,
                    status: 'queued',
                    queuePosition: syncTaskQueue.length,
                    timestamp: Date.now()
                }
            });

        } catch (error) {
            console.error('启动进度同步任务失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '启动同步任务失败',
                error: error.message
            });
        }
    });

    /**
     * GET /api/sync/courseProgress/status/batch
     * 批量检查多个课程的进度更新状态
     * 查询参数: sp_course_ids - 课程ID数组，逗号分隔
     */
    app.get('/api/sync/courseProgress/status/batch', async (req, res) => {
        try {
            const { sp_course_ids } = req.query;

            if (!sp_course_ids) {
                return res.status(400).json({
                    success: false,
                    message: '缺少必要参数: sp_course_ids'
                });
            }

            const courseIds = sp_course_ids.split(',').map(id => id.trim()).filter(id => id);
            console.log(`批量检查课程进度更新状态:`, courseIds);

            const results = {};
            const promises = courseIds.map(async (courseId) => {
                try {
                    const checkResult = await checkCourseProgressUpdateNeeded(courseId);
                    results[courseId] = {
                        lastUpdateTime: checkResult.lastUpdateTime,
                        needsUpdate: checkResult.needsUpdate,
                        ageMs: checkResult.ageMs
                    };
                } catch (error) {
                    results[courseId] = {
                        error: error.message,
                        needsUpdate: true
                    };
                }
            });

            await Promise.all(promises);

            return res.json({
                success: true,
                data: results
            });

        } catch (error) {
            console.error('批量检查课程进度状态失败:', error);
            return res.status(500).json({
                success: false,
                message: error.message || '批量检查进度状态失败',
                error: error.message
            });
        }
    });

    /**
     * GET /api/sync/courseProgress/status
     * 获取同步任务队列状态
     */
    app.get('/api/sync/courseProgress/status', (req, res) => {
        try {
            res.json({
                success: true,
                data: {
                    isProcessing: isProcessingTask,
                    queueLength: syncTaskQueue.length,
                    queueTasks: syncTaskQueue.map(task => ({
                        taskId: task.taskId,
                        type: 'course_progress_sync'
                    }))
                }
            });
        } catch (error) {
            console.error('获取同步任务状态失败:', error);
            res.status(500).json({
                success: false,
                message: '获取同步任务状态失败',
                error: error.message
            });
        }
    });

    return exports;
};
