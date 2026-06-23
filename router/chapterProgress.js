const SnowflakeIdGenerator = class {
  constructor(workerId, dataCenterId) {
      this.workerId = workerId || 1;
      this.dataCenterId = dataCenterId || 1;
      this.sequence = 0;

      // 2015-01-01 作为基准时间 (与Java版本一致)
      this.twepoch = 1420041600000;

      this.workerIdBits = 5;
      this.dataCenterIdBits = 5;
      this.sequenceBits = 12;

      this.maxWorkerId = -1 ^ (-1 << this.workerIdBits);
      this.maxDataCenterId = -1 ^ (-1 << this.dataCenterIdBits);
      this.sequenceMask = -1 ^ (-1 << this.sequenceBits);

      this.workerIdShift = this.sequenceBits;
      this.dataCenterIdShift = this.sequenceBits + this.workerIdBits;
      this.timestampLeftShift = this.sequenceBits + this.workerIdBits + this.dataCenterIdBits;
      this.lastTimestamp = -1;
  }

  nextId() {
      let timestamp = Date.now();

      if (timestamp < this.lastTimestamp) {
          throw new Error(`时钟回拨，拒绝生成ID。${this.lastTimestamp - timestamp}ms`);
      }

      if (this.lastTimestamp === timestamp) {
          this.sequence = (this.sequence + 1) & this.sequenceMask;
          if (this.sequence === 0) {
              timestamp = this.tilNextMillis(this.lastTimestamp);
          }
      } else {
          this.sequence = 0;
      }

      this.lastTimestamp = timestamp;

      // 使用BigInt确保大整数运算正确
      const id = (
          (BigInt(timestamp - this.twepoch) << BigInt(this.timestampLeftShift)) |
          (BigInt(this.dataCenterId) << BigInt(this.dataCenterIdShift)) |
          (BigInt(this.workerId) << BigInt(this.workerIdShift)) |
          BigInt(this.sequence)
      );

      // 确保返回19位正数ID
      const idStr = id.toString();
      if (idStr.length < 19) {
          // 如果不足19位，前面补0
          return idStr.padStart(19, '0');
      }
      return idStr;
  }

  tilNextMillis(lastTimestamp) {
      let timestamp = Date.now();
      while (timestamp <= lastTimestamp) {
          timestamp = Date.now();
      }
      return timestamp;
  }
};

const snowflakeGenerator = new SnowflakeIdGenerator(1, 1);

// 引入自主练习阶段帮助函数
const practiceStageHelper = require('../utils/practiceStageHelper');

const chapterProgress = function(app, models, $, db, nm) {
const exports = {};
chapterProgress.getChapterStudentProgress = getChapterStudentProgress;
/**
 * 获取章节进度综合数据
 */
/**
 * 验证请求参数
 */
function validateParams(params) {
  const { sp_course_id, sp_students_id } = params;
  if (!sp_course_id || !sp_students_id) {
    throw {
      status: 400,
      message: '缺少必要参数: sp_course_id 或 sp_students_id'
    };
  }
  return { sp_course_id, sp_students_id };
}

/**
 * 获取章节树形结构
 */
async function getChapterTree(db, sp_course_id) {
  // console.log('获取章节树形结构',sp_course_id);
  
  const chapters = await db._evalSync(`
    SELECT * FROM sp_chapter 
    WHERE sp_course_id = '${String(sp_course_id)}' AND state = 1
  `);
  // console.log('查询到的章节数据:', chapters);
  
  if (!Array.isArray(chapters)) {
    throw new Error('获取章节数据失败');
  }
  return chapters;
}

/**
 * 构建章节树形结构
 */
function buildTree(data) {
  // console.log('章节数据',data);
  
  const map = {};
  const tree = [];
  
  if (!Array.isArray(data)) {
    return tree;
  }

  // 构建节点映射
  data.forEach(item => {
    if (item && item.id) {
      map[item.id] = { 
        ...item, 
        children: [] 
      };
    }
  });

  // 构建树结构
  data.forEach(item => {
    if (item && item.id) {
      const node = map[item.id];
      if (item.parent_id === "0") {
        tree.push(node);
      } else if (item.parent_id && map[item.parent_id]) {
        map[item.parent_id].children.push(node);
      }
    }
  });

  // 安全排序子节点
  const sortChildren = (node) => {
    if (node && node.children && node.children.length > 0) {
      node.children.sort((a, b) => {
        if (!a || !b || !a.id || !b.id) return 0;
        return String(a.id).localeCompare(String(b.id));
      });
      node.children.forEach(child => {
        if (child) sortChildren(child);
      });
    }
  };

  // 对树进行排序
  tree.forEach(root => {
    if (root) sortChildren(root);
  });
  // console.log('章节树',tree);
  
  return tree;
}

/**
 * 处理章节节点数据
 */
function processChapterNodes(treeData) {
  if (!Array.isArray(treeData)) {
    throw new Error('无效的树形数据');
  }

  const filteredChapters = [];
  const processNode = (node, level, parentId = null) => {
    filteredChapters.push({
      id: node.id,
      label: node.name,
      title: node.name,
      level: level,
      parentId: parentId,
      isExpanded: level === 2 ? false : undefined
    });
    if (node.children?.length > 0) {
      node.children.forEach(child => processNode(child, level + 1, node.id));
    }
  };

  treeData.forEach(root => {
    processNode(root, 1, null);
  });

  return filteredChapters;
}

/**
 * 获取学生章节进度数据（串行版本 - 用于批量任务）
 * 避免过多并发数据库连接
 * @param {Object} params - 请求参数
 * @param {string} params.sp_course_id - 课程ID
 * @param {string} params.sp_students_id - 学生ID
 * @returns {Promise<Object>} 章节进度数据
 */
async function getChapterStudentProgress(params) {
  try {
    // 1. 参数验证
    const { sp_course_id, sp_students_id, testMode } = params;
    if (!sp_course_id) {
      throw {
        status: 400,
        message: '缺少必要参数: sp_course_id'
      };
    }

    // 2. 获取章节数据并构建树形结构
    const chapters = await getChapterTree(db, sp_course_id);
    
    const chapterTree = buildTree(chapters);
    
    // 处理空章节情况
    if (!Array.isArray(chapterTree) || chapterTree.length === 0) {
      console.warn(`课程 ${sp_course_id} 没有章节数据，跳过进度计算`);
      // 返回特殊标识表示无章节
      return {
        noChapters: true,
        courseId: sp_course_id
      };
    }

    // 3. 处理章节节点数据
    const filteredChapters = processChapterNodes(chapterTree);

    // 单个学生模式
    if (!sp_students_id) {
      throw {
        status: 400,
        message: '缺少必要参数: sp_students_id'
      };
    }

    // 4. 获取练习统计数据（串行）
    const practiceStats = await getPracticeStats(models, sp_course_id, sp_students_id, filteredChapters);
    if (!practiceStats || !practiceStats.chapterStats) {
      throw new Error('练习统计数据无效');
    }
    
    // 5. 获取学习进度（串行）
    const learningProgress = await getLearningProgress(models, sp_course_id, sp_students_id, filteredChapters);
    if (!Array.isArray(learningProgress)) {
      throw new Error('学习进度数据无效');
    }
    
    // 6. 计算综合进度
    return await calculateProgress(models, filteredChapters, practiceStats, learningProgress, sp_course_id, sp_students_id);

  } catch (error) {
    console.error('获取章节进度失败:', error);
    throw error;
  }
}

/**
 * 获取学生章节进度数据（优化版本 - 用于前端页面）
 * 使用并行查询提升性能
 * @param {Object} params - 请求参数
 * @param {string} params.sp_course_id - 课程ID
 * @param {string} params.sp_students_id - 学生ID
 * @returns {Promise<Object>} 章节进度数据
 */
async function getChapterStudentProgressOptimized(params) {
  try {
    // 1. 参数验证
    const { sp_course_id, sp_students_id } = params;
    if (!sp_course_id) {
      throw {
        status: 400,
        message: '缺少必要参数: sp_course_id'
      };
    }

    // 2. 获取章节数据并构建树形结构
    const chapters = await getChapterTree(db, sp_course_id);
    
    const chapterTree = buildTree(chapters);
    
    // 处理空章节情况
    if (!Array.isArray(chapterTree) || chapterTree.length === 0) {
      console.warn(`课程 ${sp_course_id} 没有章节数据，跳过进度计算`);
      // 返回特殊标识表示无章节
      return {
        noChapters: true,
        courseId: sp_course_id
      };
    }

    // 3. 处理章节节点数据
    const filteredChapters = processChapterNodes(chapterTree);

    // 单个学生模式
    if (!sp_students_id) {
      throw {
        status: 400,
        message: '缺少必要参数: sp_students_id'
      };
    }

    // 4-5. 串行获取练习统计和学习进度（批量任务场景，避免连接峰值过高）
    const practiceStats = await getPracticeStats(models, sp_course_id, sp_students_id, filteredChapters);
    const learningProgress = await getLearningProgress(models, sp_course_id, sp_students_id, filteredChapters);
    
    if (!practiceStats || !practiceStats.chapterStats) {
      throw new Error('练习统计数据无效');
    }
    
    if (!Array.isArray(learningProgress)) {
      throw new Error('学习进度数据无效');
    }
    
    // 6. 计算综合进度
    return await calculateProgress(models, filteredChapters, practiceStats, learningProgress, sp_course_id, sp_students_id);

  } catch (error) {
    console.error('获取章节进度失败:', error);
    throw error;
  }
}

exports.getChapterStudentProgress = getChapterStudentProgress;

app.get('/v1/chapter/student/progress', async (req, res) => {
  try {
    // 使用优化版本提升性能（批量查询，减少数据库查询次数）
    const progressData = await getChapterStudentProgressOptimized(req.query);
    return res.json({
      success: true,
      data: {
        courseProgress: progressData.courseProgress,
        chapterProgressList: progressData.chapterProgressList,
        level3ChapterProgressList: progressData.level3ChapterProgressList,
        projectStats: progressData.projectStats || {
          totalProjects: 0,
          completedProjects: 0,
          projectProgress: 0,
          projectDetails: []
        }
      }
    });
  } catch (error) {
    console.error('获取章节进度失败:', error);
    const status = error.status || 500;
    return res.status(status).json({
      success: false,
      message: error.message || '获取章节进度失败',
      error: error.message
    });
  }
});

/**
 * 新接口：获取学生视频和文档学习统计
 * GET /v1/chapter/student/material-stats
 * 参数：studentId, courseId
 */
app.get('/v1/chapter/student/material-stats', async (req, res) => {
  try {
    const { studentId, courseId } = req.query;
    
    if (!studentId || !courseId) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数：studentId 和 courseId'
      });
    }
    
    const stats = await getStudentMaterialStats(studentId, courseId);
    return res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    console.error('获取学生资料统计失败:', error);
    return res.status(500).json({
      success: false,
      message: error.message || '获取资料统计失败',
      error: error.message
    });
  }
});

