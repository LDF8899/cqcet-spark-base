// const axios = require('axios');
// const stringSimilarity = require('string-similarity');
const crypto = require('crypto');

module.exports = function(app, models, $, db, nm) {
    app.post('/v1/major/abilities/process', async function(req, res) {
        try {
            const { schoolUnitId } = req.body;
            
            if (!schoolUnitId) {
                return res.status(400).send({
                    success: false,
                    message: '请求体必须包含 schoolUnitId'
                });
            }

            console.log(`[✔] 开始处理学校 ${schoolUnitId} 的能力点数据...`);
            
            // 1. 获取学院列表
            const colleges = await db._evalSync(`
                SELECT unitId, name 
                FROM college 
                WHERE parent_unit_id = '${schoolUnitId}' 
                AND state = 1
            `);
            
            if (!colleges.length) {
                return res.send({
                    success: true,
                    message: '该学校没有学院数据',
                    data: []
                });
            }

            console.log(`[✔] 找到 ${colleges.length} 个学院`);
            
            const results = [];
            
            for (const college of colleges) {
                // 2. 获取专业列表
                const majors = await db._evalSync(`
                    SELECT m.unitId, m.name 
                    FROM major m
                    JOIN org_unit o ON m.unitId = o.unitId
                    WHERE o.parent_unit_id = '${college.unitId}' 
                    AND o.state = 1
                `);
                
                if (!majors.length) continue;
                
                console.log(`[✔] 学院 ${college.unitId} 下有 ${majors.length} 个专业`);
                
                for (const major of majors) {
                    console.log(`[➤] 处理专业 ${major.unitId} (${major.name})...`);
                    
                    // 3. 获取专业下的课程
                    const courses = await db._evalSync(`
                        SELECT id, name, grade 
                        FROM sp_course 
                        WHERE unitId = '${major.unitId}' 
                        AND state = 1
                    `);
                    
                    if (!courses.length) {
                        console.log(`[✘] 专业 ${major.unitId} 没有课程，跳过处理`);
                        continue;
                    }
                    
                    // 4. 按年级分组
                    const coursesByGrade = courses.reduce((acc, course) => {
                        const grade = course.grade || '未知';
                        if (!acc[grade]) acc[grade] = [];
                        acc[grade].push(course);
                        return acc;
                    }, {});
                    
                    console.log(`[✔] 按年级分组: ${Object.keys(coursesByGrade).join(', ')}年级`);
                    
                    for (const [grade, gradeCourses] of Object.entries(coursesByGrade)) {
                        console.log(`[➤] 处理 ${grade} 年级的 ${gradeCourses.length} 门课程...`);
                        
                        // 5. 批量获取课程数据
                        const courseIds = gradeCourses.map(c => `'${c.id}'`).join(',');
                        const abilitiesMap = {};
                        
                        const allAbilities = await db._evalSync(`
                            SELECT sp_course_id, ability_name 
                            FROM sp_course_ability 
                            WHERE sp_course_id IN (${courseIds})
                        `);
                        
                        allAbilities.forEach(item => {
                            if (!abilitiesMap[item.sp_course_id]) {
                                abilitiesMap[item.sp_course_id] = [];
                            }
                            abilitiesMap[item.sp_course_id].push(item.ability_name);
                        });
                        
                        const coursesData = gradeCourses.map(course => ({
                            course_id: course.id,
                            course_name: course.name,
                            grade: course.grade,
                            abilities: (abilitiesMap[course.id] || []).map(name => ({
                                name,
                                score: 0 // 默认分数，实际项目中需要从数据库获取
                            }))
                        
                        }));
                        
                        // 6. AI归纳核心能力点
                        let coreAbilities = [];
                        try {
                            const prompt = `...`; // 保留原有prompt逻辑
                            const response = await axios.post(process.env.AI_API_URL || 'https://api.openai.com/v1/chat/completions', {
                                model: "gpt-4-turbo",
                                messages: [{ role: "user", content: prompt }],
                                response_format: { type: "json_object" },
                                max_tokens: 1000
                            });
                            coreAbilities = JSON.parse(response.data.choices[0].message.content) || [];
                        } catch (error) {
                            console.error("[✘] AI请求失败:", error);
                            // 高频能力点回退方案
                            const abilityCount = {};
                            coursesData.forEach(course => {
                                course.abilities.forEach(ability => {
                                    abilityCount[ability.name] = (abilityCount[ability.name] || 0) + 1;
                                });
                            });
                            coreAbilities = Object.entries(abilityCount)
                                .sort((a, b) => b[1] - a[1])
                                .slice(0, 5)
                                .map(entry => entry[0]);
                        }
                        
                        // 7. 计算能力点得分
                        const scoredAbilities = coreAbilities.map(ability => {
                            // 计算能力点得分
                            let totalScore = 0;
                            let totalWeight = 0;
                            
                            for (const course of coursesData) {
                                let courseAbilityScore = 0;
                                let courseAbilityCount = 0;
                                
                                for (const abilityItem of course.abilities) {
                                    // 使用string-similarity计算相似度
                                    const similarity = stringSimilarity.compareTwoStrings(
                                        ability, 
                                        abilityItem.name
                                    );
                                    
                                    // 相似度超过阈值才计入
                                    if (similarity > 0.7) {
                                        courseAbilityScore += abilityItem.score * similarity;
                                        courseAbilityCount++;
                                    }
                                }
                                
                                // 如果课程中有相关能力点
                                if (courseAbilityCount > 0) {
                                    const weight = 1 / courseAbilityCount;
                                    totalScore += (courseAbilityScore / courseAbilityCount) * weight;
                                    totalWeight += weight;
                                }
                            }
                            
                            // 计算加权平均分
                            const avgScore = totalWeight > 0 ? totalScore / totalWeight : 0;
                            
                            return {
                                name: ability,
                                score: Math.round(avgScore * 10) / 10 // 保留一位小数
                            };
                        }).sort((a, b) => b.score - a.score);
                        
                        // 8. 存储雷达图数据
                        try {
                            await db._evalSync(`DELETE FROM major_grade_ability WHERE unit_id = '${major.unitId}' AND grade = ${grade}`);
                            
                            for (const ability of scoredAbilities) {
                                await db._evalSync(`
                                    INSERT INTO major_grade_ability 
                                    (unit_id, grade, ability_name, score, create_time, update_time)
                                    VALUES (
                                        '${major.unitId}',
                                        ${grade},
                                        '${ability.name}',
                                        ${ability.score},
                                        ${Date.now()},
                                        ${Date.now()}
                                    )
                                `);
                            }
                            
                            results.push({
                                unitId: major.unitId,
                                grade,
                                abilities: scoredAbilities
                            });
                            
                            console.log(`[✔] 成功存储 ${scoredAbilities.length} 个能力点数据`);
                        } catch (error) {
                            console.error(`[✘] 存储雷达图数据失败:`, error);
                        }
                    }
                }
            }
            
            console.log('[✔] 处理完成');
            return res.send({
                success: true,
                message: '处理完成',
                data: results
            });
            
        } catch (error) {
            console.error('[✘] 处理失败:', error);
            return res.status(500).send({
                success: false,
                message: '处理专业能力点失败',
                error: error.message
            });
        }
    });
};
