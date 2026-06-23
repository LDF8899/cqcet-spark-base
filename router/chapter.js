//知识点
module.exports = function (app, models, $, db, nm) {
    const MS_IN_DAY = 24 * 60 * 60 * 1000;
    //数组转对象
    function array2Object(arr, key) {
        let rc = {}
        for (let i = 0; i < arr.length; i++) {
            rc[arr[i][key]] = arr[i]
        }
        // console.log('rc',rc);

        return rc
    }

    //计算知识图谱得分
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
        // //计算百分比
        // for(let i = 0; i < chapter.length; i ++){
        //     chapter[i].score = !chapter[i].totalGrade ? 0 : parseInt(chapter[i].grade / chapter[i].totalGrade * 100)
        // }
        return chapter
    }

    function getWeekBoundary(date = new Date()) {
        const start = new Date(date)
        const day = start.getDay()
        const diff = day === 0 ? -6 : 1 - day
        start.setDate(start.getDate() + diff)
        start.setHours(0, 0, 0, 0)
        const end = new Date(start)
        end.setDate(end.getDate() + 6)
        end.setHours(23, 59, 59, 999)
        return { start, end }
    }

    function getAdjacentWeekRanges(baseDate = new Date()) {
        const current = getWeekBoundary(baseDate)
        const last = getWeekBoundary(new Date(current.start.getTime() - MS_IN_DAY))
        return { current, last }
    }

    function formatWeekRange(range) {
        const fmt = (d) => {
            const month = (d.getMonth() + 1).toString().padStart(2, '0')
            const day = d.getDate().toString().padStart(2, '0')
            return `${month}.${day}`
        }
        return `${fmt(range.start)}-${fmt(range.end)}`
    }

    function sanitizeId(value) {
        if (value === undefined || value === null) return ''
        return String(value).replace(/'/g, "\\'")
    }

    //单学生知识点得分
    async function student_chapter(studentId, courseId) {
        //学生得分
        let studentGrade = array2Object(await db._evalSync(`
            select avg(students_topic_grade.grade) as grade,sp_topic.sp_chapter_id from
            (SELECT avg(grade) as grade,sp_topic_id 
             FROM sp_practice_grade 
            LEFT JOIN sp_practice ON sp_practice.id = sp_practice_grade.sp_practice_id
            LEFT JOIN practice_student ps ON ps.sp_practice_id = sp_practice.id AND ps.sp_students_id = '${studentId}' AND ps.state = 1
            where sp_practice_grade.sp_students_id = '${studentId}' and sp_practice_grade.state = 1
            and (sp_practice.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
            group by sp_topic_id) as students_topic_grade
            left join sp_topic 
            on sp_topic.id = students_topic_grade.sp_topic_id
            where sp_topic.sp_course_id = '${courseId}'
            group by sp_topic.sp_chapter_id;`),
            'sp_chapter_id')
        //知识点出题分
        let chapterGrade = array2Object(await db._evalSync(`
            SELECT s_c.id sp_chapter_id,IFNULL(s_g.grade, 1) AS grade from sp_chapter as s_c
                LEFT JOIN (
                    SELECT 
                        sp_topic.sp_chapter_id, AVG(practice_topic.grade) AS grade
                    FROM
                        practice_topic
                        LEFT JOIN
                    sp_topic ON sp_topic.id = practice_topic.sp_topic_id
                        LEFT JOIN
                    sp_practice ON sp_practice.id = practice_topic.sp_practice_id
                        LEFT JOIN practice_student ps ON ps.sp_practice_id = sp_practice.id AND ps.sp_students_id = '${studentId}' AND ps.state = 1
                LEFT JOIN sp_practice_grade
                    ON sp_practice_grade.sp_practice_id = practice_topic.sp_practice_id
                    AND sp_practice_grade.sp_topic_id = practice_topic.sp_topic_id
                    AND sp_practice_grade.sp_students_id = '${studentId}'
                    AND sp_practice_grade.state = 1
                WHERE
                    sp_topic.sp_course_id = '${courseId}'
                        AND sp_practice.type IN ('0', '1', '2', '3', '6')
                        AND ((sp_practice.create_by = '${studentId}'
                        AND sp_practice.type IN ('4', '6')) OR sp_practice.type NOT IN ('4', '6'))
                        AND (sp_practice_grade.id IS NOT NULL OR sp_practice_grade.res = '-1')
                        AND (sp_practice.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
                GROUP BY sp_topic.sp_chapter_id
                ) as s_g on s_g.sp_chapter_id = s_c.id
                where s_c.sp_course_id = '${courseId}' and s_c.state = 1`),
            'sp_chapter_id')
        let chapter = await models.sp_chapter.listSync({ sp_course_id: courseId }, { sort: { id:1 } })
        return await computScore(chapter, studentGrade, chapterGrade)
    }

    //单学生知识点得分
    app.get('/v1/students/chapter', async function (req, res) {
        let studentId = req.query.studentId, courseId = req.query.courseId
        if (studentId && courseId) {
            res.send(await student_chapter(studentId, courseId))
        } else {
            res.send(`参数错误`)
        }
    })

    //课程学生排名
    app.get('/v1/course/rank', async function (req, res) {
        let courseId = req.query.courseId, studentId = req.query.studentId
        if (courseId && studentId) {
            let ret = await db._evalSync(`
                select * from (
                    #进行排名
                    select ROW_NUMBER() OVER (ORDER BY total_grade DESC) AS idx,total_grade,sp_students_id from
                    (
                        #课堂作业总得分
                        SELECT 
                        sum(sp_practice_grade.grade) as total_grade,
                        sp_practice_grade.sp_students_id
                        FROM sp_practice_grade
                        left join sp_topic on sp_topic.id = sp_practice_grade.sp_topic_id
                        left join sp_practice on sp_practice.id = sp_practice_grade.sp_practice_id
                        where sp_topic.sp_course_id = '${courseId}' and sp_practice.type in ('0','1','2','3')
                        group by sp_students_id
                    ) as a
                ) as b where sp_students_id = '${studentId}';`)

            // 获取班级学生总数
            let totalCount = await db._evalSync(`
                SELECT COUNT(DISTINCT sp_student_id) as total_count
                FROM course_students
                WHERE sp_course_id = '${courseId}'
                  AND state = 1;`)

            let result = ret[0] || { idx: -1 }
            result.total_count = totalCount[0]?.total_count || 0
            res.send(result)
        } else {
            res.send(`参数错误`)
        }

    })

    //课程知识点得分（课程平均得分）
    app.get('/v1/chapter/score', async function (req, res) {
        let courseId = req.query.courseId
        if (courseId) {
            //课程平均得分
            let studentGrade = array2Object(await db._evalSync(`
                select avg(students_topic_grade.grade) as grade,sp_topic.sp_chapter_id from
                (SELECT avg(grade) as grade,sp_topic_id
                FROM sp_practice_grade
                left join sp_practice on sp_practice.id = sp_practice_grade.sp_practice_id
                where sp_practice_grade.state = 1 and sp_practice.type in ('0','1','2','3','6')
                group by sp_topic_id) as students_topic_grade
                left join sp_topic on sp_topic.id = students_topic_grade.sp_topic_id
                where sp_topic.sp_course_id = '${courseId}'
                group by sp_topic.sp_chapter_id;`),
                'sp_chapter_id')
            //知识点出题分（使用题目满分，而不是学生得分）
            let chapterGrade = array2Object(await db._evalSync(`
                SELECT s_c.id sp_chapter_id,IFNULL(s_g.grade, 1) AS grade from sp_chapter as s_c
                LEFT JOIN (
                SELECT 
                    sp_topic.sp_chapter_id, AVG(practice_topic.grade) AS grade
                FROM
                    practice_topic
                        LEFT JOIN
                    sp_topic ON sp_topic.id = practice_topic.sp_topic_id
                        LEFT JOIN
                    sp_practice ON sp_practice.id = practice_topic.sp_practice_id
                WHERE
                    sp_topic.sp_course_id = '${courseId}'
                        AND sp_practice.type IN ('0', '1', '2', '3', '6')
                GROUP BY sp_topic.sp_chapter_id
                ) as s_g on s_g.sp_chapter_id = s_c.id
                where s_c.sp_course_id = '${courseId}' and s_c.state = 1`),
                'sp_chapter_id')
            let chapter = await models.sp_chapter.listSync({ sp_course_id: courseId }, { sort: { id: 1 } })
            // console.log('chapterGrade',chapterGrade);
            // console.log('studentGrade',studentGrade);
            res.send(await computScore(chapter, studentGrade, chapterGrade))
        } else {
            res.send(`参数错误`)
        }
    })

    app.put('/v1/chapter/update', async function (req, res) {
        try {
            // 从query接收逗号分隔的字符串
            const { chapterIds, abilityIds } = req.query;

            // 转换为数组
            const chapterArr = chapterIds.split(',').filter(Boolean);
            const abilityArr = abilityIds.split(',').filter(Boolean);

            // 校验数组长度
            if (chapterArr.length !== abilityArr.length) {
                return res.status(400).json({
                    code: 400,
                    message: `章节与能力点数量不匹配 chapters:${chapterArr.length} abilities:${abilityArr.length}`
                });
            }
            console.log(chapterArr, abilityArr)
            // 使用事务保证数据一致性
            await db._evalSync(`BEGIN`);
            for (let i = 0; i < chapterArr.length; i++) {
                const chapterId = chapterArr[i];
                const abilityId = abilityArr[i];

                // 更新章节的能力点ID
                await db._evalSync(`
                    UPDATE sp_chapter
                    SET sp_ability_id = '${abilityId}'
                    WHERE id = '${chapterId}'
                `);
            }
            // 提交事务
            await db._evalSync(`COMMIT`);
            res.json({ code: 200, message: "更新成功" });
        } catch (err) {
            console.error(err);
            res.status(500).json({ code: 500, message: "服务器内部错误" });
        }
    });

    app.put('/v1/chapter/clear', async function (req, res) {
        try {
            const { courseId } = req.query;
            console.log(courseId)
            // 参数校验
            if (!courseId) {
                return res.status(400).json({ code: 400, message: "缺少课程ID参数" });
            }

            await db._evalSync(`
                UPDATE sp_chapter
                SET sp_ability_id = NULL
                WHERE sp_course_id = '${courseId}'
            `);

            res.json({ code: 200, message: "清空成功" });
        } catch (err) {
            console.error(err);
            res.status(500).json({ code: 500, message: "服务器内部错误" });
        }
    })

    /**
     * 同步课程所属专业到章节
     * 传入课程ID，根据课程表(sp_course)中的 unitId，
     * 更新该课程下所有 state=1 的章节(sp_chapter)的 unitId 字段
     */
    app.put('/v1/chapter/sync-unit', async function (req, res) {
        try {
            const { courseId } = req.query;
            if (!courseId) {
                return res.status(400).json({ code: 400, message: '缺少课程ID参数 courseId' });
            }

            // 查询课程信息，获取 unitId
            let course = await models.sp_course.findSync({ id: courseId });
            if (course && course.errorMsg) {
                return res.status(500).json({ code: 500, message: course.errorMsg || '查询课程信息失败' });
            }
            course = Array.isArray(course) ? course[0] : course;
            if (!course) {
                return res.status(404).json({ code: 404, message: '未找到对应课程' });
            }

            const unitId = course.unitId;
            if (!unitId) {
                return res.status(400).json({ code: 400, message: '该课程未配置 unitId，无法同步' });
            }

            // 更新章节表中该课程下 state=1 的记录
            const result = await models.sp_chapter.updateSync(
                { sp_course_id: courseId, state: 1 },
                { unitId: unitId }
            );

            const affected = result && typeof result.affectedRows === 'number'
                ? result.affectedRows
                : undefined;

            res.json({
                code: 200,
                message: '章节 unitId 同步成功',
                affectedRows: affected
            });
        } catch (err) {
            console.error('同步章节 unitId 失败:', err);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: err.message });
        }
    })

    /**
     * 能力漏洞分析 - 获取本周/上周知识点掌握趋势
     */
    app.get('/api/course/ability-gap/week-trend', async function (req, res) {
        try {
            const { sp_course_id, sp_students_id, limit } = req.query;
            if (!sp_course_id || !sp_students_id) {
                return res.status(400).json({
                    code: 400,
                    message: '参数不完整：需要 sp_course_id 和 sp_students_id'
                });
            }

            const limitNum = (() => {
                const parsed = parseInt(limit, 10);
                if (Number.isNaN(parsed)) return 6;
                return Math.min(Math.max(parsed, 3), 12);
            })();

            const { current, last } = getAdjacentWeekRanges(new Date());
            const courseId = sanitizeId(sp_course_id);
            const studentId = sanitizeId(sp_students_id);
            const currentStart = current.start.getTime();
            const currentEnd = current.end.getTime();
            const lastStart = last.start.getTime();

            const sql = `
                SELECT
                    COALESCE(sc.id, -1) AS knowledge_id,
                    COALESCE(sc.name, '未关联知识点') AS knowledge_name,
                    CASE
                        WHEN pg.createTime BETWEEN ${currentStart} AND ${currentEnd} THEN 'current'
                        ELSE 'last'
                    END AS period,
                    SUM(CASE WHEN pg.res = 1 THEN 1 WHEN pg.res = 2 THEN 0.5 ELSE 0 END) AS correct_score,
                    COUNT(pg.id) AS total_attempts
                FROM sp_practice_grade pg
                INNER JOIN sp_practice sp ON sp.id = pg.sp_practice_id
                LEFT JOIN sp_topic st ON st.id = pg.sp_topic_id
                LEFT JOIN sp_chapter sc ON sc.id = st.sp_chapter_id
                WHERE (pg.state IS NULL OR pg.state = 1)
                  AND (sp.state IS NULL OR sp.state = 1)
                  AND pg.res IN (0,1,2)
                  AND pg.sp_students_id = '${studentId}'
                  AND sp.sp_course_id = '${courseId}'
                  AND pg.createTime BETWEEN ${lastStart} AND ${currentEnd}
                GROUP BY knowledge_id, knowledge_name, period
                HAVING total_attempts > 0
                ORDER BY total_attempts DESC;
            `;

            const rows = await db._evalSync(sql);
            const knowledgeMap = {};
            if (Array.isArray(rows)) {
                rows.forEach(row => {
                    const key = row.knowledge_id === null ? -1 : row.knowledge_id;
                    if (!knowledgeMap[key]) {
                        knowledgeMap[key] = {
                            id: key,
                            label: row.knowledge_name || '未关联知识点',
                            current: { correct: 0, total: 0 },
                            last: { correct: 0, total: 0 },
                            totalAttempts: 0
                        };
                    }
                    const bucket = row.period === 'current' ? 'current' : 'last';
                    const correctVal = Number(row.correct_score || 0);
                    const totalVal = Number(row.total_attempts || 0);
                    knowledgeMap[key][bucket].correct += correctVal;
                    knowledgeMap[key][bucket].total += totalVal;
                    knowledgeMap[key].totalAttempts += totalVal;
                });
            }

            const knowledgePoints = Object.values(knowledgeMap)
                .sort((a, b) => b.totalAttempts - a.totalAttempts || a.label.localeCompare(b.label))
                .slice(0, limitNum)
                .map(item => {
                    const calcPercent = (bucket) => {
                        if (!bucket.total) return null;
                        const percent = Math.round((bucket.correct / bucket.total) * 100);
                        if (Number.isNaN(percent)) return null;
                        return Math.max(0, Math.min(100, percent));
                    };
                    return {
                        id: item.id,
                        label: item.label,
                        currentWeek: calcPercent(item.current),
                        lastWeek: calcPercent(item.last)
                    };
                });

            res.json({
                code: 200,
                data: {
                    weekRange: {
                        currentWeek: formatWeekRange(current),
                        lastWeek: formatWeekRange(last)
                    },
                    knowledgePoints
                }
            });
        } catch (err) {
            console.error('获取能力漏洞趋势失败:', err);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: err.message
            });
        }
    });

    /**
     * 获取学生作业得分统计（平均得分和完成率）
     * GET /api/course/homework/score-summary
     * 参数：
     *   - sp_course_id: 课程ID（必填）
     *   - sp_students_id: 学生ID（必填）
     */
    app.get('/api/course/homework/score-summary', async function (req, res) {
        try {
            const { sp_course_id, sp_students_id } = req.query;

            // 参数校验
            if (!sp_course_id || !sp_students_id) {
                return res.status(400).json({
                    code: 400,
                    message: '参数不完整：需要 sp_course_id 和 sp_students_id'
                });
            }

            // 使用 SQL 一次性计算平均得分和完成率
            // 优化：通过一次 SQL 查询完成所有计算，减少数据库请求次数
            const result = await db._evalSync(`
                SELECT 
                    -- 总作业数（排除type=4,6且必须有题目）
                    COUNT(DISTINCT p.id) as total_homework,
                    -- 已完成作业数（有答题记录）
                    COUNT(DISTINCT CASE WHEN pr.id IS NOT NULL THEN p.id END) as completed_homework,
                    -- 已完成作业的平均得分（百分制，只统计有得分记录的作业）
                    AVG(CASE 
                        WHEN pr.id IS NOT NULL 
                        AND pg_total.student_score IS NOT NULL 
                        AND pg_total.student_score >= 0 
                        AND pt_total.total_score > 0 
                        THEN (pg_total.student_score / pt_total.total_score * 100)
                        ELSE NULL
                    END) as average_score
                FROM sp_practice p
                -- 关联学生分配表，检查作业是否分配给该学生
                LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${sp_students_id}' AND ps.state = 1
                -- 关联题目表，计算每个作业的总分
                LEFT JOIN (
                    SELECT 
                        sp_practice_id,
                        SUM(CAST(COALESCE(grade, 0) AS DECIMAL(10,2))) as total_score
                    FROM practice_topic
                    GROUP BY sp_practice_id
                ) pt_total ON pt_total.sp_practice_id = p.id
                -- 关联学生得分表，计算每个作业的学生得分
                LEFT JOIN (
                    SELECT 
                        sp_practice_id,
                        SUM(CAST(COALESCE(grade, 0) AS DECIMAL(10,2))) as student_score
                    FROM sp_practice_grade
                    WHERE sp_students_id = '${sp_students_id}'
                    GROUP BY sp_practice_id
                ) pg_total ON pg_total.sp_practice_id = p.id
                -- 关联答题记录表，判断是否完成（有答题记录就算完成）
                LEFT JOIN sp_practice_record pr ON pr.sp_practice_id = p.id AND pr.sp_students_id = '${sp_students_id}'
                WHERE p.sp_course_id = '${sp_course_id}'
                AND p.type NOT IN ('4', '6')  -- 排除自主练习(type=4)和错题再练(type=6)
                AND (p.status IS NULL OR p.status != 2)  -- 排除已关闭的作业(status=2)
                AND pt_total.total_score > 0  -- 只统计有题目的作业（总分为0的作业不统计）
                AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)  -- 只统计发布范围为"全部学生"或分配给该学生的作业
            `);

            const data = result[0] || {};
            const totalHomework = parseInt(data.total_homework || 0);
            const completedHomework = parseInt(data.completed_homework || 0);
            const averageScore = data.average_score ? Math.round(parseFloat(data.average_score)) : 0;
            const homeworkCompletion = totalHomework > 0 ? Math.round((completedHomework / totalHomework) * 100) : 0;

            res.json({
                code: 200,
                data: {
                    averageScore: averageScore,
                    homeworkCompletion: homeworkCompletion,
                    totalHomework: totalHomework,
                    completedHomework: completedHomework
                }
            });

        } catch (err) {
            console.error('获取作业得分统计失败:', err);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: err.message
            });
        }
    })
}
