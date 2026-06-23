//项目相关接口
module.exports = function (app, models, $, db, nm) {
    function escapeSql(str) {
        if (!str) return '';
        return String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
    }

    function buildStudentScoreSQL({ projectId, courseId, name, studentId }) {
        let whereConditions = [
            `cs.sp_course_id = '${courseId}'`,
            `cs.state = 1`,
            `s.state = 1`
        ];

        if (name) {
            whereConditions.push(`s.name LIKE '%${escapeSql(name)}%'`);
        }
        if (studentId) {
            whereConditions.push(`s.student_id LIKE '%${escapeSql(studentId)}%'`);
        }

        const whereClause = whereConditions.join(' AND ');

        return `
            SELECT 
                cs.sp_student_id AS sp_students_id,
                s.student_id,
                s.name,
                ps.id AS project_student_id,
                CASE 
                    WHEN SUM(
                        CASE 
                            WHEN pss.score IS NOT NULL 
                                AND pss.score != '' 
                                AND ps_score.ratio IS NOT NULL 
                                AND ps_score.ratio > 0
                            THEN (
                                CASE 
                                    WHEN ps_score.ratio > 1 THEN ps_score.ratio / 100.0 
                                    ELSE ps_score.ratio 
                                END
                            ) * CAST(pss.score AS DECIMAL(10,2))
                            ELSE 0 
                        END
                    ) > 0
                    THEN 1 
                    ELSE 0 
                END AS is_submitted,
                COALESCE(ps.status, 0) AS status,
                    ROUND(SUM(
                        CASE 
                            WHEN pss.score IS NOT NULL 
                                AND pss.score != '' 
                                AND ps_score.ratio IS NOT NULL 
                                AND ps_score.ratio > 0
                            THEN (
                                CASE 
                                    WHEN ps_score.ratio > 1 THEN ps_score.ratio / 100.0 
                                    ELSE ps_score.ratio 
                                END
                            ) * CAST(pss.score AS DECIMAL(10,2))
                            ELSE 0 
                        END
                    ), 2) AS score
            FROM course_students cs
            INNER JOIN sp_students s ON s.student_id = cs.sp_student_id
            LEFT JOIN project_student ps ON ps.projectId = '${projectId}' 
                AND ps.sp_students_id = cs.sp_student_id 
                AND ps.state = 1
            LEFT JOIN project_student_score pss ON pss.projectId = '${projectId}' 
                AND pss.sp_students_id = cs.sp_student_id 
                AND pss.state = 1
            LEFT JOIN project_score ps_score ON ps_score.id = pss.project_score_id 
                AND ps_score.state = 1
            LEFT JOIN project_assign_student pas ON pas.project_id = '${projectId}' 
                AND pas.sp_students_id = cs.sp_student_id
                AND pas.state = 1
            WHERE ${whereClause}
            AND (
                (SELECT p.assign_scope FROM project p WHERE p.id = '${projectId}') = 'all' 
                OR pas.sp_students_id IS NOT NULL
            )
            GROUP BY cs.sp_student_id, s.student_id, s.name, ps.id, ps.status
            ORDER BY s.student_id
        `;
    }

    // 清理项目中学生评分项的重复记录（逻辑删除旧数据，保留最新一条）
    async function cleanupDuplicateScores(projectId) {
        try {
            const cleanupSql = `
                UPDATE project_student_score 
                SET state = 0,
                    updateTime = UNIX_TIMESTAMP() * 1000,
                    updateTimeString = NOW()
                WHERE projectId = '${escapeSql(projectId)}' 
                    AND state = 1
                    AND id NOT IN (
                        SELECT max_id FROM (
                            SELECT MAX(id) as max_id
                            FROM project_student_score 
                            WHERE projectId = '${escapeSql(projectId)}' AND state = 1
                            GROUP BY sp_students_id, project_score_id
                        ) t
                    )
            `;
            await db._evalSync(cleanupSql);
            return true;
        } catch (error) {
            console.error('清理重复评分记录失败:', error);
            return false;
        }
    }

    // 获取项目的所有学生列表（包括提交状态和分数）
    app.get('/v1/project/students', async function(req, res) {
        try {
            const { projectId, pageNum = 1, pageSize = 10, name, student_id, is_submitted } = req.query;
            
            if (!projectId) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少projectId参数'
                });
            }

            // 1. 获取项目信息，获取课程ID
            const project = await models.project.findSync({ id: projectId });
            if (!project || !project.sp_course_id) {
                return res.status(404).json({
                    code: 404,
                    message: '项目不存在或未关联课程'
                });
            }

            const sp_course_id = project.sp_course_id;

            const safeProjectId = escapeSql(projectId);
            const safeCourseId = escapeSql(sp_course_id);

            const sql = buildStudentScoreSQL({
                projectId: safeProjectId,
                courseId: safeCourseId,
                name,
                studentId: student_id
            });

            const allRows = await db._evalSync(sql);
            const safeRows = Array.isArray(allRows) ? allRows : [];

            let fullResultRows = safeRows.map(row => ({
                id: row.project_student_id || null,
                sp_students_id: row.sp_students_id,
                student_id: row.student_id,
                name: row.name,
                is_submitted: row.is_submitted || 0,
                score: row.score !== null && row.score !== undefined ? String(row.score) : '0',
                projectId: projectId
            }));

            // 处理 is_submitted 过滤参数（在分页前过滤）
            let filteredRows = fullResultRows;
            if (typeof is_submitted !== 'undefined' && String(is_submitted) !== '') {
                const wantSubmitted = String(is_submitted) === '1' || String(is_submitted) === 'true';
                const targetValue = wantSubmitted ? 1 : 0;
                filteredRows = fullResultRows.filter(r => Number(r.is_submitted || 0) === targetValue);
            }

            // 更新总数
            const total = filteredRows.length;
            const start = (Number(pageNum) - 1) * Number(pageSize);
            const end = start + Number(pageSize);
            const paginatedRows = filteredRows.slice(start, end);

            // 返回格式与列表组件期望的格式一致
            res.json({
                total: total,
                rows: paginatedRows
            });

        } catch (error) {
            console.error('获取项目学生列表失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 批量计算并提交学生分数
    app.post('/v1/project/students/finalize', async function(req, res) {
        try {
            const { projectId } = req.body;
            if (!projectId) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少projectId参数'
                });
            }

            const project = await models.project.findSync({ id: projectId });
            if (!project || !project.sp_course_id) {
                return res.status(404).json({
                    code: 404,
                    message: '项目不存在或未关联课程'
                });
            }

            // 先清理该项目中的重复评分记录（逻辑删除旧数据）
            await cleanupDuplicateScores(projectId);

            const safeProjectId = escapeSql(projectId);
            const safeCourseId = escapeSql(project.sp_course_id);

            const sql = buildStudentScoreSQL({
                projectId: safeProjectId,
                courseId: safeCourseId
            });

            const rows = await db._evalSync(sql);
            const safeRows = Array.isArray(rows) ? rows : [];

            const unitIdHeader = req.headers['unitid'] || req.headers['unitId'] || req.headers['unit-id'] || '';

            let processed = 0;
            for (const row of safeRows) {
                const studentId = row.sp_students_id;
                if (!studentId) continue;

                const payload = {
                    projectId,
                    sp_students_id: studentId,
                    score: row.score !== null && row.score !== undefined ? Number(row.score) : 0,
                    status: 0
                };
                if (unitIdHeader) payload.unitId = unitIdHeader;

                const existing = await models.project_student.findSync({ projectId, sp_students_id: studentId });
                let existingRecord = null;
                if (existing) {
                    if (existing.id) {
                        existingRecord = existing;
                    } else if (Array.isArray(existing) && existing.length) {
                        existingRecord = existing[0];
                    } else if (existing.rows && existing.rows.length) {
                        existingRecord = existing.rows[0];
                    }
                }

                if (existingRecord && existingRecord.id) {
                    await models.project_student.updateSync({ id: existingRecord.id }, payload);
                } else {
                    await models.project_student.insertSync(payload);
                }
                processed++;
            }

            res.json({
                code: 200,
                message: '完成',
                total: processed
            });
        } catch (error) {
            console.error('批量提交项目分数失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 获取某项目/学生/评分项 已上传文件总大小（字节）
    app.get('/api/project/uploads/total-size', async function(req, res) {
        try {
            const { projectId, sp_students_id, project_score_id } = req.query;

            if (!projectId) {
                return res.status(400).json({ code: 400, message: '缺少 projectId 参数' });
            }

            let total = 0;

            // 优先从 project_student_score 表中读取 files 字段（学生提交的文件）
            try {
                const query = { projectId: projectId };
                if (sp_students_id) query.sp_students_id = sp_students_id;
                if (project_score_id) query.project_score_id = project_score_id;

                const submissions = await models.project_student_score.listSync(query);

                if (Array.isArray(submissions) && submissions.length) {
                    submissions.forEach((s) => {
                        try {
                            const files = typeof s.files === 'string' ? JSON.parse(s.files) : (s.files || []);

                            if (Array.isArray(files)) {
                                files.forEach((f) => {
                                    if (!f) return;
                                    const size = f.size || f.file_size || f.filesize || 0;
                                    total += Number(size) || 0;
                                });
                            }
                        } catch (e) {
                            // 忽略解析错误，继续统计
                        }
                    });
                }
            } catch (e) {
                console.warn('统计 project_student_score 大小失败:', e);
            }

            // 注意：project_upload表存储的是项目资源（如封面、文档等），不是学生提交的文件
            // 不应该用于统计学生上传大小，避免误算项目资源文件

            res.json({ code: 200, data: { totalBytes: total } });
        } catch (error) {
            console.error('获取已上传总大小失败:', error);
            res.status(500).json({ code: 500, message: '服务器内部错误', error: error.message });
        }
    });

    // ========== 项目课程相关接口 ==========

    // 软件环境管理 - 获取软件列表
    app.get('/api/project/software/list', async function(req, res) {
        try {
            const query = { status: 1, state: 1 };
            const softwareList = await models.project_software.listSync(query, {
                sort: { 'project_software.createTime': -1 }
            });
            res.json(softwareList || []);
        } catch (error) {
            console.error('获取软件列表失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 软件环境管理 - 创建软件
    app.post('/api/project/software', async function(req, res) {
        try {
            const data = req.body;
            const result = await models.project_software.insertSync(data);
            if (result.errorMsg) {
                return res.status(400).json({
                    code: 400,
                    message: result.errorMsg
                });
            }
            res.json({
                code: 200,
                message: '创建成功',
                data: result
            });
        } catch (error) {
            console.error('创建软件失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 检查软件是否已绑定课程
    app.get('/api/project/software/:softwareId/bound', async function(req, res) {
        try {
            const { softwareId } = req.params;
            const relations = await models.project_course_software.listSync({
                software_id: softwareId,
                state: 1
            });
            const boundCount = Array.isArray(relations) ? relations.length : 0;
            res.json({
                code: 200,
                bound: boundCount > 0,
                boundCount: boundCount
            });
        } catch (error) {
            console.error('检查软件绑定状态失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 软件环境管理 - 更新软件
    app.put('/api/project/software', async function(req, res) {
        try {
            const { id, ...data } = req.body;
            if (!id) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少id参数'
                });
            }
            // 检查软件是否已绑定课程
            const relations = await models.project_course_software.listSync({
                software_id: id,
                state: 1
            });
            const boundCount = Array.isArray(relations) ? relations.length : 0;
            if (boundCount > 0) {
                return res.status(400).json({
                    code: 400,
                    message: `该软件已被 ${boundCount} 个课程绑定，无法编辑。如需修改，请先解除所有课程绑定。`
                });
            }
            const result = await models.project_software.updateSync({ id }, data);
            if (result.errorMsg) {
                return res.status(400).json({
                    code: 400,
                    message: result.errorMsg
                });
            }
            res.json({
                code: 200,
                message: '更新成功',
                data: result
            });
        } catch (error) {
            console.error('更新软件失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 软件环境管理 - 删除软件
    app.delete('/api/project/software', async function(req, res) {
        try {
            const { id } = req.query;
            if (!id) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少id参数'
                });
            }
            const result = await models.project_software.removeSync({ id });
            if (result.errorMsg) {
                return res.status(400).json({
                    code: 400,
                    message: result.errorMsg
                });
            }
            res.json({
                code: 200,
                message: '删除成功'
            });
        } catch (error) {
            console.error('删除软件失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 课程-软件关联 - 获取课程关联的软件列表
    app.get('/api/project/course/:courseId/software', async function(req, res) {
        try {
            const { courseId } = req.params;
            if (!courseId) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少courseId参数'
                });
            }

            // 查询关联关系
            const relations = await models.project_course_software.listSync({
                sp_course_id: courseId,
                state: 1
            }, {
                sort: { 'project_course_software.sort_order': 1 }
            });

            if (!relations || relations.length === 0) {
                return res.json([]);
            }

            // 获取软件详情
            const softwareIds = relations.map(r => r.software_id);
            const softwareList = await models.project_software.listSync({
                id: { $in: softwareIds },
                state: 1
            });

            // 组合数据
            const result = relations.map(rel => {
                const software = softwareList.find(s => s.id === rel.software_id);
                return {
                    ...rel,
                    software: software || null
                };
            }).filter(item => item.software !== null);

            res.json(result);
        } catch (error) {
            console.error('获取课程软件关联失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 课程-软件关联 - 保存课程关联的软件
    app.post('/api/project/course/:courseId/software', async function(req, res) {
        try {
            const { courseId } = req.params;
            const { software_ids } = req.body; // 软件ID数组

            if (!courseId) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少courseId参数'
                });
            }

            if (!Array.isArray(software_ids)) {
                return res.status(400).json({
                    code: 400,
                    message: 'software_ids必须是数组'
                });
            }

            // 先删除旧的关联
            await models.project_course_software.removeSync({ sp_course_id: courseId });

            // 创建新的关联
            const relations = software_ids.map((softwareId, index) => ({
                sp_course_id: courseId,
                software_id: softwareId,
                sort_order: index
            }));

            if (relations.length > 0) {
                await models.project_course_software.insertsSync(relations);
            }

            // 更新课程的 project_env_required 字段（冗余存储摘要）
            const softwareList = await models.project_software.listSync({
                id: { $in: software_ids },
                state: 1
            });
            const envSummary = softwareList.map(s => `${s.name} ${s.version}`).join(', ');
            await models.sp_course.updateSync(
                { id: courseId },
                { project_env_required: envSummary }
            );

            res.json({
                code: 200,
                message: '保存成功',
                data: { count: relations.length }
            });
        } catch (error) {
            console.error('保存课程软件关联失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 项目类型列表 - 汇总课程中的项目类型
    app.get('/api/project/types', async function(req, res) {
        try {
            const { state = 1, status = 1, is_project_course = 1 } = req.query;
            const unitIdHeader = req.headers['unitid'] || req.headers['unitId'] || req.headers['unit-id'];

            const query = {
                state: state,
                status: status,
                is_project_course: is_project_course == 1 ? 1 : undefined
            };

            if (unitIdHeader) {
                query.unitId = unitIdHeader;
            }

            // 清理 undefined
            Object.keys(query).forEach(key => query[key] === undefined && delete query[key]);

            const courses = await models.sp_course.listSync(query, {
                columns: ['pro_type']
            });

            const types = Array.isArray(courses)
                ? Array.from(new Set(courses
                    .map(item => item && item.pro_type)
                    .filter(Boolean)))
                : [];

            res.json(types);
        } catch (error) {
            console.error('获取项目类型失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 项目课程列表 - 获取项目课程列表（带环境信息，支持分页）
    app.get('/api/project/courses', async function(req, res) {
        try {
            const { 
                is_project_course = 1, 
                access_scope, 
                status = 1, 
                state = 1, 
                unitId,
                pageNum = 1,
                pageSize = 12
            } = req.query;

            const query = {
                is_project_course: is_project_course == 1 ? 1 : undefined,
                access_scope: access_scope || undefined,
                status: status,
                state: state
            };
            if (unitId && unitId !== 'all') {
                query.unitId = unitId;
            }

            // 移除 undefined 值
            Object.keys(query).forEach(key => query[key] === undefined && delete query[key]);

            // 分页参数
            const page = parseInt(pageNum) || 1;
            const size = parseInt(pageSize) || 12;

            // 使用框架支持的分页方式：在 query 中添加 pageNum 和 pageSize
            const queryWithPage = {
                ...query,
                pageNum: page,
                pageSize: size
            };

            // 获取分页数据（框架会自动处理分页并返回 {total, rows} 格式）
            const result = await models.sp_course.listSync(queryWithPage, {
                sort: { 'sp_course.createTime': -1 }
            });

            // 处理返回结果
            let courses = [];
            let total = 0;
            if (result && result.rows) {
                // 分页格式：{total: 15, rows: [...]}
                courses = Array.isArray(result.rows) ? result.rows : [];
                total = parseInt(result.total) || 0;
            } else if (Array.isArray(result)) {
                // 兼容旧格式（数组）
                courses = result;
                total = result.length;
            }

            // 为每个课程获取关联的软件环境和封面图片
            const coursesWithEnv = await Promise.all(courses.map(async (course) => {
                // 获取关联的软件环境
                const relations = await models.project_course_software.listSync({
                    sp_course_id: course.id,
                    state: 1
                }, {
                    sort: { 'project_course_software.sort_order': 1 }
                });

                let softwareList = [];
                if (relations && relations.length > 0) {
                    const softwareIds = relations.map(r => r.software_id);
                    softwareList = await models.project_software.listSync({
                        id: { $in: softwareIds },
                        state: 1
                    });
                }

                // 获取封面图片（artifact_type='cover'）
                const coverUploads = await models.project_upload.listSync({
                    sp_course_id: course.id,
                    artifact_type: 'cover',
                    state: 1,
                    status: 1 // 只获取处理完成的
                }, {
                    sort: { 'project_upload.createTime': -1 },
                    limit: 1 // 只取最新的一张封面
                });

                let coverImage = null;
                if (coverUploads && coverUploads.length > 0 && coverUploads[0].file_path) {
                    // 构建完整的封面图片URL（需要前端拼接PYTHONURL）
                    coverImage = coverUploads[0].file_path;
                }

                return {
                    ...course,
                    software_list: softwareList,
                    env_summary: course.project_env_required || '',
                    cover_image: coverImage // 封面图片路径，格式: /download/课程ID/URL编码的文件名
                };
            }));

            // 返回分页格式的数据
            res.json({
                total: total,
                rows: coursesWithEnv
            });
        } catch (error) {
            console.error('获取项目课程列表失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // 项目资源上传接口 - 保存项目上传记录（简化版，统一使用 file_path）
    app.post('/api/project/upload', async function(req, res) {
        try {
            const {
                sp_course_id,
                artifact_type = 'code',
                title,
                file_name,
                file_path,
                file_size,
                file_type,
                sp_teacher_id,
                user_name,
                status
            } = req.body;

            if (!sp_course_id) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少sp_course_id参数'
                });
            }

            if (!file_path) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少file_path参数'
                });
            }

            // 读取 unitId（用于数据隔离）
            const unitIdHeader = req.headers['unitid'] || req.headers['unitId'] || req.headers['unit-id'];

            // 简化后的数据结构，统一使用 file_path 保存文件路径
            const uploadData = {
                sp_course_id,
                artifact_type,
                title: title || file_name,
                file_name,
                file_path, // 统一使用 file_path 保存文件路径，格式: /download/课程ID/URL编码的文件名
                file_size: file_size || 0,
                file_type,
                sp_teacher_id,
                user_name,
                unitId: unitIdHeader || undefined,
                status: status !== undefined ? (typeof status === 'string' ? parseInt(status) : status) : 0 // 使用请求中的status，默认为0（处理中）
            };

            // 移除 undefined 值
            Object.keys(uploadData).forEach(key => {
                if (uploadData[key] === undefined) {
                    delete uploadData[key];
                }
            });

            const result = await models.project_upload.insertSync(uploadData);
            if (result.errorMsg) {
                return res.status(400).json({
                    code: 400,
                    message: result.errorMsg
                });
            }

            res.json({
                code: 200,
                message: '保存成功',
                data: result
            });
        } catch (error) {
            console.error('保存项目上传记录失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });

    // ========== ECharts图表数据接口 ==========

    // 获取课程项目完成度和平均分数据（用于ECharts图表）
    app.get('/api/project/chart/completion-stats', async function(req, res) {
        try {
            const { sp_course_id } = req.query;

            if (!sp_course_id) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少sp_course_id参数'
                });
            }

            // 1. 获取课程的所有项目
            const projects = await models.project.listSync({
                sp_course_id: sp_course_id,
                state: 1,
                status: 1
            }, {
                sort: { 'project.createTime': 1 }
            });

            if (!projects || !projects.length) {
                return res.json({
                    code: 200,
                    data: {
                        projects: [],
                        completionRates: [],
                        averageScores: []
                    }
                });
            }

            // 2. 获取课程的总学生数
            const courseStudents = await models.course_students.listSync({
                sp_course_id: sp_course_id,
                state: 1
            });
            const totalStudents = Array.isArray(courseStudents) ? courseStudents.length : 0;

            const completionRates = [];
            const averageScores = [];
            const projectNames = [];

            // 3. 为每个项目计算完成度和平均分
            for (const project of projects) {
                const projectId = project.id;
                const projectName = project.name || '未命名项目';

                // 获取该项目的学生提交记录
                const submissions = await models.project_student.listSync({
                    projectId: projectId,
                    state: 1
                });

                // 计算平均分和有效提交数
                let averageScore = 0;
                let validSubmittedCount = 0;
                const submittedCount = Array.isArray(submissions) ? submissions.length : 0;
                if (submittedCount > 0) {
                    // 只计算分数不为0且不为null/undefined/空字符串的学生
                    const validScores = submissions
                        .filter(sub => {
                            const score = sub.score;
                            return score !== null && score !== undefined && score !== '' && score !== 0 && !isNaN(Number(score)) && Number(score) !== 0;
                        })
                        .map(sub => Number(sub.score));

                    validSubmittedCount = validScores.length;

                    // 计算平均分：只计算有效分数的学生的平均分（分数总和除以有效学生数）
                    if (validScores.length > 0) {
                        const sum = validScores.reduce((acc, score) => acc + score, 0);
                        averageScore = Math.round((sum / validScores.length) * 100) / 100; // 保留两位小数
                    }
                }

                // 计算完成度（有有效分数的学生数 / 总学生数）
                const completionRate = totalStudents > 0 ? Math.round((validSubmittedCount / totalStudents) * 100) : 0;

                projectNames.push(projectName);
                completionRates.push(completionRate);
                averageScores.push(averageScore);
            }

            // 4. 构建ECharts兼容的数据格式
            const chartData = {
                projects: projectNames,
                completionRates: completionRates,
                averageScores: averageScores,
                // 额外统计信息
                summary: {
                    totalProjects: projects.length,
                    totalStudents: totalStudents,
                    avgCompletionRate: completionRates.length > 0 ?
                        Math.round(completionRates.reduce((a, b) => a + b, 0) / completionRates.length) : 0,
                    avgScore: averageScores.length > 0 ?
                        Math.round(averageScores.reduce((a, b) => a + b, 0) / averageScores.length * 100) / 100 : 0
                }
            };

            res.json({
                code: 200,
                data: chartData
            });

        } catch (error) {
            console.error('获取项目完成度统计失败:', error);
            res.status(500).json({
                code: 500,
                message: '服务器内部错误',
                error: error.message
            });
        }
    });
}
