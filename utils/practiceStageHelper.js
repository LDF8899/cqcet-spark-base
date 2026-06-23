function sanitizeId(value) {
  if (value === undefined || value === null) return null;
  const str = String(value);
  return str.replace(/'/g, "''");
}

function parseNumeric(value, fallback = 0) {
  if (value === undefined || value === null) return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function parseTimestamp(practice) {
  if (!practice) return 0;
  const candidates = [practice.createTime, practice.updateTime, practice.generation_start_time];
  for (const candidate of candidates) {
    const num = parseNumeric(candidate, null);
    if (num) return num;
  }
  if (practice.createTimeString) {
    const time = Date.parse(practice.createTimeString.replace(/-/g, '/'));
    if (!Number.isNaN(time)) return time;
  }
  if (practice.updateTimeString) {
    const time = Date.parse(practice.updateTimeString.replace(/-/g, '/'));
    if (!Number.isNaN(time)) return time;
  }
  return 0;
}

function buildStageTemplate() {
  return {
    level: 0,
    threshold: 80,
    unlocked: false,
    bestAccuracy: 0,
    bestPracticeId: null,
    bestAttempt: null,
    attempts: [],
    attemptCount: 0,
    generatingPracticeId: null,
    generatingPracticeIds: [],
    latestPracticeId: null,
    latestPracticeStatus: null,
    latestPracticeTime: 0,
    latestAccuracy: 0,
    openPracticeId: null,
    openPracticeAccuracy: 0,
    hasCompletedAttempt: false
  };
}

async function fetchPracticeMeta(models, db, chapterId, studentId) {
  let practiceList = await models.sp_practice.listSync({
    sp_chapter_id: chapterId,
    create_by: studentId,
    type: 6
  });

  if (!Array.isArray(practiceList)) {
    practiceList = practiceList ? [practiceList] : [];
  }

  if (practiceList.length === 0) {
    return { practiceList: [], topicCounts: new Map(), gradeStats: new Map(), recordScores: new Map() };
  }

  const practiceIds = practiceList
    .map(item => item && item.id)
    .filter(Boolean)
    .map(id => sanitizeId(id));

  if (practiceIds.length === 0) {
    return { practiceList: [], topicCounts: new Map(), gradeStats: new Map(), recordScores: new Map() };
  }

  const idListSql = practiceIds.map(id => `'${id}'`).join(',');

  let topicRows = [];
  let gradeRows = [];
  let recordRows = [];

  try {
    topicRows = await db._evalSync(`
      SELECT sp_practice_id, COUNT(*) AS question_count
      FROM practice_topic
      WHERE sp_practice_id IN (${idListSql})
      GROUP BY sp_practice_id
    `);
  } catch (err) {
    console.error('[practiceStageHelper] 查询practice_topic失败:', err.message);
  }

  try {
    gradeRows = await db._evalSync(`
      SELECT sp_practice_id,
             SUM(CASE WHEN CAST(res AS SIGNED) = 1 THEN 1 ELSE 0 END) AS correct_count,
             COUNT(*) AS total_count
      FROM sp_practice_grade
      WHERE sp_students_id = '${sanitizeId(studentId)}'
        AND sp_practice_id IN (${idListSql})
      GROUP BY sp_practice_id
    `);
  } catch (err) {
    console.error('[practiceStageHelper] 查询sp_practice_grade失败:', err.message);
  }

  try {
    recordRows = await db._evalSync(`
      SELECT sp_practice_id,
             MAX(grade) AS max_grade,
             MAX(createTime) AS last_time
      FROM sp_practice_record
      WHERE sp_students_id = '${sanitizeId(studentId)}'
        AND sp_practice_id IN (${idListSql})
      GROUP BY sp_practice_id
    `);
  } catch (err) {
    console.error('[practiceStageHelper] 查询sp_practice_record失败:', err.message);
  }

  const topicCounts = new Map();
  const gradeStats = new Map();
  const recordScores = new Map();

  if (Array.isArray(topicRows)) {
    topicRows.forEach(row => {
      const key = String(row.sp_practice_id);
      topicCounts.set(key, {
        questionCount: parseNumeric(row.question_count, 0)
      });
    });
  }

  if (Array.isArray(gradeRows)) {
    gradeRows.forEach(row => {
      const key = String(row.sp_practice_id);
      gradeStats.set(key, {
        correctCount: parseNumeric(row.correct_count, 0),
        totalCount: parseNumeric(row.total_count, 0)
      });
    });
  }

  if (Array.isArray(recordRows)) {
    recordRows.forEach(row => {
      const key = String(row.sp_practice_id);
      recordScores.set(key, {
        maxGrade: parseNumeric(row.max_grade, 0),
        lastTime: parseNumeric(row.last_time, 0)
      });
    });
  }

  return { practiceList, topicCounts, gradeStats, recordScores };
}

function calculateAccuracy(correctCount, questionCount) {
  if (!questionCount || questionCount <= 0) return 0;
  const rate = (correctCount / questionCount) * 100;
  return Math.max(0, Math.min(100, Math.round(rate)));
}

function normalizeStage(level, stageDefinitions) {
  const template = buildStageTemplate();
  template.level = level;
  template.threshold = stageDefinitions[level]?.threshold ?? 80;
  template.unlocked = level === 1; // 默认第一阶段解锁
  return template;
}

function decorateAttempt(practice, stats, topics, record) {
  const id = String(practice.id);
  const status = parseNumeric(practice.status, 0);
  const version = parseNumeric(practice.version, 0);
  const questionCount = topics?.questionCount ?? parseNumeric(practice.total_question_count, 0) ?? 0;
  const correctCount = stats?.correctCount ?? 0;
  const accuracy = calculateAccuracy(correctCount, questionCount);
  const createdAt = parseTimestamp(practice);
  const completed = record ? true : false;

  return {
    practiceId: id,
    name: practice.name || '',
    status,
    version,
    questionCount,
    correctCount,
    accuracy,
    completed,
    createdAt,
    createdAtString: practice.createTimeString || '',
    maxGrade: record?.maxGrade ?? 0,
    recordTime: record?.lastTime ?? null,
    totalScore: parseNumeric(practice.total_score, 0)
  };
}

function buildStageResponse(stage, definitions) {
  const base = definitions[stage.level] || {};
  return {
    level: stage.level,
    threshold: stage.threshold,
    unlocked: stage.unlocked,
    bestAccuracy: stage.bestAccuracy,
    bestPracticeId: stage.bestPracticeId,
    bestAttempt: stage.bestAttempt,
    latestPracticeId: stage.latestPracticeId,
    latestPracticeStatus: stage.latestPracticeStatus,
    latestAccuracy: stage.latestAccuracy,
    attemptCount: stage.attemptCount,
    generatingPracticeId: stage.generatingPracticeId,
    generatingPracticeIds: stage.generatingPracticeIds,
    openPracticeId: stage.openPracticeId,
    openPracticeAccuracy: stage.openPracticeAccuracy,
    hasCompletedAttempt: stage.hasCompletedAttempt,
    attempts: stage.attempts,
    title: base.title || '',
    subtitle: base.subtitle || '',
    color: base.color || ''
  };
}

async function getPracticeStages(models, db, chapterId, studentId) {
  // 获取课程ID和配置
  let courseId = null;
  let practiceConfigs = {};

  try {
    const chapter = await models.sp_chapter.findSync({ id: chapterId });
    if (chapter && chapter.sp_course_id) {
      courseId = chapter.sp_course_id;
      // 获取课程的自主练习配置
      const configRecords = await models.sp_course_self_practice_config.listSync({
        sp_course_id: courseId
      });

      if (Array.isArray(configRecords)) {
        configRecords.forEach(config => {
          if (config && config.level && config.unlock_threshold !== undefined) {
            practiceConfigs[config.level] = {
              unlock_threshold: config.unlock_threshold,
              type_1_count: config.type_1_count,
              type_2_count: config.type_2_count,
              type_3_count: config.type_3_count,
              type_4_count: config.type_4_count,
              type_5_count: config.type_5_count,
              type_1_score: config.type_1_score,
              type_2_score: config.type_2_score,
              type_3_score: config.type_3_score,
              type_4_score: config.type_4_score,
              type_5_score: config.type_5_score
            };
          }
        });
      }
    }
  } catch (error) {
    console.warn('[practiceStageHelper] 获取课程配置失败，使用默认配置:', error.message);
  }

  const stageDefinitions = {
    1: {
      title: '入门学习',
      subtitle: '初始阶段',
      color: 'purple',
      threshold: practiceConfigs[1]?.unlock_threshold ?? 80
    },
    2: {
      title: '能力提升',
      subtitle: '进阶阶段',
      color: 'blue',
      threshold: practiceConfigs[2]?.unlock_threshold ?? 80
    },
    3: {
      title: '精通内化',
      subtitle: '高级阶段',
      color: 'green',
      threshold: practiceConfigs[3]?.unlock_threshold ?? 80
    }
  };

  const { practiceList, topicCounts, gradeStats, recordScores } = await fetchPracticeMeta(models, db, chapterId, studentId);

  const stageMap = new Map();
  Object.keys(stageDefinitions).forEach(levelKey => {
    const level = Number(levelKey);
    stageMap.set(level, normalizeStage(level, stageDefinitions));
  });

  for (const practice of practiceList) {
    if (!practice || !practice.id) continue;
    const rawLevel = practice.version !== undefined && practice.version !== null ? Number(practice.version) : 0;
    const level = rawLevel > 0 ? rawLevel : 1;
    if (!stageMap.has(level)) continue;

    const stage = stageMap.get(level);
    const idStr = String(practice.id);
    const stats = gradeStats.get(idStr);
    const topics = topicCounts.get(idStr);
    const record = recordScores.get(idStr);
    const attempt = decorateAttempt(practice, stats, topics, record);

    stage.attempts.push(attempt);
    stage.attemptCount += 1;

    // 更新最佳正确率
    if (attempt.accuracy > stage.bestAccuracy) {
      stage.bestAccuracy = attempt.accuracy;
      stage.bestPracticeId = attempt.practiceId;
      stage.bestAttempt = attempt;
    }

    // 记录最新练习
    if (attempt.createdAt >= stage.latestPracticeTime) {
      stage.latestPracticeTime = attempt.createdAt;
      stage.latestPracticeId = attempt.practiceId;
      stage.latestPracticeStatus = attempt.status;
      stage.latestAccuracy = attempt.accuracy;
    }

    // 记录可继续的练习（未完成且已生成）
    if (attempt.status === 1 && !attempt.completed) {
      if (!stage.openPracticeId || attempt.createdAt >= stage.latestPracticeTime) {
        stage.openPracticeId = attempt.practiceId;
        stage.openPracticeAccuracy = attempt.accuracy;
      }
    }

    if (attempt.status === 0) {
      stage.generatingPracticeId = attempt.practiceId;
      stage.generatingPracticeIds.push(attempt.practiceId);
    }

    if (attempt.completed) {
      stage.hasCompletedAttempt = true;
    }
  }

  // 统一排序尝试记录（按时间倒序）
  stageMap.forEach(stage => {
    stage.attempts.sort((a, b) => b.createdAt - a.createdAt);
  });

  const stage1 = stageMap.get(1);
  const stage2 = stageMap.get(2);
  const stage3 = stageMap.get(3);

  // 使用配置中的阈值进行解锁判断
  if (stage2) {
    const threshold1 = practiceConfigs[1]?.unlock_threshold ?? 80;
    stage2.unlocked = (stage1?.bestAccuracy ?? 0) >= threshold1;
  }
  if (stage3) {
    const threshold2 = practiceConfigs[2]?.unlock_threshold ?? 80;
    stage3.unlocked = (stage2?.bestAccuracy ?? 0) >= threshold2;
  }

  const stages = Array.from(stageMap.values()).map(stage => buildStageResponse(stage, stageDefinitions));
  const unlockedLevels = stages.filter(stage => stage.unlocked).map(stage => stage.level);
  const highestUnlockedLevel = unlockedLevels.length ? Math.max(...unlockedLevels) : 1;

  return {
    stages,
    unlockedLevels,
    highestUnlockedLevel
  };
}

async function isStageUnlocked(models, db, chapterId, studentId, level) {
  if (level <= 1) return true;
  const data = await getPracticeStages(models, db, chapterId, studentId);
  const targetLevel = Number(level);
  if (targetLevel <= 1) return true;
  const prevLevel = targetLevel - 1;
  const prevStage = data.stages.find(stage => Number(stage.level) === prevLevel);
  if (!prevStage) return false;

  // 获取课程配置的解锁阈值
  let threshold = 80; // 默认值
  try {
    // 通过章节ID获取课程ID
    const chapter = await models.sp_chapter.findSync({ id: chapterId });
    if (chapter && chapter.sp_course_id) {
      const courseId = chapter.sp_course_id;
      // 查询课程的自主练习配置
      const config = await models.sp_course_self_practice_config.findSync({
        sp_course_id: courseId,
        level: prevLevel
      });

      if (config && !config.errorMsg && !config.nodata && config.unlock_threshold !== undefined) {
        threshold = config.unlock_threshold;
      }
    }
  } catch (error) {
    console.warn('[practiceStageHelper] 获取课程配置失败，使用默认阈值80:', error.message);
  }

  return (prevStage.bestAccuracy ?? 0) >= threshold;
}

/**
 * 批量获取多个章节的练习阶段数据（性能优化版本）
 * @param {Object} models - 模型对象
 * @param {Object} db - 数据库对象
 * @param {Array<string>} chapterIds - 章节ID数组
 * @param {string} studentId - 学生ID
 * @returns {Object} 返回 { chapterId: { stages, unlockedLevels, highestUnlockedLevel } } 格式的对象
 */
async function getPracticeStagesBatch(models, db, chapterIds, studentId) {
  if (!Array.isArray(chapterIds) || chapterIds.length === 0) {
    return {};
  }

  // 获取所有章节对应的课程ID和配置
  const courseConfigs = new Map();

  try {
    const sanitizedChapterIds = chapterIds
      .filter(id => id)
      .map(id => sanitizeId(id));

    if (sanitizedChapterIds.length > 0) {
      const chapterIdListSql = sanitizedChapterIds.map(id => `'${id}'`).join(',');

      const chapters = await db._evalSync(`
        SELECT id, sp_course_id FROM sp_chapter
        WHERE id IN (${chapterIdListSql})
      `);

      if (Array.isArray(chapters)) {
        const courseIds = [...new Set(chapters.map(ch => ch.sp_course_id).filter(id => id))];
        if (courseIds.length > 0) {
          const courseIdListSql = courseIds.map(id => `'${sanitizeId(id)}'`).join(',');
          let configRecords = [];
          try {
            configRecords = await db._evalSync(`
              SELECT * FROM sp_course_self_practice_config
              WHERE sp_course_id IN (${courseIdListSql})
              AND state = 1
            `);
          } catch (err) {
            console.error('[practiceStageHelper] 查询配置失败:', err.message);
            configRecords = [];
          }

          if (Array.isArray(configRecords)) {
            configRecords.forEach(config => {
              if (config && config.sp_course_id && config.level) {
                if (!courseConfigs.has(config.sp_course_id)) {
                  courseConfigs.set(config.sp_course_id, {});
                }
                courseConfigs.get(config.sp_course_id)[config.level] = {
                  unlock_threshold: config.unlock_threshold,
                  type_1_count: config.type_1_count,
                  type_2_count: config.type_2_count,
                  type_3_count: config.type_3_count,
                  type_4_count: config.type_4_count,
                  type_5_count: config.type_5_count,
                  type_1_score: config.type_1_score,
                  type_2_score: config.type_2_score,
                  type_3_score: config.type_3_score,
                  type_4_score: config.type_4_score,
                  type_5_score: config.type_5_score
                };
              }
            });
          }
        }

        // 建立章节ID到课程ID的映射
        const chapterToCourse = new Map();
        chapters.forEach(chapter => {
          chapterToCourse.set(chapter.id, chapter.sp_course_id);
        });

        // 为每个章节ID设置配置
        chapterIds.forEach(chapterId => {
          const courseId = chapterToCourse.get(chapterId);
          if (courseId && courseConfigs.has(courseId)) {
            courseConfigs.set(chapterId, courseConfigs.get(courseId));
          }
        });
      }
    }
  } catch (error) {
    console.warn('[practiceStageHelper] 批量获取课程配置失败，使用默认配置:', error.message);
  }

  const stageDefinitions = {
    1: { title: '入门学习', subtitle: '初始阶段', color: 'purple', threshold: 80 },
    2: { title: '能力提升', subtitle: '进阶阶段', color: 'blue', threshold: 80 },
    3: { title: '精通内化', subtitle: '高级阶段', color: 'green', threshold: null }
  };

  // 1. 批量查询所有章节的自主练习
  const sanitizedChapterIds = chapterIds
    .filter(id => id)
    .map(id => sanitizeId(id));
  
  if (sanitizedChapterIds.length === 0) {
    return {};
  }

  const chapterIdListSql = sanitizedChapterIds.map(id => `'${id}'`).join(',');

  let allPractices = [];
  try {
    // 使用 SQL 查询批量获取所有章节的自主练习
    const result = await db._evalSync(`
      SELECT * FROM sp_practice
      WHERE sp_chapter_id IN (${chapterIdListSql})
        AND create_by = '${sanitizeId(studentId)}'
        AND type = 6
        AND state = 1
    `);
    
    allPractices = Array.isArray(result) ? result : (result ? [result] : []);
  } catch (err) {
    console.error('[practiceStageHelper] 批量查询自主练习失败:', err.message);
    allPractices = [];
  }

  if (allPractices.length === 0) {
    // 返回空结果
    const result = {};
    chapterIds.forEach(chapterId => {
      result[chapterId] = {
        stages: [],
        unlockedLevels: [],
        highestUnlockedLevel: 1
      };
    });
    return result;
  }

  // 2. 按章节分组练习
  const practicesByChapter = new Map();
  allPractices.forEach(practice => {
    if (!practice || !practice.id || !practice.sp_chapter_id) return;
    const chapterId = String(practice.sp_chapter_id);
    if (!practicesByChapter.has(chapterId)) {
      practicesByChapter.set(chapterId, []);
    }
    practicesByChapter.get(chapterId).push(practice);
  });

  // 3. 收集所有练习ID
  const allPracticeIds = allPractices
    .map(item => item && item.id)
    .filter(Boolean)
    .map(id => sanitizeId(id));

  if (allPracticeIds.length === 0) {
    const result = {};
    chapterIds.forEach(chapterId => {
      result[chapterId] = {
        stages: [],
        unlockedLevels: [],
        highestUnlockedLevel: 1
      };
    });
    return result;
  }

  const idListSql = allPracticeIds.map(id => `'${id}'`).join(',');

  // 4. 批量查询所有相关数据（并行）
  let topicRows = [];
  let gradeRows = [];
  let recordRows = [];

  try {
    [topicRows, gradeRows, recordRows] = await Promise.all([
      db._evalSync(`
        SELECT sp_practice_id, COUNT(*) AS question_count
        FROM practice_topic
        WHERE sp_practice_id IN (${idListSql})
        GROUP BY sp_practice_id
      `).catch(err => {
        console.error('[practiceStageHelper] 批量查询practice_topic失败:', err.message);
        return [];
      }),
      db._evalSync(`
        SELECT sp_practice_id,
               SUM(CASE WHEN CAST(res AS SIGNED) = 1 THEN 1 ELSE 0 END) AS correct_count,
               COUNT(*) AS total_count
        FROM sp_practice_grade
        WHERE sp_students_id = '${sanitizeId(studentId)}'
          AND sp_practice_id IN (${idListSql})
        GROUP BY sp_practice_id
      `).catch(err => {
        console.error('[practiceStageHelper] 批量查询sp_practice_grade失败:', err.message);
        return [];
      }),
      db._evalSync(`
        SELECT sp_practice_id,
               MAX(grade) AS max_grade,
               MAX(createTime) AS last_time
        FROM sp_practice_record
        WHERE sp_students_id = '${sanitizeId(studentId)}'
          AND sp_practice_id IN (${idListSql})
        GROUP BY sp_practice_id
      `).catch(err => {
        console.error('[practiceStageHelper] 批量查询sp_practice_record失败:', err.message);
        return [];
      })
    ]);
  } catch (err) {
    console.error('[practiceStageHelper] 批量查询失败:', err.message);
  }

  // 5. 构建映射
  const topicCounts = new Map();
  const gradeStats = new Map();
  const recordScores = new Map();

  if (Array.isArray(topicRows)) {
    topicRows.forEach(row => {
      const key = String(row.sp_practice_id);
      topicCounts.set(key, {
        questionCount: parseNumeric(row.question_count, 0)
      });
    });
  }

  if (Array.isArray(gradeRows)) {
    gradeRows.forEach(row => {
      const key = String(row.sp_practice_id);
      gradeStats.set(key, {
        correctCount: parseNumeric(row.correct_count, 0),
        totalCount: parseNumeric(row.total_count, 0)
      });
    });
  }

  if (Array.isArray(recordRows)) {
    recordRows.forEach(row => {
      const key = String(row.sp_practice_id);
      recordScores.set(key, {
        maxGrade: parseNumeric(row.max_grade, 0),
        lastTime: parseNumeric(row.last_time, 0)
      });
    });
  }

  // 6. 为每个章节计算阶段数据
  const result = {};

  chapterIds.forEach(chapterId => {
    const chapterIdStr = String(chapterId);
    const practices = practicesByChapter.get(chapterIdStr) || [];
    const chapterConfigs = courseConfigs.get(chapterId) || {};

    // 为当前章节创建动态的stageDefinitions
    const dynamicStageDefinitions = {
      1: {
        title: '入门学习',
        subtitle: '初始阶段',
        color: 'purple',
        threshold: chapterConfigs[1]?.unlock_threshold ?? 80
      },
      2: {
        title: '能力提升',
        subtitle: '进阶阶段',
        color: 'blue',
        threshold: chapterConfigs[2]?.unlock_threshold ?? 80
      },
      3: {
        title: '精通内化',
        subtitle: '高级阶段',
        color: 'green',
        threshold: chapterConfigs[3]?.unlock_threshold ?? 80
      }
    };

    const stageMap = new Map();
    Object.keys(dynamicStageDefinitions).forEach(levelKey => {
      const level = Number(levelKey);
      stageMap.set(level, normalizeStage(level, dynamicStageDefinitions));
    });

    for (const practice of practices) {
      if (!practice || !practice.id) continue;
      const rawLevel = practice.version !== undefined && practice.version !== null ? Number(practice.version) : 0;
      const level = rawLevel > 0 ? rawLevel : 1;
      if (!stageMap.has(level)) continue;

      const stage = stageMap.get(level);
      const idStr = String(practice.id);
      const stats = gradeStats.get(idStr);
      const topics = topicCounts.get(idStr);
      const record = recordScores.get(idStr);
      const attempt = decorateAttempt(practice, stats, topics, record);

      stage.attempts.push(attempt);
      stage.attemptCount += 1;

      // 更新最佳正确率
      if (attempt.accuracy > stage.bestAccuracy) {
        stage.bestAccuracy = attempt.accuracy;
        stage.bestPracticeId = attempt.practiceId;
        stage.bestAttempt = attempt;
      }

      // 记录最新练习
      if (attempt.createdAt >= stage.latestPracticeTime) {
        stage.latestPracticeTime = attempt.createdAt;
        stage.latestPracticeId = attempt.practiceId;
        stage.latestPracticeStatus = attempt.status;
        stage.latestAccuracy = attempt.accuracy;
      }

      // 记录可继续的练习（未完成且已生成）
      if (attempt.status === 1 && !attempt.completed) {
        if (!stage.openPracticeId || attempt.createdAt >= stage.latestPracticeTime) {
          stage.openPracticeId = attempt.practiceId;
          stage.openPracticeAccuracy = attempt.accuracy;
        }
      }

      if (attempt.status === 0) {
        stage.generatingPracticeId = attempt.practiceId;
        stage.generatingPracticeIds.push(attempt.practiceId);
      }

      if (attempt.completed) {
        stage.hasCompletedAttempt = true;
      }
    }

    // 统一排序尝试记录（按时间倒序）
    stageMap.forEach(stage => {
      stage.attempts.sort((a, b) => b.createdAt - a.createdAt);
    });

    const stage1 = stageMap.get(1);
    const stage2 = stageMap.get(2);
    const stage3 = stageMap.get(3);

    // 使用配置中的阈值进行解锁判断
    if (stage2) {
      const threshold1 = chapterConfigs[1]?.unlock_threshold ?? 80;
      stage2.unlocked = (stage1?.bestAccuracy ?? 0) >= threshold1;
    }
    if (stage3) {
      const threshold2 = chapterConfigs[2]?.unlock_threshold ?? 80;
      stage3.unlocked = (stage2?.bestAccuracy ?? 0) >= threshold2;
    }

    const stages = Array.from(stageMap.values()).map(stage => buildStageResponse(stage, stageDefinitions));
    const unlockedLevels = stages.filter(stage => stage.unlocked).map(stage => stage.level);
    const highestUnlockedLevel = unlockedLevels.length ? Math.max(...unlockedLevels) : 1;

    result[chapterIdStr] = {
      stages,
      unlockedLevels,
      highestUnlockedLevel
    };
  });

  return result;
}

module.exports = {
  getPracticeStages,
  getPracticeStagesBatch,
  isStageUnlocked
};

