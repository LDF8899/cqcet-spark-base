const mysql = require('mysql2/promise');

module.exports = function (app, models, $, db, nm) {

    async function executeIsolatedQuery(sql, params) {
        let connection = null;
        try {
            connection = await mysql.createConnection(Object.assign({
                charset: 'utf8mb4',
                supportBigNumbers: true,
                bigNumberStrings: true
            }, Config.sql));
            const [rows] = await connection.execute(sql, params);
            return rows;
        } finally {
            if (connection) {
                try {
                    await connection.end();
                } catch (closeError) {
                    console.error('close isolated mysql connection failed:', closeError);
                }
            }
        }
    }

    app.get('/def/project_resume_interview/list', async function (req, res) {
        try {
            const pageNum = Math.max(parseInt(req.query.pageNum, 10) || 1, 1);
            const pageSize = Math.max(parseInt(req.query.pageSize, 10) || 10, 1);
            const keyWordLike = String(req.query.keyWordLike || '').trim();
            const courseId = String(req.query.courseId || '').trim();
            const offset = (pageNum - 1) * pageSize;

            if (!courseId) {
                return res.status(400).json({
                    errorMsg: '缺少参数 courseId'
                });
            }

            const whereClauses = ['state = 1', 'course_id = ?'];
            const whereParams = [courseId];

            if (keyWordLike) {
                whereClauses.push('student_id LIKE ?');
                whereParams.push(`%${keyWordLike}%`);
            }

            const whereSql = whereClauses.length ? `WHERE ${whereClauses.join(' AND ')}` : '';

            const countRows = await executeIsolatedQuery(
                `SELECT COUNT(1) AS total FROM project_resume_interview ${whereSql}`,
                whereParams
            );
            const total = Number((countRows && countRows[0] && countRows[0].total) || 0);

            const safeOffset = Number(offset);
            const safePageSize = Number(pageSize);

            const rows = await executeIsolatedQuery(
                `
                    SELECT
                        id,
                        student_id,
                        name,
                        resume_file_id,
                        status,
                        ques_answer_evaluation,
                        overall_evaluation,
                        createTime,
                        createTimeString,
                        updateTime,
                        updateTimeString
                    FROM project_resume_interview
                    ${whereSql}
                    ORDER BY updateTime DESC, createTime DESC, id DESC
                    LIMIT ${safeOffset}, ${safePageSize}
                `,
                whereParams
            );

            return res.json({
                pageNum,
                pageSize,
                total,
                rows: Array.isArray(rows) ? rows : []
            });
        } catch (error) {
            console.error('project_resume_interview list failed:', error);
            return res.status(500).json({
                errorMsg: error && error.message ? error.message : '访问数据出错'
            });
        }
    });

    app.get('/def/project_resume_interview', async function (req, res) {
        try {
            const { stu_score_id, id } = req.query;

            if (!stu_score_id && !id) {
                return res.status(400).json({
                    code: 400,
                    message: '缺少参数 stu_score_id 或 id'
                });
            }

            let resume;
            if (id) {
                resume = await executeIsolatedQuery(
                    'SELECT * FROM project_resume_interview WHERE id = ? and state = 1 LIMIT 1',
                    [String(id).trim()]
                );
            } else {
                resume = await db._evalSync(`
                    SELECT * FROM project_resume_interview WHERE stu_score_id = '${stu_score_id}' and state = 1
                `);
            }

            if (resume && resume.errorMsg) {
                console.error('get project_resume_interview failed:', resume.errorMsg);
                return res.status(500).json({
                    code: 500,
                    message: '访问数据出错',
                    errorMsg: resume.errorMsg
                });
            }

            if (!resume || resume.length === 0) {
                return res.status(404).json({
                    code: 404,
                    message: '未找到面试记录'
                });
            }

            return res.json({
                code: 200,
                message: 'ok',
                data: resume[0] || {}
            });
        } catch (error) {
            console.error('get project_resume_interview failed:', error);
            return res.status(500).json({
                code: 500,
                message: '访问数据出错',
                errorMsg: error.message
            });
        }
    });

    app.post('/def/project_resume_interview/saveEvaluation', async function (req, res) {
        try {
            const body = req.body || {};
            const id = String(body.id || '').trim();

            if (!id) {
                return res.status(400).json({
                    errorMsg: '缺少参数 id'
                });
            }

            const fields = [];
            const params = [];

            const appendJsonField = (fieldName) => {
                if (!(fieldName in body)) return;
                const rawValue = body[fieldName];
                const value = typeof rawValue === 'string' ? rawValue : JSON.stringify(rawValue);
                fields.push(`${fieldName} = ?`);
                params.push(value);
            };

            appendJsonField('ques_answer_evaluation');
            appendJsonField('overall_evaluation');
            appendJsonField('audio_task');
            if ('status' in body) {
                fields.push('status = ?');
                params.push(String(body.status));
            }

            if (fields.length === 0) {
                return res.status(400).json({
                    errorMsg: '缺少可更新字段'
                });
            }

            const now = Date.now();
            fields.push('updateTime = ?');
            params.push(now);
            fields.push('updateTimeString = ?');
            params.push($.date(now).toLocalString());
            params.push(id);

            const sql = `
                UPDATE project_resume_interview
                SET ${fields.join(', ')}
                WHERE id = ?
                LIMIT 1
            `;

            let result;
            try {
                result = await executeIsolatedQuery(sql, params);
            } catch (error) {
                if (error && error.code === 'ECONNRESET') {
                    console.error('saveEvaluation first attempt ECONNRESET, retrying once...');
                    result = await executeIsolatedQuery(sql, params);
                } else {
                    throw error;
                }
            }

            if (!result || !result.affectedRows) {
                return res.status(404).json({
                    errorMsg: '未找到面试记录'
                });
            }

            return res.json({
                msg: '保存成功',
                data: {
                    id,
                    affectedRows: result.affectedRows
                }
            });
        } catch (error) {
            console.error('saveEvaluation failed:', error);
            return res.status(500).json({
                errorMsg: error && error.message ? error.message : '访问数据出错'
            });
        }
    });

    app.put('/def/project_resume_interview/reset', async function (req, res) {
        try {
            const body = req.body || {};
            const id = String(body.id || '').trim();

            if (!id) {
                return res.status(400).json({
                    errorMsg: '缺少参数 id'
                });
            }

            const now = Date.now();
            const sql = `
                UPDATE project_resume_interview
                SET status = ?,
                    video_url = NULL,
                    audio_text = NULL,
                    audio_task = NULL,
                    ques_answer = NULL,
                    ques_answer_evaluation = NULL,
                    overall_evaluation = NULL,
                    report_url = NULL,
                    updateTime = ?,
                    updateTimeString = ?
                WHERE id = ?
                LIMIT 1
            `;
            const params = ['0', now, $.date(now).toLocalString(), id];

            let result;
            try {
                result = await executeIsolatedQuery(sql, params);
            } catch (error) {
                if (error && error.code === 'ECONNRESET') {
                    console.error('reset interview first attempt ECONNRESET, retrying once...');
                    result = await executeIsolatedQuery(sql, params);
                } else {
                    throw error;
                }
            }

            if (!result || !result.affectedRows) {
                return res.status(404).json({
                    errorMsg: '未找到面试记录'
                });
            }

            return res.json({
                msg: '重置成功',
                data: {
                    id,
                    affectedRows: result.affectedRows
                }
            });
        } catch (error) {
            console.error('reset interview failed:', error);
            return res.status(500).json({
                errorMsg: error && error.message ? error.message : '访问数据出错'
            });
        }
    });

    app.put('/def/project_resume_interview/invalidateByStuScoreId', async function (req, res) {
        try {
            const body = req.body || {};
            const stuScoreId = String(body.stu_score_id || '').trim();

            if (!stuScoreId) {
                return res.status(400).json({
                    errorMsg: '缺少参数 stu_score_id'
                });
            }

            const interviewRows = await db._evalSync(`
                SELECT id
                FROM project_resume_interview
                WHERE stu_score_id = '${stuScoreId}' AND state = 1
                LIMIT 1
            `);

            if (interviewRows && interviewRows.errorMsg) {
                return res.status(500).json({
                    errorMsg: interviewRows.errorMsg
                });
            }

            const interview = Array.isArray(interviewRows) ? (interviewRows[0] || null) : interviewRows;
            if (!interview || !interview.id) {
                return res.json({
                    msg: '未找到关联的面试记录',
                    data: {
                        stu_score_id: stuScoreId,
                        interview_id: '',
                        affectedRows: 0
                    }
                });
            }

            const now = Date.now();
            let result;
            try {
                result = await executeIsolatedQuery(`
                    UPDATE project_resume_interview
                    SET state = ?, updateTime = ?, updateTimeString = ?
                    WHERE id = ?
                    LIMIT 1
                `, [0, now, $.date(now).toLocalString(), interview.id]);
            } catch (error) {
                if (error && error.code === 'ECONNRESET') {
                    console.error('invalidate interview first attempt ECONNRESET, retrying once...');
                    result = await executeIsolatedQuery(`
                        UPDATE project_resume_interview
                        SET state = ?, updateTime = ?, updateTimeString = ?
                        WHERE id = ?
                        LIMIT 1
                    `, [0, now, $.date(now).toLocalString(), interview.id]);
                } else {
                    throw error;
                }
            }

            return res.json({
                msg: '面试记录已同步删除',
                data: {
                    stu_score_id: stuScoreId,
                    interview_id: interview.id,
                    affectedRows: result && result.affectedRows ? result.affectedRows : 0
                }
            });
        } catch (error) {
            console.error('invalidateByStuScoreId failed:', error);
            return res.status(500).json({
                errorMsg: error && error.message ? error.message : '访问数据出错'
            });
        }
    });
};
