/**
 * 学习建议和计划提醒接口
 * 根据学生的学习进度、作业完成情况、错题情况等生成个性化学习建议
 */
module.exports = function (app, models, $, db, nm) {
  
  /**
   * 获取学习建议
   * GET /api/learning/recommendations
   * 参数：
   *   - sp_course_id: 课程ID（必填）
   *   - sp_students_id: 学生ID（必填）
   */
  app.get('/api/learning/recommendations', async function (req, res) {
    // 接口级别简单耗时统计，方便排查卡顿
    const requestStart = Date.now();

    try {
      const { sp_course_id, sp_students_id } = req.query;
      
      if (!sp_course_id || !sp_students_id) {
        const response = {
          code: 400,
          message: '缺少必要参数：sp_course_id 和 sp_students_id'
        };
        return res.status(400).json(response);
      }

      const recommendations = [];

      // 1. 获取章节数据（按 id 排序，确保章节顺序）
      // 只获取三级章节（type='3'），排除 type=1（课程名）和 type=2（二级章节）
      const chaptersResponse = await models.sp_chapter.listSync({
        sp_course_id,
        status: 1,
        type: '3'
      }, { sort: { id: 1 } });

      const chapters = Array.isArray(chaptersResponse.rows) ? chaptersResponse.rows : 
                      Array.isArray(chaptersResponse) ? chaptersResponse : [];
      
      // 对章节进行排序（确保顺序一致）
      chapters.sort((a, b) => {
        // 优先按 createTime 排序，其次按 id 排序
        if (a.createTime && b.createTime) {
          const timeA = new Date(a.createTime).getTime();
          const timeB = new Date(b.createTime).getTime();
          if (timeA !== timeB) return timeA - timeB;
        }
        const idA = BigInt(String(a.id || 0));
        const idB = BigInt(String(b.id || 0));
        if (idA !== idB) return idA < idB ? -1 : 1;
        return 0;
      });
      
      // 2. 获取学生的学习记录（视频和文档）
      const materialRecordsResponse = await models.sp_students_material_record.listSync({
        sp_course_id,
        sp_students_id
      });
      const materialRecords = Array.isArray(materialRecordsResponse.rows) ? materialRecordsResponse.rows :
                             Array.isArray(materialRecordsResponse) ? materialRecordsResponse : [];
      
      // 构建章节学习进度映射
      const chapterProgressMap = new Map();
      materialRecords.forEach(record => {
        if (record.sp_chapter_id) {
          const chapterId = String(record.sp_chapter_id);
          if (!chapterProgressMap.has(chapterId)) {
            chapterProgressMap.set(chapterId, {
              total: 0,
              completed: 0,
              progress: 0
            });
          }
          const stats = chapterProgressMap.get(chapterId);
          stats.total++;
          if (record.learning_status === 2 || record.progress >= 100) {
            stats.completed++;
          }
          stats.progress = Math.max(stats.progress, record.progress || 0);
        }
      });

      // 3. 获取作业完成情况
      const practicesResponse = await models.sp_practice.listSync({
        sp_course_id,
        state: 1
      });
      const practices = Array.isArray(practicesResponse.rows) ? practicesResponse.rows :
                       Array.isArray(practicesResponse) ? practicesResponse : [];
      
      // 过滤有效作业（排除type为4和6的）
      const validPractices = practices.filter(p => 
        !['4', '6'].includes(String(p.type)) && p.status !== 2
      );

      // 获取学生答题记录（只统计 grade > 0 的记录，表示有有效答题）
      const practiceRecordsResponse = await models.sp_practice_record.listSync({
        sp_students_id
      });
      const practiceRecords = Array.isArray(practiceRecordsResponse.rows) ? practiceRecordsResponse.rows :
                             Array.isArray(practiceRecordsResponse) ? practiceRecordsResponse : [];
      
      // 只统计有效的答题记录（grade > 0）
      const validPracticeRecords = practiceRecords.filter(r => r.grade > 0);
      const completedPracticeIds = new Set(
        validPracticeRecords.map(r => String(r.sp_practice_id))
      );

      // 构建章节作业完成情况映射（课程作业，通过题目关联章节）
      const chapterPracticeMap = new Map();
      const chapterHomeworkMap = new Map(); // 课程作业统计（通过题目关联）
      // 作业 -> 章节集合 映射（一个作业可能关联多个章节）
      const practiceToChapters = new Map();
      
      try {
        // 获取所有章节ID
        const chapterIds = chapters.map(c => String(c.id));
        
        // 获取作业-题目-章节关联关系
        const validPracticeIds = validPractices.map(p => String(p.id));
        if (validPracticeIds.length > 0) {
          const practiceIdsStr = validPracticeIds.map(id => `'${id.replace(/'/g, "\\'")}'`).join(',');
          const practiceTopicsQuery = `
            SELECT pt.sp_practice_id, t.id as topic_id, t.sp_chapter_id
            FROM practice_topic pt
            JOIN sp_topic t ON pt.sp_topic_id = t.id
            WHERE pt.state = 1
              AND t.state = 1
              AND pt.sp_practice_id IN (${practiceIdsStr})
          `;
          const practiceTopics = await db._evalSync(practiceTopicsQuery);
          
          // 构建作业到章节的映射（一个作业可能关联多个章节）
          if (Array.isArray(practiceTopics)) {
            practiceTopics.forEach(pt => {
              const practiceId = String(pt.sp_practice_id);
              const chapterId = String(pt.sp_chapter_id);
              if (!practiceToChapters.has(practiceId)) {
                practiceToChapters.set(practiceId, new Set());
              }
              practiceToChapters.get(practiceId).add(chapterId);
            });
          }
          
          // 为每个章节统计作业
          chapterIds.forEach(chapterId => {
            const homeworkStats = { total: 0, completed: 0 };
            practiceToChapters.forEach((chapterSet, practiceId) => {
              if (chapterSet.has(chapterId)) {
                homeworkStats.total++;
                if (completedPracticeIds.has(practiceId)) {
                  homeworkStats.completed++;
                }
              }
            });
            if (homeworkStats.total > 0) {
              chapterHomeworkMap.set(chapterId, homeworkStats);
            }
          });
        }
      } catch (err) {
        console.error('统计章节作业失败:', err);
      }
      
      // 保留原有的直接关联章节的作业统计（用于兼容）
      validPractices.forEach(practice => {
        if (practice.sp_chapter_id) {
          const chapterId = String(practice.sp_chapter_id);
          if (!chapterPracticeMap.has(chapterId)) {
            chapterPracticeMap.set(chapterId, {
              total: 0,
              completed: 0
            });
          }
          const stats = chapterPracticeMap.get(chapterId);
          stats.total++;
          if (completedPracticeIds.has(String(practice.id))) {
            stats.completed++;
          }
        }
      });

      // 4. 获取自主练习完成情况（type=6）
      const chapterSelfPracticeMap = new Map();
      try {
        // 查询学生自主练习
        const selfPracticesResponse = await models.sp_practice.listSync({
          create_by: sp_students_id,
          state: 1,
          type: '6'
        });
        const selfPractices = Array.isArray(selfPracticesResponse.rows) ? selfPracticesResponse.rows :
                           Array.isArray(selfPracticesResponse) ? selfPracticesResponse : [];
        
        // 按章节统计自主练习
        selfPractices.forEach(practice => {
          if (practice.sp_chapter_id) {
            const chapterId = String(practice.sp_chapter_id);
            if (!chapterSelfPracticeMap.has(chapterId)) {
              chapterSelfPracticeMap.set(chapterId, {
                total: 0,
                completed: 0
              });
            }
            const stats = chapterSelfPracticeMap.get(chapterId);
            stats.total++;
            if (completedPracticeIds.has(String(practice.id))) {
              stats.completed++;
            }
          }
        });
      } catch (err) {
        console.error('统计自主练习失败:', err);
      }

      // 5. 获取错题数据（从判题记录表中查询错题，res=0表示答错）
      const chapterWrongMap = new Map();
      try {
        // 查询错题记录：通过 sp_practice_grade 表查询答错的题目（res=0）
        // 并关联获取章节信息，排除后来答对的题目
        const studentIdSafe = String(sp_students_id).replace(/'/g, "\\'");
        const courseIdSafe = String(sp_course_id).replace(/'/g, "\\'");

        /**
         * 优化版错题 SQL：
         * 思路：先按（学生 + 题目）分组，找到“最后一次作答时间”，再回表取该次记录，只保留最后一次仍为错误(res = 0) 的题目。
         * 这样可以避免 DISTINCT + 相关子查询 NOT EXISTS，对大数据量更友好。
         */
        const wrongTopicsQuery = `
          SELECT
            t.id AS topic_id,
            t.sp_chapter_id,
            c.name AS chapter_name
          FROM (
            -- 1. 先过滤出该课程下该学生的所有作答记录，并按题目聚合出最后一次作答时间
            SELECT
              pg.sp_topic_id,
              MAX(pg.createTime) AS lastTime
            FROM sp_practice_grade pg
            INNER JOIN sp_practice p
              ON pg.sp_practice_id = p.id
            WHERE pg.sp_students_id = '${studentIdSafe}'
              AND pg.state = 1
              AND p.sp_course_id = '${courseIdSafe}'
              AND p.state = 1
            GROUP BY pg.sp_topic_id
          ) last_pg
          INNER JOIN sp_practice_grade pg
            ON pg.sp_topic_id = last_pg.sp_topic_id
           AND pg.createTime = last_pg.lastTime
           AND pg.sp_students_id = '${studentIdSafe}'
          INNER JOIN sp_topic t
            ON pg.sp_topic_id = t.id
          LEFT JOIN sp_chapter c
            ON t.sp_chapter_id = c.id
          WHERE t.state = 1
            AND pg.res = 0
        `;

        const wrongTopics = await db._evalSync(wrongTopicsQuery);
        
        // 统计每个章节的错题数量
        if (Array.isArray(wrongTopics) && wrongTopics.length > 0) {
          wrongTopics.forEach(topic => {
            if (topic.sp_chapter_id) {
              const chapterId = String(topic.sp_chapter_id);
              if (!chapterWrongMap.has(chapterId)) {
                chapterWrongMap.set(chapterId, {
                  count: 0,
                  chapterName: topic.chapter_name || '未知章节'
                });
              }
              chapterWrongMap.get(chapterId).count++;
            }
          });
        }
      } catch (err) {
        console.error('查询错题数据失败:', err);
        // 如果查询失败，继续执行，不影响其他建议的生成
      }

      // 6. 优先级算法：计算章节的综合优先级分数
      /**
       * 计算章节优先级分数
       * @param {Object} chapter - 章节对象
       * @param {Number} chapterIndex - 章节在排序后的索引（从0开始）
       * @param {Number} totalChapters - 总章节数
       * @param {Number} wrongCount - 该章节的错题数
       * @param {Object} progress - 该章节的学习进度 {total, completed, progress}
       * @returns {Number} 优先级分数（分数越高优先级越高）
       */
      const calculateChapterPriority = (chapter, chapterIndex, totalChapters, wrongCount, progress) => {
        // 1. 章节顺序权重（前面的章节权重更高）
        // 公式：(总章节数 - 章节序号) / 总章节数 * 顺序系数
        // 前面的章节序号小，所以 (totalChapters - index) 大，权重高
        const orderWeight = totalChapters > 0 
          ? ((totalChapters - chapterIndex) / totalChapters) * 100 
          : 0;
        
        // 2. 错题数权重（错题越多权重越高）
        // 公式：错题数 * 错题系数（每道错题增加10分）
        const wrongWeight = wrongCount * 10;
        
        // 3. 学习情况权重
        // 未学习 > 部分学习 > 已完成
        let learningWeight = 0;
        if (!progress || progress.total === 0) {
          // 未学习：权重最高
          learningWeight = 50;
        } else {
          const completionRate = (progress.completed / progress.total) * 100;
          if (completionRate < 50) {
            // 部分学习（完成率<50%）：权重中等
            learningWeight = 30;
          } else if (completionRate < 80) {
            // 部分学习（完成率50-80%）：权重较低
            learningWeight = 15;
          } else {
            // 基本完成（完成率>=80%）：权重最低
            learningWeight = 5;
          }
        }
        
        // 综合优先级分数 = 顺序权重 + 错题权重 + 学习情况权重
        const priorityScore = orderWeight + wrongWeight + learningWeight;
        
        return {
          score: priorityScore,
          orderWeight: orderWeight,
          wrongWeight: wrongWeight,
          learningWeight: learningWeight
        };
      };

      // 7. 生成学习建议
      let order = 1;

      // 7.1 检查未完成的章节学习（使用优先级算法）
      const chapterLearningRecommendations = [];
      chapters.forEach((chapter, index) => {
        const chapterId = String(chapter.id);
        const materialProgress = chapterProgressMap.get(chapterId); // 视频和文档进度
        const homeworkStats = chapterHomeworkMap.get(chapterId); // 课程作业统计
        const selfPracticeStats = chapterSelfPracticeMap.get(chapterId); // 自主练习统计
        const wrongCount = chapterWrongMap.get(chapterId)?.count || 0;
        
        // 判断章节是否有任何学习活动（视频、文档、作业、练习）
        const hasMaterialProgress = materialProgress && materialProgress.total > 0;
        const hasHomework = homeworkStats && homeworkStats.total > 0;
        const hasSelfPractice = selfPracticeStats && selfPracticeStats.total > 0;
        const hasAnyLearning = hasMaterialProgress || hasHomework || hasSelfPractice;
        
        if (hasMaterialProgress && materialProgress.progress < 100 && materialProgress.total > 0) {
          const completionRate = (materialProgress.completed / materialProgress.total) * 100;
          if (completionRate < 80) {
            // 计算优先级分数
            const priorityInfo = calculateChapterPriority(
              chapter,
              index,
              chapters.length,
              wrongCount,
              materialProgress
            );
            
            let priority = 'low';
            if (priorityInfo.score >= 80) {
              priority = 'high';
            } else if (priorityInfo.score >= 50) {
              priority = 'medium';
            } else {
              priority = 'low';
            }
            
            chapterLearningRecommendations.push({
              id: `rec_${chapterId}_material_${Date.now()}`,
              title: `完成"${chapter.name}"的学习资料`,
              description: `该章节还有${Math.round(100 - completionRate)}%的学习资料未完成，建议优先完成学习。`,
              priority: priority,
              priorityScore: priorityInfo.score,
              order: order++,
              chapterId: chapterId,
              chapterIndex: index
            });
          }
        } else if (!hasAnyLearning) {
          // 章节没有任何学习活动（视频、文档、作业、练习都没有）
          const priorityInfo = calculateChapterPriority(
            chapter,
            index,
            chapters.length,
            wrongCount,
            null
          );
          
          let priority = 'low';
          if (priorityInfo.score >= 80) {
            priority = 'high';
          } else if (priorityInfo.score >= 50) {
            priority = 'medium';
          } else {
            priority = 'low';
          }
          
          chapterLearningRecommendations.push({
            id: `rec_${chapterId}_start_${Date.now()}`,
            title: `${chapter.name}`,
            description: `该章节尚未开始学习，建议尽快开始学习。`,
            priority: priority,
            priorityScore: priorityInfo.score,
            order: order++,
            chapterId: chapterId,
            chapterIndex: index
          });
        }
      });
      
      // 按优先级分数降序排序章节学习建议
      chapterLearningRecommendations.sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        return a.chapterIndex - b.chapterIndex;
      });
      
      // 将排序后的建议添加到推荐列表
      chapterLearningRecommendations.forEach(rec => {
        delete rec.priorityScore;
        delete rec.chapterIndex;
        recommendations.push(rec);
      });

      // 7.2 检查未完成的作业（使用优先级算法）
      const practiceRecommendations = [];
      // 缓存通过 id 额外查询到的章节（用于兜底），避免重复访问数据库
      const extraChapterCache = new Map();
      for (const practice of validPractices) {
        const practiceId = String(practice.id);
        if (!completedPracticeIds.has(practiceId) && practice.status !== 2) {
          // 优先使用作业本身的章节，如果没有则从题目映射中取“第一个”关联章节
          let chapterId = practice.sp_chapter_id ? String(practice.sp_chapter_id) : null;
          if (!chapterId) {
            const chapterSet = practiceToChapters.get(practiceId);
            if (chapterSet && chapterSet.size > 0) {
              // 取集合中的第一个章节作为该作业的章节
              const firstChapterId = chapterSet.values().next().value;
              chapterId = firstChapterId ? String(firstChapterId) : null;
            }
          }

          let chapter = null;
          if (chapterId) {
            // 先在已加载的课程章节中查找（只包含 type=3 的章节）
            chapter = chapters.find(c => String(c.id) === chapterId) || null;

            // 如果没找到，兜底到数据库按 id 再查一次（可能是 type!=3 的章节）
            if (!chapter) {
              if (extraChapterCache.has(chapterId)) {
                chapter = extraChapterCache.get(chapterId);
              } else {
                try {
                  const chapterIdSafe = String(chapterId).replace(/'/g, "\\'");
                  const chapterRows = await db._evalSync(`
                    SELECT id, name
                    FROM sp_chapter
                    WHERE id = '${chapterIdSafe}'
                    LIMIT 1
                  `);
                  if (Array.isArray(chapterRows) && chapterRows.length > 0) {
                    const chapterDetail = chapterRows[0];
                    chapter = chapterDetail;
                    extraChapterCache.set(chapterId, chapterDetail);
                  } else {
                    extraChapterCache.set(chapterId, null);
                  }
                } catch (e) {
                  console.warn('按章节ID查询章节失败:', chapterId, e);
                  extraChapterCache.set(chapterId, null);
                }
              }
            }
          }

          const chapterName = chapter ? chapter.name : '未知章节';
          
          // 找到章节在排序后的索引
          const chapterIndex = chapter ? chapters.findIndex(c => String(c.id) === String(chapter.id)) : chapters.length;
          const chapterIndexValid = chapterIndex >= 0 ? chapterIndex : chapters.length;
          
          // 获取章节学习进度和错题数
          const progress = chapterId ? chapterProgressMap.get(chapterId) : null;
          const wrongCount = chapterId ? (chapterWrongMap.get(chapterId)?.count || 0) : 0;
          
          // 计算章节优先级分数
          let chapterPriorityScore = 0;
          if (chapter) {
            const priorityInfo = calculateChapterPriority(
              chapter,
              chapterIndexValid,
              chapters.length,
              wrongCount,
              progress
            );
            chapterPriorityScore = priorityInfo.score;
          }
          
          // 检查是否临近截止日期（如果有截止日期字段）
          const now = new Date();
          let deadlineWeight = 0; // 截止日期权重
          if (practice.endTime) {
            try {
              const endTime = new Date(practice.endTime);
              if (endTime > now) {
                const daysLeft = Math.ceil((endTime - now) / (1000 * 60 * 60 * 24));
                // 距离截止日期越近，权重越高
                if (daysLeft <= 1) {
                  deadlineWeight = 50; // 1天内：高权重
                } else if (daysLeft <= 3) {
                  deadlineWeight = 30; // 3天内：中权重
                } else if (daysLeft <= 7) {
                  deadlineWeight = 15; // 7天内：低权重
                }
              }
            } catch (e) {
              // 日期解析失败，忽略
            }
          }
          
          // 综合优先级分数 = 章节优先级分数 + 截止日期权重
          const totalPriorityScore = chapterPriorityScore + deadlineWeight;
          
          // 根据综合优先级分数确定优先级等级
          let priority = 'low';
          if (totalPriorityScore >= 80 || deadlineWeight >= 30) {
            priority = 'high';
          } else if (totalPriorityScore >= 50) {
            priority = 'medium';
          } else {
            priority = 'low';
          }

          practiceRecommendations.push({
            id: `rec_${practiceId}_practice_${Date.now()}`,
            title: `完成作业"${practice.name || '未命名作业'}"`,
            description: `该作业位于"${chapterName}"章节，尚未完成，建议尽快完成。`,
            priority: priority,
            priorityScore: totalPriorityScore,
            order: order++,
            chapterId: chapterId,
            chapterIndex: chapterIndexValid
          });
        }
      }
      
      // 按优先级分数降序排序作业建议
      practiceRecommendations.sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        return a.chapterIndex - b.chapterIndex;
      });
      
      // 将排序后的建议添加到推荐列表
      practiceRecommendations.forEach(rec => {
        delete rec.priorityScore;
        delete rec.chapterIndex;
        recommendations.push(rec);
      });

      // 7.3 检查作业完成率低的章节（使用优先级算法）
      const practiceRateRecommendations = [];
      chapterPracticeMap.forEach((stats, chapterId) => {
        if (stats.total > 0) {
          const completionRate = (stats.completed / stats.total) * 100;
          if (completionRate < 60 && stats.total >= 2) {
            const chapter = chapters.find(c => String(c.id) === chapterId);
            if (chapter) {
              // 找到章节在排序后的索引
              const chapterIndex = chapters.findIndex(c => String(c.id) === chapterId);
              const chapterIndexValid = chapterIndex >= 0 ? chapterIndex : chapters.length;
              
              // 获取章节学习进度和错题数
              const progress = chapterProgressMap.get(chapterId);
              const wrongCount = chapterWrongMap.get(chapterId)?.count || 0;
              
              // 计算优先级分数
              const priorityInfo = calculateChapterPriority(
                chapter,
                chapterIndexValid,
                chapters.length,
                wrongCount,
                progress
              );
              
              // 根据优先级分数和完成率确定优先级等级
              let priority = 'low';
              if (priorityInfo.score >= 80 || completionRate < 30) {
                priority = 'high';
              } else if (priorityInfo.score >= 50) {
                priority = 'medium';
              } else {
                priority = 'low';
              }
              
              practiceRateRecommendations.push({
                id: `rec_${chapterId}_practice_rate_${Date.now()}`,
                title: `提高"${chapter.name}"的作业完成率`,
                description: `该章节有${stats.total}个作业，仅完成${stats.completed}个，完成率${Math.round(completionRate)}%，建议加强练习。`,
                priority: priority,
                priorityScore: priorityInfo.score,
                order: order++,
                chapterId: chapterId,
                chapterIndex: chapterIndexValid
              });
            }
          }
        }
      });
      
      // 按优先级分数降序排序作业完成率建议
      practiceRateRecommendations.sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        return a.chapterIndex - b.chapterIndex;
      });
      
      // 将排序后的建议添加到推荐列表
      practiceRateRecommendations.forEach(rec => {
        delete rec.priorityScore;
        delete rec.chapterIndex;
        recommendations.push(rec);
      });

      // 7.4 基于错题数据生成薄弱环节建议（使用优先级算法）
      const wrongTopicRecommendations = [];
      chapterWrongMap.forEach((wrongStats, chapterId) => {
        if (wrongStats.count > 0) {
          const chapter = chapters.find(c => String(c.id) === chapterId);
          if (chapter) {
            // 找到章节在排序后的索引
            const chapterIndex = chapters.findIndex(c => String(c.id) === chapterId);
            const chapterIndexValid = chapterIndex >= 0 ? chapterIndex : chapters.length;
            
            // 获取章节学习进度
            const progress = chapterProgressMap.get(chapterId);
            
            // 计算优先级分数
            const priorityInfo = calculateChapterPriority(
              chapter,
              chapterIndexValid,
              chapters.length,
              wrongStats.count,
              progress
            );
            
            // 根据优先级分数确定优先级等级
            let priority = 'low';
            if (priorityInfo.score >= 80) {
              priority = 'high';
            } else if (priorityInfo.score >= 50) {
              priority = 'medium';
            } else {
              priority = 'low';
            }
            
            wrongTopicRecommendations.push({
              id: `rec_${chapterId}_wrong_topic_${Date.now()}`,
              title: `复习"${chapter.name}"的错题`,
              description: `该章节有${wrongStats.count}道错题，建议及时复习巩固，避免重复犯错。`,
              priority: priority,
              priorityScore: priorityInfo.score, // 保存分数用于排序
              order: order++,
              chapterId: chapterId,
              chapterIndex: chapterIndexValid,
              wrongCount: wrongStats.count
            });
          }
        }
      });
      
      // 按优先级分数降序排序错题建议
      wrongTopicRecommendations.sort((a, b) => {
        if (b.priorityScore !== a.priorityScore) {
          return b.priorityScore - a.priorityScore;
        }
        // 如果分数相同，按章节顺序排序
        return a.chapterIndex - b.chapterIndex;
      });
      
      // 将排序后的错题建议添加到推荐列表
      wrongTopicRecommendations.forEach(rec => {
        // 移除临时字段
        delete rec.priorityScore;
        delete rec.chapterIndex;
        delete rec.wrongCount;
        recommendations.push(rec);
      });

      // 7.5 如果建议太少，添加通用建议
      if (recommendations.length === 0) {
        recommendations.push({
          id: `rec_general_${Date.now()}`,
          title: '保持学习节奏',
          description: '您的学习进度良好，建议继续保持当前的学习节奏，定期复习已学内容。',
          priority: 'low',
          order: order++,
          chapterId: null
        });
      }

      // 按优先级和order排序，只返回前5条
      const priorityMap = { high: 3, medium: 2, low: 1 };
      recommendations.sort((a, b) => {
        const pA = priorityMap[a.priority] || 0;
        const pB = priorityMap[b.priority] || 0;
        if (pA !== pB) return pB - pA;
        return (a.order || 0) - (b.order || 0);
      });

      // 只保留前5条，保证信息量适中
      const limitedRecommendations = recommendations.slice(0, 5);

      const totalDuration = Date.now() - requestStart;
      res.json({
        code: 200,
        recommendations: limitedRecommendations,
        data: {
          recommendations: limitedRecommendations
        }
      });

    } catch (err) {
      console.error('获取学习建议失败:', err);
      res.status(500).json({
        code: 500,
        message: '服务器内部错误',
        error: err.message,
        recommendations: []
      });
    }
  });

  /**
   * 获取学习计划提醒
   * GET /api/learning/plan-warnings
   * 参数：
   *   - sp_course_id: 课程ID（必填）
   *   - sp_students_id: 学生ID（必填）
   */
  app.get('/api/learning/plan-warnings', async function (req, res) {
    try {
      const { sp_course_id, sp_students_id } = req.query;
      
      if (!sp_course_id || !sp_students_id) {
        return res.status(400).json({
          code: 400,
          message: '缺少必要参数：sp_course_id 和 sp_students_id'
        });
      }

      const warnings = [];

      const now = new Date();
      let warningId = 1;

      // 1. 复用 /api/practice/list/advanced 接口的逻辑获取未完成的作业
      // 步骤1：构建基础查询条件
      const courseIdSafe = String(sp_course_id).replace(/'/g, "\\'");
      const studentIdSafe = String(sp_students_id).replace(/'/g, "\\'");
      
      // 基础条件：排除自主练习(6)和错题再练(4)，只查询有效状态
      const whereClause = `
        WHERE p.sp_course_id = '${courseIdSafe}'
        AND p.type NOT IN (4, 6)
        AND p.state = 1
        AND cs.sp_student_id = '${studentIdSafe}' 
        AND cs.state = 1
      `;
      
      // 查询所有符合条件的作业（包含章节ID，用于后续统计）
      const allPracticesSql = `
        SELECT DISTINCT 
          p.id,
          p.name,
          p.createTime,
          p.createTimeString,
          p.status,
          p.sp_chapter_id,
          p.assign_scope,
          ps.id AS ps_id,
          ps.state AS ps_state
        FROM sp_practice p
        LEFT JOIN course_students cs ON cs.sp_course_id = p.sp_course_id
        LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${studentIdSafe}' AND ps.state = 1
        ${whereClause}
      `;
      
      const allPractices = await db._evalSync(allPracticesSql);
      const validPractices = Array.isArray(allPractices) ? allPractices : [];
      
      // 过滤作业：只保留发布范围为"全部学生"或分配给该学生的作业
      const filteredPractices = validPractices.filter(practice => {
        return practice.assign_scope === 'all' || (practice.assign_scope === 'selected' && practice.ps_id !== null);
      });
      
      // 初始化完成状态映射（用于后续统计）
      let completedPracticeIds = new Set();
      let gradingPracticeIds = new Set();
      
      if (filteredPractices.length > 0) {
        // 步骤2：获取学生的作业完成记录和批改记录（复用 /api/practice/list/advanced 的逻辑）
        const allPracticeIds = filteredPractices.map(p => p.id);
        
        // 获取完成记录（sp_practice_record）
        const recordResponse = await models.sp_practice_record.listSync({
          sp_students_id: sp_students_id,
          sp_practice_id: { $in: allPracticeIds }
        });
        const studentRecords = Array.isArray(recordResponse) ? recordResponse : [];
        
        // 获取批改记录（sp_practice_grade）
        const gradeResponse = await models.sp_practice_grade.listSync({
          sp_students_id: sp_students_id,
          sp_practice_id: { $in: allPracticeIds }
        });
        const studentGrades = Array.isArray(gradeResponse) ? gradeResponse : [];
        
        // 构建完成状态映射（复用 /api/practice/list/advanced 的逻辑）
        completedPracticeIds = new Set(
          studentRecords.map(record => String(record.sp_practice_id))
        );
        
        // 构建批改中状态映射（有grade记录但没有record记录）
        gradingPracticeIds = new Set(
          studentGrades
            .filter(grade => !completedPracticeIds.has(String(grade.sp_practice_id)))
            .map(grade => String(grade.sp_practice_id))
        );
        
        // 步骤3：统计未完成的课程作业（合并为一条提醒）
        // 课程作业没有已截止的概念，统计未完成数量后合并提醒
        const uncompletedPractices = [];
        filteredPractices.forEach(practice => {
          const practiceId = String(practice.id);
          const isCompleted = completedPracticeIds.has(practiceId);
          const isGrading = gradingPracticeIds.has(practiceId);
          
          // 只统计未完成的作业（不包括批改中的，因为批改中表示已提交）
          if (!isCompleted && !isGrading) {
            uncompletedPractices.push(practice);
          }
        });
        
        // 如果有未完成的作业，合并为一条提醒
        if (uncompletedPractices.length > 0) {
          warnings.push({
            id: `warning_practices_${warningId++}`,
            text: `还有${uncompletedPractices.length}个作业尚未完成，请及时完成`,
            type: 'deadline_homework',
            remainDays: null
          });
        }
      }

      // 2.1 课程项目和课程实验的截止提醒（按时间段优先级显示：7天 > 14天 > 30天）
      // type=2是项目，type=1是实验
      try {
        const courseIdSafe = String(sp_course_id).replace(/'/g, "\\'");
        const studentIdSafe = String(sp_students_id).replace(/'/g, "\\'");
        const nowTime = Date.now();
        
        // 获取分配给该学生的项目ID列表
        const assignedProjectResponse = await models.project_assign_student.listSync({
          sp_students_id: sp_students_id,
          sp_course_id: sp_course_id
        });
        const assignedProjectIds = Array.isArray(assignedProjectResponse) 
          ? assignedProjectResponse.map(p => String(p.project_id)) 
          : [];
        
        const projectRows = await db._evalSync(`
          SELECT id, name, startTime, endTime, status, state, type, assign_scope
          FROM project
          WHERE sp_course_id = '${courseIdSafe}'
            AND status = 1
            AND state = 1
            AND startTime <= ${nowTime}
            AND endTime IS NOT NULL
            AND (assign_scope = 'all' OR id IN (${assignedProjectIds.length > 0 ? assignedProjectIds.map(id => `'${id}'`).join(',') : 'NULL'}))
        `);

        // 分别处理项目和实验
        const allProjectWarnings = []; // type=2 项目
        const allExperimentWarnings = []; // type=1 实验
        
        if (Array.isArray(projectRows)) {
          projectRows.forEach(p => {
            try {
              const endTimeValue = Number(p.endTime);
              if (!Number.isFinite(endTimeValue)) {
                throw new Error(`无效的截止时间：${p.endTime}`);
              }
              const endTime = new Date(endTimeValue);
              if (endTime > now) {
                const daysLeft = Math.ceil((endTime - now) / (1000 * 60 * 60 * 24));
                if (daysLeft <= 30) {
                  const projectType = p.type;
                  const warningItem = {
                    id: projectType === 2 || projectType === '2' 
                      ? `warning_project_${p.id}_${warningId++}`
                      : `warning_experiment_${p.id}_${warningId++}`,
                    text: projectType === 2 || projectType === '2'
                      ? `课程项目"${p.name || '未命名项目'}"将在${daysLeft}天后截止`
                      : `课程实验"${p.name || '未命名实验'}"将在${daysLeft}天后截止`,
                    type: projectType === 2 || projectType === '2'
                      ? 'deadline_project'
                      : 'deadline_experiment',
                    remainDays: daysLeft,
                    endTime: endTime.getTime()
                  };
                  
                  if (projectType === 2 || projectType === '2') {
                    allProjectWarnings.push(warningItem);
                  } else if (projectType === 1 || projectType === '1') {
                    allExperimentWarnings.push(warningItem);
                  }
                }
              }
            } catch (e) {
              console.warn('解析截止日期失败:', p.endTime, e);
            }
          });
        }

        // 处理项目提醒（type=2）
        const addDeadlineRange = (warning) => {
          if (warning.remainDays !== null && warning.remainDays !== undefined) {
            if (warning.remainDays <= 7) {
              warning.deadlineRange = '7';
            } else if (warning.remainDays <= 14) {
              warning.deadlineRange = '14';
            } else if (warning.remainDays <= 30) {
              warning.deadlineRange = '30';
            }
          }
        };

        if (allProjectWarnings.length > 0) {
          // 按截止时间排序
          allProjectWarnings.sort((a, b) => {
            if (a.endTime && b.endTime) {
              return a.endTime - b.endTime;
            }
            return 0;
          });

          allProjectWarnings.forEach(w => {
            addDeadlineRange(w);
            delete w.endTime;
            warnings.push(w);
          });
        }

        // 处理实验提醒（type=1）
        if (allExperimentWarnings.length > 0) {
          // 按截止时间排序
          allExperimentWarnings.sort((a, b) => {
            if (a.endTime && b.endTime) {
              return a.endTime - b.endTime;
            }
            return 0;
          });

          allExperimentWarnings.forEach(w => {
            addDeadlineRange(w);
            delete w.endTime;
            warnings.push(w);
          });
        }
      } catch (e) {
        console.warn('查询课程项目和实验截止提醒失败:', e);
      }

      // 3. 检查长期未学习的章节
      const materialRecordsResponse = await models.sp_students_material_record.listSync({
        sp_course_id,
        sp_students_id
      });
      const materialRecords = Array.isArray(materialRecordsResponse.rows) ? materialRecordsResponse.rows :
                             Array.isArray(materialRecordsResponse) ? materialRecordsResponse : [];
      
      // 获取章节数据 - 只查询三级章节（type=3），排除type=1（课程名）和type=2（二级章节）
      const chaptersResponse = await models.sp_chapter.listSync({
        sp_course_id,
        status: 1,
        type: '3' // 三级章节
      });
      const chapters = Array.isArray(chaptersResponse.rows) ? chaptersResponse.rows :
                      Array.isArray(chaptersResponse) ? chaptersResponse : [];

      // 检查每个三级章节的最后学习时间
      chapters.forEach(chapter => {
        const chapterId = String(chapter.id);
        const chapterRecords = materialRecords.filter(r => 
          r.sp_chapter_id && String(r.sp_chapter_id) === chapterId
        );
        
        if (chapterRecords.length > 0) {
          // 找到最后学习时间
          let lastLearnTime = null;
          chapterRecords.forEach(record => {
            if (record.last_watch_time) {
              try {
                // 处理时间戳（毫秒）或日期字符串
                let watchTime;
                if (typeof record.last_watch_time === 'number') {
                  // 如果是数字，可能是时间戳（毫秒）
                  watchTime = new Date(record.last_watch_time);
                } else {
                  // 如果是字符串，尝试解析
                  watchTime = new Date(record.last_watch_time);
                }
                
                // 验证日期是否有效：必须在1970年之后，且不能超过当前时间
                const minValidDate = new Date('1970-01-01');
                if (watchTime instanceof Date && !isNaN(watchTime.getTime()) && 
                    watchTime >= minValidDate && watchTime <= now) {
                  if (!lastLearnTime || watchTime > lastLearnTime) {
                    lastLearnTime = watchTime;
                  }
                }
              } catch (e) {
                // 日期解析失败，跳过该记录
                console.warn('解析学习时间失败:', record.last_watch_time, e);
              }
            }
          });

          if (lastLearnTime) {
            const daysSinceLastLearn = Math.floor((now - lastLearnTime) / (1000 * 60 * 60 * 24));
            // 确保天数在合理范围内（不超过10年，约3650天）
            if (daysSinceLastLearn >= 14 && daysSinceLastLearn <= 3650) {
              warnings.push({
                id: `warning_${chapterId}_long_${warningId++}`,
                text: `"${chapter.name}"章节已有${daysSinceLastLearn}天未学习，建议复习`,
                type: 'suggestion',
                remainDays: null
              });
            }
          }
        }
      });

      // 4. 检查作业完成率低的提醒（这里不受“最近一天”限制，但整体数量可以适当控制）
      const chapterPracticeMap = new Map();
      validPractices.forEach(practice => {
        if (practice.sp_chapter_id) {
          const chapterId = String(practice.sp_chapter_id);
          if (!chapterPracticeMap.has(chapterId)) {
            chapterPracticeMap.set(chapterId, {
              total: 0,
              completed: 0
            });
          }
          const stats = chapterPracticeMap.get(chapterId);
          stats.total++;
          if (completedPracticeIds.has(String(practice.id))) {
            stats.completed++;
          }
        }
      });

      chapterPracticeMap.forEach((stats, chapterId) => {
        if (stats.total >= 3) {
          const completionRate = (stats.completed / stats.total) * 100;
          if (completionRate < 50) {
            const chapter = chapters.find(c => String(c.id) === chapterId);
            if (chapter) {
              warnings.push({
                id: `warning_${chapterId}_weak_${warningId++}`,
                text: `"${chapter.name}"章节作业完成率较低（${Math.round(completionRate)}%），建议加强练习`,
                type: 'weakness',
                remainDays: null
              });
            }
          }
        }
      });

      // 如果没有任何具体提醒，补一条通用的学习计划建议，避免前端始终为空
      if (!warnings || warnings.length === 0) {
        warnings.push({
          id: `warning_general_${Date.now()}`,
          text: '当前暂无紧急任务，建议合理规划学习时间，保持稳定的学习节奏。',
          type: 'general',
          remainDays: null
        });
      }

      res.json({
        code: 200,
        warnings: warnings,
        data: {
          warnings: warnings
        }
      });

    } catch (err) {
      console.error('获取学习计划提醒失败:', err);
      res.status(500).json({
        code: 500,
        message: '服务器内部错误',
        error: err.message,
        warnings: []
      });
    }
  });

};