/**
 * 获取练习统计数据（串行版本 - 用于批量任务）
 */
async function getPracticeStats(models, sp_course_id, sp_students_id, chapters) {
  try {
    // 初始化所有统计对象和变量
    const stats = {
      validPractices: [],
      selfPractices: [],
      chapterStats: {},
      chapterPracticeStats: {}
    };
    const studentAnswerMap = new Map();
    const practiceTopicMap = new Map();

    // 查询课程下所有作业（串行）- 添加指定学生过滤
    const allPractices = await db._evalSync(`
      SELECT p.* FROM sp_practice p
      LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${String(sp_students_id)}' AND ps.state = 1
      WHERE p.sp_course_id = '${String(sp_course_id)}' AND p.state = 1
        AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
    `);
    
    // 过滤有效作业
    const validPractices = allPractices.filter(p => {
      const type = String(p.type);
      return !['4', '6'].includes(type) && p.status !== 2;
    });
    
    // 查询学生自主练习（串行）
    const selfPractices = await db._evalSync(`
      SELECT * FROM sp_practice 
      WHERE create_by = '${String(sp_students_id)}' AND state = 1
    `);
    
    // 过滤出学生自主练习(type=6)
    const filteredSelfPractices = selfPractices.filter(p => 
      p.sp_chapter_id && p.sp_chapter_id !== '' && p.type === '6');

    // 查询学生练习记录（串行）
    const practiceRecords = await db._evalSync(`
      SELECT * FROM sp_practice_record
      WHERE sp_students_id = '${String(sp_students_id)}' AND state = 1
    `);
    
    const completedRecords = practiceRecords.filter(record => Number(record.state || 0) === 1);
    const practiceIdToRecord = new Map(completedRecords.map(record => 
      [record.sp_practice_id, record]));

    // 按章节统计自主练习
    const practicesByChapter = filteredSelfPractices.reduce((acc, practice) => {
      const chapterId = practice.sp_chapter_id;
      acc[chapterId] = acc[chapterId] || [];
      acc[chapterId].push(practice);
      return acc;
    }, {});

    const chapterPracticeStats = {};
    // 修改：改为统计三级章节的自主练习
    const level3Chapters = chapters.filter(ch => ch.level === 3);
    const idArray = level3Chapters.map(ch => ch.id);

    // 使用 Promise.all 并行处理所有三级章节的自主练习统计
    const practiceStatsPromises = idArray.map(async (chapterId) => {
      const practices = practicesByChapter[chapterId] || [];
      
      if (practices.length === 0) {
        return {
          chapterId,
          totalPractice: 0,
          completedPractice: 0,
          progress: 0,
          status: '待练习'
        };
      }

      // 使用 practiceStageHelper 获取三个阶段的完成情况
      try {
        const stageData = await practiceStageHelper.getPracticeStages(models, db, chapterId, sp_students_id);
        const stages = stageData.stages || [];
        
        // 检查三个阶段是否都完成（每个阶段的最佳正确率 >= 配置阈值）
        const stage1 = stages.find(s => s.level === 1);
        const stage2 = stages.find(s => s.level === 2);
        const stage3 = stages.find(s => s.level === 3);

        const stage1Completed = stage1 && (stage1.bestAccuracy || 0) >= (stage1.threshold || 80);
        const stage2Completed = stage2 && (stage2.bestAccuracy || 0) >= (stage2.threshold || 80);
        const stage3Completed = stage3 && (stage3.bestAccuracy || 0) >= (stage3.threshold || 80);
        
        // 三个阶段都完成才算100%
        const allStagesCompleted = stage1Completed && stage2Completed && stage3Completed;
        const completedCount = [stage1Completed, stage2Completed, stage3Completed].filter(Boolean).length;
        
        const progress = allStagesCompleted ? 100 : Math.round((completedCount / 3) * 100);
        
        return {
          chapterId,
          totalPractice: practices.length,
          completedPractice: completedCount,
          progress: progress,
          status: allStagesCompleted ? '已完成' : (completedCount > 0 ? '进行中' : '待练习'),
          stageDetails: {
            stage1: { completed: stage1Completed, accuracy: stage1?.bestAccuracy || 0 },
            stage2: { completed: stage2Completed, accuracy: stage2?.bestAccuracy || 0 },
            stage3: { completed: stage3Completed, accuracy: stage3?.bestAccuracy || 0 }
          }
        };
      } catch (error) {
        console.error(`获取章节 ${chapterId} 的自主练习阶段数据失败:`, error);
        // 如果获取阶段数据失败，回退到旧的统计方式
        const completed = practices.filter(p => practiceIdToRecord.has(p.id)).length;
        const requiredCompletions = 3;
        const effectiveCompleted = Math.min(completed, requiredCompletions);
        const progress = practices.length > 0 ? 
          Math.round((effectiveCompleted / requiredCompletions) * 100) : 0;
        
        return {
          chapterId,
          totalPractice: practices.length,
          completedPractice: completed,
          progress: progress,
          status: getPracticeStatus(effectiveCompleted, requiredCompletions)
        };
      }
    });

    // 等待所有统计完成
    const practiceStatsResults = await Promise.all(practiceStatsPromises);
    
    // 将结果转换为对象
    practiceStatsResults.forEach(result => {
      chapterPracticeStats[result.chapterId] = {
        totalPractice: result.totalPractice,
        completedPractice: result.completedPractice,
        progress: result.progress,
        status: result.status,
        stageDetails: result.stageDetails
      };
    });

    // 初始化 chapterStats
    const chapterStats = {};
    
    // 使用已过滤的有效作业
    const validPracticeIds = validPractices.map(p => p.id);
    
    // console.log('有效作业查询结果:', {
    //   count: validPractices.length,
    //   sample: validPractices.slice(0, 3).map(p => ({
    //     id: p.id,
    //     chapterId: p.sp_chapter_id
    //   }))
    // });

    // 2. 查询这些作业关联的题目
    let courseTopics = [];
    try {
      // 如果有效作业ID为空，直接返回空数组
      if (!validPracticeIds || validPracticeIds.length === 0) {
        // console.log('没有有效的作业ID，跳过题目查询');
        courseTopics = [];
      } else {
        const topicResult = await db._evalSync(`
          SELECT t.id, t.sp_chapter_id, pt.sp_practice_id
          FROM practice_topic pt
          JOIN sp_topic t ON pt.sp_topic_id = t.id
          WHERE pt.state = 1
          AND t.state = 1
          AND pt.sp_practice_id IN (${validPracticeIds.map(id => `'${id}'`).join(',')})
        `);
        // console.log('topicResult', topicResult);
        
        courseTopics = Array.isArray(topicResult) ? topicResult : [];
      }
    } catch (error) {
      console.error('查询题目失败:', error);
      courseTopics = [];
    }
    
    // 详细记录题目与作业的关联关系
    const topicPracticeDetails = courseTopics.slice(0, 10).map(t => ({
      topicId: t.id,
      chapterId: t.sp_chapter_id,
      practiceId: t.sp_practice_id,
      hasAnswer: studentAnswerMap.has(t.sp_practice_id?.toString())
    }));

    // console.log('题目统计详情:', {
    //   totalTopics: courseTopics.length,
    //   sampleTopics: topicPracticeDetails,
    //   unmatchedTopics: courseTopics
    //     .filter(t => !studentAnswerMap.has(t.sp_practice_id?.toString()))
    //     .slice(0, 3)
    //     .map(t => ({
    //       topicId: t.id,
    //       practiceId: t.sp_practice_id,
    //       chapterId: t.sp_chapter_id
    //     })),
    //   answerStats: {
    //     total: courseTopics.length,
    //     answered: courseTopics.filter(t => 
    //       studentAnswerMap.has(t.sp_practice_id?.toString())).length,
    //     unanswered: courseTopics.filter(t => 
    //       !studentAnswerMap.has(t.sp_practice_id?.toString())).length
    //   }
    // });
    
    // 使用已初始化的practiceTopicMap
    courseTopics.forEach(topic => {
      if (topic.id && topic.sp_practice_id) {
        practiceTopicMap.set(topic.id, topic.sp_practice_id);
      }
    });
    
    // 查询学生答题记录(用于题目统计)
    const topicRecords = await db._evalSync(`
      SELECT * FROM sp_practice_record
      WHERE sp_students_id = '${String(sp_students_id)}' AND state = 1
    `);
    
    // 填充学生答题记录映射(只包含已完成的记录)
    topicRecords.forEach(record => {
      if (record.sp_practice_id && Number(record.state || 0) === 1) {
        studentAnswerMap.set(record.sp_practice_id.toString(), true);
      }
    });

    // 使用已初始化的practiceTopicMap
    courseTopics.forEach(topic => {
      if (topic.id && topic.sp_practice_id) {
        practiceTopicMap.set(topic.id, topic.sp_practice_id);
      }
    });
    // console.log('学生答题记录:', {
    //   totalRecords: topicRecords.length,
    //   validRecords: Array.from(studentAnswerMap.keys()).length,
    //   sampleRecords: topicRecords.slice(0, 3).map(r => ({
    //     practiceId: r.sp_practice_id,
    //     grade: r.grade,
    //     isValid: Number(r.state || 0) === 1
    //   }))
    // });

    // 按章节统计题目完成情况（包含子章节）
    courseTopics.forEach(topic => {
      const chapterId = topic.sp_chapter_id;
      if (!chapterId || !topic.id) return;
      
      // 查找所属章节
      const chapter = chapters.find(c => c.id === chapterId);
      if (!chapter) return;
      
      // 为当前章节创建统计（无论几级）
      if (!chapterStats[chapterId]) {
        chapterStats[chapterId] = {
          chapterId: chapterId,
          total: 0,
          answered: 0,
          unanswered: 0,
          topicIds: [],
          level: chapter.level
        };
      }
      
      // 如果是3级章节，同时统计到父章节
      if (chapter.level === 3 && chapter.parentId) {
        const parentChapterId = chapter.parentId;
        if (!chapterStats[parentChapterId]) {
          chapterStats[parentChapterId] = {
            chapterId: parentChapterId,
            total: 0,
            answered: 0,
            unanswered: 0,
            topicIds: [],
            level: 2
          };
        }
      }
      
      // 获取题目关联的作业ID
      const practiceId = practiceTopicMap.get(topic.id);
      const hasAnswer = practiceId && studentAnswerMap.has(practiceId);
      
      // 如果是3级章节，添加调试日志
      if (chapter.level === 3 && chapter.parentId) {
        const parentChapterId = chapter.parentId;
        // console.log('3级章节统计处理:', {
        //   chapterId: chapterId,
        //   parentChapterId: parentChapterId,
        //   hasAnswer: hasAnswer,
        //   currentStats: {
        //     chapter: chapterStats[chapterId],
        //     parent: chapterStats[parentChapterId]
        //   }
        // });
      }
      
      // console.log('题目统计详情:', {
      //   topicId: topic.id,
      //   chapterId: chapterId,
      //   parentChapterId: parentChapterId,
      //   practiceId: practiceId,
      //   hasAnswer: hasAnswer,
      //   currentStats: {
      //     before: {
      //       total: chapterStats[parentChapterId].total,
      //       answered: chapterStats[parentChapterId].answered
      //     }
      //   }
      // });
      
      // 统计到当前章节
      chapterStats[chapterId].total++;
      chapterStats[chapterId].topicIds.push(topic.id);
      if (hasAnswer) {
        chapterStats[chapterId].answered++;
      } else {
        chapterStats[chapterId].unanswered++;
      }
      
      // 如果是3级章节，同时统计到父章节
      if (chapter.level === 3 && chapter.parentId) {
        const parentChapterId = chapter.parentId;
        chapterStats[parentChapterId].total++;
        chapterStats[parentChapterId].topicIds.push(topic.id);
        if (hasAnswer) {
          chapterStats[parentChapterId].answered++;
        } else {
          chapterStats[parentChapterId].unanswered++;
        }
        
        // 添加调试日志
        // console.log('3级章节统计更新:', {
        //   chapterId: chapterId,
        //   parentChapterId: parentChapterId,
        //   topicId: topic.id,
        //   hasAnswer: hasAnswer,
        //   updatedStats: {
        //     chapter: {
        //       total: chapterStats[chapterId].total,
        //       answered: chapterStats[chapterId].answered
        //     },
        //     parent: {
        //       total: chapterStats[parentChapterId].total,
        //       answered: chapterStats[parentChapterId].answered
        //     }
        //   }
        // });
      }
      
      // console.log('题目统计:', {
      //   topicId: topic.id,
      //   originalChapter: chapterId,
      //   parentChapter: parentChapterId,
      //   isAnswered: practiceId && studentAnswerMap.has(practiceId),
      //   currentStats: chapterStats[parentChapterId]
      // });
    });

    return {
      validPractices: validPractices,
      selfPractices: filteredSelfPractices,
      chapterStats: chapterStats,
      chapterPracticeStats: chapterPracticeStats
    };

  } catch (error) {
    console.error('获取练习统计数据失败:', error);
    throw error;
  }
}

