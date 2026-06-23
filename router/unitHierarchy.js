const fs = require("fs");
const path = require("path");
const chapterProgress = require("./chapterProgress");

// 添加调试信息
// console.log('[unitHierarchy] 模块开始加载...');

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


module.exports = function (app, models, $, db, nm) {
    // console.log('[unitHierarchy] 模块初始化开始，参数:', {
    //     hasApp: !!app,
    //     hasModels: !!models,
    //     hasDb: !!db,
    //     hasNm: !!nm
    // });

    // 在函数内部重新初始化雪花ID生成器
    const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);
    // console.log('[unitHierarchy] 雪花ID生成器初始化完成:', {
    //     snowflakeGeneratorExists: !!snowflakeGenerator,
    //     snowflakeGeneratorType: typeof snowflakeGenerator,
    //     hasNextId: typeof snowflakeGenerator?.nextId === 'function'
    // });

    // 数组转对象
    function array2Object(arr, key) {
        let rc = {}
        for (let i = 0; i < arr.length; i++) {
            rc[arr[i][key]] = arr[i]
        }
        return rc
    }

    // 计算知识图谱得分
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

    // 单学生知识点得分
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

    // 标准化数据库查询结果
    function normalizeResult(result) {
        if (!result) {
            return { rows: [] };
        }
        if (result.errorMsg) {
            return {
                success: false,
                message: result.errorMsg,
                rows: []
            };
        }
        // 如果已经是标准化格式则直接返回
        if (result.rows !== undefined) {
            return result;
        }
        // 将数组转换为标准化格式
        if (Array.isArray(result)) {
            return { rows: result };
        }
        // 其他情况返回空结果
        return { rows: [] };
    }
    async function queryUnitHierarchy(schoolUnitId) {
        console.log('[开始] 查询学校:', schoolUnitId);

        // 1. 查询学校
        var schools = await models.unit.listSync(
            { unitId: schoolUnitId, level: 1, state: 1 },
            { projection: { id: 1, name: 1, unitId: 1 } }
        );
        console.log('[查询] 学校:', schools);

        schools = normalizeResult(schools);

        if (!schools.rows || schools.rows.length === 0) {
            return {
                success: false,
                message: '未找到学校'
            };
        }

        // 2. 查询每个学校下的学院
        for (var i = 0; i < schools.rows.length; i++) {
            var school = schools.rows[i];
            console.log('[处理] 学校:', school.name, 'unitId:', school.unitId);

            // 查询学院
            var colleges = await models.unit.listSync(
                { parentUnitId: school.unitId, level: 2, state: 1 },
                { projection: { id: 1, name: 1, unitId: 1, parentUnitId: 1 } }
            );

            colleges = normalizeResult(colleges);

            if (!colleges.rows) {
                schools.rows[i].colleges = [];
                continue;
            }

            console.log('[结果] 找到', colleges.rows.length, '个学院');

            // 3. 查询每个学院下的专业
            for (var j = 0; j < colleges.rows.length; j++) {
                var college = colleges.rows[j];
                console.log('[处理] 学院:', college.name, 'unitId:', college.unitId);

                var majors = await models.unit.listSync(
                    { parentUnitId: college.unitId, level: 3, state: 1 },
                    { projection: { id: 1, name: 1, unitId: 1, parentUnitId: 1 } }
                );

                majors = normalizeResult(majors);

                if (!majors.rows) {
                    colleges.rows[j].majors = [];
                    continue;
                }

                console.log('[结果] 找到', majors.rows.length, '个专业');

                // 4. 查询每个专业下的课程
                for (var k = 0; k < majors.rows.length; k++) {
                    var major = majors.rows[k];
                    console.log('[处理] 专业:', major.name, 'unitId:', major.unitId);

                    // 查询课程
                    var courses = await models.sp_course.listSync(
                        { unitId: major.unitId, state: 1 },
                        { projection: { id: 1, name: 1, major: 1, type: 1, status: 1, grade: 1 } }
                    );

                    courses = normalizeResult(courses);

                    console.log('[结果] 找到', courses.rows ? courses.rows.length : 0, '门课程');

                    // 将课程数据添加到专业
                    majors.rows[k].courses = courses.rows || [];

                    // 计算专业整体进度
                    if (majors.rows[k].courses.length > 0) {
                        // 先过滤出有章节的课程
                        const courseIds = majors.rows[k].courses.map(c => c.id);
                        const chapters = await models.sp_chapter.listSync(
                            { sp_course_id: { $in: courseIds }, state: 1 },
                            { projection: { sp_course_id: 1 } }
                        );

                        const validCourseIds = new Set(
                            normalizeResult(chapters).rows?.map(ch => String(ch.sp_course_id)) || []
                        );

                        const validCourses = majors.rows[k].courses.filter(c =>
                            validCourseIds.has(String(c.id))
                        );
                        console.log(`专业 ${major.name} 下有效课程: ${validCourses.length}/${majors.rows[k].courses.length}`);

                        // 串行获取有效课程的进度
                        const coursesWithProgress = [];
                        for (const course of validCourses) {
                            try {
                                const progress = await getStudentProgress(course.id, null, true);
                                
                                // 检查progress是否有效 - 改进错误处理
                                if (!progress) {
                                    console.error(`课程 ${course.id} 进度查询返回null`);
                                    coursesWithProgress.push({
                                        ...course,
                                        overallProgress: 0,
                                        error: '进度查询返回null'
                                    });
                                    continue;
                                }

                                if (!progress.success) {
                                    console.error(`课程 ${course.id} 进度查询失败:`, progress.message || progress.error);
                                    coursesWithProgress.push({
                                        ...course,
                                        overallProgress: 0,
                                        error: progress.message || progress.error || '进度查询失败'
                                    });
                                    continue;
                                }

                                // 修复数据结构访问问题 - progress.data.students 而不是 progress.students
                                const students = progress.data?.students || [];
                                
                                // 添加调试信息
                                console.log(`课程 ${course.id} 学生进度数据:`, {
                                    hasData: !!progress.data,
                                    studentsCount: students.length,
                                    studentsStructure: students.length > 0 ? Object.keys(students[0]) : 'no students'
                                });
                                
                                // 更安全的data访问检查
                                if (!progress.data || !Array.isArray(students)) {
                                    console.error(`课程 ${course.id} 进度数据为空或缺少students字段:`, JSON.stringify(progress, null, 2));
                                    coursesWithProgress.push({
                                        ...course,
                                        overallProgress: 0,
                                        error: '进度数据为空或缺少students字段'
                                    });
                                    continue;
                                }
                                
                                // 获取学生掌握度数据
                                let masteryDegree = 0;
                                try {
                                    const studentChapterData = await student_chapter(null, course.id);
                                    
                                    if (Array.isArray(studentChapterData)) {
                                        const masteryData = studentChapterData.filter(item => 
                                            item?.type === "1" && item?.score !== undefined
                                        );
                                        masteryDegree = masteryData.length > 0 ? 
                                            Number(masteryData[0].score) : 0;
                                    }
                                } catch (error) {
                                    console.error(`获取课程 ${course.id} 掌握度失败:`, error);
                                }

                                coursesWithProgress.push({
                                    ...course,
                                    overallProgress: calculateCourseOverallProgress(students.map(s => ({
                                        progress: {
                                            courseProgress: s.progress?.courseProgress || 0
                                        }
                                    }))),
                                    studentProgressData: progress, // 保存学生进度数据
                                    masteryDegree: masteryDegree // 保存掌握度
                                });
                                // 添加延迟减轻数据库压力
                                await new Promise(resolve => setTimeout(resolve, 100));
                            } catch (error) {
                                console.error(`获取课程 ${course.id} 进度失败:`, error);
                                coursesWithProgress.push({
                                    ...course,
                                    overallProgress: 0,
                                    error: error.message
                                });
                            }
                        }

                        majors.rows[k].courses = coursesWithProgress;
                        majors.rows[k].overallProgress = calculateMajorOverallProgress(coursesWithProgress);
                    }
                }

                // 计算学院整体进度
                if (colleges.rows[j].majors && colleges.rows[j].majors.length > 0) {
                    const validMajors = colleges.rows[j].majors.filter(major =>
                        major.overallProgress !== undefined
                    );
                    if (validMajors.length > 0) {
                        const totalProgress = validMajors.reduce((sum, major) =>
                            sum + (major.overallProgress || 0), 0);
                        colleges.rows[j].overallProgress =
                            Math.round((totalProgress / validMajors.length) * 100) / 100;
                        console.log(`学院 ${college.name} 整体进度: ${colleges.rows[j].overallProgress}%`);
                    }
                }

                // 将专业数据添加到学院
                colleges.rows[j].majors = majors.rows;
            }

            // 计算学校整体进度
            if (schools.rows[i].colleges && schools.rows[i].colleges.length > 0) {
                const validColleges = schools.rows[i].colleges.filter(college =>
                    college.overallProgress !== undefined
                );
                if (validColleges.length > 0) {
                    const totalProgress = validColleges.reduce((sum, college) =>
                        sum + (college.overallProgress || 0), 0);
                    schools.rows[i].overallProgress =
                        Math.round((totalProgress / validColleges.length) * 100) / 100;
                    console.log(`学校 ${school.name} 整体进度: ${schools.rows[i].overallProgress}%`);
                }
            }

            // 将学院数据添加到学校
            schools.rows[i].colleges = colleges.rows;
        }

        // 5. 收集所有课程ID
        const allCourseIds = schools.rows
            .flatMap(school => school.colleges)
            .flatMap(college => college.majors)
            .flatMap(major => major.courses)
            .map(course => course.id);

        // 6. 过滤掉没有章节的课程
        let validCourseIds = [];
        if (allCourseIds.length > 0) {
            // 查询有章节的课程
            const chapters = await models.sp_chapter.listSync(
                { sp_course_id: { $in: allCourseIds }, state: 1 },
                { projection: { sp_course_id: 1 } }
            );
            // console.log('[结果]', chapters);

            const normalizedChapters = normalizeResult(chapters);
            if (normalizedChapters.rows && normalizedChapters.rows.length > 0) {
                // 获取有章节的课程ID集合
                const courseWithChapters = new Set(
                    normalizedChapters.rows.map(ch => String(ch.sp_course_id))
                );
                validCourseIds = allCourseIds.filter(id => courseWithChapters.has(String(id)));
                console.log(`过滤后课程ID: 原始${allCourseIds.length}个, 有效${validCourseIds.length}个`);
            } else {
                console.log('没有找到任何课程的章节数据');
                validCourseIds = [];
            }
        }

        // 直接返回数据对象
        // 使用已保存的学生进度数据
        const allStudents = schools.rows
            .flatMap(school => school.colleges)
            .flatMap(college => college.majors)
            .flatMap(major => major.courses)
            .flatMap(course => course.studentProgressData?.students || []);

        return {
            success: true,
            data: {
                schools: schools.rows,
                courseIds: allCourseIds,
                validCourseIds: validCourseIds,
                studentCount: [...new Set(allStudents.map(s => s.studentId))].length,
                studentProgressData: allStudents
            }
        };
    }

    // 获取学生学习进度
    async function getStudentProgress(courseId, studentId = null, batchMode = false) {
        let connection;
        try {
            if (batchMode) {
                // 批量模式 - 获取课程下所有学生进度
                console.log(`[批量模式] 开始查询课程 ${courseId} 的所有学生进度`);
                const students = await models.course_students.listSync(
                    { sp_course_id: courseId, state: 1 },
                    { projection: { sp_student_id: 1 } },
                    connection
                );

                console.log(`[批量模式] 找到 ${students.length} 个学生`);

                // 修复第470-480行
                const normalized = normalizeResult(students);
                if (!normalized.rows || normalized.rows.length === 0) {
                    console.log(`课程 ${courseId} 没有学生，但仍需保存课程基本信息`);
                    
                    // 即使没有学生，也要保存课程进度总表
                    try {
                        // 获取课程基本信息
                        const course = await models.sp_course.findSync(
                            { id: courseId },
                            { projection: { 
                                name: 1, 
                                sp_teacher_id: 1, 
                                grade: 1, 
                                introduce: 1,
                                major: 1, 
                                unitId: 1 
                            }}
                        );

                        // 提取年级信息
                        let extractedGrade = '';
                        if (course) {
                            // 优先使用grade字段
                            if (course.grade && course.grade.trim()) {
                                extractedGrade = course.grade.trim();
                                console.log(`课程 ${courseId} 使用grade字段: ${extractedGrade}`);
                            } else if (course.introduce && course.introduce.trim()) {
                                // 从introduce字段提取年级
                                const introduce = course.introduce.trim();
                                const gradeMatch = introduce.match(/(\d{4})-(\d{4})-(\d{2})/);
                                if (gradeMatch) {
                                    const startYear = parseInt(gradeMatch[1]);
                                    const endYear = parseInt(gradeMatch[2]);
                                    const semester = parseInt(gradeMatch[3]);
                                    
                                    // 根据学期决定年级
                                    if (semester === 1) {
                                        extractedGrade = startYear.toString();
                                    } else if (semester === 2) {
                                        extractedGrade = endYear.toString();
                                    } else {
                                        // 其他情况默认使用开始年份
                                        extractedGrade = startYear.toString();
                                    }
                                    console.log(`课程 ${courseId} 从introduce提取年级: ${introduce} -> ${extractedGrade}`);
                                } else {
                                    console.log(`课程 ${courseId} introduce格式不匹配: ${introduce}`);
                                }
                            } else {
                                console.log(`课程 ${courseId} 没有grade和introduce字段`);
                            }
                        }

                        if (course) {
                            // 获取教师姓名
                            let teacherName = '';
                            if (course.sp_teacher_id) {
                                const teacher = await models.sp_teacher.findSync(
                                    { id: course.sp_teacher_id },
                                    { projection: { name: 1 } }
                                );
                                teacherName = teacher?.name || '';
                            }

                            // 统计课程资料数量
                            const { videoCount, documentCount } = await countCourseMaterials(courseId);
                            
                            // 统计课程作业数量
                            const practiceCount = await countCoursePractices(courseId);

                            // 检查记录是否存在
                            const existingRecord = await models.sp_course_progress.findSync(
                                { sp_course_id: courseId },
                                { projection: { id: 1 } }
                            );

                            // 格式化时间字符串
                            const now = Date.now();
                            const nowDate = new Date(now);
                            const timeString = nowDate.toISOString()
                                .replace('T', ' ')
                                .replace(/\..+/, '')
                                .replace(/-/g, '-');

                            // 生成或使用现有ID - 改进版本
                            let recordId;
                            try {
                                if (existingRecord && existingRecord.id) {
                                    recordId = existingRecord.id;
                                    console.log(`课程 ${courseId} 使用现有ID: ${recordId} (长度: ${recordId ? recordId.length : 'undefined'})`);
                                } else {
                                    // 尝试生成雪花ID
                                    console.log(`课程 ${courseId} 开始生成雪花ID...`);
                                    recordId = snowflakeGenerator.nextId();
                                    console.log(`课程 ${courseId} 雪花ID生成完成: ${recordId} (长度: ${recordId ? recordId.length : 'undefined'})`);
                                    
                                    // 验证生成的ID - 放宽验证条件
                                    if (!recordId || recordId === 'undefined' || recordId === 'null') {
                                        throw new Error(`生成的ID为空或无效: ${recordId}`);
                                    }
                                    
                                    // 检查ID长度 - 雪花ID应该是19位
                                    if (recordId.length !== 19) {
                                        console.warn(`课程 ${courseId} 雪花ID长度异常: ${recordId.length}, 期望19位`);
                                        // 不抛出错误，继续使用
                                    }
                                    
                                    console.log(`课程 ${courseId} 生成雪花ID成功: ${recordId} (长度: ${recordId.length})`);
                                }
                            } catch (idError) {
                                console.error(`课程 ${courseId} 雪花ID生成失败:`, {
                                    error: idError.message,
                                    stack: idError.stack,
                                    recordId: recordId,
                                    recordIdType: typeof recordId,
                                    recordIdLength: recordId ? recordId.length : 'undefined'
                                });
                                
                                // 使用改进的备用ID生成策略
                                try {
                                    // 方案1: 使用时间戳 + 随机数
                                    const timestamp = Date.now();
                                    const random = Math.floor(Math.random() * 10000);
                                    recordId = `${timestamp}${random}`.padStart(19, '0');
                                    console.log(`课程 ${courseId} 使用时间戳+随机数备用ID: ${recordId} (长度: ${recordId.length})`);
                                } catch (backupError) {
                                    console.error(`课程 ${courseId} 备用ID生成也失败:`, backupError);
                                    // 方案2: 纯时间戳
                                    recordId = Date.now().toString().padStart(19, '0');
                                    console.log(`课程 ${courseId} 使用纯时间戳备用ID: ${recordId} (长度: ${recordId.length})`);
                                }
                            }

                            // 准备保存参数（没有学生的情况）
                            const saveParams = {
                                id: recordId,
                                courseName: course?.name || '',
                                teacherName: teacherName || '',
                                courseId: String(courseId),
                                studentCount: 0, // 没有学生
                                masteryDegree: 0, // 没有学生，掌握度为0
                                completionDegree: 0, // 没有学生，完成度为0
                                video_num: videoCount || 0,
                                word_num: documentCount || 0,
                                practice_num: practiceCount || 0,
                                grade: extractedGrade || '',
                                major: course?.major || '',
                                unitId: course?.unitId || '',
                                now: now || Date.now(),
                                timeString: timeString || new Date().toISOString()
                                    .replace('T', ' ')
                                    .replace(/\..+/, '')
                            };

                            // 验证必要参数
                            if (!saveParams.courseId || !saveParams.id) {
                                console.error('保存参数验证失败 - 无学生课程:', JSON.stringify({
                                    courseId: saveParams.courseId,
                                    id: saveParams.id,
                                    idType: typeof saveParams.id,
                                    courseName: saveParams.courseName,
                                    originalCourseId: courseId,
                                    courseExists: !!course,
                                    recordId: recordId,
                                    recordIdType: typeof recordId,
                                    existingRecord: existingRecord,
                                    existingRecordId: existingRecord?.id,
                                    snowflakeGeneratorExists: !!snowflakeGenerator
                                }, null, 2));
                                
                                // 尝试生成备用ID
                                if (!saveParams.id) {
                                    try {
                                        const backupId = Date.now().toString().padStart(19, '0');
                                        saveParams.id = backupId;
                                        console.log(`课程 ${courseId} 使用备用ID: ${backupId}`);
                                    } catch (backupError) {
                                        console.error(`课程 ${courseId} 备用ID生成失败:`, backupError);
                                        return; // 如果连备用ID都生成失败，就跳过保存
                                    }
                                }
                            }
                            
                            // 保存课程进度记录
                            await saveCourseProgress(saveParams);
                            console.log(`课程 ${courseId} (${course.name}) 无学生情况已保存到进度表`);
                        }
                    } catch (error) {
                        console.error(`保存无学生课程 ${courseId} 进度失败:`, error);
                    }

                    return {
                        success: true,
                        data: {
                            courseId,
                            students: [],
                            message: '该课程没有学生'
                        }
                    };
                }

                // 并行获取学生进度，每批处理5个，降低数据库连接峰值
                const allProgress = [];
                const batchSize = 5;
                for (let i = 0; i < normalized.rows.length; i += batchSize) {
                    const batch = normalized.rows.slice(i, i + batchSize);
                    const batchPromises = batch.map(student =>
                        chapterProgress.getChapterStudentProgress({
                            sp_course_id: courseId,
                            sp_students_id: student.sp_student_id
                        })
                            .then(progress => {
                                if (progress.noChapters) {
                                    console.log(`课程 ${courseId} 没有章节，跳过学生 ${student.sp_student_id} 进度计算`);
                                    return null;
                                }
                                return {
                                    studentId: student.sp_student_id,
                                    progress: {
                                        courseProgress: progress.courseProgress,
                                        chapterProgressList: progress.chapterProgressList,
                                        level3ChapterProgressList: progress.level3ChapterProgressList
                                    }
                                };
                            })
                            .catch(error => {
                                console.error(`获取学生${student.sp_student_id}进度失败:`, error);
                                return {
                                    studentId: student.sp_student_id,
                                    error: error.message
                                };
                            })
                    );

                    // 等待当前批次完成
                    const batchResults = await Promise.all(batchPromises);
                    const validProgress = batchResults.filter(Boolean);
                    allProgress.push(...validProgress);

                    // 批量保存学生进度
                    if (validProgress.length > 0) {
                        // 串行保存每个学生的进度，避免写入阶段连接峰值
                        for (const progress of validProgress) {
                            try {
                                // 获取学生掌握度数据
                                let masteryDegree = 0;
                                try {
                                    const studentChapterData = await student_chapter(progress.studentId, courseId);
                                    // console.log('studentChapterData11111',studentChapterData);
                                    
                                    if (Array.isArray(studentChapterData)) {
                                        const masteryData = studentChapterData.filter(item =>
                                            item?.type === "1" && item?.score !== undefined
                                        );
                                        masteryDegree = masteryData.length > 0 ?
                                            Number(masteryData[0].score) : 0;
                                    }
                                } catch (error) {
                                    console.error(`获取学生${progress.studentId}掌握度失败:`, error);
                                }

                                // 保存到学生课程进度表
                                await chapterProgress(app, models, $, db, nm).saveStudentCourseProgress({
                                    sp_course_id: courseId,
                                    studentIds: [progress.studentId],
                                    completion_degree: progress.progress.courseProgress,
                                    mastery_degree: masteryDegree
                                });
                            } catch (error) {
                                console.error(`保存学生${progress.studentId}进度失败:`, error);
                            }
                        }

                        // 批次处理完成后，统一更新课程进度总表
                        try {
                            // 获取课程基本信息
                            const course = await models.sp_course.findSync(
                                { id: courseId },
                                { projection: { 
                                    name: 1, 
                                    sp_teacher_id: 1, 
                                    grade: 1, 
                                    introduce: 1,  // 添加introduce字段
                                    major: 1, 
                                    unitId: 1 
                                }}
                            );
                            // 提取年级信息
                            let extractedGrade = '';
                            if (course) {
                                // 优先使用grade字段
                                if (course.grade && course.grade.trim()) {
                                    extractedGrade = course.grade.trim();
                                    console.log(`课程 ${courseId} 使用grade字段: ${extractedGrade}`);
                                } else if (course.introduce && course.introduce.trim()) {
                                    // 从introduce字段提取年级
                                    const introduce = course.introduce.trim();
                                    const gradeMatch = introduce.match(/(\d{4})-(\d{4})-(\d{2})/);
                                    if (gradeMatch) {
                                        const startYear = parseInt(gradeMatch[1]);
                                        const endYear = parseInt(gradeMatch[2]);
                                        const semester = parseInt(gradeMatch[3]);
                                        
                                        // 根据学期决定年级
                                        if (semester === 1) {
                                            extractedGrade = startYear.toString();
                                        } else if (semester === 2) {
                                            extractedGrade = endYear.toString();
                                        } else {
                                            // 其他情况默认使用开始年份
                                            extractedGrade = startYear.toString();
                                        }
                                        console.log(`课程 ${courseId} 从introduce提取年级: ${introduce} -> ${extractedGrade}`);
                                    } else {
                                        console.log(`课程 ${courseId} introduce格式不匹配: ${introduce}`);
                                    }
                                } else {
                                    console.log(`课程 ${courseId} 没有grade和introduce字段`);
                                }
                            }

                            if (course) {
                                // 获取课程学生人数
                                const studentCountResult = await models.course_students.listSync(
                                    { sp_course_id: courseId, state: 1 },
                                    { projection: { id: 1 } }
                                );
                                const studentCount = Array.isArray(studentCountResult)
                                    ? studentCountResult.length
                                    : (studentCountResult?.rows?.length || 0);
                                // console.log('保存课程进度时统计到的学生数:', studentCount, studentCountResult);

                                // 获取所有学生进度数据
                                const allStudentsProgress = await db._evalSync(`
                                    SELECT completion_degree, mastery_degree
                                    FROM sp_students_course_progress
                                    WHERE sp_course_id = '${courseId}' AND state = 1
                                `);
                                
                                // 使用现有方法计算课程整体完成度
                                const mappedProgress = allStudentsProgress.map(progress => ({
                                    progress: {
                                        courseProgress: parseFloat(progress.completion_degree) || 0
                                    }
                                }));
                                const courseOverallProgress = calculateCourseOverallProgress(mappedProgress);
                                console.log(`[调试] 计算出的课程整体进度:`, courseOverallProgress);

                                // 计算平均掌握度
                                const avgMastery = allStudentsProgress.length > 0 ?
                                    allStudentsProgress.reduce((sum, p) => sum + (parseFloat(p.mastery_degree) || 0), 0) / allStudentsProgress.length :
                                    0;

                                // 统计课程资料数量（只统计一次）
                                const { videoCount, documentCount } = await countCourseMaterials(courseId);
                                
                                // 统计课程作业数量（只统计一次）
                                const practiceCount = await countCoursePractices(courseId);

                                // 检查记录是否存在
                                const existingRecord = await models.sp_course_progress.findSync(
                                    { sp_course_id: courseId },
                                    { projection: { id: 1 } }
                                );

                                console.log(`课程 ${courseId} existingRecord查询结果:`, {
                                    existingRecord: existingRecord,
                                    existingRecordType: typeof existingRecord,
                                    existingRecordId: existingRecord?.id,
                                    existingRecordIdType: typeof existingRecord?.id
                                });

                                // 获取教师姓名
                                let teacherName = '';
                                if (course.sp_teacher_id) {
                                    const teacher = await models.sp_teacher.findSync(
                                        { id: course.sp_teacher_id },
                                        { projection: { name: 1 } }
                                    );
                                    teacherName = teacher?.name || '';
                                }

                                // 格式化时间字符串
                                const now = Date.now();
                                const nowDate = new Date(now);
                                const timeString = nowDate.toISOString()
                                    .replace('T', ' ')
                                    .replace(/\..+/, '')
                                    .replace(/-/g, '-');

                                // 生成或使用现有ID - 添加错误处理
                                let recordId;
                                try {
                                    console.log(`课程 ${courseId} 开始ID生成流程:`, {
                                        existingRecord: existingRecord,
                                        existingRecordId: existingRecord?.id,
                                        snowflakeGeneratorExists: !!snowflakeGenerator,
                                        snowflakeGeneratorType: typeof snowflakeGenerator
                                    });
                                    
                                    if (existingRecord && existingRecord.id) {
                                        recordId = existingRecord.id;
                                        console.log(`课程 ${courseId} 使用现有ID: ${recordId} (长度: ${recordId ? recordId.length : 'undefined'})`);
                                    } else {
                                        console.log(`课程 ${courseId} 开始生成雪花ID...`);
                                        
                                        // 测试雪花ID生成器
                                        if (!snowflakeGenerator || typeof snowflakeGenerator.nextId !== 'function') {
                                            throw new Error(`雪花ID生成器无效: ${typeof snowflakeGenerator}`);
                                        }
                                        
                                        recordId = snowflakeGenerator.nextId();
                                        console.log(`课程 ${courseId} 雪花ID生成完成: ${recordId} (长度: ${recordId ? recordId.length : 'undefined'})`);
                                        
                                        // 验证生成的ID - 放宽验证条件
                                        if (!recordId || recordId === 'undefined' || recordId === 'null') {
                                            throw new Error(`生成的ID为空或无效: ${recordId}`);
                                        }
                                        
                                        // 检查ID长度 - 雪花ID应该是19位
                                        if (recordId.length !== 19) {
                                            console.warn(`课程 ${courseId} 雪花ID长度异常: ${recordId.length}, 期望19位`);
                                            // 不抛出错误，继续使用
                                        }
                                        
                                        console.log(`课程 ${courseId} 生成雪花ID成功: ${recordId} (长度: ${recordId.length})`);
                                    }
                                } catch (idError) {
                                    console.error(`课程 ${courseId} ID生成失败:`, {
                                        error: idError.message,
                                        stack: idError.stack,
                                        recordId: recordId,
                                        recordIdType: typeof recordId,
                                        recordIdLength: recordId ? recordId.length : 'undefined',
                                        existingRecord: existingRecord,
                                        existingRecordType: typeof existingRecord,
                                        snowflakeGeneratorExists: !!snowflakeGenerator,
                                        snowflakeGeneratorType: typeof snowflakeGenerator
                                    });
                                    
                                    // 使用时间戳+随机数作为备用ID
                                    const timestamp = Date.now();
                                    const random = Math.floor(Math.random() * 10000);
                                    recordId = `${timestamp}${random}`.padStart(19, '0');
                                    console.log(`课程 ${courseId} 使用备用ID: ${recordId} (长度: ${recordId.length})`);
                                }

                                // 准备保存参数
                                const saveParams = {
                                    id: recordId,
                                    courseName: course?.name || '',
                                    teacherName: teacherName || '',
                                    courseId: String(courseId), // 确保courseId是字符串
                                    studentCount: studentCount || 0,
                                    masteryDegree: avgMastery || 0,
                                    completionDegree: courseOverallProgress || 0,
                                    video_num: videoCount || 0,
                                    word_num: documentCount || 0,
                                    practice_num: practiceCount || 0,
                                    grade: extractedGrade || '',  // 使用提取的年级
                                    major: course?.major || '',
                                    unitId: course?.unitId || '',
                                    now: now || Date.now(),
                                    timeString: timeString || new Date().toISOString()
                                        .replace('T', ' ')
                                        .replace(/\..+/, '')
                                };

                                // 修复第900-930行，完善调试信息
                                // console.log(`课程 ${courseId} 保存参数构建完成:`, {
                                //     id: saveParams.id,
                                //     idType: typeof saveParams.id,
                                //     courseId: saveParams.courseId,
                                //     courseIdType: typeof saveParams.courseId,
                                //     courseName: saveParams.courseName,
                                //     recordId: recordId,
                                //     recordIdType: typeof recordId,
                                //     saveParamsKeys: Object.keys(saveParams),
                                //     saveParamsValues: Object.values(saveParams)
                                // });

                                // 验证所有必要参数 - 改进验证逻辑
                                if (!saveParams.courseId || !saveParams.id) {
                                    const errorInfo = {
                                        courseId: saveParams.courseId,
                                        id: saveParams.id,
                                        courseIdType: typeof saveParams.courseId,
                                        idType: typeof saveParams.id,
                                        courseName: saveParams.courseName,
                                        originalCourseId: courseId,
                                        courseExists: !!course,
                                        recordId: recordId,
                                        recordIdType: typeof recordId,
                                        existingRecord: existingRecord,
                                        existingRecordType: typeof existingRecord,
                                        saveParamsKeys: Object.keys(saveParams),
                                        saveParamsValues: Object.values(saveParams),
                                        snowflakeGeneratorExists: !!snowflakeGenerator,
                                        snowflakeGeneratorType: typeof snowflakeGenerator
                                    };
                                    console.error('保存参数验证失败 - 详细信息:', errorInfo);
                                    console.error('保存参数验证失败 - JSON字符串:', JSON.stringify(errorInfo, null, 2));
                                    return;
                                }

                                // 保存课程进度记录
                                await saveCourseProgress(saveParams);
                            }
                        } catch (error) {
                            console.error('更新课程进度总表失败:', error);
                        }
                    }

                    // 批次间添加延迟减轻数据库压力
                    if (i + batchSize < normalized.rows.length) {
                        await new Promise(resolve => setTimeout(resolve, 300));
                    }
                }

                return {
                    success: true,
                    data: {
                        courseId,
                        students: allProgress
                    }
                };

            } else {
                // 单个学生模式 - 获取单个学生的进度
                if (!studentId) {
                    return {
                        success: false,
                        message: "缺少studentId参数"
                    };
                }

                console.log(`[单个学生模式] 查询学生 ${studentId} 的课程 ${courseId} 进度`);
                const progress = await chapterProgress.getChapterStudentProgress({
                    sp_course_id: courseId,
                    sp_students_id: studentId
                });

                if (progress.noChapters) {
                    console.log(`课程 ${courseId} 没有章节，跳过学生 ${studentId} 进度计算`);
                    return {
                        success: true,
                        data: {
                            courseId,
                            studentId,
                            progress: {
                                courseProgress: 0,
                                chapterProgressList: [],
                                level3ChapterProgressList: []
                            },
                            message: '该课程没有章节'
                        }
                    };
                }

                if (progress.errorMsg) {
                    console.error(`获取学生 ${studentId} 课程 ${courseId} 进度失败:`, progress.errorMsg);
                    return {
                        success: false,
                        message: progress.errorMsg,
                        error: progress.errorMsg
                    };
                }

                // 获取学生掌握度数据
                let masteryDegree = 0;
                try {
                    const studentChapterData = await student_chapter(studentId, courseId);
                    if (Array.isArray(studentChapterData)) {
                        const masteryData = studentChapterData.filter(item =>
                            item?.type === "1" && item?.score !== undefined
                        );
                        masteryDegree = masteryData.length > 0 ?
                            Number(masteryData[0].score) : 0;
                    }
                } catch (error) {
                    console.error(`获取学生 ${studentId} 掌握度失败:`, error);
                }

                return {
                    success: true,
                    data: {
                        courseId,
                        studentId,
                        progress: {
                            courseProgress: progress.courseProgress,
                            chapterProgressList: progress.chapterProgressList,
                            level3ChapterProgressList: progress.level3ChapterProgressList
                        },
                        masteryDegree: masteryDegree
                    }
                };
            }

        } catch (error) {
            console.error('获取学生学习进度失败:', error);
            return {
                success: false,
                message: error.message || '获取进度失败',
                error: error.message
            };
        } finally {
            if (connection) {
                try {
                    await connection.release();
                } catch (releaseError) {
                    console.error('释放数据库连接失败:', releaseError);
                }
            }
        }
    }


    // 统计课程资料数量
    async function countCourseMaterials(courseId) {
        try {
            const materials = await models.sp_chapter_material.listSync(
                { sp_course_id: courseId, state: 1 },
                { projection: { type: 1 } }
            );

            let videoCount = 0;
            let documentCount = 0;

            // 视频类型集合
            const VIDEO_TYPES = new Set(['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm']);

            materials.forEach(material => {
                const fileType = material.type.toLowerCase();
                if (VIDEO_TYPES.has(fileType)) {
                    videoCount++;
                } else {
                    documentCount++;
                }
            });

            console.log(`课程 ${courseId} 资料统计: 视频${videoCount}个, 文档${documentCount}个`);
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
                },
                { projection: { type: 1 } }
            );
            
            // 手动过滤掉type=4和6的作业
            const filteredPractices = practices.filter(p => 
                p.type !== '4' && p.type !== 4 && 
                p.type !== '6' && p.type !== 6
            );
            
            console.log(`课程 ${courseId} 作业统计: 总作业${practices.length}个, 有效作业${filteredPractices.length}个`);
            return filteredPractices.length;
        } catch (error) {
            console.error(`统计课程 ${courseId} 作业数量失败:`, error);
            return 0;
        }
    }

    // 计算课程整体进度（改进版）
    function calculateCourseOverallProgress(studentsProgress) {
        if (!studentsProgress || studentsProgress.length === 0) {
            return 0;
        }

        // 过滤掉无效进度数据
        const validProgress = studentsProgress.filter(student =>
            student.progress && typeof student.progress.courseProgress === 'number'
        );

        if (validProgress.length === 0) {
            return 0;
        }

        // 计算所有学生的平均进度
        const totalProgress = validProgress.reduce((sum, student) => {
            return sum + student.progress.courseProgress;
        }, 0);

        // 保留两位小数，限制在0-100范围内
        return Math.min(100, Math.max(0,
            Math.round((totalProgress / validProgress.length) * 100) / 100
        ));
    }

    // 计算专业整体进度（改进版）
    function calculateMajorOverallProgress(courses) {
        if (!courses || courses.length === 0) {
            return 0;
        }

        // 过滤掉无效课程和状态为0的课程
        const validCourses = courses.filter(course =>
            course && typeof course.overallProgress === 'number' && course.status !== 0
        );

        if (validCourses.length === 0) {
            return 0;
        }

        // 计算所有课程的平均进度
        const totalProgress = validCourses.reduce((sum, course) => {
            return sum + course.overallProgress;
        }, 0);

        // 保留两位小数，限制在0-100范围内
        return Math.min(100, Math.max(0,
            Math.round((totalProgress / validCourses.length) * 100) / 100
        ));
    }

    // 保存课程进度记录到sp_course_progress表 (已迁移到courseProgress.js)
    async function saveCourseProgress(params) {
        try {
            const courseProgressModule = require('./courseProgress');
            const moduleInstance = courseProgressModule(app, models, $, db, nm);
            return await moduleInstance.saveCourseProgress(params);
        } catch (error) {
            console.error('保存课程进度失败:', error);
            throw error;
        }
    }

    // 计算学院整体进度
    function calculateCollegeOverallProgress(majors) {
        if (!majors || majors.length === 0) {
            return 0;
        }

        // 过滤掉无效专业
        const validMajors = majors.filter(major =>
            major && typeof major.overallProgress === 'number'
        );

        if (validMajors.length === 0) {
            return 0;
        }

        // 计算所有专业的平均进度
        const totalProgress = validMajors.reduce((sum, major) => {
            return sum + major.overallProgress;
        }, 0);

        // 保留两位小数，限制在0-100范围内
        return Math.min(100, Math.max(0,
            Math.round((totalProgress / validMajors.length) * 100) / 100
        ));
    }

    // 新增 getHierarchy 方法，返回完整层级结构
    async function getHierarchy(schoolUnitId) {
        // 1. 查询学校
        var schools = await models.unit.listSync(
            { unitId: schoolUnitId, level: 1, state: 1 },
            { projection: { id: 1, name: 1, unitId: 1 } }
        );
        schools = normalizeResult(schools);
        if (!schools.rows || schools.rows.length === 0) {
            return { success: false, message: '未找到学校', data: null };
        }
        // 2. 查询每个学校下的学院
        for (var i = 0; i < schools.rows.length; i++) {
            var school = schools.rows[i];
            var colleges = await models.unit.listSync(
                { parentUnitId: school.unitId, level: 2, state: 1 },
                { projection: { id: 1, name: 1, unitId: 1, parentUnitId: 1 } }
            );
            colleges = normalizeResult(colleges);
            if (!colleges.rows) {
                schools.rows[i].colleges = [];
                continue;
            }
            // 3. 查询每个学院下的专业
            for (var j = 0; j < colleges.rows.length; j++) {
                var college = colleges.rows[j];
                var majors = await models.unit.listSync(
                    { parentUnitId: college.unitId, level: 3, state: 1 },
                    { projection: { id: 1, name: 1, unitId: 1, parentUnitId: 1 } }
                );
                majors = normalizeResult(majors);
                if (!majors.rows) {
                    colleges.rows[j].majors = [];
                    continue;
                }
                // 4. 查询每个专业下的课程
                for (var k = 0; k < majors.rows.length; k++) {
                    var major = majors.rows[k];
                    var courses = await models.sp_course.listSync(
                        { unitId: major.unitId, state: 1 },
                        { projection: { id: 1, name: 1, major: 1, type: 1, status: 1, grade: 1 } }
                    );
                    courses = normalizeResult(courses);
                    majors.rows[k].courses = courses.rows || [];
                }
                colleges.rows[j].majors = majors.rows;
            }
            schools.rows[i].colleges = colleges.rows;
        }
        return { success: true, data: schools.rows };
    }

    // 定义单位层级查询接口
    if (app && typeof app.get === 'function') {
        app.get("/v1/unit/hierarchy", async (req, res) => {
            try {
                console.log('收到/v1/unit/hierarchy请求，参数:', req.query);
                const { schoolUnitId, batchMode, directCourseId } = req.query;

                // 验证必要参数
                if (!schoolUnitId && !directCourseId && !req.query.unitId) {
                    console.error('缺少必要参数');
                    return res.status(400).json({
                        success: false,
                        message: "缺少必要参数(schoolUnitId/directCourseId/unitId)"
                    });
                }



                if (!schoolUnitId) {
                    return res.status(400).json({
                        success: false,
                        message: "缺少schoolUnitId参数"
                    });
                }



                // 普通模式 - 只查询层级结构
                const result = await queryUnitHierarchy(schoolUnitId);
                if (result.success) {
                    return res.json(result);
                } else {
                    return res.status(404).json(result);
                }
            } catch (error) {
                console.error("查询单位层级失败:", error);
                res.status(500).json({
                    success: false,
                    message: "服务器内部错误"
                });
            }
        });
    }

    // 最后 return getHierarchy 方法
    const exportedMethods = {
        getHierarchy,
        queryUnitHierarchy // 直接导出 queryUnitHierarchy
    };
    
    // console.log('[unitHierarchy] 模块初始化完成，导出方法:', Object.keys(exportedMethods));
    // console.log('[unitHierarchy] queryUnitHierarchy 方法类型:', typeof queryUnitHierarchy);
    
    // 全局注册，确保其他模块可以访问
    if (typeof global !== 'undefined') {
        global.unitHierarchyModule = exportedMethods;
        // console.log('[unitHierarchy] 已注册到全局对象');
    }
    
    // 如果 app 对象存在，也注册到 app 对象上
    if (app && typeof app === 'object') {
        app.unitHierarchy = exportedMethods;
        // console.log('[unitHierarchy] 已注册到 app 对象');
    }
    
    return exportedMethods;
};
