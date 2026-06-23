// answerInfo.js
module.exports = function (app, models, $, db, nm) {
    // 获取作业答题详情
    app.get('/v1/practice/answerInfo', async function(req, res) {
        try {
            const id = req.query.id;
            if (!id) {
                return res.status(400).json({
                    code: 400,
                    message: "缺少作业记录ID参数"
                });
            }

            // 1. 获取作业记录信息
            const practiceRecords = await db._evalSync(`
                SELECT * FROM sp_practice_record WHERE id = '${id}'
            `);
            if (!practiceRecords || practiceRecords.length === 0) {
                return res.status(404).json({
                    code: 404,
                    message: "未找到作业记录"
                });
            }
            const practiceRecord = practiceRecords[0];

            // 2. 获取作业基本信息
            const practices = await db._evalSync(`
                SELECT * FROM sp_practice WHERE id = '${practiceRecord.sp_practice_id}'
            `);
            const practice = practices[0];

            // 3. 获取答题详情（去掉pg_content字段）
            const answerList = await db._evalSync(`
                SELECT DISTINCT a.*
                FROM
                    (
                        SELECT
                            t.id,
                            t.question,
                            t.type,
                            t.options_lev AS optionArr,
                            t.answer,
                            t.analysis,
                            pg.stu_answer AS stuAnswer,
                            pg.grade,
                            pt.grade AS totalGrade,
                            CASE
                        WHEN pg.grade = pt.grade THEN
                            1 -- 满分
                        WHEN pg.grade = 0 THEN
                            0 -- 零分
                        ELSE
                            2 -- 部分得分
                        END AS res
                        FROM
                            practice_topic pt
                        INNER JOIN sp_topic t ON t.id = pt.sp_topic_id
                        LEFT JOIN sp_practice_grade pg ON pg.sp_practice_id = pt.sp_practice_id
                        AND pg.sp_topic_id = pt.sp_topic_id
                        AND pg.sp_students_id = '${practiceRecord.sp_students_id}'
                        WHERE
                            pt.sp_practice_id = '${practiceRecord.sp_practice_id}'
                        ORDER BY
                            pt.sort_no ASC
                    ) a
            `);

            // 4. 处理answerList为数组
            const safeAnswerList = Array.isArray(answerList) ? answerList : [];

            // 5. 计算总分：优先使用 sp_practice_record.grade，保持数据源统一
            let allGrade;
            if (practiceRecord.grade != null && practiceRecord.grade !== '' && Number(practiceRecord.status) === 2) {
                // 如果作业已完成批改，使用记录表中的总分
                allGrade = parseFloat(practiceRecord.grade);
            } else {
                // 如果作业未完成或记录表中没有总分，实时计算
                allGrade = safeAnswerList.reduce((sum, item) => sum + (parseFloat(item.grade) || 0), 0);
            }

            // 6. 处理选项数据，兼容多种格式
            const processedList = safeAnswerList.map(item => {
                // console.log('item.stuAnswer1',item.stuAnswer);
                
                try {
                    // 编程题（type=6）不处理选项，optionArr字段存储的是编程语言
                    if (item.type === 6 || item.type === '6') {
                        // 编程题的optionArr字段保持原样（存储编程语言，如"HTML/CSS"）
                        // 不需要解析为数组
                    } else {
                        // 其他题型：处理选项数组
                        if (item.optionArr) {
                            let arrStr = item.optionArr.trim();
                            
                            // 检查是否为 JSON 数组格式
                            if (arrStr.startsWith('[')) {
                                // 如果是单引号包裹的数组，先转成标准JSON
                                if (arrStr.includes("['") || arrStr.includes("['")) {
                                    arrStr = arrStr.replace(/'/g, '"').replace(/'/g, '"').replace(/'/g, '"');
                                }
                                item.optionArr = JSON.parse(arrStr);
                            } 
                            // 其他格式（包括逗号分隔的字符串）直接按逗号分割，保留原有前缀
                            else {
                                item.optionArr = arrStr.split(',').map(s => s.trim());
                            }
                        }
                    }
                    
                    // 只对单选题（type 1）和多选题（type 3）进行答案字母/数字提取
                    // 判断题（type 2）、填空题（type 4）、简答题（type 5）、编程题（type 6）保持原样，不做任何处理
                    if (item.type === 1 || item.type === '1' || item.type === 3 || item.type === '3') {
                        // 标准化答案格式：提取字母或数字部分（A、B、C 或 1、2、3 等）
                        if (item.answer) {
                            item.answer = extractAnswerLetters(item.answer);
                        }
                        
                        // 标准化学生答案格式：提取字母或数字部分
                        if (item.stuAnswer) {
                            item.stuAnswer = extractAnswerLetters(item.stuAnswer);
                            // 对多选题的学生答案进行排序
                            if ((item.type === 3 || item.type === '3') && item.stuAnswer.includes(';')) {
                                const parts = item.stuAnswer.split(';').sort();
                                item.stuAnswer = parts.join(';');
                            }
                        }
                    }
                    // 其他题型（判断题、填空题、简答题、编程题）的答案和学生答案保持原样，不做任何处理
                    
                    item.typeName = getTypeName(item.type);
                    // console.log('item.stuAnswer2',item.stuAnswer);
                    return item;
                } catch (e) {
                    console.error('处理选项数据错误:', e, item.optionArr);
                    item.optionArr = [];
                    return item;
                }
            });

            // 7. 构造返回数据
            const result = {
                code: 200,
                message: "Operation is successful",
                data: {
                    allGrade: allGrade.toFixed(1),
                    content: practiceRecord.content,
                    list: processedList,
                    practice: practice
                }
            };

            res.json(result);

        } catch (err) {
            console.error('获取答题详情失败:', err);
            res.status(500).json({
                code: 500,
                message: "服务器内部错误",
                error: err.message
            });
        }
    });

    // 提取答案中的字母或数字部分（处理多种格式）
    function extractAnswerLetters(answer) {
        if (!answer) return '';
        
        const answerStr = String(answer).trim();
        
        // 如果已经是标准格式（如 "A;B;C" 或 "4;I;O;R;M"），直接返回
        if (/^[A-Z0-9](;[A-Z0-9])*$/i.test(answerStr)) {
            return answerStr.toUpperCase();
        }
        
        // 如果已经是纯字母或数字格式（如 "A" 或 "4"），直接返回
        if (/^[A-Z0-9]$/i.test(answerStr)) {
            return answerStr.toUpperCase();
        }
        
        // 处理 "['A、选项1', 'B、选项2']" 这种数组字符串格式（学生答案可能的格式）
        if (answerStr.startsWith('[') && answerStr.endsWith(']')) {
            try {
                // 移除数组标记和引号
                const cleanStr = answerStr.slice(1, -1);
                // 匹配字母或数字，后面跟着顿号
                const matches = cleanStr.match(/([A-Z0-9])(?=、)/gi);
                if (matches && matches.length > 0) {
                    return matches.map(m => m.toUpperCase()).join(';');
                }
            } catch (e) {
                console.error('解析数组格式答案失败:', e);
            }
        }
        
        // 处理 "A、JIRA" 或 "4、选项4" 或 "B、边界值分析" 这种格式
        if (answerStr.includes('、')) {
            const parts = answerStr.split(/[,，;]/).map(part => {
                const trimmed = part.trim();
                // 匹配开头的字母或数字（支持字母和数字选项编号）
                const match = trimmed.match(/^([A-Z0-9])/i);
                return match ? match[1].toUpperCase() : '';
            }).filter(part => part);
            return parts.join(';');
        }
        
        // 处理 "A,B,C" 或 "A;B;C" 或 "4;I;O;R;M" 格式（多选题可能的格式）
        if (answerStr.includes(',') || answerStr.includes('，') || answerStr.includes(';')) {
            const parts = answerStr.split(/[,，;]/).map(part => {
                const trimmed = part.trim();
                // 匹配开头的字母或数字（支持字母和数字选项编号）
                const match = trimmed.match(/^([A-Z0-9])/i);
                return match ? match[1].toUpperCase() : '';
            }).filter(part => part);
            return parts.join(';');
        }
        
        // 如果无法提取，返回原值
        return answerStr;
    }

    // 获取题目类型名称
    function getTypeName(type) {
        const typeMap = {
            1: "单选题",
            2: "判断题",
            3: "多选题",
            4: "填空题",
            5: "主观题",
            6: "编程题"
        };
        return typeMap[type] || "未知类型";
    }

    // 更新作业评语
    app.put('/v1/practice/updateContent', async function(req, res) {
        try {
            const { id, content } = req.body;
            
            if (!id) {
                return res.status(400).json({
                    code: 400,
                    message: "缺少作业记录ID"
                });
            }

            await db._evalSync(`
                UPDATE sp_practice_record 
                SET content = '${content}' 
                WHERE id = '${id}'
            `);

            res.json({
                code: 200,
                message: "更新成功"
            });

        } catch (err) {
            console.error('更新作业评语失败:', err);
            res.status(500).json({
                code: 500,
                message: "服务器内部错误",
                error: err.message
            });
        }
    });
};