/**
 * 获取练习统计数据（优化版本 - 用于前端页面）
 * 使用并行查询提升性能
 */
async function getPracticeStatsOptimized(models, sp_course_id, sp_students_id, chapters) {
  try {
    // 初始化所有统计对象和变量
    const stats = {
      validPractices: [],
      selfPractices: [],
      chapterStats: {},
      chapterPracticeStats: {}
    };
    const studentAnswerMap = new Map();
    const practiceTopicMap = new Map();

    // 并行查询作业和练习记录（性能优化）- 添加指定学生过滤
    const [allPractices, selfPractices, practiceRecords] = await Promise.all([
      db._evalSync(`
        SELECT p.* FROM sp_practice p
        LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${String(sp_students_id)}' AND ps.state = 1
        WHERE p.sp_course_id = '${String(sp_course_id)}' AND p.state = 1
          AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
      `),
      db._evalSync(`
        SELECT * FROM sp_practice 
        WHERE create_by = '${String(sp_students_id)}' AND state = 1
      `),
      db._evalSync(`
        SELECT * FROM sp_practice_record
        WHERE sp_students_id = '${String(sp_students_id)}' AND state = 1
      `)
    ]);
    
    // 过滤有效作业
    const validPractices = allPractices.filter(p => {
      const type = String(p.type);
      return !['4', '6'].includes(type) && p.status !== 2;
    });
    
    // 过滤出学生自主练习(type=6)
    const filteredSelfPractices = selfPractices.filter(p => 
      p.sp_chapter_id && p.sp_chapter_id !== '' && p.type === '6');
    
    const completedRecords = practiceRecords.filter(record => Number(record.state || 0) === 1);
    const practiceIdToRecord = new Map(completedRecords.map(record => 
      [record.sp_practice_id, record]));

    // 按章节统计自主练习
    const practicesByChapter = filteredSelfPractices.reduce((acc, practice) => {
      const chapterId = practice.sp_chapter_id;
      acc[chapterId] = acc[chapterId] || [];
      acc[chapterId].push(practice);
      return acc;
    }, {});

    const chapterPracticeStats = {};
    // 修改：改为统计三级章节的自主练习
    const level3Chapters = chapters.filter(ch => ch.level === 3);
    const idArray = level3Chapters.map(ch => ch.id);

    // 性能优化：批量查询所有章节的阶段数据（一次性查询，而不是每个章节单独查询）
    let stagesBatchData = {};
    try {
      if (idArray.length > 0) {
        stagesBatchData = await practiceStageHelper.getPracticeStagesBatch(models, db, idArray, sp_students_id);
      }
    } catch (error) {
      console.error('批量获取自主练习阶段数据失败:', error);
      stagesBatchData = {};
    }

    // 处理每个章节的统计结果
    idArray.forEach(chapterId => {
      const practices = practicesByChapter[chapterId] || [];
      const chapterIdStr = String(chapterId);
      const stageData = stagesBatchData[chapterIdStr];
      
      if (practices.length === 0 || !stageData) {
        chapterPracticeStats[chapterIdStr] = {
          totalPractice: practices.length,
          completedPractice: 0,
          progress: 0,
          status: '待练习'
        };
        return;
      }

      const stages = stageData.stages || [];
      
      // 检查三个阶段是否都完成（每个阶段的最佳正确率 >= 配置阈值）
      const stage1 = stages.find(s => s.level === 1);
      const stage2 = stages.find(s => s.level === 2);
      const stage3 = stages.find(s => s.level === 3);

      const stage1Completed = stage1 && (stage1.bestAccuracy || 0) >= (stage1.threshold || 80);
      const stage2Completed = stage2 && (stage2.bestAccuracy || 0) >= (stage2.threshold || 80);
      const stage3Completed = stage3 && (stage3.bestAccuracy || 0) >= (stage3.threshold || 80);
      
      // 三个阶段都完成才算100%
      const allStagesCompleted = stage1Completed && stage2Completed && stage3Completed;
      const completedCount = [stage1Completed, stage2Completed, stage3Completed].filter(Boolean).length;
      
      const progress = allStagesCompleted ? 100 : Math.round((completedCount / 3) * 100);
      
      chapterPracticeStats[chapterIdStr] = {
        totalPractice: practices.length,
        completedPractice: completedCount,
        progress: progress,
        status: allStagesCompleted ? '已完成' : (completedCount > 0 ? '进行中' : '待练习'),
        stageDetails: {
          stage1: { completed: stage1Completed, accuracy: stage1?.bestAccuracy || 0 },
          stage2: { completed: stage2Completed, accuracy: stage2?.bestAccuracy || 0 },
          stage3: { completed: stage3Completed, accuracy: stage3?.bestAccuracy || 0 }
        }
      };
    });

    // 初始化 chapterStats
    const chapterStats = {};
    
    // 使用已过滤的有效作业
    const validPracticeIds = validPractices.map(p => p.id);

    // 2. 查询这些作业关联的题目
    let courseTopics = [];
    try {
      // 如果有效作业ID为空，直接返回空数组
      if (!validPracticeIds || validPracticeIds.length === 0) {
        courseTopics = [];
      } else {
        const topicResult = await db._evalSync(`
          SELECT t.id, t.sp_chapter_id, pt.sp_practice_id
          FROM practice_topic pt
          JOIN sp_topic t ON pt.sp_topic_id = t.id
          WHERE pt.state = 1
          AND t.state = 1
          AND pt.sp_practice_id IN (${validPracticeIds.map(id => `'${id}'`).join(',')})
        `);
        
        courseTopics = Array.isArray(topicResult) ? topicResult : [];
      }
    } catch (error) {
      console.error('查询题目失败:', error);
      courseTopics = [];
    }
    
    // 使用已初始化的practiceTopicMap
    courseTopics.forEach(topic => {
      if (topic.id && topic.sp_practice_id) {
        practiceTopicMap.set(topic.id, topic.sp_practice_id);
      }
    });
    
    // 查询学生答题记录(用于题目统计)
    const topicRecords = await db._evalSync(`
      SELECT * FROM sp_practice_record
      WHERE sp_students_id = '${String(sp_students_id)}' AND state = 1
    `);
    
    // 填充学生答题记录映射(只包含已完成的记录)
    topicRecords.forEach(record => {
      if (record.sp_practice_id && Number(record.state || 0) === 1) {
        studentAnswerMap.set(record.sp_practice_id.toString(), true);
      }
    });

    // 使用已初始化的practiceTopicMap
    courseTopics.forEach(topic => {
      if (topic.id && topic.sp_practice_id) {
        practiceTopicMap.set(topic.id, topic.sp_practice_id);
      }
    });

    // 按章节统计题目完成情况（包含子章节）
    courseTopics.forEach(topic => {
      const chapterId = topic.sp_chapter_id;
      if (!chapterId || !topic.id) return;
      
      // 查找所属章节
      const chapter = chapters.find(c => c.id === chapterId);
      if (!chapter) return;
      
      // 为当前章节创建统计（无论几级）
      if (!chapterStats[chapterId]) {
        chapterStats[chapterId] = {
          chapterId: chapterId,
          total: 0,
          answered: 0,
          unanswered: 0,
          topicIds: [],
          level: chapter.level
        };
      }
      
      // 如果是3级章节，同时统计到父章节
      if (chapter.level === 3 && chapter.parentId) {
        const parentChapterId = chapter.parentId;
        if (!chapterStats[parentChapterId]) {
          chapterStats[parentChapterId] = {
            chapterId: parentChapterId,
            total: 0,
            answered: 0,
            unanswered: 0,
            topicIds: [],
            level: 2
          };
        }
      }
      
      // 获取题目关联的作业ID
      const practiceId = practiceTopicMap.get(topic.id);
      const hasAnswer = practiceId && studentAnswerMap.has(practiceId);
      
      // 统计到当前章节
      chapterStats[chapterId].total++;
      chapterStats[chapterId].topicIds.push(topic.id);
      if (hasAnswer) {
        chapterStats[chapterId].answered++;
      } else {
        chapterStats[chapterId].unanswered++;
      }
      
      // 如果是3级章节，同时统计到父章节
      if (chapter.level === 3 && chapter.parentId) {
        const parentChapterId = chapter.parentId;
        chapterStats[parentChapterId].total++;
        chapterStats[parentChapterId].topicIds.push(topic.id);
        if (hasAnswer) {
          chapterStats[parentChapterId].answered++;
        } else {
          chapterStats[parentChapterId].unanswered++;
        }
      }
    });

    return {
      validPractices: validPractices,
      selfPractices: filteredSelfPractices,
      chapterStats: chapterStats,
      chapterPracticeStats: chapterPracticeStats
    };

  } catch (error) {
    console.error('获取练习统计数据失败:', error);
    throw error;
  }
}

