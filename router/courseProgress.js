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


// 标准化查询结果
function normalizeResult(result) {
    if (!result) return { rows: [] };
    if (Array.isArray(result)) return { rows: result };
    if (result.rows) return result;
    return { rows: [result] };
}

module.exports = function (app, models, $, db, nm) {
    // 视频类型集合
    const VIDEO_TYPES = new Set(['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm']);

    // 统计课程资料数量
    async function countCourseMaterials(courseId) {
        try {
            const materials = await models.sp_chapter_material.listSync(
                { sp_course_id: courseId, state: 1 },
            );
            console.log('materials', materials);

            let videoCount = 0;
            let documentCount = 0;

            materials.forEach(material => {
                const fileType = material.type.toLowerCase();
                if (VIDEO_TYPES.has(fileType)) {
                    videoCount++;
                } else {
                    documentCount++;
                }
            });
            console.log('videoCount,documentCount', videoCount, documentCount);

            return { videoCount, documentCount };
        } catch (error) {
            console.error(`统计课程 ${courseId} 资料数量失败:`, error);
            return { videoCount: 0, documentCount: 0 };
        }
    }

    // 统计课程作业数量
    async function countCoursePractices(courseId) {
        try {
            // 先查询所有符合条件的作业
            const practices = await models.sp_practice.listSync(
                { 
                    sp_course_id: courseId, 
                    state: 1
                }
            );
            
            // 手动过滤掉type=4和6的作业
            const filteredPractices = practices.filter(p => 
                p.type !== '4' && p.type !== 4 && 
                p.type !== '6' && p.type !== 6
            );
            
            console.log('过滤后的作业:', filteredPractices);
            return filteredPractices.length;
        } catch (error) {
            console.error(`统计课程 ${courseId} 作业数量失败:`, error);
            return 0;
        }
    }

    // 计算课程整体进度
    function calculateCourseOverallProgress(studentsProgress) {
        if (!studentsProgress || studentsProgress.length === 0) return 0;

        const validProgress = studentsProgress.filter(s =>
            s.progress && typeof s.progress.courseProgress === 'number'
        );
        if (validProgress.length === 0) return 0;

        const total = validProgress.reduce((sum, s) => sum + s.progress.courseProgress, 0);
        return Math.min(100, Math.max(0, Math.round((total / validProgress.length) * 100) / 100));
    }

    // 保存课程进度
    async function saveCourseProgress(params) {
        try {
            const { id, courseId, courseName, teacherName, studentCount,
                masteryDegree, completionDegree, video_num, word_num, practice_num, grade, major, unitId } = params;

            if (!courseId || !id) throw new Error('缺少必要参数: courseId 或 id');

            // 查询现有记录
            const existing = await models.sp_course_progress.findSync({ sp_course_id: courseId });
            const now = Date.now();
            const timeString = new Date(now).toISOString()
                .replace('T', ' ').replace(/\..+/, '');

            const data = {
                course_name: courseName || '',
                teacher_name: teacherName || '',
                sp_course_id: courseId,
                student_num: studentCount || 0,
                mastery_degree: masteryDegree || 0,
                completion_degree: completionDegree || 0,
                video_num: video_num || 0,
                word_num: word_num || 0,
                practice_num: practice_num || 0,
                grade: grade || '',
                // major: major || '',
                unitId: unitId || '',
                updateTime: now,
                updateTimeString: timeString
            };

            // console.log('准备保存的数据:', data);
            // console.log('existing记录:', existing);

            let result;
            // 判断记录是否存在
            if (existing && !existing.errorMsg && !existing.nodata) {
                // console.log('执行更新操作');
                result = await models.sp_course_progress.updateSync(
                    { sp_course_id: courseId },  // 使用课程ID作为更新条件
                    data
                );
                // console.log('更新结果:', result);
            } else {
                // console.log('执行插入操作');
                result = await models.sp_course_progress.insertSync({
                    ...data,
                    id: id,
                    createTime: now,
                    createTimeString: timeString,
                    state: 1
                });
                // console.log('插入结果:', result);
            }
            return result;
        } catch (error) {
            console.error('保存课程进度失败:', error);
            throw error;
        }
    }

    // 新增 runCourseProgress 方法，供任务脚本直接调用
    async function runCourseProgress(schoolUnitId) {
        try {
            console.log('[开始] 查询学校:', schoolUnitId);

            // 1. 直接查询所有专业
            const majors = await models.unit.listSync(
                { level: 3, state: 1 },
                { projection: { id: 1, name: 1, unitId: 1 } }
            );

            const allCourses = [];
            const normalizedMajors = normalizeResult(majors);

            if (!normalizedMajors.rows || normalizedMajors.rows.length === 0) {
                return [];
            }

            // 2. 查询每个专业下的课程
            for (const major of normalizedMajors.rows) {
                const courses = await models.sp_course.listSync(
                    { unitId: major.unitId, state: 1 },
                    { projection: { id: 1, name: 1, major: 1, grade: 1, unitId: 1 } }
                );

                const normalizedCourses = normalizeResult(courses);
                if (normalizedCourses.rows && normalizedCourses.rows.length > 0) {
                    allCourses.push(...normalizedCourses.rows);
                }
            }

            // 处理每个课程
            const results = [];
            for (const course of allCourses) {
                try {
                    // 获取课程信息
                    const courseInfo = await models.sp_course.findSync(
                        { id: course.id },
                        { projection: { name: 1, sp_teacher_id: 1, grade: 1, major: 1, unitId: 1 } }
                    );
                    console.log('courseInfo', courseInfo);

                    if (!courseInfo) continue;

                    // 查询课程下的学生进度数据
                    const progressData = await models.sp_students_course_progress.listSync(
                        {
                            sp_course_id: course.id
                        },
                        {
                            projection: {
                                sp_student_id: 1,
                                completion_degree: 1,
                                mastery_degree: 1
                            }
                        }
                    );
                    // console.log('progressData', progressData);

                    // 直接使用返回的数组，不需要.rows
                    const courseProgressData = Array.isArray(progressData) ? progressData : [];

                    // 调试日志：打印实际数据结构
                    console.log('courseProgressData 数据结构:', {
                        length: courseProgressData.length,
                        firstItem: courseProgressData[0],
                        isArray: Array.isArray(courseProgressData)
                    });

                    // 计算平均完成度和掌握度
                    let completionDegree = 0;
                    let masteryDegree = 0;
                    let studentCount = 0;

                    // 计算平均完成度和掌握度
                    if (courseProgressData.length > 0) {
                        let totalCompletion = 0;
                        let totalMastery = 0;
                        let validCompletionCount = 0;
                        let validMasteryCount = 0;
                        const studentSet = new Set();

                        courseProgressData.forEach(p => {
                            // 确保处理字符串和数字类型的进度值
                            const completion = typeof p.completion_degree === 'string'
                                ? parseFloat(p.completion_degree)
                                : Number(p.completion_degree);
                            const mastery = typeof p.mastery_degree === 'string'
                                ? parseFloat(p.mastery_degree)
                                : Number(p.mastery_degree);

                            // 统计有效完成度
                            if (!isNaN(completion)) {
                                totalCompletion += completion;
                                validCompletionCount++;
                            }

                            // 统计有效掌握度
                            if (!isNaN(mastery)) {
                                totalMastery += mastery;
                                validMasteryCount++;
                            }

                            // 统计学生人数
                            if (p.sp_student_id) {
                                studentSet.add(String(p.sp_student_id));
                            }
                        });

                        // 计算平均值并限制在0-100范围内
                        completionDegree = Math.min(100, Math.max(0,
                            validCompletionCount > 0 ? totalCompletion / validCompletionCount : 0
                        ));
                        masteryDegree = Math.min(100, Math.max(0,
                            validMasteryCount > 0 ? totalMastery / validMasteryCount : 0
                        ));
                        studentCount = studentSet.size;
                    }

                    console.log(`课程 ${course.id} 统计结果:`, {
                        studentCount,
                        completionDegree: completionDegree.toFixed(2),
                        masteryDegree: masteryDegree.toFixed(2),
                        progressDataCount: courseProgressData.length
                    });

                    // 获取教师姓名
                    let teacherName = '';
                    if (courseInfo.sp_teacher_id) {
                        const teacher = await models.sp_teacher.findSync(
                            { id: courseInfo.sp_teacher_id },
                            { projection: { name: 1 } }
                        );
                        teacherName = teacher?.name || '';
                        console.log('teacher', teacher);
                    }


                    // 统计课程资料数量
                    const { videoCount, documentCount } = await countCourseMaterials(course.id);
                    console.log(`课程 ${course.id} 资料统计:`, {
                        videoCount,
                        documentCount
                    });

                    // 统计课程作业数量
                    const practiceCount = await countCoursePractices(course.id);
                    console.log(`课程 ${course.id} 作业统计:`, {
                        practiceCount
                    });

                    // 保存课程进度（添加调试日志）
                    const saveParams = {
                        id: snowflakeGenerator.nextId(),
                        courseId: course.id,
                        courseName: courseInfo.name || '',
                        teacherName,
                        studentCount,
                        masteryDegree,
                        completionDegree,
                        video_num: videoCount,
                        word_num: documentCount,
                        practice_num: practiceCount,
                        grade: courseInfo.grade || '',
                        // major: courseInfo.major || '',
                        unitId: courseInfo.unitId || ''
                    };
                    console.log('保存课程进度参数:', saveParams);

                    try {
                        const saveResult = await saveCourseProgress(saveParams);
                        console.log('保存结果:', saveResult);
                    } catch (saveError) {
                        console.error('保存课程进度失败:', saveError);
                        throw saveError;
                    }

                    results.push({
                        courseId: course.id,
                        courseName: courseInfo.name,
                        studentCount,
                        completionDegree,
                        masteryDegree
                    });
                } catch (error) {
                    console.error(`处理课程 ${course.id} 失败:`, error);
                    results.push({
                        courseId: course.id,
                        error: error.message
                    });
                }
            }

            return results;
        } catch (error) {
            console.error("计算课程进度失败:", error);
            return [];
        }
    }

    // 返回模块方法
    return {
        saveCourseProgress,
        runCourseProgress
    };
};
