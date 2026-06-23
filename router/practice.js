module.exports = function (app, models, $, db, nm) {
    app.post('/v1/practice/search', async function (req, res) {
        try {
            const { homeworkList, sp_course_id } = req.body;
            console.log('homeworkList', homeworkList, sp_course_id);

            if (!Array.isArray(homeworkList) || !sp_course_id) {
                return res.status(400).send({
                    success: false,
                    message: '请求体必须包含 homeworkList 数组和 sp_course_id'
                });
            }

            // 查询 sp_practice 表
            const sql = `SELECT id, name FROM sp_practice WHERE sp_course_id = ${sp_course_id}`;
            console.log(sql);

            const practices = await db._evalSync(sql);

            if (!practices.length) {
                return res.status(404).send({
                    success: false,
                    message: `未找到课程 ${sp_course_id} 的练习记录`
                });
            }

            // 创建练习名 md5 => id 的映射表
            const nameToIdMap = {};
            practices.forEach(p => {
                const nameMd5 = crypto.createHash('md5')
                    .update(p.name || '')
                    .digest('hex');
                nameToIdMap[nameMd5] = p.id;
            });

            // 匹配 homeworkList
            const processedHomework = homeworkList.map(hw => {
                const practiceNameMd5 = crypto.createHash('md5')
                    .update(hw.practiceName || '')
                    .digest('hex');

                if (nameToIdMap[practiceNameMd5]) {
                    hw.spPracticeId = nameToIdMap[practiceNameMd5]; // 新增 spPracticeId 字段
                } else {
                    hw.spPracticeId = null; // 没匹配到也给 null，避免前端出错
                }
                return hw;
            });

            return res.send({
                success: true,
                data: processedHomework
            });

        } catch (err) {
            console.error('[✘] 匹配 homework 失败:', err);
            return res.status(500).send({
                success: false,
                message: '处理 homeworkList 失败',
                error: err.message
            });
        }
    });

    // 通用分页查询接口
    app.get('/api/practice/list', async function (req, res) {
      try {
        const { pageNum = 1, pageSize = 10, sp_course_id: courseId, name = '', type } = req.query;

        if (!courseId) {
          return res.status(400).send({
            success: false,
            message: 'sp_course_id 参数必填'
          });
        }

        const escapeQuotes = (val = '') => String(val).replace(/'/g, "''");

        let typeCondition = `AND type NOT IN (4, 6)`;
        if (type) {
          try {
            const parsed = JSON.parse(type);
            if (Array.isArray(parsed.$in) && parsed.$in.length) {
              const inValues = parsed.$in
                .map(num => Number(num))
                .filter(num => Number.isFinite(num));
              if (inValues.length) {
                typeCondition = `AND type IN (${inValues.join(',')})`;
              }
            }
          } catch (err) {
            const numericType = Number(type);
            if (Number.isFinite(numericType)) {
              typeCondition = `AND type = ${numericType}`;
            }
          }
        }

        let whereClause = `WHERE state = 1 AND sp_course_id = '${escapeQuotes(courseId)}' ${typeCondition}`;

        if (name) {
          whereClause += ` AND name LIKE '%${escapeQuotes(name)}%'`;
        }

        const countSql = `SELECT COUNT(*) as total FROM sp_practice ${whereClause}`;
        const countResult = await db._evalSync(countSql);
        const total = countResult && countResult[0] ? countResult[0].total : 0;

        const offset = (pageNum - 1) * pageSize;
        const querySql = `SELECT * FROM sp_practice ${whereClause} 
                        ORDER BY createTimeString DESC, id DESC
                        LIMIT ${pageSize} OFFSET ${offset}`;

        const rows = await db._evalSync(querySql);

        return res.send({
          success: true,
          data: {
            total,
            rows,
            pageNum: parseInt(pageNum),
            pageSize: parseInt(pageSize)
          }
        });

      } catch (err) {
        console.error('[✘] 分页查询失败:', err);
        return res.status(500).send({
          success: false,
          message: '分页查询失败',
          error: err.message
        });
      }
    });

    // 按名称搜索接口
    app.get('/api/practice/searchByName', async function (req, res) {
        try {
            const { unitId, name, sp_course_id, pageNum = 1, pageSize = 10 } = req.query;
            
            if (!unitId) {
                return res.status(400).send({
                    success: false,
                    message: 'unitId 参数必填'
                });
            }

            if (!sp_course_id) {
                return res.status(400).send({
                    success: false,
                    message: 'sp_course_id 参数必填'
                });
            }

            // 基础查询条件
            let whereClause = `WHERE type NOT IN (4, 6) AND state = 1 AND unitId = '${unitId}' AND sp_course_id = '${sp_course_id}'`;
            
            // 添加名称模糊查询
            if (name) {
                whereClause += ` AND name LIKE '%${name}%'`;
            }

            // 计算总数
            const countSql = `SELECT COUNT(*) as total FROM sp_practice ${whereClause}`;
            const countResult = await db._evalSync(countSql);
            const total = countResult && countResult[0] ? countResult[0].total : 0;

            // 分页查询
            const offset = (pageNum - 1) * pageSize;
            const querySql = `SELECT * FROM sp_practice ${whereClause} 
                            ORDER BY createTimeString DESC, id DESC
                            LIMIT ${pageSize} OFFSET ${offset}`;

            const rows = await db._evalSync(querySql);

            return res.send({
                success: true,
                data: {
                    total,
                    rows,
                    pageNum: parseInt(pageNum),
                    pageSize: parseInt(pageSize)
                }
            });

        } catch (err) {
            console.error('[✘] 搜索作业失败:', err);
            return res.status(500).send({
                success: false,
                message: '搜索作业失败',
                error: err.message
            });
        }
    });
};