/**
 * 获取学习进度（串行版本 - 用于批量任务）
 */
async function getLearningProgress(models, sp_course_id, sp_students_id, chapters) {
  try {
    // 详细验证输入章节数据
    if (!Array.isArray(chapters)) {
      console.error('输入章节数据不是数组:', typeof chapters);
      throw new Error('无效的章节数据输入');
    }
    
    // 获取资料关联关系（串行）
    const relations = await db._evalSync(`
      SELECT * FROM sp_chapter_material_relation
      WHERE sp_course_id = '${String(sp_course_id)}' AND state = 1
    `);
    
    if (!Array.isArray(relations)) {
      console.error('资料关联关系查询结果不是数组:', typeof relations);
      throw new Error('获取资料关联关系失败');
    }
    
    const chapterToMaterialIds = {};
    const unmatchedRelations = [];
    
    relations.forEach(rel => {
      if (rel && rel.sp_chapter_id && rel.sp_chapter_material_id) {
        const chapterId = String(rel.sp_chapter_id);
        const materialId = String(rel.sp_chapter_material_id);
        
        // 检查章节是否存在
        const chapterExists = chapters.some(c => String(c.id) === chapterId);
        
        if (chapterExists) {
          chapterToMaterialIds[chapterId] = chapterToMaterialIds[chapterId] || [];
          chapterToMaterialIds[chapterId].push(materialId);
        } else {
          unmatchedRelations.push({
            sp_chapter_id: chapterId,
            sp_chapter_material_id: materialId
          });
        }
      }
    });
    
    // console.log('章节-资料ID映射详情:', {
    //   matchedCount: Object.keys(chapterToMaterialIds).length,
    //   unmatchedRelationCount: unmatchedRelations.length,
    //   sampleUnmatched: unmatchedRelations.slice(0, 3),
    //   sampleMatched: Object.entries(chapterToMaterialIds).slice(0, 3).map(([k,v]) => ({
    //     chapterId: k,
    //     materialIds: v
    //   }))
    // });
    
    // 输出未匹配的章节ID
    const allChapterIds = chapters.map(c => String(c.id));
    const relationChapterIds = relations.map(r => String(r.sp_chapter_id));
    const unmatchedChapterIds = relationChapterIds.filter(id => !allChapterIds.includes(id));
    
    // console.log('未匹配的章节ID:', {
    //   count: unmatchedChapterIds.length,
    //   sample: unmatchedChapterIds.slice(0, 5)
    // });

    if (Object.keys(chapterToMaterialIds).length === 0) {
      // console.error('警告: 没有找到任何有效的章节-资料关联关系');
      // console.log('建议检查:');
      // console.log('1. 确认sp_chapter_material_relation表中存在该课程的关联记录');
      // console.log('2. 确认关联记录中的sp_chapter_id与sp_chapter表中的id匹配');
      // console.log('3. 检查课程ID是否正确:', sp_course_id);
    }

    // 查询资料数据（串行）
    const materials = await db._evalSync(`
      SELECT * FROM sp_chapter_material
      WHERE sp_course_id = '${String(sp_course_id)}' AND state = 1
    `);
    
    if (!Array.isArray(materials)) {
      console.error('资料查询结果不是数组:', typeof materials);
      throw new Error('获取资料数据失败');
    }

    // 处理资料类型映射
    const videoTypes = new Set(['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm']);
    const materialTypeMap = new Map();
    materials.forEach(m => {
      if (m && m.id) {
        const materialId = String(m.id);
        let type = (m.type || '').toLowerCase().trim();
        if (type.startsWith('.')) {
          type = type.slice(1);
        }
        if (!type && m.file_url) {
          const parts = m.file_url.split('.');
          type = parts.length > 1 ? parts.pop().toLowerCase() : '';
        }
        const category = videoTypes.has(type) ? 'video' : 'document';
        materialTypeMap.set(materialId, { type: category, rawType: type });
      }
    });
    
    // 查询学习记录（串行）
    const records = await db._evalSync(`
      SELECT * FROM sp_students_material_record
      WHERE sp_students_id = '${String(sp_students_id)}' 
      AND sp_course_id = '${String(sp_course_id)}' 
      AND state = 1
    `);
    
    if (!Array.isArray(records)) {
      console.error('学习记录查询结果不是数组:', typeof records);
      throw new Error('获取学习记录失败');
    }
    
    // 标记完成的学习资料（匹配前端标准）
    const completedMaterials = records
      .filter(r => {
        const status = parseInt(r.learning_status || 0);
        const progress = parseInt(r.progress || 0);
        // 前端使用status=2表示完成，或progress>=90
        return status === 2 || progress >= 90;
      })
      .map(r => {
        const materialId = String(r.sp_chapter_material_id);
        return {
          materialId,
          type: materialTypeMap.get(materialId)?.type
        };
      });
    
    // console.log('完成的学习资料数量:', completedMaterials.length);

    // 处理章节数据 - 构建完整的树形结构
    const chapterMap = new Map();
    let validChapters = 0;
    
    // 预处理章节数据，确保有正确的parentId和level
    const processedChapters = chapters.map(ch => {
      // 确定level - 优先使用level字段，其次根据type推断
      let level = ch.level;
      if (!level && ch.type) {
        level = ch.type === '2' ? 2 : 3;
      }
      if (!level) {
        level = 3; // 默认作为三级章节
      }
      
      // 统一parentId处理
      const parentId = ch.parentId || ch.parent_id || (level === 2 ? "0" : null);
      
      return {
        ...ch,
        parentId,
        parent_id: parentId, // 保持兼容
        level
      };
    });
    
    processedChapters.forEach(ch => {
      if (ch && ch.id) {
        chapterMap.set(ch.id, { 
          ...ch, 
          children: [],
          totalVideo: 0,
          totalDocument: 0,
          learnedVideo: 0,
          learnedDocument: 0 
        });
        validChapters++;
      }
    });
    // console.log('有效的章节数量:', validChapters);
    // console.log('预处理后的章节示例:', processedChapters.slice(0, 3));

    // 构建父子关系
    const level2Chapters = [];
    const level3Chapters = [];
    
    // 构建树结构 - 先添加所有二级章节
    processedChapters.forEach(ch => {
      if (ch && ch.id && ch.level === 2) {
        const node = chapterMap.get(ch.id);
        if (node) {
          level2Chapters.push(node);
        }
      }
    });
    
    // 然后处理三级章节
    processedChapters.forEach(ch => {
      if (ch && ch.id && ch.level === 3) {
        const node = chapterMap.get(ch.id);
        if (node && node.parentId) {
          if (chapterMap.has(node.parentId)) {
            chapterMap.get(node.parentId).children.push(node);
            level3Chapters.push(node);
          } else {
            console.warn(`找不到父章节 ${node.parentId} 对于子章节 ${node.id}`);
          }
        }
      }
    });
    
    // console.log('章节树构建结果:', {
    //   level2Count: level2Chapters.length,
    //   level3Count: level3Chapters.length,
    //   level2Sample: level2Chapters.length > 0 ? level2Chapters[0].id : null,
    //   level3Sample: level3Chapters.length > 0 ? level3Chapters[0].id : null
    // });

    // 定义计算学习进度的函数
    function calculateLearned(chapter) {
      // 统计当前章节的资料
      const materialIds = chapterToMaterialIds[chapter.id] || [];
      // console.log(`计算章节 ${chapter.id} 的学习进度，资料ID:`, materialIds);
      
      materialIds.forEach(mId => {
        const materialInfo = materialTypeMap.get(mId);
        if (!materialInfo) {
          console.warn(`找不到资料 ${mId} 的类型信息`);
          return;
        }
        
        if (materialInfo.type === 'video') {
          chapter.totalVideo++;
          // console.log(`章节 ${chapter.id} 增加视频资料: ${mId}`);
        } else {
          chapter.totalDocument++;
          // console.log(`章节 ${chapter.id} 增加文档资料: ${mId}`);
        }
        
        // 检查是否已完成学习
        const record = completedMaterials.find(r => r.materialId === mId);
        if (record) {
          if (record.type === 'video') {
            chapter.learnedVideo++;
            // console.log(`章节 ${chapter.id} 完成视频学习: ${mId}`);
          } else {
            chapter.learnedDocument++;
            // console.log(`章节 ${chapter.id} 完成文档学习: ${mId}`);
          }
        }
      });

      // 递归处理子章节
      if (chapter.children && chapter.children.length > 0) {
        chapter.children.forEach(child => {
          // console.log(`处理子章节 ${child.id} 的学习进度`);
          calculateLearned(child);
        });
      }

      // console.log(`章节 ${chapter.id} 最终统计:`, {
      //   totalVideo: chapter.totalVideo,
      //   totalDocument: chapter.totalDocument,
      //   learnedVideo: chapter.learnedVideo,
      //   learnedDocument: chapter.learnedDocument
      // });
    }

    // 计算学习进度
    // console.log('开始计算章节学习进度...');
    // 仅处理根节点，避免对同一章节重复统计
    const orphanLevel3Chapters = level3Chapters.filter(ch => !ch.parentId || !chapterMap.has(ch.parentId));
    let rootChapters = [];
    if (level2Chapters.length > 0) {
      rootChapters = [...level2Chapters, ...orphanLevel3Chapters];
    } else if (orphanLevel3Chapters.length > 0) {
      rootChapters = orphanLevel3Chapters;
    } else {
      rootChapters = level3Chapters;
    }

    rootChapters.forEach(chapter => {
      // console.log('--- 开始计算根章节:', chapter.id, chapter.title);
      calculateLearned(chapter);
    });
    // console.log('章节学习进度计算完成');
    
    return [...level2Chapters, ...level3Chapters];

  } catch (error) {
    console.error('获取学习进度失败:', error);
    throw error;
  }
}

