module.exports = function (app, models, $, db, nm) {
    
    // 健壮的JSON解析函数，处理格式错误的JSON字符串
    function safeParseJSON(jsonString, defaultValue = []) {
        if (!jsonString || typeof jsonString !== 'string') {
            return defaultValue;
        }
        
        // 尝试1: 直接解析
        try {
            const parsed = JSON.parse(jsonString);
            return Array.isArray(parsed) ? parsed : defaultValue;
        } catch (e) {
            // 尝试2: 修复常见的JSON格式问题
            try {
                // 移除可能的BOM标记
                let cleaned = jsonString.trim().replace(/^\uFEFF/, '');
                
                // 尝试修复未转义的引号（在字符串值中）
                // 这个比较复杂，先尝试简单的修复
                cleaned = cleaned.replace(/,\s*"/g, ',"').replace(/"\s*,/g, '",');
                
                const parsed = JSON.parse(cleaned);
                return Array.isArray(parsed) ? parsed : defaultValue;
            } catch (e2) {
                // 尝试3: 手动解析数组格式（简单情况）
                try {
                    // 匹配 ["...", "..."] 格式
                    const arrayMatch = jsonString.match(/^\[\s*(.+)\s*\]$/);
                    if (arrayMatch) {
                        const content = arrayMatch[1];
                        // 尝试分割字符串，但要注意引号内的逗号
                        const items = [];
                        let current = '';
                        let inQuotes = false;
                        let escapeNext = false;
                        
                        for (let i = 0; i < content.length; i++) {
                            const char = content[i];
                            
                            if (escapeNext) {
                                current += char;
                                escapeNext = false;
                                continue;
                            }
                            
                            if (char === '\\') {
                                escapeNext = true;
                                current += char;
                                continue;
                            }
                            
                            if (char === '"' && !escapeNext) {
                                inQuotes = !inQuotes;
                                current += char;
                                continue;
                            }
                            
                            if (char === ',' && !inQuotes) {
                                const trimmed = current.trim();
                                if (trimmed) {
                                    // 移除首尾引号
                                    const unquoted = trimmed.replace(/^["']|["']$/g, '');
                                    items.push(unquoted);
                                }
                                current = '';
                                continue;
                            }
                            
                            current += char;
                        }
                        
                        // 添加最后一个项目
                        if (current.trim()) {
                            const trimmed = current.trim();
                            const unquoted = trimmed.replace(/^["']|["']$/g, '');
                            items.push(unquoted);
                        }
                        
                        if (items.length > 0) {
                            return items;
                        }
                    }
                } catch (e3) {
                    // 所有解析都失败
                }
                
                // 最后尝试：手动解析数组格式（更健壮的实现）
                if (jsonString.trim().startsWith('[') && jsonString.trim().endsWith(']')) {
                    const items = [];
                    let i = 1; // 跳过开头的 '['
                    const len = jsonString.length - 1; // 跳过结尾的 ']'
                    
                    while (i < len) {
                        // 跳过空白字符
                        while (i < len && /\s/.test(jsonString[i])) {
                            i++;
                        }
                        
                        if (i >= len) break;
                        
                        // 如果遇到引号，开始解析字符串
                        if (jsonString[i] === '"') {
                            let value = '';
                            i++; // 跳过开头的引号
                            
                            while (i < len) {
                                if (jsonString[i] === '\\' && i + 1 < len) {
                                    // 处理转义字符
                                    const nextChar = jsonString[i + 1];
                                    if (nextChar === '"' || nextChar === '\\') {
                                        value += nextChar;
                                        i += 2;
                                    } else {
                                        value += jsonString[i] + nextChar;
                                        i += 2;
                                    }
                                } else if (jsonString[i] === '"') {
                                    // 遇到结束引号
                                    i++;
                                    items.push(value);
                                    break;
                                } else {
                                    value += jsonString[i];
                                    i++;
                                }
                            }
                            
                            // 跳过逗号和空白字符
                            while (i < len && (jsonString[i] === ',' || /\s/.test(jsonString[i]))) {
                                i++;
                            }
                        } else {
                            // 如果不是引号开头，跳过到下一个逗号或结束
                            i++;
                        }
                    }
                    
                    if (items.length > 0) {
                        return items;
                    }
                }
                
                console.warn('解析JSON失败，使用默认值:', jsonString.substring(0, 100));
                return defaultValue;
            }
        }
    }
    
    // 错题数据获取接口
    app.get('/api/wrong-questions/list', async function (req, res) {
        try {
            const { 
                pageNum = 1, 
                pageSize = 10, 
                sp_course_id, 
                sp_students_id, 
                sp_chapter_id = '', // 新增章节ID筛选参数
                searchQuery = '', 
                questionType = 'all', 
                timeRange = 'all',
                startTime = '',
                endTime = ''
            } = req.query;

            // console.log('[错题查询] 请求参数:', req.query);

            // 参数验证 - 检查参数是否存在且有效
            if (!sp_course_id || sp_course_id === 'null' || sp_course_id === 'undefined' || sp_course_id.trim() === '') {
                return res.status(400).send({
                    success: false,
                    errorMsg: '缺少必要参数：sp_course_id（课程ID）不能为空'
                });
            }

            if (!sp_students_id || sp_students_id === 'null' || sp_students_id === 'undefined' || sp_students_id.trim() === '') {
                return res.status(400).send({
                    success: false,
                    errorMsg: '缺少必要参数：sp_students_id（学生ID）不能为空'
                });
            }

            // 构建子查询条件（用于找到最新答题记录）
            const subQueryConditions = [
                `pg1.sp_students_id = '${sp_students_id}'`,
                `pg1.status = 1`,
                `p1.sp_course_id = '${sp_course_id}'`,
                `p1.state = 1`,
                `(p1.assign_scope = 'all' OR ps1.sp_students_id IS NOT NULL)`
            ];

            // 构建外层查询条件（用于筛选题目）
            let outerConditions = [
                `latest_grade.rn = 1`,
                `latest_grade.res = 0`,
                `t.state = 1`
            ];

            // 题目模糊查询
            if (searchQuery && searchQuery.trim()) {
                outerConditions.push(`t.question LIKE '%${searchQuery.trim().replace(/'/g, "''")}%'`);
            }

            // 题型筛选
            if (questionType && questionType !== 'all') {
                outerConditions.push(`t.type = '${questionType}'`);
            }

            // 章节ID筛选
            if (sp_chapter_id && sp_chapter_id !== 'null' && sp_chapter_id !== 'undefined' && sp_chapter_id.trim() !== '') {
                outerConditions.push(`t.sp_chapter_id = '${sp_chapter_id.trim()}'`);
            }

            // 时间筛选
            if (timeRange && timeRange !== 'all') {
                if (timeRange === 'custom' && startTime && endTime) {
                    const startTimestamp = new Date(startTime).getTime();
                    const endTimestamp = new Date(endTime).getTime();
                    subQueryConditions.push(`pg1.createTime >= ${startTimestamp}`);
                    subQueryConditions.push(`pg1.createTime <= ${endTimestamp}`);
                } else if (timeRange === 'week') {
                    const weekAgo = new Date();
                    weekAgo.setDate(weekAgo.getDate() - 7);
                    subQueryConditions.push(`pg1.createTime >= ${weekAgo.getTime()}`);
                } else if (timeRange === 'month') {
                    const monthAgo = new Date();
                    monthAgo.setMonth(monthAgo.getMonth() - 1);
                    subQueryConditions.push(`pg1.createTime >= ${monthAgo.getTime()}`);
                }
            }

            const subQueryWhere = subQueryConditions.join(' AND ');
            const outerWhere = outerConditions.join(' AND ');

            // 优化后的查询：使用窗口函数找到每个题目的最新答题记录，然后只查询错误的记录
            // 这样可以避免 NOT EXISTS 子查询的性能问题，并且确保每个题目只返回一条记录
            const mainQuery = `
                SELECT 
                    t.id,
                    t.question,
                    t.options_lev,
                    t.answer,
                    t.answer_comment,
                    t.analysis,
                    t.type,
                    t.sp_chapter_id,
                    c.name as chapterName,
                    latest_grade.stu_answer as stuAnswer,
                    latest_grade.true_answer as trueAnswer,
                    latest_grade.createTime as errorTime,
                    latest_grade.createTimeString as errorTimeString
                FROM (
                    -- 找到每个题目的最新答题记录
                    SELECT 
                        pg1.sp_topic_id,
                        pg1.stu_answer,
                        pg1.true_answer,
                        pg1.createTime,
                        pg1.createTimeString,
                        pg1.res,
                        ROW_NUMBER() OVER (PARTITION BY pg1.sp_topic_id ORDER BY pg1.createTime DESC) as rn
                    FROM sp_practice_grade pg1
                    INNER JOIN practice_topic pt1 ON pg1.sp_practice_id = pt1.sp_practice_id AND pg1.sp_topic_id = pt1.sp_topic_id
                    INNER JOIN sp_practice p1 ON pt1.sp_practice_id = p1.id
                    LEFT JOIN practice_student ps1 ON ps1.sp_practice_id = p1.id AND ps1.sp_students_id = '${sp_students_id}' AND ps1.state = 1
                    WHERE ${subQueryWhere}
                ) latest_grade
                INNER JOIN sp_topic t ON latest_grade.sp_topic_id = t.id
                LEFT JOIN sp_chapter c ON t.sp_chapter_id = c.id
                WHERE ${outerWhere}
            `;

            // console.log('[错题查询] 主查询SQL:', mainQuery);

            // 计算总数（使用相同的优化方法）
            const countQuery = `
                SELECT COUNT(DISTINCT t.id) as total
                FROM (
                    -- 找到每个题目的最新答题记录
                    SELECT 
                        pg1.sp_topic_id,
                        pg1.res,
                        ROW_NUMBER() OVER (PARTITION BY pg1.sp_topic_id ORDER BY pg1.createTime DESC) as rn
                    FROM sp_practice_grade pg1
                    INNER JOIN practice_topic pt1 ON pg1.sp_practice_id = pt1.sp_practice_id AND pg1.sp_topic_id = pt1.sp_topic_id
                    INNER JOIN sp_practice p1 ON pt1.sp_practice_id = p1.id
                    LEFT JOIN practice_student ps1 ON ps1.sp_practice_id = p1.id AND ps1.sp_students_id = '${sp_students_id}' AND ps1.state = 1
                    WHERE ${subQueryWhere}
                ) latest_grade
                INNER JOIN sp_topic t ON latest_grade.sp_topic_id = t.id
                WHERE ${outerWhere}
            `;

            // console.log('[错题查询] 计数SQL:', countQuery);

            const countResult = await db._evalSync(countQuery);
            const total = countResult && countResult[0] ? countResult[0].total : 0;

            // console.log('[错题查询] 总数:', total);

            // 分页查询
            const offset = (pageNum - 1) * pageSize;
            const paginatedQuery = `
                ${mainQuery}
                ORDER BY latest_grade.createTime DESC
                LIMIT ${pageSize} OFFSET ${offset}
            `;

            // console.log('[错题查询] 分页SQL:', paginatedQuery);

            const rows = await db._evalSync(paginatedQuery);

            // console.log('[错题查询] 查询结果数量:', rows ? rows.length : 0);

            // 处理返回数据
            const processedRows = (rows || []).map(row => {
                const questionType = parseInt(row.type) || 0;
                
                // 解析选项（编程题 type=6 的 options_lev 是编程语言字符串，不是 JSON）
                let options = [];
                let programmingLanguage = '';
                let answerComment = null;
                
                if (questionType === 6) {
                    // 编程题：options_lev 存储的是编程语言（如 "Python", "JavaScript"）
                    programmingLanguage = row.options_lev || '';
                    
                    // 解析 answer_comment（JSON 格式，包含 code, language, explanation）
                    if (row.answer_comment) {
                        try {
                            answerComment = typeof row.answer_comment === 'string' 
                                ? JSON.parse(row.answer_comment) 
                                : row.answer_comment;
                        } catch (e) {
                            // console.warn('解析编程题答案注释失败:', row.answer_comment, e);
                            // 如果解析失败，尝试从 answer 字段获取代码
                            answerComment = {
                                code: row.answer || '',
                                language: programmingLanguage || 'Python',
                                explanation: ''
                            };
                        }
                    } else {
                        // 如果没有 answer_comment，从 answer 字段获取代码
                        answerComment = {
                            code: row.answer || '',
                            language: programmingLanguage || 'Python',
                            explanation: ''
                        };
                    }
                } else {
                    // 非编程题：解析选项 JSON（使用健壮的解析函数）
                    if (row.options_lev) {
                        options = safeParseJSON(row.options_lev, []);
                    }
                }

                return {
                    id: row.id,
                    question: row.question || '',
                    options_lev: row.options_lev || '',
                    answer: row.answer || '',
                    answer_comment: answerComment,
                    programmingLanguage: programmingLanguage,
                    analysis: row.analysis || '',
                    type: questionType,
                    chapterName: row.chapterName || '未知章节',
                    stuAnswer: row.stuAnswer || '',
                    trueAnswer: row.trueAnswer || '',
                    errorTime: row.errorTime,
                    errorTimeString: row.errorTimeString
                };
            });

            return res.send({
                success: true,
                data: {
                    total: parseInt(total),
                    rows: processedRows,
                    pageNum: parseInt(pageNum),
                    pageSize: parseInt(pageSize),
                    totalPages: Math.ceil(total / pageSize)
                }
            });

        } catch (err) {
            console.error('[✘] 错题查询失败:', err);
            return res.status(500).send({
                success: false,
                errorMsg: '错题查询失败: ' + err.message
            });
        }
    });

    // 获取错题统计信息
    app.get('/api/wrong-questions/stats', async function (req, res) {
        try {
            const { sp_course_id, sp_students_id } = req.query;

            // 参数验证 - 检查参数是否存在且有效
            if (!sp_course_id || sp_course_id === 'null' || sp_course_id === 'undefined' || sp_course_id.trim() === '') {
                return res.status(400).send({
                    success: false,
                    errorMsg: '缺少必要参数：sp_course_id（课程ID）不能为空'
                });
            }

            if (!sp_students_id || sp_students_id === 'null' || sp_students_id === 'undefined' || sp_students_id.trim() === '') {
                return res.status(400).send({
                    success: false,
                    errorMsg: '缺少必要参数：sp_students_id（学生ID）不能为空'
                });
            }

            // 统计各题型错题数量
            const typeStatsQuery = `
                SELECT 
                    t.type,
                    COUNT(DISTINCT t.id) as count
                FROM sp_practice_grade pg
                INNER JOIN practice_topic pt ON pg.sp_practice_id = pt.sp_practice_id AND pg.sp_topic_id = pt.sp_topic_id
                INNER JOIN sp_practice p ON pt.sp_practice_id = p.id
                LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${sp_students_id}' AND ps.state = 1
                INNER JOIN sp_topic t ON pt.sp_topic_id = t.id
                WHERE p.sp_course_id = '${sp_course_id}'
                AND p.state = 1
                AND p.type NOT IN (4,6)
                AND pg.sp_students_id = '${sp_students_id}'
                AND pg.res = 0
                AND pg.status = 1
                AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
                AND NOT EXISTS (
                    SELECT 1 FROM sp_practice_grade pg2
                    INNER JOIN practice_topic pt2 ON pg2.sp_practice_id = pt2.sp_practice_id AND pg2.sp_topic_id = pt2.sp_topic_id
                    INNER JOIN sp_practice p2 ON pt2.sp_practice_id = p2.id
                    LEFT JOIN practice_student ps2 ON ps2.sp_practice_id = p2.id AND ps2.sp_students_id = '${sp_students_id}' AND ps2.state = 1
                    WHERE pg2.sp_students_id = '${sp_students_id}'
                    AND pg2.sp_topic_id = t.id
                    AND pg2.res = 1
                    AND pg2.createTime > pg.createTime
                    AND p2.sp_course_id = '${sp_course_id}'
                    AND p2.state = 1
                    AND (p2.assign_scope = 'all' OR ps2.sp_students_id IS NOT NULL)
                )
                GROUP BY t.type
            `;

            const typeStats = await db._evalSync(typeStatsQuery);

            // 统计总错题数
            const totalQuery = `
                SELECT COUNT(DISTINCT t.id) as total
                FROM sp_practice_grade pg
                INNER JOIN practice_topic pt ON pg.sp_practice_id = pt.sp_practice_id AND pg.sp_topic_id = pt.sp_topic_id
                INNER JOIN sp_practice p ON pt.sp_practice_id = p.id
                LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${sp_students_id}' AND ps.state = 1
                INNER JOIN sp_topic t ON pt.sp_topic_id = t.id
                WHERE p.sp_course_id = '${sp_course_id}'
                AND p.state = 1
                AND p.type NOT IN (4,6)
                AND pg.sp_students_id = '${sp_students_id}'
                AND pg.res = 0
                AND pg.status = 1
                AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
                AND NOT EXISTS (
                    SELECT 1 FROM sp_practice_grade pg2
                    INNER JOIN practice_topic pt2 ON pg2.sp_practice_id = pt2.sp_practice_id AND pg2.sp_topic_id = pt2.sp_topic_id
                    INNER JOIN sp_practice p2 ON pt2.sp_practice_id = p2.id
                    LEFT JOIN practice_student ps2 ON ps2.sp_practice_id = p2.id AND ps2.sp_students_id = '${sp_students_id}' AND ps2.state = 1
                    WHERE pg2.sp_students_id = '${sp_students_id}'
                    AND pg2.sp_topic_id = t.id
                    AND pg2.res = 1
                    AND pg2.createTime > pg.createTime
                    AND p2.sp_course_id = '${sp_course_id}'
                    AND p2.state = 1
                    AND (p2.assign_scope = 'all' OR ps2.sp_students_id IS NOT NULL)
                )
            `;

            const totalResult = await db._evalSync(totalQuery);
            const total = totalResult && totalResult[0] ? totalResult[0].total : 0;

            // 处理题型统计数据
            const typeStatsMap = {
                '1': 0, // 选择题
                '2': 0, // 判断题
                '3': 0, // 多选题
                '4': 0, // 填空题
                '5': 0, // 简答题
                '6': 0  // 编程题
            };

            if (typeStats && typeStats.length > 0) {
                typeStats.forEach(stat => {
                    typeStatsMap[stat.type] = stat.count || 0;
                });
            }

            return res.send({
                success: true,
                data: {
                    total: parseInt(total),
                    typeStats: typeStatsMap
                }
            });

        } catch (err) {
            console.error('[✘] 错题统计失败:', err);
            return res.status(500).send({
                success: false,
                errorMsg: '错题统计失败: ' + err.message
            });
        }
    });
};
