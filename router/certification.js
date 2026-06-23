module.exports = function (app, models, $, db, nm) {
    
    /**
     * GET /api/certification/progress
     * 查询认证进度接口
     * 功能：根据学生ID和等级ID查询认证进度信息
     * @param {string} studentId - 学生ID（必填）
     * @param {string} spLevelId - 等级ID（可选）
     * @returns {Object} 认证进度数据，包含等级名称、进度、预计完成时间等
     */
    app.get('/api/certification/progress', async function (req, res) {
        try {
            const studentId = req.query.studentId;
            const spLevelId = req.query.spLevelId;

            if (!studentId) {
                res.send({ errorMsg: 'studentId参数不能为空' });
                return;
            }

            const sql = `
                SELECT l.name, l.description, sl.progress, sl.expectedDate
                FROM sp_student_level sl 
                LEFT JOIN sp_level l ON sl.sp_level_id = l.id 
                WHERE sl.student_id = '${studentId}'
                ${spLevelId ? `AND sl.sp_level_id = '${spLevelId}'` : ''}
            `;

            const result = await db._evalSync(sql);

            if (!result || result.length === 0) {
                res.send({
                    message: '还没有选择认证等级'
                });
                return;
            }

            const levelData = result[0];
            
            const responseData = {
                title: levelData.name || '',
                status: levelData.progress >= 100 ? '已完成' : '进行中',
                progress: levelData.progress || 0,
                expectedDate: levelData.expectedDate || null,
                description: levelData.description || '',
                tags: []
            };

            res.send(responseData);
        } catch (error) {
            console.error('查询认证进度失败:', error);
            res.send({
                errorMsg: '查询失败: ' + error.message
            });
        }
    });

    /**
     * GET /api/certification/projects
     * 查询认证项目接口
     * 功能：根据学生ID和等级ID查询该等级下的所有课程项目
     * @param {string} studentId - 学生ID（必填）
     * @param {string} spLevelId - 等级ID（可选，如果不传则查询学生当前选择的等级）
     * @returns {Array} 课程项目列表，包含课程ID、名称、描述、封面图等
     */
    app.get('/api/certification/projects', async function (req, res) {
        try {
            const studentId = req.query.studentId;
            const spLevelId = req.query.spLevelId;

            if (!studentId) {
                res.send({ errorMsg: 'studentId参数不能为空' });
                return;
            }

            const sql = `
                SELECT 
                    sc.id,
                    sc.name, 
                    sc.remark, 
                    MAX(pu.file_path) AS file_path  
                FROM sp_course sc 
                LEFT JOIN project_upload pu ON sc.id = pu.sp_course_id 
                WHERE sc.id IN ( 
                    SELECT slc.sp_course_id 
                    FROM sp_level_course slc 
                    WHERE slc.sp_level_id = ${spLevelId ? `'${spLevelId}'` : (
                        `(SELECT sl.sp_level_id 
                        FROM sp_student_level sl 
                        WHERE sl.student_id = '${studentId}')`
                    )} AND slc.state = 1 
                ) 
                GROUP BY sc.id, sc.name, sc.remark
            `;

            const result = await db._evalSync(sql);

            console.log('认证项目查询结果:', result);  

            if (!result) {
                res.send([]);
                return;
            }

            const resultArray = Array.isArray(result) ? result : [result];

            if (resultArray.length === 0) {
                res.send([]);
                return;
            }

            const projects = resultArray.map(item => {
                return {
                    id: item.id,
                    title: item.name,
                    description: item.remark || '',
                    time: 4,
                    image: item.file_path || 'images/certification_temp/xin1.png',
                    tags: []
                };
            });

            res.send(projects);
        } catch (error) {
            console.error('查询认证项目失败:', error);
            res.send({
                errorMsg: '查询失败: ' + error.message
            });
        }
    });

    /**
     * POST /api/certification/updateLevelProgress
     * 更新认证等级进度接口
     * 功能：根据学生在等级下各课程的完成度，计算并更新等级进度
     * 计算公式：等级进度 = (完成度 >= 80% 的课程数 / 该等级总课程数) × 100
     * @param {string} studentId - 学生ID（必填）
     * @param {string} spLevelId - 等级ID（必填）
     * @returns {Object} 更新结果，包含总课程数、已完成课程数、计算出的进度等
     */
    app.post('/api/certification/updateLevelProgress', async function (req, res) {
        try {
            const { studentId, spLevelId } = req.body;

            if (!studentId || !spLevelId) {
                res.send({ errorMsg: 'studentId和spLevelId参数不能为空' });
                return;
            }

            console.log(`开始更新等级进度: studentId=${studentId}, spLevelId=${spLevelId}`);

            const sql = `
                SELECT 
                    sc.id,
                    sc.name, 
                    sc.remark, 
                    MAX(pu.file_path) AS file_path  
                FROM sp_course sc 
                LEFT JOIN project_upload pu ON sc.id = pu.sp_course_id 
                WHERE sc.id IN ( 
                    SELECT slc.sp_course_id 
                    FROM sp_level_course slc 
                    WHERE slc.sp_level_id = '${spLevelId}' AND slc.state = 1 
                ) 
                GROUP BY sc.id, sc.name, sc.remark
            `;

            const courses = await db._evalSync(sql);

            if (!courses || courses.length === 0) {
                console.log('该等级没有关联的课程');
                res.send({
                    success: true,
                    message: '该等级没有关联的课程',
                    progress: 0
                });
                return;
            }

            const courseIds = courses.map(c => `'${c.id}'`).join(',');
            const totalCourses = courses.length;
            console.log(`该等级共有 ${totalCourses} 个课程`);

            const progressSql = `
                SELECT sp_course_id, completion_degree
                FROM sp_students_course_progress
                WHERE sp_course_id IN (${courseIds})
                AND sp_student_id = '${studentId}'
                AND state = 1
            `;

            const progressData = await db._evalSync(progressSql);
            console.log(`学生课程进度数据:`, progressData);

            let completedCount = 0;
            if (progressData && progressData.length > 0) {
                completedCount = progressData.filter(p => {
                    const completion = parseFloat(p.completion_degree) || 0;
                    return completion >= 80;
                }).length;
            }

            console.log(`进度超过80%的课程数量: ${completedCount}`);

            const progress = totalCourses > 0 ? (completedCount / totalCourses) * 100 : 0;
            const progressRounded = Math.round(progress * 100) / 100;

            console.log(`计算出的进度: ${progressRounded}%`);

            const now = Date.now();

            const updateSql = `
                UPDATE sp_student_level
                SET progress = ${progressRounded},
                    updateTime = ${now}
                WHERE student_id = '${studentId}'
                AND sp_level_id = '${spLevelId}'
            `;

            await db._evalSync(updateSql);
            console.log(`等级进度更新成功`);

            res.send({
                success: true,
                message: '等级进度更新成功',
                data: {
                    studentId,
                    spLevelId,
                    totalCourses,
                    completedCount,
                    progress: progressRounded
                }
            });
        } catch (error) {
            console.error('更新等级进度失败:', error);
            res.send({
                errorMsg: '更新失败: ' + error.message
            });
        }
    });
};