/**
 * 获取学习进度（优化版本 - 用于前端页面）
 * 使用并行查询和Set优化提升性能
 */
async function getLearningProgressOptimized(models, sp_course_id, sp_students_id, chapters) {
  try {
    // 详细验证输入章节数据
    if (!Array.isArray(chapters)) {
      console.error('输入章节数据不是数组:', typeof chapters);
      throw new Error('无效的章节数据输入');
    }
    
    // 并行查询资料关联、资料数据和学习记录（性能优化）
    const [relations, materials, records] = await Promise.all([
      db._evalSync(`
        SELECT * FROM sp_chapter_material_relation
        WHERE sp_course_id = '${String(sp_course_id)}' AND state = 1
      `),
      db._evalSync(`
        SELECT * FROM sp_chapter_material
        WHERE sp_course_id = '${String(sp_course_id)}' AND state = 1
      `),
      db._evalSync(`
        SELECT * FROM sp_students_material_record
        WHERE sp_students_id = '${String(sp_students_id)}' 
        AND sp_course_id = '${String(sp_course_id)}' 
        AND state = 1
      `)
    ]);
    
    if (!Array.isArray(relations)) {
      console.error('资料关联关系查询结果不是数组:', typeof relations);
      throw new Error('获取资料关联关系失败');
    }
    
    if (!Array.isArray(materials)) {
      console.error('资料查询结果不是数组:', typeof materials);
      throw new Error('获取资料数据失败');
    }
    
    if (!Array.isArray(records)) {
      console.error('学习记录查询结果不是数组:', typeof records);
      throw new Error('获取学习记录失败');
    }
    
    // 使用 Set 优化章节查找性能（O(1) vs O(n)）
    const chapterIdSet = new Set(chapters.map(c => String(c.id)));
    const chapterToMaterialIds = {};
    const unmatchedRelations = [];
    
    relations.forEach(rel => {
      if (rel && rel.sp_chapter_id && rel.sp_chapter_material_id) {
        const chapterId = String(rel.sp_chapter_id);
        const materialId = String(rel.sp_chapter_material_id);
        
        // 使用 Set 快速检查章节是否存在
        if (chapterIdSet.has(chapterId)) {
          chapterToMaterialIds[chapterId] = chapterToMaterialIds[chapterId] || [];
          chapterToMaterialIds[chapterId].push(materialId);
        } else {
          unmatchedRelations.push({
            sp_chapter_id: chapterId,
            sp_chapter_material_id: materialId
          });
        }
      }
    });

    if (Object.keys(chapterToMaterialIds).length === 0) {
      // console.error('警告: 没有找到任何有效的章节-资料关联关系');
    }

    // 处理资料类型映射
    const videoTypes = new Set(['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm']);
    const materialTypeMap = new Map();
    materials.forEach(m => {
      if (m && m.id) {
        const materialId = String(m.id);
        let type = (m.type || '').toLowerCase().trim();
        if (type.startsWith('.')) {
          type = type.slice(1);
        }
        if (!type && m.file_url) {
          const parts = m.file_url.split('.');
          type = parts.length > 1 ? parts.pop().toLowerCase() : '';
        }
        const category = videoTypes.has(type) ? 'video' : 'document';
        materialTypeMap.set(materialId, { type: category, rawType: type });
      }
    });
    
    // 标记完成的学习资料（匹配前端标准）
    const completedMaterials = records
      .filter(r => {
        const status = parseInt(r.learning_status || 0);
        const progress = parseInt(r.progress || 0);
        return status === 2 || progress >= 90;
      })
      .map(r => {
        const materialId = String(r.sp_chapter_material_id);
        return {
          materialId,
          type: materialTypeMap.get(materialId)?.type
        };
      });

    // 处理章节数据 - 构建完整的树形结构
    const chapterMap = new Map();
    let validChapters = 0;
    
    // 预处理章节数据，确保有正确的parentId和level
    const processedChapters = chapters.map(ch => {
      let level = ch.level;
      if (!level && ch.type) {
        level = ch.type === '2' ? 2 : 3;
      }
      if (!level) {
        level = 3;
      }
      
      const parentId = ch.parentId || ch.parent_id || (level === 2 ? "0" : null);
      
      return {
        ...ch,
        parentId,
        parent_id: parentId,
        level
      };
    });
    
    processedChapters.forEach(ch => {
      if (ch && ch.id) {
        chapterMap.set(ch.id, { 
          ...ch, 
          children: [],
          totalVideo: 0,
          totalDocument: 0,
          learnedVideo: 0,
          learnedDocument: 0
        });
        validChapters++;
      }
    });

    // 构建树形关系
    processedChapters.forEach(ch => {
      if (ch && ch.id && ch.parentId && ch.parentId !== "0") {
        const parent = chapterMap.get(ch.parentId);
        const child = chapterMap.get(ch.id);
        if (parent && child) {
          parent.children.push(child);
        }
      }
    });

    // 获取章节列表
    const level2Chapters = Array.from(chapterMap.values()).filter(ch => ch.level === 2);
    const level3Chapters = Array.from(chapterMap.values()).filter(ch => ch.level === 3);

    // 统计章节资料数量
    function countMaterials(chapter) {
      const chapterId = String(chapter.id);
      const materialIds = chapterToMaterialIds[chapterId] || [];
      
      materialIds.forEach(mId => {
        const materialId = String(mId);
        const materialInfo = materialTypeMap.get(materialId);
        if (materialInfo) {
          if (materialInfo.type === 'video') {
            chapter.totalVideo++;
          } else {
            chapter.totalDocument++;
          }
        }
      });

      if (chapter.children && chapter.children.length > 0) {
        chapter.children.forEach(child => {
          countMaterials(child);
        });
      }
    }

    const orphanLevel3Chapters = level3Chapters.filter(ch => !ch.parentId || !chapterMap.has(ch.parentId));
    let rootChapters = [];
    if (level2Chapters.length > 0) {
      rootChapters = [...level2Chapters, ...orphanLevel3Chapters];
    } else if (orphanLevel3Chapters.length > 0) {
      rootChapters = orphanLevel3Chapters;
    } else {
      rootChapters = level3Chapters;
    }

    rootChapters.forEach(chapter => {
      countMaterials(chapter);
    });

    // 计算已学习资料
    function calculateLearned(chapter) {
      const chapterId = String(chapter.id);
      const materialIds = chapterToMaterialIds[chapterId] || [];
      
      materialIds.forEach(mId => {
        const materialId = String(mId);
        const isCompleted = completedMaterials.some(cm => cm.materialId === materialId);
        if (isCompleted) {
          const materialInfo = materialTypeMap.get(materialId);
          if (materialInfo?.type === 'video') {
            chapter.learnedVideo++;
          } else {
            chapter.learnedDocument++;
          }
        }
      });

      if (chapter.children && chapter.children.length > 0) {
        chapter.children.forEach(child => {
          calculateLearned(child);
        });
      }
    }

    rootChapters.forEach(chapter => {
      calculateLearned(chapter);
    });
    
    return [...level2Chapters, ...level3Chapters];

  } catch (error) {
    console.error('获取学习进度失败:', error);
    throw error;
  }
}

/**
 * 获取学生项目完成情况统计
 * @param {Object} models - 数据库模型
 * @param {string} sp_course_id - 课程ID
 * @param {string} sp_students_id - 学生ID
 * @returns {Promise<Object>} 项目统计数据
 */
async function getProjectCompletionStats(models, sp_course_id, sp_students_id) {
  try {
    // console.log(`🔵 开始统计项目完成情况, courseId: ${sp_course_id}, studentId: ${sp_students_id}`);
    
    // Step 1: 获取课程所有启用且已开始的项目 - 添加指定学生过滤
    const nowTime = Date.now();
    const projects = await db._evalSync(`
      SELECT p.id, p.name, p.startTime, p.endTime, p.status, p.state, p.assign_scope
      FROM project p
      LEFT JOIN project_assign_student pas ON pas.project_id = p.id AND pas.sp_students_id = '${String(sp_students_id)}' AND pas.state = 1
      WHERE p.sp_course_id = '${String(sp_course_id)}'
        AND p.status = 1
        AND p.state = 1
        AND p.startTime <= ${nowTime}
        AND (p.assign_scope = 'all' OR pas.project_id IS NOT NULL)
    `);
    
    if (!projects || projects.length === 0) {
      // console.log('⚠️ 该课程没有启用且已开始的项目');
      return {
        totalProjects: 0,
        completedProjects: 0,
        projectProgress: 0,
        projectDetails: []
      };
    }
    
    // console.log(`📊 找到 ${projects.length} 个有效项目`);
    
    // Step 2: 性能优化 - 批量查询所有项目的评分项和学生得分
    const projectIds = projects.map(p => `'${String(p.id)}'`).join(',');
    
    // 批量查询所有评分项
    const allScoreItems = await db._evalSync(`
      SELECT projectId, id, name, type, ratio
      FROM project_score
      WHERE projectId IN (${projectIds})
        AND state = 1
    `);
    
    // 批量查询所有学生得分
    const allStudentScores = await db._evalSync(`
      SELECT projectId, project_score_id, score
      FROM project_student_score
      WHERE projectId IN (${projectIds})
        AND sp_students_id = '${String(sp_students_id)}'
        AND state = 1
    `);
    
    // 构建映射关系
    const scoreItemMap = {}; // projectId -> [scoreItems]
    const studentScoreMap = {}; // projectId -> [scores]
    
    (allScoreItems || []).forEach(item => {
      if (!scoreItemMap[item.projectId]) scoreItemMap[item.projectId] = [];
      scoreItemMap[item.projectId].push(item);
    });
    
    (allStudentScores || []).forEach(score => {
      if (!studentScoreMap[score.projectId]) studentScoreMap[score.projectId] = [];
      studentScoreMap[score.projectId].push(score);
    });
    
    // Step 3: 遍历每个项目，检查完成情况
    let completedCount = 0;
    const projectDetails = [];
    
    for (const project of projects) {
      const projectId = String(project.id);
      const scoreItems = scoreItemMap[projectId] || [];
      const studentScores = studentScoreMap[projectId] || [];
      
      if (scoreItems.length === 0) {
        // console.warn(`⚠️ 项目 ${project.name} 没有设置评分项，跳过`);
        continue; // 没有评分项的项目不计入统计
      }
      
      // 检查每个评分项是否都有有效得分
      let validScoreCount = 0;
      
      for (const scoreItem of scoreItems) {
        // 查找该评分项的得分记录
        const scoreRecord = studentScores.find(s => 
          String(s.project_score_id) === String(scoreItem.id)
        );
        
        // 判断得分是否有效：记录存在 && 得分不为空
        const hasValidScore = scoreRecord && 
                             scoreRecord.score !== null && 
                             scoreRecord.score !== undefined && 
                             scoreRecord.score !== '';
        
        if (hasValidScore) {
          validScoreCount++;
        }
      }
      
      // 判断项目是否完成：所有评分项都有有效得分
      const isCompleted = (validScoreCount === scoreItems.length);
      
      if (isCompleted) {
        completedCount++;
        // console.log(`   🎉 项目 ${project.name} 已完成 (${validScoreCount}/${scoreItems.length})`);
      } else {
        // console.log(`   ⏳ 项目 ${project.name} 未完成 (${validScoreCount}/${scoreItems.length})`);
      }
      
      projectDetails.push({
        projectId: project.id,
        projectName: project.name,
        requiredCount: scoreItems.length,
        completedCount: validScoreCount,
        isCompleted: isCompleted
      });
    }
    
    // Step 4: 汇总统计结果
    const totalProjects = projects.length;
    const projectProgress = totalProjects > 0 ? 
      Math.round((completedCount / totalProjects) * 100) : 0;
    
    // console.log('✅ 项目完成情况统计完成:', {
    //   总项目数: totalProjects,
    //   已完成: completedCount,
    //   完成率: `${projectProgress}%`
    // });
    
    return {
      totalProjects: totalProjects,
      completedProjects: completedCount,
      projectProgress: projectProgress, // 百分比
      projectDetails: projectDetails
    };
    
  } catch (error) {
    console.error('❌ 统计项目完成情况失败:', error);
    return {
      totalProjects: 0,
      completedProjects: 0,
      projectProgress: 0,
      projectDetails: []
    };
  }
}

/**
 * 批量统计所有章节的作业数量（性能优化版本 - 使用SQL批量查询）
 * @param {Object} models - 数据库模型
 * @param {Object} db - 数据库连接
 * @param {string} sp_course_id - 课程ID
 * @param {Array} chapterIds - 章节ID数组
 * @param {string} sp_students_id - 学生ID
 * @returns {Promise<Map>} 章节ID到作业统计的映射 { chapterId: { totalHomework, answeredHomework } }
 */
async function getBatchChapterHomeworkStats(models, db, sp_course_id, chapterIds, sp_students_id) {
  try {
    if (!chapterIds || chapterIds.length === 0) {
      return new Map();
    }

    // 步骤1：一次性获取所有章节及其子章节关系（使用SQL）
    const allChapters = await db._evalSync(`
      SELECT id, parent_id FROM sp_chapter
      WHERE sp_course_id = '${String(sp_course_id)}' AND state = 1
    `);
    
    // 构建章节树映射
    const chapterMap = new Map();
    const parentToChildren = new Map();
    allChapters.forEach(ch => {
      const id = String(ch.id);
      const parentId = String(ch.parent_id || '0');
      chapterMap.set(id, { id, parentId });
      if (!parentToChildren.has(parentId)) {
        parentToChildren.set(parentId, []);
      }
      parentToChildren.get(parentId).push(id);
    });
    
    // 递归获取所有子章节ID
    const getChildrenIds = (chapterId) => {
      const children = parentToChildren.get(String(chapterId)) || [];
      const allDescendants = [...children];
      children.forEach(childId => {
        allDescendants.push(...getChildrenIds(childId));
      });
      return allDescendants;
    };
    
    // 为每个章节构建完整的章节ID列表（包含自身和所有子章节）
    const chapterIdToAllIds = new Map();
    chapterIds.forEach(chapterId => {
      const chapterIdStr = String(chapterId);
      const allIds = [chapterIdStr, ...getChildrenIds(chapterIdStr)];
      chapterIdToAllIds.set(chapterIdStr, allIds);
    });
    
    // 步骤2：一次性获取课程下所有作业，然后在应用层过滤（更可靠）- 添加指定学生过滤
    const allPractices = await db._evalSync(`
      SELECT p.id, p.type, p.status FROM sp_practice p
      LEFT JOIN practice_student ps ON ps.sp_practice_id = p.id AND ps.sp_students_id = '${String(sp_students_id)}' AND ps.state = 1
      WHERE p.sp_course_id = '${String(sp_course_id)}' 
        AND p.state = 1
        AND (p.assign_scope = 'all' OR ps.sp_students_id IS NOT NULL)
    `);
    
    // 在应用层过滤有效作业（排除type=4,6，并仅排除已关闭的status=2）
    const filteredPractices = (allPractices || []).filter(p => {
      const type = String(p.type);
      const status = p.status == null ? null : Number(p.status);
      return !['4', '6'].includes(type) && status !== 2;
    });
    
    if (!filteredPractices || filteredPractices.length === 0) {
      const result = new Map();
      chapterIds.forEach(id => {
        result.set(String(id), { totalHomework: 0, answeredHomework: 0 });
      });
      return result;
    }
    
    const validPracticeIds = filteredPractices.map(p => `'${String(p.id)}'`).join(',');
    
    // 步骤3：一次性获取所有作业-题目关联关系
    const practiceTopics = await db._evalSync(`
      SELECT pt.sp_practice_id, t.id as topic_id, t.sp_chapter_id
      FROM practice_topic pt
      JOIN sp_topic t ON pt.sp_topic_id = t.id
      WHERE pt.state = 1
        AND t.state = 1
        AND pt.sp_practice_id IN (${validPracticeIds})
    `);
    
    if (!practiceTopics || practiceTopics.length === 0) {
      const result = new Map();
      chapterIds.forEach(id => {
        result.set(String(id), { totalHomework: 0, answeredHomework: 0 });
      });
      return result;
    }
    
    // 步骤4：构建作业ID到题目章节ID的映射
    const practiceToChapters = new Map();
    practiceTopics.forEach(pt => {
      const practiceId = String(pt.sp_practice_id);
      const chapterId = String(pt.sp_chapter_id);
      if (!practiceToChapters.has(practiceId)) {
        practiceToChapters.set(practiceId, new Set());
      }
      practiceToChapters.get(practiceId).add(chapterId);
    });
    
    // 步骤5：一次性获取学生已答题记录
    const studentRecords = await db._evalSync(`
      SELECT sp_practice_id FROM sp_practice_record
      WHERE sp_students_id = '${String(sp_students_id)}'
        AND state = 1
    `);
    
    const answeredPracticeIds = new Set(
      (studentRecords || []).map(r => String(r.sp_practice_id))
    );
    
    // 步骤6：为每个章节统计作业
    const result = new Map();
    chapterIds.forEach(chapterId => {
      const chapterIdStr = String(chapterId);
      const allRelatedChapterIds = chapterIdToAllIds.get(chapterIdStr) || [];
      const relatedChapterIdSet = new Set(allRelatedChapterIds);
      
      // 找出属于该章节（或其子章节）的作业
      const practicesInChapter = new Set();
      practiceToChapters.forEach((chapterSet, practiceId) => {
        // 检查该作业的题目是否属于当前章节或其子章节
        const hasTopicInChapter = Array.from(chapterSet).some(chId => 
          relatedChapterIdSet.has(chId)
        );
        if (hasTopicInChapter) {
          practicesInChapter.add(practiceId);
        }
      });
      
      // 统计作业完成情况
      let answeredCount = 0;
      practicesInChapter.forEach(practiceId => {
        if (answeredPracticeIds.has(practiceId)) {
          answeredCount++;
        }
      });
      
      result.set(chapterIdStr, {
        totalHomework: practicesInChapter.size,
        answeredHomework: answeredCount
      });
    });
    
    return result;
  } catch (error) {
    console.error('批量统计章节作业失败:', error);
    const result = new Map();
    chapterIds.forEach(id => {
      result.set(String(id), { totalHomework: 0, answeredHomework: 0 });
    });
    return result;
  }
}

/**
 * 统计单个章节的作业数量（保留用于兼容性，但推荐使用批量版本）
 * @param {Object} models - 数据库模型
 * @param {Object} db - 数据库连接
 * @param {string} sp_course_id - 课程ID
 * @param {string} chapterId - 章节ID
 * @param {string} sp_students_id - 学生ID
 * @returns {Promise<Object>} 作业统计数据 { totalHomework, answeredHomework }
 */
async function getChapterHomeworkStats(models, db, sp_course_id, chapterId, sp_students_id) {
  const batchResult = await getBatchChapterHomeworkStats(models, db, sp_course_id, [chapterId], sp_students_id);
  return batchResult.get(String(chapterId)) || { totalHomework: 0, answeredHomework: 0 };
}

/**
 * 计算综合进度（优化权重计算和边界条件处理）
 */
async function calculateProgress(models, chapters, practiceStats = {}, learningData, sp_course_id, sp_students_id) {
  const chapterProgressList = [];
  const courseChapters = chapters.filter(ch => ch.level === 2);
  const idArray = courseChapters.map(ch => ch.id);

  // 修正：没有有效作业时也允许统计其它内容
  // if (!practiceStats.validPractices || practiceStats.validPractices.length === 0) {
  //   return {
  //     chapterProgressList: [],
  //     courseProgress: 0,
  //     mergedStats: {}
  //   };
  // }

  // 合并章节统计数据
  const AllChapterData = await db._evalSync(`
    SELECT * FROM sp_chapter
    WHERE sp_course_id = '${String(sp_course_id)}' 
    AND state = 1
  `);

  const level2 = AllChapterData.filter(ch => ch.type === '2');
  const level3 = AllChapterData.filter(ch => ch.type === '3');
  const parentToChildren = {};
  level3.forEach(child => {
    if (!parentToChildren[child.parent_id]) {
      parentToChildren[child.parent_id] = [];
    }
    parentToChildren[child.parent_id].push(child.id);
  });

  // 合并统计（优化子节点处理）
  function mergeStats(chapterIds, statsMap) {
    let total = 0;
    let answered = 0;
    let unanswered = 0;
    let topicIds = [];

    chapterIds.forEach(chId => {
      const stat = statsMap[chId];
      if (stat) {
        total += stat.total || 0;
        answered += stat.answered || 0;
        unanswered += stat.unanswered || 0;
        if (Array.isArray(stat.topicIds)) {
          topicIds = topicIds.concat(stat.topicIds);
        }
      }
    });

    return {
      chapterId: chapterIds[0],
      total,
      answered,
      unanswered,
      topicIds,
      progress: total > 0 ? (answered / total) : 0
    };
  }

  // 构建合并后的统计数据
  const mergedStats = {};
  level2.forEach(parent => {
    const parentId = parent.id;
    const childrenIds = parentToChildren[parentId] || [];
    const allRelatedIds = [parentId, ...childrenIds];
    const merged = mergeStats(allRelatedIds, practiceStats.chapterStats);
    mergedStats[parentId] = merged;
  });

    // 先计算3级章节进度（后面会用到）
    const level3ProgressList = [];
    const level3Chapters = learningData.filter(c => c.level === 3);
    
    // 批量获取所有三级章节的作业统计（性能优化 - 使用SQL批量查询）
    const level3ChapterIds = level3Chapters.map(ch => ch.id);
    const homeworkStatsMap = await getBatchChapterHomeworkStats(
      models, 
      db, 
      sp_course_id, 
      level3ChapterIds, 
      sp_students_id
    );
    
    level3Chapters.forEach(chapter => {
      const chapterId = chapter.id;
      
      // 视频和文档数据
      const totalVideo = chapter.totalVideo || 0;
      const learnedVideo = chapter.learnedVideo || 0;
      const totalDocument = chapter.totalDocument || 0;
      const learnedDocument = chapter.learnedDocument || 0;
      
      // 作业数据 - 使用新的统计函数（课程作业，包含题目）
      const homeworkStats = homeworkStatsMap.get(String(chapterId)) || { totalHomework: 0, answeredHomework: 0 };
      const totalHomework = homeworkStats.totalHomework || 0;
      const answeredHomework = homeworkStats.answeredHomework || 0;
    
    const practiceInfo = practiceStats.chapterPracticeStats[chapterId];
    
    // 练习数据（自主练习）
    const totalPractices = practiceInfo ? (practiceInfo.totalPractice || 0) : 0;
    const completedPractices = practiceInfo ? (practiceInfo.completedPractice || 0) : 0;
    
      // 计算各部分进度
      const videoProgress = totalVideo > 0 ? learnedVideo / totalVideo : 0;
      const documentProgress = totalDocument > 0 ? learnedDocument / totalDocument : 0;
      const homeworkProgress = totalHomework > 0 ? answeredHomework / totalHomework : 0;
      
    // 自主练习进度：使用 practiceStats 中的 progress（已经是基于三个阶段的完成度）
    const practiceProgress = practiceInfo ? ((practiceInfo.progress || 0) / 100) : 0;
      
      // 计算权重：视频、资料、课程作业、自主练习 各占 1/4（如果存在）
    // 即使当前没有完成的自主练习，只要该章节需要自主练习，就必须计入权重
    const hasPracticeRequirement = !!practiceInfo;
      const hasVideo = totalVideo > 0;
      const hasDocument = totalDocument > 0;
      const hasHomework = totalHomework > 0;
      
      // 统计存在的类型数量
      const typeCount = (hasPracticeRequirement ? 1 : 0) + (hasVideo ? 1 : 0) + (hasDocument ? 1 : 0) + (hasHomework ? 1 : 0);
      const weight = typeCount > 0 ? 1 / typeCount : 0;
      
      // 计算综合进度
      let chapterProgress = 0;
      
      // 特殊情况：如果章节只有自主练习，完成了自主练习，该章节完成度应该是100%
      const onlyHasPractice = hasPracticeRequirement && !hasVideo && !hasDocument && !hasHomework;
      
      if (onlyHasPractice) {
        chapterProgress = practiceProgress;
      } else if (typeCount > 0) {
        // 正常情况：各类型等权重分配
        if (hasPracticeRequirement) {
          chapterProgress += practiceProgress * weight;
        }
        if (hasVideo) {
          chapterProgress += videoProgress * weight;
        }
        if (hasDocument) {
          chapterProgress += documentProgress * weight;
        }
        if (hasHomework) {
          chapterProgress += homeworkProgress * weight;
        }
      }
      
      // 检查3级章节是否有内容
    const hasContent = totalVideo > 0 || totalDocument > 0 || hasPracticeRequirement || totalHomework > 0;
      
      level3ProgressList.push({
        chapterId: chapterId,
        chapterTitle: chapter.title,
        chapterProgress: +(chapterProgress * 100).toFixed(2),
        parentChapterId: chapter.parentId,
        hasContent: hasContent,
        contentDetails: {
          hasVideo: totalVideo > 0,
          hasDocument: totalDocument > 0, 
          hasPractices: hasPracticeRequirement,
          hasHomework: totalHomework > 0
        },
        totalVideo: totalVideo,
        learnedVideo: learnedVideo,
        totalDocument: totalDocument,
        learnedDocument: learnedDocument,
        totalPractices: totalPractices,
        completedPractices: completedPractices,
        totalHomework: totalHomework,
        answeredHomework: answeredHomework
      });
    });

    // 计算每个二级章节的进度（修改：二级节点不参与完成度计算，进度由其子节点计算）
    const level2Chapters = learningData.filter(c => c.level === 2);
    
    level2Chapters.forEach(parentChapter => {
      const parentId = parentChapter.id;
      
      // 找出所有子章节（三级章节）
      const childChapters = level3ProgressList.filter(c => 
        c.parentChapterId === parentId
      );
      
      // 二级节点的进度由其子节点（三级节点）计算
      // 如果所有子节点都是100%，则二级节点也是100%
      let chapterProgress = 0;
      
      if (childChapters.length > 0) {
        // 计算所有子节点的平均进度
        const totalProgress = childChapters.reduce((sum, child) => {
          return sum + (child.chapterProgress || 0);
        }, 0);
        chapterProgress = totalProgress / childChapters.length;
      } else {
        // 如果没有子节点，进度为0
        chapterProgress = 0;
      }
    
    chapterProgressList.push({
      chapterId: parentId,
      chapterTitle: parentChapter.title,
      chapterProgress: +(chapterProgress).toFixed(2)
    });
  });

  // 计算课程总进度（带详细日志）
  let courseProgress = 0;
  const chapterCount = chapterProgressList.length;
  if (chapterCount > 0) {
    const weight = 1 / chapterCount;
    let sumProgress = 0;
    
    // console.log('课程总进度计算详情:');
    chapterProgressList.forEach(chapter => {
      const weightedProgress = chapter.chapterProgress * weight;
      // console.log(`章节 ${chapter.chapterId} (${chapter.chapterTitle}): 
      //   进度=${chapter.chapterProgress}%, 
      //   权重=${weight}, 
      //   加权进度=${weightedProgress}`);
      sumProgress += weightedProgress;
    });
    
    // console.log('总进度计算:', {
    //   sumProgress,
    //   chapterCount,
    //   finalProgress: sumProgress,
    //   chapterDetails: chapterProgressList.map((chap, index) => ({
    //     index: index + 1,
    //     chapterId: chap.chapterId,
    //     progress: chap.chapterProgress
    //   }))
    // });
    
    courseProgress = +sumProgress.toFixed(2);
  }

  // 获取项目完成情况统计
  const projectStats = await getProjectCompletionStats(models, sp_course_id, sp_students_id);
  
  // 计算综合完成度（章节70% + 项目30%）
  let finalCourseProgress;
  if (projectStats.totalProjects > 0) {
    // 如果有项目，按权重计算：章节70% + 项目30%
    finalCourseProgress = courseProgress * 0.7 + projectStats.projectProgress * 0.3;
    // console.log(`📊 综合完成度计算: 章节${courseProgress}% * 0.7 + 项目${projectStats.projectProgress}% * 0.3 = ${finalCourseProgress.toFixed(2)}%`);
  } else {
    // 如果没有项目，完成度=章节进度
    finalCourseProgress = courseProgress;
    // console.log(`📊 综合完成度计算: 无项目，完成度=章节进度 ${courseProgress}%`);
  }

  return {
    chapterProgressList: chapterProgressList,
    level3ChapterProgressList: level3ProgressList,
    courseProgress: +finalCourseProgress.toFixed(2), // 包含项目的综合完成度
    mergedStats: mergedStats,
    projectStats: {
      totalProjects: projectStats.totalProjects,
      completedProjects: projectStats.completedProjects,
      projectProgress: projectStats.projectProgress,
      projectDetails: projectStats.projectDetails
    }
  };
}


/**
 * 获取练习状态
 */
function getPracticeStatus(completed, required) {
  if (required === 0) return '无练习';
  if (completed < required) return '进行中';
  return '已完成';
}

/**
 * 批量保存学生课程进度
 * @param {Object} params - 参数对象
 * @param {string} params.sp_course_id - 课程ID
 * @param {Array} params.studentIds - 学生ID数组
 * @param {number} params.completion_degree - 完成度(百分比)
 * @param {string} [params.remark] - 备注
 * @param {string} [params.unitId] - 数据隔离字段
 * @returns {Promise<Object>} 操作结果
 */
async function saveStudentCourseProgress(params) {
  try {
    const { sp_course_id, studentIds, completion_degree, mastery_degree, remark, unitId } = params;
    
    if (!sp_course_id || !studentIds || !Array.isArray(studentIds)) {
      throw {
        status: 400,
        message: '缺少必要参数: sp_course_id 或 studentIds'
      };
    }

    const now = Date.now();
    const nowDate = new Date(now);
    const nowString = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')} ${String(nowDate.getHours()).padStart(2, '0')}:${String(nowDate.getMinutes()).padStart(2, '0')}:${String(nowDate.getSeconds()).padStart(2, '0')}`;

    // 查询课程信息获取unitId和grade
    const courseInfo = await db._evalSync(`
      SELECT unitId, grade FROM sp_course
      WHERE id = '${String(sp_course_id)}'
      AND state = 1
      LIMIT 1
    `);
    
    if (!courseInfo || courseInfo.length === 0) {
      throw {
        status: 404,
        message: '未找到课程信息'
      };
    }
    
    const { unitId: courseUnitId, grade } = courseInfo[0];

    // 批量查询已存在的记录
    const existingRecords = await db._evalSync(`
      SELECT sp_student_id FROM sp_students_course_progress 
      WHERE sp_course_id = '${String(sp_course_id)}'
      AND sp_student_id IN (${studentIds.map(id => `'${String(id)}'`).join(',')})
      AND state = 1
    `);
    
    const existingStudentIds = new Set(
      (existingRecords || []).map(r => String(r.sp_student_id))
    );

    // 批量查询学生姓名
    const studentNames = await db._evalSync(`
      SELECT student_id, name FROM sp_students
      WHERE student_id IN (${studentIds.map(id => `'${String(id)}'`).join(',')})
      AND state = 1
    `);
    
    // 创建学生ID到姓名的映射
    const studentNameMap = new Map();
    (studentNames || []).forEach(student => {
      studentNameMap.set(String(student.student_id), student.name || '');
    });

    // 批量处理学生进度
    const updatePromises = [];
    const insertPromises = [];

    for (const studentId of studentIds) {
      // 获取学生姓名
      const studentName = studentNameMap.get(String(studentId)) || '';
      
      // 先查询记录是否存在
      const existingRecord = await db._evalSync(`
        SELECT id FROM sp_students_course_progress 
        WHERE sp_course_id = '${String(sp_course_id)}'
        AND sp_student_id = '${String(studentId)}'
        AND state = 1
        LIMIT 1
      `);

      if (existingRecord && existingRecord.length > 0) {
        // 更新记录
        updatePromises.push(db._evalSync(`
          UPDATE sp_students_course_progress SET
            completion_degree = ${Number(completion_degree)},
            mastery_degree = ${Number(mastery_degree) || 0},
            sp_student_name = '${studentName}',
            updateTime = ${now},
            updateTimeString = '${nowString}',
            unitId = '${courseUnitId || ''}',
            grade = '${grade || ''}'
          WHERE id = '${existingRecord[0].id}'
        `));
      } else {
        // 插入新记录
        const id = snowflakeGenerator.nextId(); // 生成唯一ID
        insertPromises.push(db._evalSync(`
          INSERT INTO sp_students_course_progress (
            id, sp_course_id, sp_student_id, sp_student_name,
            completion_degree, mastery_degree, remark, createTime, 
            createTimeString, grade,
            state, unitId
          ) VALUES (
            '${id}', '${String(sp_course_id)}', '${String(studentId)}', '${studentName}',
            ${Number(completion_degree)},
            ${Number(mastery_degree) || 0},
            '${remark || ''}', ${now}, '${nowString}',
            '${grade || ''}',
             1, '${courseUnitId || ''}'
          )
        `));
      }
    }

    // 并行执行所有操作
    const updateResults = await Promise.all(updatePromises);
    const insertResults = await Promise.all(insertPromises);

    return {
      success: true,
      data: {
        updated: updateResults.length,
        inserted: insertResults.length
      }
    };
  } catch (error) {
    console.error('保存学生课程进度失败:', error);
    return {
      success: false,
      message: error.message || '保存进度失败',
      error: error.message
    };
  }
}

/**
 * 获取学生的视频和文档学习统计
 * 直接通过三个表查询：sp_chapter_material_relation、sp_chapter_material、sp_students_material_record
 * @param {string} studentId - 学生ID
 * @param {string} courseId - 课程ID
 * @returns {Object} 视频和文档的统计数据
 */
/**
 * 获取学生资料统计（串行版本 - 用于批量任务）
 */
async function getStudentMaterialStats(studentId, courseId) {
  try {
    // 定义视频类型
    const videoTypes = new Set(['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm', 'm4v', 'mpg', 'mpeg', '3gp']);
    
    // 1. 查询资料关联（串行）
    const materialRelations = await db._evalSync(`
      SELECT * FROM sp_chapter_material_relation
      WHERE sp_course_id = '${courseId}'
      AND visible_status = 1
      AND state = 1
    `);
    
    if (!materialRelations || materialRelations.length === 0) {
      return {
        totalVideos: 0,
        completedVideos: 0,
        totalDocuments: 0,
        completedDocuments: 0
      };
    }
    
    // 3. 获取所有资料ID
    const materialIds = [...new Set(materialRelations.map(r => r.sp_chapter_material_id))];
    
    if (materialIds.length === 0) {
      return {
        totalVideos: 0,
        completedVideos: 0,
        totalDocuments: 0,
        completedDocuments: 0
      };
    }
    
    // 2. 查询资料详情（批量查询，串行）
    const materials = await db._evalSync(`
      SELECT id, type FROM sp_chapter_material
      WHERE id IN (${materialIds.map(id => `'${id}'`).join(',')})
      AND state = 1
    `);
    
    // 3. 创建资料类型映射 {materialId: 'video' | 'document'}
    const materialTypeMap = new Map();
    materials.forEach(m => {
      if (m && m.id) {
        let type = (m.type || '').toLowerCase().trim();
        // 去掉点号（如果类型是 .mp4 这样的格式）
        if (type.startsWith('.')) {
          type = type.slice(1);
        }
        // 如果类型为空，尝试从 file_url 中提取
        if (!type && m.file_url) {
          const parts = m.file_url.split('.');
          type = parts.length > 1 ? parts.pop().toLowerCase() : '';
        }
        const category = videoTypes.has(type) ? 'video' : 'document';
        materialTypeMap.set(m.id, category);
      }
    });
    
    // 4. 查询学习记录（串行）
    const learningRecords = await db._evalSync(`
      SELECT sp_chapter_material_id, learning_status FROM sp_students_material_record
      WHERE sp_students_id = '${studentId}'
      AND sp_course_id = '${courseId}'
      AND state = 1
    `);
    
    // 5. 创建已完成的资料ID集合
    const completedMaterialIds = new Set(
      learningRecords
        .filter(r => r.learning_status === 2) // learning_status = 2 表示已完成
        .map(r => r.sp_chapter_material_id)
    );
    
    // 6. 统计数据
    let totalVideos = 0;
    let completedVideos = 0;
    let totalDocuments = 0;
    let completedDocuments = 0;
    
    // 遍历所有资料关联关系进行统计
    materialRelations.forEach(relation => {
      const materialId = relation.sp_chapter_material_id;
      const materialType = materialTypeMap.get(materialId);
      
      if (!materialType) return; // 资料不存在或已删除
      
      const isCompleted = completedMaterialIds.has(materialId);
      
      if (materialType === 'video') {
        totalVideos++;
        if (isCompleted) completedVideos++;
      } else {
        totalDocuments++;
        if (isCompleted) completedDocuments++;
      }
    });
    
    return {
      totalVideos,
      completedVideos,
      totalDocuments,
      completedDocuments,
      videoProgress: totalVideos > 0 ? +(completedVideos / totalVideos * 100).toFixed(2) : 0,
      documentProgress: totalDocuments > 0 ? +(completedDocuments / totalDocuments * 100).toFixed(2) : 0
    };
    
  } catch (error) {
    console.error('获取学生资料统计失败:', error);
    throw error;
  }
}

// 导出方法
exports.saveStudentCourseProgress = saveStudentCourseProgress;
exports.getStudentMaterialStats = getStudentMaterialStats;
return exports;
};

module.exports = chapterProgress;
