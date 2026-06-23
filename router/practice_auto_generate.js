const axios = require('axios');
const path = require('path');
const { isStageUnlocked } = require('../utils/practiceStageHelper');

// SQL字符串转义函数 - 防止SQL注入和语法错误
// 注意：SQLHelper.js会根据是否包含双引号来选择包裹方式：
// - 如果包含双引号，用单引号包裹
// - 如果不包含双引号，用双引号包裹
// 因此：
// - 如果字符串包含双引号，我们需要转义单引号（因为会用单引号包裹）
// - 如果字符串不包含双引号，单引号不需要转义（因为会用双引号包裹）
function escapeSQLString(str) {
    if (!str) return '';
    if (typeof str !== 'string') {
        str = String(str);
    }
    
    // 增强的SQL转义逻辑，无论是否包含双引号，都对所有特殊字符进行适当转义
    // 首先转义反斜杠
    let escaped = str.replace(/\\/g, '\\\\');
    
    // 转义单引号（无论是否包含双引号，都需要转义单引号）
    escaped = escaped.replace(/'/g, "\\'");
    
    // 转义双引号（确保在所有情况下都能正确处理）
    escaped = escaped.replace(/"/g, '\\"');
    
    return escaped;
}

function getPythonUrl() {
    let configObj;
    try {
        if (process.env.NODE_ENV === 'development' || process.env.npm_lifecycle_event === 'dev') {
            configObj = require(path.resolve(__dirname, '../config.development.js'));
        } else {
            configObj = require(path.resolve(__dirname, '../config.js'));
        }
        const url = configObj.PYTHONURL || configObj.pythonUrl || configObj.pythonurl;
        console.log(`当前Python服务地址: ${url} (环境: ${process.env.NODE_ENV || 'production'})`);
        return url;
    } catch (e) {
        console.error('读取pythonUrl失败:', e);
        // 返回默认的生产环境地址作为备用
        console.log('使用默认生产环境Python地址');
        return 'http://123.56.3.98:81/pycqcet';
    }
}

// 固定组卷结构
const PAPER_STRUCTURE = [
    { type: 1, name: '单选题', count: 10, score: 2, difficulty: '基础' },
    { type: 2, name: '判断题', count: 10, score: 3, difficulty: '基础' },
    { type: 3, name: '多选题', count: 2, score: 3, difficulty: '基础' },
    { type: 4, name: '填空题', count: 1, score: 5, difficulty: '基础' },
    { type: 3, name: '多选题', count: 3, score: 3, difficulty: '中等' },
    { type: 4, name: '填空题', count: 2, score: 5, difficulty: '中等' },
    { type: 5, name: '简答题', count: 1, score: 10, difficulty: '中等' },
    { type: 5, name: '简答题', count: 1, score: 10, difficulty: '提高' }
];

// 预生成题目配置（用于批量生成题库）
const PREGENERATE_QUESTIONS_CONFIG = [
    { type: 1, name: '单选题', count: 15, difficulty: '基础' },
    { type: 1, name: '单选题', count: 10, difficulty: '中等' },
    { type: 1, name: '单选题', count: 5, difficulty: '提高' },
    { type: 2, name: '判断题', count: 15, difficulty: '基础' },
    { type: 2, name: '判断题', count: 10, difficulty: '中等' },
    { type: 2, name: '判断题', count: 5, difficulty: '提高' },
    { type: 3, name: '多选题', count: 8, difficulty: '基础' },
    { type: 3, name: '多选题', count: 6, difficulty: '中等' },
    { type: 3, name: '多选题', count: 4, difficulty: '提高' },
    { type: 4, name: '填空题', count: 6, difficulty: '基础' },
    { type: 4, name: '填空题', count: 4, difficulty: '中等' },
    { type: 4, name: '填空题', count: 2, difficulty: '提高' },
    { type: 5, name: '简答题', count: 4, difficulty: '基础' },
    { type: 5, name: '简答题', count: 3, difficulty: '中等' },
    { type: 5, name: '简答题', count: 2, difficulty: '提高' }
];

// 安全化题目对象 - 转义所有可能包含特殊字符的字段
function sanitizeTopicForSQL(topic) {
    const sanitized = { ...topic };
    
    // 使用escapeSQLString转义所有文本字段
    // 这样可以确保单引号被正确转义，配合SQLHelper.js的逻辑
    
    // 转义题干
    if (sanitized.question) {
        sanitized.question = escapeSQLString(sanitized.question);
    }
    
    // 转义答案
    if (sanitized.answer) {
        sanitized.answer = escapeSQLString(sanitized.answer);
    }
    
    // 转义解析
    if (sanitized.analysis) {
        sanitized.analysis = escapeSQLString(sanitized.analysis);
    }
    
    // 转义答案评论
    if (sanitized.answer_comment) {
        sanitized.answer_comment = escapeSQLString(sanitized.answer_comment);
    }
    
    // 转义知识点
    if (sanitized.knowledge_points && typeof sanitized.knowledge_points === 'string') {
        sanitized.knowledge_points = escapeSQLString(sanitized.knowledge_points);
    }
    
    return sanitized;
}

// 将总数拆分为不超过maxPerChunk的块
function splitIntoChunks(count, maxPerChunk = 5) {
    if (count <= 0) return [];
    if (count <= maxPerChunk) return [count];

    const chunks = [];
    let remaining = count;

    while (remaining > 0) {
        const chunkSize = Math.min(remaining, maxPerChunk);
        chunks.push(chunkSize);
        remaining -= chunkSize;
    }

    return chunks;
}

// 构建知识点层级信息
async function buildKnowledgePointsHierarchy(chapterId, models) {
    try {
        const knowledgePoints = [];

        // 从当前章节开始向上查找父级章节
        let currentChapterId = chapterId;
        let visitedChapters = new Set(); // 防止无限循环

        while (currentChapterId && !visitedChapters.has(currentChapterId)) {
            visitedChapters.add(currentChapterId);

            const chapter = await models.sp_chapter.findSync({ id: currentChapterId });
            if (!chapter) break;

            knowledgePoints.unshift(chapter.name); // 添加到数组开头，保持从上到下的顺序

            // 继续查找父级章节
            currentChapterId = chapter.parent_id;
        }

        // 如果有多个层级，返回除了最后一个（当前章节）之外的所有层级
        // 如果只有一个层级，返回空字符串
        if (knowledgePoints.length > 1) {
            return knowledgePoints.slice(0, -1).join('、');
        }

        return '';
    } catch (error) {
        console.error('构建知识点层级信息失败:', error);
        return '';
    }
}

// 发送单个AI生成请求的封装函数 - 异步接口版本
// 🚀 使用新的异步出题API，支持实时进度查询
async function sendAIRequest(requestMeta, token, pythonUrl, maxRetries = 2) {
    let lastError;

    for (let attempt = 1; attempt <= maxRetries + 1; attempt++) {
        try {
            console.log(`提交异步AI出题任务: ${requestMeta.chapterName} ${requestMeta.typeName} ${requestMeta.topicNum}道题 ${attempt > 1 ? `(第${attempt}次尝试)` : ''}`);

            // 步骤1: 提交异步出题任务
            const submitResponse = await axios.post(`${pythonUrl}/v1/createTopicAsync`, {
                type: requestMeta.type,
                topicNum: requestMeta.topicNum,
                spCourseId: requestMeta.spCourseId,
                courseId: requestMeta.spCourseId,
                user: requestMeta.user,
                spChapterId: requestMeta.spChapterId,
                level: requestMeta.level,
                knowledgePoints: requestMeta.knowledgePoints,
                scenario: 0,
                promptText: requestMeta.promptText,
                spCourseName: requestMeta.spCourseName,
                unitId: requestMeta.unitId
            }, {
                timeout: 30000, // 提交任务30秒超时
                headers: {
                    'Content-Type': 'application/json',
                    'token': token,
                    'Authorization': `Bearer ${token}`
                },
                // 连接池优化
                maxContentLength: Infinity,
                maxBodyLength: Infinity,
                httpAgent: new (require('http').Agent)({
                    keepAlive: true,
                    maxSockets: 10,
                    maxFreeSockets: 5,
                    timeout: 30000
                })
            });

            if (submitResponse.data && submitResponse.data.code !== 200) {
                throw new Error(submitResponse.data.message || '提交任务失败');
            }

            const { task_id } = submitResponse.data.data;
            if (!task_id) {
                throw new Error('未获取到任务ID');
            }

            console.log(`任务已提交，task_id: ${task_id}`);

            // 步骤2: 轮询任务状态
            const pollResult = await pollTopicStatus(task_id, pythonUrl, token);

            if (pollResult.status === 'completed' && pollResult.result) {
                let questions = pollResult.result.data || [];

                // 防御性截断：如果AI返回的题目数量超过期望数量，进行截断
                if (questions.length > requestMeta.topicNum) {
                    console.warn(`AI返回题目数量超额: ${requestMeta.chapterName} ${requestMeta.typeName} 期望${requestMeta.topicNum}道，实际返回${questions.length}道，进行截断处理`);
                    questions = questions.slice(0, requestMeta.topicNum);
                }

                console.log(`AI异步出题完成: ${requestMeta.chapterName} ${requestMeta.typeName} 返回${questions.length}道题（期望${requestMeta.topicNum}道）`);

                return {
                    success: true,
                    requestMeta,
                    questions,
                    truncated: questions.length < (pollResult.result.data?.length || 0),
                    attempts: attempt
                };
            } else {
                throw new Error(pollResult.error || '出题任务失败');
            }

        } catch (error) {
            lastError = error;
            const errorMsg = error.message || '未知错误';

            // 详细错误诊断
            let errorDetail = errorMsg;
            if (error.code === 'ECONNABORTED') {
                errorDetail = '请求超时';
            } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
                errorDetail = `网络连接失败: ${error.code}`;
            } else if (error.response) {
                errorDetail = `服务器错误 ${error.response.status}: ${error.response.data?.message || error.response.statusText}`;
            }

            console.warn(`AI异步出题失败 (第${attempt}次): ${requestMeta.chapterName} ${requestMeta.typeName} ${requestMeta.topicNum}道题 - ${errorDetail}`);

            // 如果不是最后一次尝试，进行指数退避重试
            if (attempt <= maxRetries) {
                const delay = Math.pow(2, attempt - 1) * 2000; // 2秒、4秒、8秒...
                console.log(`等待${delay}ms后重试...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }

            // 所有重试都失败了
            console.error(`AI异步出题最终失败: ${requestMeta.chapterName} ${requestMeta.typeName} ${requestMeta.topicNum}道题 (尝试${attempt}次) - ${errorDetail}`);
            return {
                success: false,
                requestMeta,
                error: errorDetail,
                questions: [],
                attempts: attempt
            };
        }
    }
}

// 清理失败的练习记录 - 软删除 sp_practice 和 practice_topic
async function cleanupFailedPractice(practiceId, insertedTopicIds, models) {
    try {
        console.log('开始回滚 practice:', practiceId, '插入的题目数量:', insertedTopicIds.length);

        // 软删除 practice_topic 关联条目
        try {
            await models.practice_topic.removeSync({ sp_practice_id: practiceId });
            console.log('practice_topic 已逻辑删除');
        } catch (e) {
            console.warn('practice_topic 删除失败，尝试软更新', e.message);
            try {
                await models.practice_topic.updateSync(
                    { sp_practice_id: practiceId },
                    { state: 0 }
                );
            } catch (e2) {
                console.error('practice_topic 软更新也失败:', e2.message);
            }
        }

        // 删除 sp_practice 记录.txt（逻辑删除）
        try {
            console.log('准备删除 sp_practice:', practiceId);
            const removeResult = await models.sp_practice.removeSync({ id: practiceId });
            console.log('sp_practice 删除结果:', removeResult);
            console.log('sp_practice 已逻辑删除');

            // 验证删除结果
            const checkAfter = await models.sp_practice.findSync({ id: practiceId });
            console.log('删除后查询结果:', checkAfter ? { id: checkAfter.id, state: checkAfter.state, status: checkAfter.status } : '记录不存在');
        } catch (e) {
            console.warn('sp_practice 删除失败:', e.message);
            // 如果删除失败，尝试标记为失败状态
            try {
                console.log('尝试软删除 sp_practice...');
                await models.sp_practice.updateSync(
                    { id: practiceId },
                    {
                        state: 0, // 逻辑删除
                        status: 3, // 失败状态
                        generation_message: '生成失败',
                        generation_end_time: Date.now()
                    }
                );
                console.log('sp_practice 已标记为失败并逻辑删除');
            } catch (e2) {
                console.error('sp_practice 标记失败也失败:', e2.message);
            }
        }

        // 审计日志
        console.log('回滚完成，插入的题目IDs:', insertedTopicIds);
    } catch (cleanupErr) {
        console.error('回滚过程中发生错误', cleanupErr);
    }
}

// 轮询异步出题任务状态 - 增强版错误处理和重试机制
async function pollTopicStatus(taskId, pythonUrl, token) {
    const maxWaitTime = 300000; // 5分钟最大等待时间
    const pollInterval = 3000; // 3秒轮询一次（稍微增加间隔）
    const startTime = Date.now();
    let consecutiveFailures = 0; // 连续失败次数
    const maxConsecutiveFailures = 5; // 最多允许5次连续失败

    console.log(`🚀 开始轮询任务状态: ${taskId} (最长等待${Math.round(maxWaitTime/1000)}秒)`);

    while (Date.now() - startTime < maxWaitTime) {
        try {
            const statusResponse = await axios.get(`${pythonUrl}/v1/topic/${taskId}/status`, {
                timeout: 15000, // 增加到15秒查询超时
                headers: {
                    'token': token,
                    'Authorization': `Bearer ${token}`
                },
                httpAgent: new (require('http').Agent)({
                    keepAlive: true,
                    maxSockets: 5, // 减少并发连接数
                    maxFreeSockets: 2
                })
            });

            // 成功查询，重置连续失败计数
            consecutiveFailures = 0;

            // 检查HTTP状态码和响应数据
            if (statusResponse.status === 200 && statusResponse.data) {
                // 🔍 调试：打印完整响应数据结构
                console.log(`🔍 状态查询响应 [${taskId}]:`, JSON.stringify(statusResponse.data, null, 2));

                const responseData = statusResponse.data.data || statusResponse.data;
                const { status, progress, result, error } = responseData;

                if (!status) {
                    console.warn(`⚠️ 任务状态为空 [${taskId}]，响应数据:`, JSON.stringify(responseData, null, 2));
                    await new Promise(resolve => setTimeout(resolve, pollInterval));
                    continue;
                }

                console.log(`📊 任务状态更新 [${taskId}]: ${status}, 进度: ${progress || 0}%`);

                if (status === 'completed') {
                    console.log(`✅ 任务完成 [${taskId}]: 获取到 ${result?.data?.length || 0} 道题目`);
                    return { status, progress: progress || 100, result, error: null };
                } else if (status === 'error' || status === 'timeout') {
                    console.error(`❌ 任务失败 [${taskId}]: ${error || '未知错误'}`);
                    return { status, progress: progress || 0, result: null, error: error || '出题任务失败' };
                }
                // 继续轮询 queued/processing 状态

            } else {
                console.warn(`⚠️ 服务器返回异常响应 [${taskId}]: HTTP ${statusResponse.status}, 数据: ${JSON.stringify(statusResponse.data).substring(0, 100)}`);
                // 服务器返回错误，但不算网络失败
            }

        } catch (error) {
            consecutiveFailures++;

            // 🔧 详细的错误诊断，区分不同错误类型
            let errorDetail = error.message || '未知错误';
            let isNetworkError = false;

            if (error.code === 'ECONNABORTED') {
                errorDetail = `查询超时 (15秒)`;
                isNetworkError = true;
            } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
                errorDetail = `网络连接失败: ${error.code}`;
                isNetworkError = true;
            } else if (error.response) {
                errorDetail = `服务器错误 ${error.response.status}: ${error.response.data?.message || error.response.statusText}`;
                isNetworkError = false; // 服务器响应了，只是返回错误
            } else if (error.request) {
                errorDetail = `网络请求失败: ${error.code || '无响应'}`;
                isNetworkError = true;
            }

            if (isNetworkError) {
                console.warn(`🌐 网络错误 [${taskId}] (${consecutiveFailures}/${maxConsecutiveFailures}): ${errorDetail}`);
            } else {
                console.warn(`⚠️ 服务器错误 [${taskId}]: ${errorDetail}`);
            }

            // 如果连续失败太多，提前终止
            if (consecutiveFailures >= maxConsecutiveFailures) {
                console.error(`💥 连续失败次数过多 [${taskId}] (${consecutiveFailures}次)，终止轮询`);
                return {
                    status: 'error',
                    progress: 0,
                    result: null,
                    error: `连续查询失败 ${consecutiveFailures} 次: ${errorDetail}`
                };
            }

            // 网络错误时短暂等待后重试
        }

        // 等待后继续轮询
        await new Promise(resolve => setTimeout(resolve, pollInterval));
    }

    // 总超时
    const elapsedMinutes = Math.round((Date.now() - startTime) / 60000);
    console.error(`⏰ 轮询总超时 [${taskId}]: 等待了 ${elapsedMinutes} 分钟`);
    return {
        status: 'timeout',
        progress: 0,
        result: null,
        error: `轮询超时 (${elapsedMinutes}分钟)`
    };
}

// 发送请求并在题目不足时自动重试补生成
async function sendRequestsWithRetries(requestMetas, token, pythonUrl, maxRetries = 2, shortageThreshold = 2) {
    let currentMetas = [...requestMetas];
    const allQuestions = [];
    const retryStats = new Map(); // 记录每个请求的重试统计

    for (let retryCount = 0; retryCount <= maxRetries && currentMetas.length > 0; retryCount++) {
        if (retryCount > 0) {
            console.log(`第${retryCount}轮重试，开始补生成${currentMetas.length}个请求...`);
            // 指数退避延迟
            const delay = Math.pow(2, retryCount - 1) * 1000;
            await new Promise(resolve => setTimeout(resolve, delay));
        }

        console.log(`并发发送${currentMetas.length}个AI生成请求...`);

        // 🚀 完全异步处理：每个请求完全独立，避免任何阻塞
        const responses = [];
        let completedCount = 0;
        const totalRequests = currentMetas.length;

        console.log(`开始完全异步处理 ${totalRequests} 个AI请求...`);

        // 为每个请求创建完全独立的异步处理
        for (let i = 0; i < currentMetas.length; i++) {
            const meta = currentMetas[i];
            const requestIndex = i + 1;

            // 使用setImmediate确保每个请求都是独立的异步任务
            setImmediate(async () => {
                try {
                    console.log(`启动异步请求 ${requestIndex}/${totalRequests}: ${meta.chapterName} ${meta.typeName} ${meta.topicNum}道题`);

                    const result = await sendAIRequest(meta, token, pythonUrl, 1);

                    // 成功时记录结果
                    responses.push(result);
                    completedCount++;
                    console.log(`✅ 请求 ${requestIndex} 成功完成: ${meta.chapterName} ${meta.typeName} (${completedCount}/${totalRequests})`);

                } catch (error) {
                    console.error(`❌ 请求 ${requestIndex} 失败: ${meta.chapterName} ${meta.typeName} - ${error.message}`);

                    // 失败时也记录结果
                    const failedResult = {
                        success: false,
                        requestMeta: meta,
                        error: error.message,
                        questions: [],
                        attempts: 1
                    };
                    responses.push(failedResult);
                    completedCount++;
                }
            });

            // 请求间微小延迟，避免瞬间启动过多请求
            if (i < currentMetas.length - 1) {
                await new Promise(resolve => setTimeout(resolve, 50)); // 50ms间隔
            }
        }

        // 等待所有请求完成或超时
        const maxWaitTime = 15 * 60 * 1000; // 15分钟超时
        const startTime = Date.now();
        const checkInterval = 1000; // 每秒检查一次

        console.log('等待所有异步请求完成...');

        while (completedCount < totalRequests && (Date.now() - startTime) < maxWaitTime) {
            await new Promise(resolve => setTimeout(resolve, checkInterval));

            const elapsedSeconds = Math.round((Date.now() - startTime) / 1000);
            if (completedCount < totalRequests) {
                console.log(`等待中... 已完成 ${completedCount}/${totalRequests} 个请求，耗时 ${elapsedSeconds}秒`);
            }
        }

        // 检查是否所有请求都完成了
        if (completedCount < totalRequests) {
            const timeoutSeconds = Math.round(maxWaitTime / 1000);
            console.error(`❌ 异步处理超时: 期望 ${totalRequests} 个请求，实际完成 ${completedCount} 个，等待时间 ${timeoutSeconds}秒`);

            // 为超时未完成的请求创建失败结果
            for (let i = completedCount; i < totalRequests; i++) {
                const meta = currentMetas[i];
                responses.push({
                    success: false,
                    requestMeta: meta,
                    error: `异步处理超时 (${timeoutSeconds}秒)`,
                    questions: [],
                    attempts: 1
                });
            }
        } else {
            const totalTime = Math.round((Date.now() - startTime) / 1000);
            console.log(`✅ 所有异步请求处理完成: ${completedCount}/${totalRequests} 个请求，耗时 ${totalTime}秒`);
        }

        console.log('所有请求已完成');

        // 重置下轮需要重试的请求
        const nextRetryMetas = [];

        for (const response of responses) {
            const { requestMeta, questions, success, error, truncated } = response;

            if (!success) {
                // 请求失败，记录错误但不重试（网络或接口错误通常无法通过重试解决）
                console.warn(`请求失败且不重试: ${requestMeta.chapterName} ${requestMeta.typeName} - ${error}`);
                allQuestions.push({
                    requestMeta,
                    questions: [],
                    error: error,
                    validCount: 0,
                    retries: retryCount,
                    truncated: false
                });
                continue;
            }

            // 统计有效题目数（已通过截断处理）
            const validCount = questions.length;

            // 初始化重试统计
            if (!retryStats.has(requestMeta.chapterId + '_' + requestMeta.type)) {
                retryStats.set(requestMeta.chapterId + '_' + requestMeta.type, {
                    totalRequested: 0,
                    totalReceived: 0,
                    retries: 0
                });
            }
            const stats = retryStats.get(requestMeta.chapterId + '_' + requestMeta.type);
            stats.totalRequested += requestMeta.topicNum;
            stats.totalReceived += validCount;
            stats.retries = retryCount;

            const shortage = requestMeta.topicNum - validCount;

            if (shortage >= shortageThreshold) {
                // 缺口较大，需要重试
                console.log(`题目不足需要重试: ${requestMeta.chapterName} ${requestMeta.typeName} 期望${requestMeta.topicNum}道，实际${validCount}道，缺口${shortage}≥${shortageThreshold}`);

                // 将缺口拆分并添加到下轮重试列表
                const shortageChunks = splitIntoChunks(shortage);
                for (const chunkSize of shortageChunks) {
                    nextRetryMetas.push({
                        ...requestMeta,
                        topicNum: chunkSize,
                        isRetry: true,
                        originalShortage: shortage
                    });
                }
            } else if (shortage > 0) {
                // 缺口较小，记录警告但不重试
                console.warn(`题目略有不足但不重试: ${requestMeta.chapterName} ${requestMeta.typeName} 期望${requestMeta.topicNum}道，实际${validCount}道，缺口${shortage}<${shortageThreshold}`);
            } else {
                console.log(`题目数量充足: ${requestMeta.chapterName} ${requestMeta.typeName} 期望${requestMeta.topicNum}道，实际${validCount}道`);
            }

            // 保存本次请求的结果
            allQuestions.push({
                requestMeta,
                questions,
                validCount,
                retries: retryCount,
                shortage: Math.max(0, shortage)
            });
        }

        // 准备下一轮重试
        currentMetas = nextRetryMetas;

        if (currentMetas.length > 0) {
            console.log(`还有${currentMetas.length}个请求需要重试...`);
        } else {
            console.log('所有请求已完成，无需继续重试');
        }
    }

    // 如果还有未完成的请求，记录最终失败
    if (currentMetas.length > 0) {
        console.error(`重试${maxRetries}次后仍有${currentMetas.length}个请求未完成`);
        for (const meta of currentMetas) {
            allQuestions.push({
                requestMeta: meta,
                questions: [],
                validCount: 0,
                retries: maxRetries + 1,
                shortage: meta.topicNum,
                error: `重试${maxRetries}次后仍失败`
            });
        }
    }

    // 按章节和题型合并结果
    const mergedResults = new Map();

    for (const result of allQuestions) {
        const key = `${result.requestMeta.chapterId}_${result.requestMeta.type}`;
        if (!mergedResults.has(key)) {
            mergedResults.set(key, {
                chapterId: result.requestMeta.chapterId,
                chapterName: result.requestMeta.chapterName,
                type: result.requestMeta.type,
                typeName: result.requestMeta.typeName,
                totalRequested: 0,
                totalReceived: 0,
                totalRetries: 0,
                allQuestions: [],
                errors: []
            });
        }

        const merged = mergedResults.get(key);
        merged.totalRequested += result.requestMeta.topicNum;
        merged.totalReceived += result.validCount;
        merged.totalRetries = Math.max(merged.totalRetries, result.retries);
        merged.allQuestions.push(...result.questions);

        if (result.error) {
            merged.errors.push(result.error);
        }
    }

    return {
        results: Array.from(mergedResults.values()),
        retryStats: Array.from(retryStats.entries()).map(([key, stats]) => ({ key, ...stats }))
    };
}

// 参考 TopicDialog.js 的选项标准化函数
function normalizeOptionsLev(question, type) {
    const typeValue = typeof type === 'number' ? type : parseInt(type, 10);
    // 填空题和简答题不需要选项
    if (typeValue === 4 || typeValue === 5) {
        return '';
    }
    // 判断题固定为正确/错误
    if (typeValue === 2) {
        return JSON.stringify(["正确", "错误"]);
    }

    let options = [];

    // 优先使用 options_lev，其次使用 optionArr
    if (Array.isArray(question.options_lev)) {
        options = question.options_lev;
    } else if (typeof question.options_lev === 'string' && question.options_lev.trim()) {
        try {
            const parsed = JSON.parse(question.options_lev);
            if (Array.isArray(parsed)) options = parsed;
        } catch (e) {
            // 非 JSON 字符串，尝试用分号或逗号拆分
            options = question.options_lev.split(/[;,]\s*/).filter(Boolean);
        }
    } else if (Array.isArray(question.optionArr)) {
        options = question.optionArr;
    }
    // 统一转成 ["A、xxx","B、yyy", ...] 格式
    // 注意：不要在这里转义，JSON.stringify会自动处理特殊字符
    if (options.length > 0) {
        const normalized = options.map((opt, idx) => {
            const letter = String.fromCharCode(65 + idx);
            let text = typeof opt === 'string' ? opt : (opt?.text || '');
            
            // 若已经包含前缀如 "A、" 则避免重复
            if (text.startsWith(`${letter}、`) || text.startsWith(`${letter}.`) || text.startsWith(`${letter} `)) {
                return text.replace(/^([A-Z])[、\.\s]/, `${letter}、`);
            }
            return `${letter}、${text}`;
        });
        return JSON.stringify(normalized);
    }
    // 如果没有选项，根据题型返回默认格式
    if (typeValue === 1) {
        // 单选题默认4个选项
        return JSON.stringify(["A、选项A", "B、选项B", "C、选项C", "D、选项D"]);
    } else if (typeValue === 3) {
        // 多选题默认5个选项
        return JSON.stringify(["A、选项A", "B、选项B", "C、选项C", "D、选项D", "E、选项E"]);
    }
    return JSON.stringify([]);
}

const PROMPT_TEMPLATES = {
    1: (course, chapter, count, difficulty, knowledgePoints = '') =>
        `你是一个资深的《${course}》课程专家，请按照以下要求帮我出题：

一、题目要求：
1. 题型：单项选择题
2. 知识点归属：${knowledgePoints}，具体知识点：${chapter}
3. 难易度：${difficulty}
4. 题目数量：${count}道

二、输出要求：
1. 输出内容必须包括：题目、参考答案、解析
2. 题目数量必须严格等于${count}道
3. 以JSON格式输出
4. 题目内容必须与考察知识点紧密相关
5. 题目难度必须符合${difficulty}的要求
6. 输出格式示例：
[
  {
    "question": "题干信息",
    "optionArr": ["A、选项A内容", "B、选项B内容", "C、选项C内容", "D、选项D内容"],
    "answer": "A",
    "answer_comment": "选项A内容",
    "analysis": "解析内容",
    "type": "1"
  }
]
7. 每个题目必须有且仅有4个选项
8. 答案必须是选项字母（如A、B等）加上正确选项`,
    2: (course, chapter, count, difficulty, knowledgePoints = '') =>
        `你是一个资深的《${course}》课程专家，请按照以下要求帮我出题：

一、题目要求：
1. 题型：判断题
2. 知识点归属：${knowledgePoints}，具体知识点：${chapter}
3. 难易度：${difficulty}
4. 题目数量：${count}道

二、输出要求：
1. 输出内容必须包括：题目、参考答案、解析
2. 题目数量必须严格等于${count}道
3. 以JSON格式输出
4. 题目内容必须与考察知识点紧密相关
5. 题目难度必须符合${difficulty}的要求
6. 输出格式示例：
[
  {
    "question": "题干信息",
    "optionArr": ["正确", "错误"],
    "answer": "正确/错误",
    "analysis": "解析内容",
    "type": "2"
  }
]
7. 答案必须是"正确"或"错误"`,
    3: (course, chapter, count, difficulty, knowledgePoints = '') =>
        `你是一个资深的《${course}》课程专家，请按照以下要求帮我出题：
1. 请为我生成 ${count} 道多项选择题，
2. 知识点归属：${knowledgePoints}，具体知识点：${chapter}，题目难度设定为 [${difficulty}]。
3. 每道题需包含至少 4 个选项，且正确答案数量大于 1 项。
4. 输出内容请采用 JSON 格式，包含题目、参考答案、解析和题型标识（固定为 "3" 代表多选题），
5. 格式示例如下：
[
{
"question": "题干信息",
"optionArr": ["A、选项 1", "B、选项 2", "C、选项 3", "D、选项 4"],
"answer": "A;B",
"answer_comment": "选项 1;选项 2",
"analysis": "解析内容",
"type": "3"
}
]`,
    4: (course, chapter, count, difficulty, knowledgePoints = '') =>
        `你是一个资深的《${course}》课程专家，请按照以下要求帮我出题：

一、题目要求：
1. 题型：填空题
2. 知识点归属：${knowledgePoints}，具体知识点：${chapter}
3. 难易度：${difficulty}
4. 题目数量：${count}道

二、输出要求：
1. 输出内容必须包括：题目、参考答案、解析
2. 题目数量必须严格等于${count}道
3. 以JSON格式输出
4. 题目内容必须与考察知识点紧密相关
5. 题目难度必须符合${difficulty}的要求
6. 输出格式示例（answer如果有多个，用英文的分号隔开）：
[
  {
    "question": "题干信息",
    "answer": ["正确答案"],
    "answer_comment": "顺序/乱序",
    "analysis": "解析内容",
    "type": "4"
  }
]
7. 填空的位置用_______代替`,
    5: (course, chapter, count, difficulty, knowledgePoints = '') =>
        `你是一个资深的《${course}》课程专家，请按照以下要求帮我出题：

一、题目要求：
1. 题型：简答题
2. 知识点归属：${knowledgePoints}，具体知识点：${chapter}
3. 难易度：${difficulty}
4. 题目数量：${count}道

二、输出要求：
1. 输出内容必须包括：题干、标准答案、答案解析
2. 题目数量必须严格等于${count}道
3. 以JSON数组格式输出
4. 题目内容必须与考察知识点紧密相关
5. 题目难度必须符合${difficulty}的要求
6. type字段为5`
};

function validateAIQuestion(q, type) {
    if (!q || typeof q !== 'object') {
        console.log('校验失败: 题目不是对象', q);
        return false;
    }
    if (!q.question || typeof q.question !== 'string' || !q.question.trim()) {
        console.log('校验失败: 题干为空', q.question);
        return false;
    }
    // 对于简答题，答案可能是对象格式，需要特殊处理
    if (type === 5) {
        // 简答题答案处理逻辑在下面
    } else {
        // 其他题型的答案必须是字符串
        if (!q.answer || typeof q.answer !== 'string' || !q.answer.trim()) {
            console.log('校验失败: 答案为空', q.answer);
            return false;
        }
    }
    if (![1,2,3,4,5].includes(type)) {
        console.log('校验失败: 题型错误', type);
        return false;
    }

    // 放宽校验规则，适配AI接口实际返回格式
    if (type === 1) { // 单选
        let opts = q.options_lev;
        if (typeof opts === 'string') {
            try { opts = JSON.parse(opts); }
            catch {
                console.log('校验失败: 选项JSON解析失败', opts);
                return false;
            }
        }
        // 如果选项为空，跳过选项校验
        if (Array.isArray(opts) && opts.length > 0) {
            if (opts.length !== 4) {
                console.log('校验失败: 单选题选项数量不是4个', opts);
                return false;
            }
        }
        if (!['A','B','C','D'].includes(q.answer.trim())) {
            console.log('校验失败: 单选题答案格式错误', q.answer);
            return false;
        }
    }
    if (type === 2) { // 判断
        let opts = q.options_lev;
        if (typeof opts === 'string') {
            try { opts = JSON.parse(opts); }
            catch {
                console.log('校验失败: 选项JSON解析失败', opts);
                return false;
            }
        }
        // 如果选项为空，跳过选项校验
        if (Array.isArray(opts) && opts.length > 0) {
            if (opts.length !== 2) {
                console.log('校验失败: 判断题选项数量不是2个', opts);
                return false;
            }
        }
        if (!['正确','错误'].includes(q.answer.trim())) {
            console.log('校验失败: 判断题答案格式错误', q.answer);
            return false;
        }
    }
    if (type === 3) { // 多选
        let opts = q.options_lev;
        if (typeof opts === 'string') {
            try { opts = JSON.parse(opts); }
            catch {
                console.log('校验失败: 选项JSON解析失败', opts);
                return false;
            }
        }
        // 如果选项为空，跳过选项校验
        if (Array.isArray(opts) && opts.length > 0) {
            if (opts.length < 4) {
                console.log('校验失败: 多选题选项数量不足', opts);
                return false;
            }
        }
        // 校验答案格式：分号分隔的字母
        const answers = q.answer.split(';');
        if (!answers.every(a => /^[A-Z]$/.test(a.trim()))) {
            console.log('校验失败: 多选题答案格式错误', q.answer);
            return false;
        }
    }
    if (type === 4) { // 填空
        if (!q.answer || !q.answer.trim()) {
            console.log('校验失败: 填空题答案为空', q.answer);
            return false;
        }
    }
    if (type === 5) { // 简答
        // 只保留"答案分"作为最终答案
        let answerText = q.answer;
        console.log('简答题原始答案:', q.answer);
        console.log('简答题答案类型:', typeof q.answer);

        if (typeof q.answer === 'object' && q.answer !== null) {
            console.log('简答题答案对象内容:', q.answer);
            if (q.answer['答案分']) {
                answerText = q.answer['答案分'];
                console.log('提取的答案分:', answerText);
            } else {
                answerText = JSON.stringify(q.answer);
                console.log('转换为JSON字符串:', answerText);
            }
            q.answer = answerText;
        }

        console.log('最终答案文本:', answerText);
        console.log('答案文本长度:', answerText ? answerText.length : 0);
        console.log('答案文本trim后长度:', answerText ? answerText.trim().length : 0);

        if (!answerText || !answerText.trim()) {
            console.log('校验失败: 简答题答案为空', q.answer);
            return false;
        }
    }
    return true;
}

// 更新进度的辅助函数
async function updateGenerationProgress(practiceId, progress, message, models) {
    try {
        console.log(`准备更新进度，练习ID: ${practiceId}, 进度: ${progress}%, 消息: ${message}`);
        
        // 先查询当前记录确认存在
        const currentRecord = await models.sp_practice.findSync({ id: practiceId });
        // console.log('当前记录查询结果:', currentRecord);
        
        if (!currentRecord || currentRecord.errorMsg || currentRecord.nodata) {
            console.error('无法找到练习记录，无法更新进度');
            return;
        }
        
        const updateResult = await models.sp_practice.updateSync(
            { id: practiceId },  // 查询条件
            {                    // 更新数据
                generation_progress: progress,
                generation_message: message
            }
        );
        
        // console.log('进度更新结果:', updateResult);
        console.log(`更新进度: ${progress}% - ${message}`);
        
        // 更新后再次查询确认更新成功
        const updatedRecord = await models.sp_practice.findSync({ id: practiceId });
        console.log('更新后的记录:', {
            id: updatedRecord?.id,
            generation_progress: updatedRecord?.generation_progress,
            generation_message: updatedRecord?.generation_message
        });
        
    } catch (error) {
        console.error('更新进度失败:', error);
        console.error('错误详情:', error.stack);
    }
}

// 难度等级映射：level (1/2/3) -> difficulty ('基础'/'中等'/'提高')
function getDifficultyByLevel(level) {
    const levelMap = {
        1: '基础',
        2: '中等',
        3: '提高'
    };
    return levelMap[level] || '基础';
}

// 从数据库配置获取题型结构
async function getQuestionStructureFromConfig(models, courseId, level) {
    try {
        // 查询课程的自主练习配置
        const config = await models.sp_course_self_practice_config.findSync({
            sp_course_id: courseId,
            level: level
        });

        if (!config || config.errorMsg || config.nodata) {
            // 如果没有配置，使用默认值
            console.warn(`课程${courseId} level${level}未找到配置，使用默认题型结构`);
            return getDefaultQuestionStructure(level);
        }

        // 构建题型结构
        const questionStructure = [];
        const questionTypes = [
            { type: 1, name: '单选题', defaultScore: 2 },
            { type: 2, name: '判断题', defaultScore: 3 },
            { type: 3, name: '多选题', defaultScore: 3 },
            { type: 4, name: '填空题', defaultScore: 5 },
            { type: 5, name: '简答题', defaultScore: 10 }
        ];

        for (const qt of questionTypes) {
            const count = config[`type_${qt.type}_count`] || 0;
            const score = config[`type_${qt.type}_score`] || qt.defaultScore;

            if (count > 0) {
                questionStructure.push({
                    type: qt.type,
                    count: count,
                    score: score,
                    name: qt.name
                });
            }
        }

        // 如果配置中没有启用任何题型，使用默认配置
        if (questionStructure.length === 0) {
            console.warn(`课程${courseId} level${level}配置中没有启用任何题型，使用默认配置`);
            return getDefaultQuestionStructure(level);
        }

        return questionStructure;

    } catch (error) {
        console.error('获取题型配置失败:', error);
        return getDefaultQuestionStructure(level);
    }
}

// 获取默认题型结构
function getDefaultQuestionStructure(level) {
    // 根据难度等级调整默认题量
    const levelMultipliers = { 1: 1, 2: 0.8, 3: 0.6 };

    const baseStructure = [
        { type: 1, count: 10, score: 2, name: '单选题' },
        { type: 2, count: 10, score: 3, name: '判断题' },
        { type: 3, count: 2, score: 3, name: '多选题' },
        { type: 4, count: 1, score: 5, name: '填空题' },
        { type: 5, count: 1, score: 10, name: '简答题' }
    ];

    const multiplier = levelMultipliers[level] || 1;

    return baseStructure.map(item => ({
        ...item,
        count: Math.max(1, Math.round(item.count * multiplier))
    }));
}

// 异步生成函数 - 简化版：单个章节生成24道题
async function generateQuestionsAsync(practiceId, chapterId, studentId, level, models, $, db, nm, token) {
    // 记录本次会话插入的题目ID，用于失败时审计
    const insertedTopicIds = [];

    try {
        const difficultyLevel = String(level || 1);
        const difficultyName = getDifficultyByLevel(Number(level) || 1);
        console.log(`开始异步生成题目，练习ID: ${practiceId}，章节ID: ${chapterId}，难度等级: ${difficultyLevel} (${difficultyName})`);
        
        // 验证token
        if (!token) {
            console.error('缺少token认证');
            throw new Error('缺少token认证');
        }
        
        // 更新进度：5% - 开始查询章节信息
        await updateGenerationProgress(practiceId, 5, '查询章节信息...', models);
        
        // 查询章节和课程信息
        const chapter = await models.sp_chapter.findSync({ id: chapterId });
        if (!chapter) {
            throw new Error('章节不存在');
        }
        const course = await models.sp_course.findSync({ id: chapter.sp_course_id });
        if (!course) {
            throw new Error('课程不存在');
        }
        
        // 获取正确的unitId（从章节信息中获取）
        const unitId = chapter.unitId;
        if (!unitId) {
            throw new Error('章节unitId缺失');
        }

        console.log(`章节信息: ${chapter.name}，课程: ${course.name}，难度: ${difficultyName}`);

        // 更新进度：10% - 查询学生已完成题目
        await updateGenerationProgress(practiceId, 10, '查询学习记录...', models);

        // 查询学生已完成的题目ID列表
        let completedTopicIds = new Set();
        try {
            const completedTopics = await models.sp_practice_grade.listSync({
                sp_students_id: studentId,
                state: 1 // 只查询未逻辑删除的记录
            });
            completedTopics.forEach(record => {
                if (record.sp_topic_id) {
                    completedTopicIds.add(record.sp_topic_id);
                }
            });
            console.log(`学生${studentId}已完成的题目数量: ${completedTopicIds.size}`);
        } catch (err) {
            console.error('查询学生已完成题目失败:', err);
        }

        // 组卷题目池
        let paperQuestions = [];
        let usedTopicIds = new Set();
        const pythonUrl = getPythonUrl();
        if (!pythonUrl) {
            throw new Error('pythonUrl配置缺失');
        }

        // 从数据库获取题型配置
        const questionStructure = await getQuestionStructureFromConfig(models, chapter.sp_course_id, level);
        const totalTargetQuestions = questionStructure.reduce((sum, item) => sum + item.count, 0);

        console.log(`开始为章节"${chapter.name}"生成${totalTargetQuestions}道题，难度: ${difficultyName}`);

        // 更新进度：20% - 开始收集题目需求
        await updateGenerationProgress(practiceId, 20, '分析题库并收集需求...', models);

        // ========== 第一阶段：收集题库题目和AI生成需求 ==========
        const aiGenerationRequests = [];  // AI生成请求元数据列表（支持拆分）
        const fromLibraryQuestions = [];  // 从题库抽取的题目

        // 构建知识点层级信息
        const knowledgePoints = await buildKnowledgePointsHierarchy(chapterId, models);

        // 为当前章节收集每种题型的题目（5种题型）
        for (let questionType of questionStructure) {
            const { type, count, score, name } = questionType;
            let remain = count;
            let selected = [];

            // 1. 题库优先抽题（从当前章节，匹配难度）
            let topicList = await models.sp_topic.listSync({
                sp_chapter_id: chapterId,
                type,
                lev: difficultyLevel
            });
            topicList = Array.isArray(topicList) ? topicList : [];
            // 排除已用题和学生已完成的题目，限制难度
            topicList = topicList.filter(q => {
                const topicDifficulty = String(q.lev || q.difficulty || '');
                return (
                    !usedTopicIds.has(q.id) &&
                    !completedTopicIds.has(q.id) &&
                    (topicDifficulty === difficultyLevel)
                );
            });
            if (topicList.length > 0) {
                const pick = topicList.slice(0, remain);
                selected = selected.concat(pick);
                pick.forEach(q => usedTopicIds.add(q.id));
                remain -= pick.length;
                console.log(`章节"${chapter.name}" ${name} 从题库抽取${pick.length}道题`);
            }

            // 保存题库题目
            for (let q of selected) {
                fromLibraryQuestions.push({
                    ...q,
                    _score: score,
                    _type: type,
                    _difficulty: difficultyLevel,
                    _chapterName: chapter.name
                });
            }

            // 2. 不足则收集AI生成需求（支持拆分为多个5道以内的请求）
            if (remain > 0) {
                console.log(`章节"${chapter.name}" ${name} 需要AI生成${remain}道题`);

                // 将需求拆分为多个不超过5道的请求
                const chunks = splitIntoChunks(remain);
                console.log(`拆分为${chunks.length}个请求: [${chunks.join(', ')}]`);

                for (const chunkSize of chunks) {
                    // 为每个chunk生成对应的prompt，使用实际的chunkSize而不是总remain
                    const promptText = PROMPT_TEMPLATES[type](course.name, chapter.name, chunkSize, difficultyName, knowledgePoints);

                    aiGenerationRequests.push({
                        chapterId: chapterId,
                        chapterName: chapter.name,
                        type,
                        typeName: name,
                        topicNum: chunkSize,
                        spCourseId: course.id,
                        courseId: course.id,
                        user: studentId,
                        spChapterId: chapterId,
                        level: difficultyLevel,
                        knowledgePoints: chapter.name,
                        scenario: 0,
                        promptText: promptText,
                        spCourseName: course.name,
                        unitId: unitId,
                        score,
                        difficulty: difficultyLevel,
                        required: chunkSize // 每个chunk的需求量
                    });
                }
            }
        }

        console.log(`题目需求收集完成: 题库抽取${fromLibraryQuestions.length}道，需AI生成${aiGenerationRequests.length}个请求块`);
        
        // 更新进度：30% - 并发发送AI生成请求
        await updateGenerationProgress(practiceId, 30, `并发请求生成${aiGenerationRequests.length}组题目...`, models);

        // ========== 第二阶段：并发发送所有AI生成请求（支持拆分和重试） ==========
        let aiGeneratedQuestions = [];
        const processedSignatures = new Set(); // 用于本次生成会话内的去重

        if (aiGenerationRequests.length > 0) {
            console.log(`开始并发发送${aiGenerationRequests.length}个AI生成请求块...`);

        // 使用新的重试机制发送请求（并发限制 + 请求重试）
        const aiResult = await sendRequestsWithRetries(aiGenerationRequests, token, pythonUrl, 2, 2);
            console.log('所有AI请求已完成（含重试），开始处理响应...');

            // 更新进度：60% - 处理AI响应
            await updateGenerationProgress(practiceId, 60, '处理AI生成结果...', models);

            // 处理AI生成的结果
            for (const result of aiResult.results) {
                const { chapterId: metaChapterId, chapterName, type, typeName, totalRequested, totalReceived, errors } = result;

                console.log(`章节"${chapterName}" ${typeName} 总共请求${totalRequested}道，收到${totalReceived}道`);

                if (errors && errors.length > 0) {
                    console.error(`章节"${chapterName}" ${typeName} 处理出错:`, errors);
                }

                // 获取该题型对应的分数
                const questionType = questionStructure.find(qt => qt.type === type);
                const score = questionType ? questionType.score : 2;

                // 处理题目数据
                for (let q of result.allQuestions) {
                    if (!validateAIQuestion(q, type)) {
                        console.log(`题目校验失败，跳过`);
                        continue;
                    }

                    // 生成题目签名用于去重（基于题干和选项的组合）
                    const questionText = (q.question || '').trim().replace(/\s+/g, ' ').toLowerCase();
                    const optionsText = JSON.stringify(q.options_lev || q.options || []);
                    const signature = `${questionText}|${optionsText}`;

                    // 检查本次生成会话内是否已处理过相同题目
                    if (processedSignatures.has(signature)) {
                        console.log(`发现重复题目（会话内），跳过: ${questionText.substring(0, 50)}...`);
                        continue;
                    }

                    q.type = type;
                    q.knowledge_points = metaChapterId;
                    q.sp_course_id = course.id;
                    q.sp_chapter_id = metaChapterId;
                    q.unitId = unitId;
                    q.lev = difficultyLevel;
                    q.options_lev = normalizeOptionsLev(q, type);

                    // 答案格式处理
                    if (type === 3 && Array.isArray(q.answer)) {
                        q.answer = q.answer.join(';');
                    }
                    if (type === 4 && Array.isArray(q.answer)) {
                        q.answer = q.answer.join(';');
                    }
                    if (type === 5 && Array.isArray(q.answer)) {
                        q.answer = q.answer.join(' ');
                    }

                    // 处理简答题的answer_comment字段
                    if (type === 5 && q.answer_comment) {
                        if (typeof q.answer_comment === 'object') {
                            if (q.answer_comment['过程分'] && q.answer_comment['答案分']) {
                                q.answer_comment = `过程分：${q.answer_comment['过程分']}\n\n答案分：${q.answer_comment['答案分']}`;
                            } else {
                                q.answer_comment = JSON.stringify(q.answer_comment);
                            }
                        }
                    }

                    // 转义SQL特殊字符
                    q = sanitizeTopicForSQL(q);

                    try {
                        const newTopic = await models.sp_topic.insertSync(q);
                        if (!newTopic || !newTopic.id) {
                            console.error(`题目保存失败，未返回有效ID`, newTopic);
                            continue;
                        }
                        console.log(`题目保存成功，ID: ${newTopic.id}`);

                        // 记录本次会话插入的题目ID，用于失败时审计
                        insertedTopicIds.push(newTopic.id);

                        // 记录签名，防止后续重复
                        processedSignatures.add(signature);

                        aiGeneratedQuestions.push({
                            ...newTopic,
                            _score: score,
                            _type: type,
                            _difficulty: difficultyLevel,
                            _chapterName: chapterName
                        });

                        usedTopicIds.add(newTopic.id);
                    } catch (sqlError) {
                        console.error(`章节"${chapterName}" ${typeName} 题目保存失败，SQL错误:`, sqlError.message);
                        console.error(`失败的题目数据:`, JSON.stringify(q, null, 2));
                        // 继续处理下一道题，不中断流程
                        continue;
                    }
                }

                // 检查是否达到预期数量
                const shortage = totalRequested - totalReceived;
                if (shortage >= 2) {
                    console.warn(`章节"${chapterName}" ${typeName} 生成数量不足，期望${totalRequested}道，实际${totalReceived}道，缺口${shortage}道`);
                    // 更新进度，提示用户生成不足
                    await updateGenerationProgress(practiceId, 70, `警告：${chapterName} ${typeName} 缺${shortage}道题，继续处理...`, models);
                }
            }
        }
        
        // ========== 第三阶段：合并题库题目和AI生成题目 ==========
        console.log(`题目生成完成: 题库${fromLibraryQuestions.length}道 + AI生成${aiGeneratedQuestions.length}道 = 共${fromLibraryQuestions.length + aiGeneratedQuestions.length}道`);
        
        // 合并所有题目
        paperQuestions = [...fromLibraryQuestions, ...aiGeneratedQuestions];
        
        // 检查题目总数是否足够
        // 更宽容的策略：只要达到80%的题目数量就可以（考虑到有些题目解析问题）
        const minimumSuccessRate = 0.8; // 至少80%的成功率
        const minimumRequiredQuestions = Math.max(1, Math.floor(totalTargetQuestions * minimumSuccessRate));

        if (paperQuestions.length < minimumRequiredQuestions) {
            console.error(`题目总数严重不足: 目标${totalTargetQuestions}道，实际${paperQuestions.length}道，最低要求${minimumRequiredQuestions}道，开始回滚`);

            // 回滚失败的练习记录
            await cleanupFailedPractice(practiceId, insertedTopicIds, models);

            throw new Error(`题目生成失败：生成题目数量不足（${paperQuestions.length}/${totalTargetQuestions}），已回滚，请检查AI服务或网络连接`);
        }

        // 如果题目数量不足预期，给出警告但继续生成
        if (paperQuestions.length < totalTargetQuestions) {
            const shortage = totalTargetQuestions - paperQuestions.length;
            console.warn(`题目数量不足: 目标${totalTargetQuestions}道，实际${paperQuestions.length}道，缺口${shortage}道，但仍可生成练习`);

            // 记录警告信息，但不中断生成
            await updateGenerationProgress(practiceId, 95, `警告：题目缺${shortage}道，仍继续生成...`, models);
        }
        
        // 更新进度：90% - 组装试卷
        await updateGenerationProgress(practiceId, 90, '组装试卷...', models);
        
        // 计算总分
        const actualTotalScore = paperQuestions.reduce((sum, q) => sum + (Number(q._score) || 0), 0);
        
        // 写入practice_topic
        let order = 1;
        let topicInsertSuccess = true;
        for (let q of paperQuestions) {
            try {
                await models.practice_topic.insertSync({
                    sp_practice_id: practiceId,
                    sp_topic_id: q.id,
                    grade: q._score,
                    order: order++,
                    type: q._type,
                    difficulty: q._difficulty,
                    unitId: unitId
                });
            } catch (insertError) {
                console.error(`插入题目关联记录失败:`, insertError);
                topicInsertSuccess = false;
                // 继续尝试插入其他题目，不立即中断
            }
        }
        
        // 如果题目关联插入失败，标记生成失败并回滚
        if (!topicInsertSuccess) {
            console.error(`部分题目关联记录插入失败，开始回滚`);
            await cleanupFailedPractice(practiceId, insertedTopicIds, models);
            throw new Error('题目关联记录插入失败，已回滚');
        }
        
        // 更新进度：100% - 完成
        await updateGenerationProgress(practiceId, 100, '题目生成完成', models);
        
        // 更新最终状态
        await models.sp_practice.updateSync(
            { id: practiceId },  // 查询条件
            {                    // 更新数据
                status: 1, // 可用
                total_score: actualTotalScore,
                generation_end_time: Date.now()
            }
        );
        
        console.log(`异步生成完成，练习ID: ${practiceId}，题目数: ${paperQuestions.length}，总分: ${actualTotalScore}`);
        
    } catch (error) {
        console.error(`异步生成失败，练习ID: ${practiceId}，错误:`, error);

        // 回滚失败的练习记录
        await cleanupFailedPractice(practiceId, insertedTopicIds, models);
    }
}

module.exports = function (app, models, $, db, nm) {

    // 测试接口跳过token验证的middleware
    app.use('/v1/test', function (req, res, next) {
        if (!req.session) {
            req.session = { id: 'test_session', unitId: 'cqcetSpark_test' };
        }
        next();
    });

    // 异步版本的自主练习生成接口
    app.post('/v1/practice/auto_generate_async', async function (req, res) {
        try {
            const { chapterId, studentId } = req.body;
            const levelRaw = req.body && req.body.level;
            const levelValue = Number(levelRaw) || 1;
            const allowedLevels = [1, 2, 3];
            
            if (!chapterId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少章节ID' });
            }
            if (!studentId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少学生学号' });
            }
            if (!allowedLevels.includes(levelValue)) {
                return res.status(400).json({ status: 'error', errorMsg: '难度等级需在1-3之间' });
            }
            
            // 查询章节基本信息
            const chapter = await models.sp_chapter.findSync({ id: chapterId });
            if (!chapter) {
                return res.status(400).json({ status: 'error', errorMsg: '章节不存在' });
            }
            
            if (levelValue > 1) {
                const unlocked = await isStageUnlocked(models, db, chapterId, studentId, levelValue);
                if (!unlocked) {
                    return res.status(403).json({ status: 'error', errorMsg: '请先将上一阶段正确率提升至80%及以上再解锁该阶段' });
                }
            }
            
            // 检查是否已有正在生成中的练习
            let existingPractice = null;
            try {
                const generatingList = await models.sp_practice.listSync({
                    sp_chapter_id: chapterId,
                    create_by: studentId,
                    type: 6,
                    status: 0
                });
                const listArray = Array.isArray(generatingList) ? generatingList : (generatingList ? [generatingList] : []);
                existingPractice = listArray.find(item => Number(item?.version || 0) === levelValue);
                if (!existingPractice && levelValue === 1) {
                    existingPractice = listArray.find(item => !item?.version || Number(item?.version) === 0);
                }
            } catch (checkErr) {
                console.error('查询生成中的练习失败:', checkErr);
            }
            
            console.log('查询已存在练习的结果:', {
                existingPractice: existingPractice,
                hasId: existingPractice ? ('id' in existingPractice) : false,
                idValue: existingPractice ? existingPractice.id : 'N/A',
                allKeys: existingPractice ? Object.keys(existingPractice) : []
            });
            
            // 检查是否真的找到了记录（排除错误对象和无数据对象）
            if (existingPractice && !existingPractice.nodata && !existingPractice.errorMsg && existingPractice.id) {
                const practiceId = existingPractice.id || existingPractice._id || existingPractice.ID;
                console.log('返回已存在的练习:', {
                    status: 'success',
                    practiceId: practiceId,
                    message: '题目正在生成中，请稍后查看进度'
                });
                return res.json({
                    status: 'success',
                    practiceId: practiceId,
                    message: '题目正在生成中，请稍后查看进度'
                });
            }
            
            // 1. 先创建practice记录，状态为生成中
            const now = new Date();
            const formattedDate = now.toISOString().split('T')[0];
            
            const stageLabel = `L${levelValue}`;
            const practiceName = `自主练习_${stageLabel}_${chapter.name}_${formattedDate}`;
            const practice = await models.sp_practice.insertSync({
                name: practiceName,
                sp_course_id: chapter.sp_course_id,
                sp_chapter_id: chapterId,
                total_score: 0, // 临时设置，生成完成后更新
                type: 6,
                create_by: studentId,
                status: 0, // 生成中
                generation_progress: 0,
                generation_message: '开始生成题目...',
                generation_start_time: Date.now(),
                unitId: chapter.unitId,
                version: levelValue
            });
            console.log('practice',practice);
            
            console.log('新创建的练习记录:', {
                practice: practice,
                hasId: practice ? ('id' in practice) : false,
                idValue: practice ? practice.id : 'N/A',
                allKeys: practice ? Object.keys(practice) : []
            });
            
            // 检查插入是否成功
            if (!practice || practice.errorMsg || practice.nodata) {
                console.error('练习创建失败:', practice);
                return res.status(500).json({ 
                    status: 'error', 
                    errorMsg: '练习创建失败: ' + (practice?.errorMsg || '未知错误')
                });
            }
            
            const practiceId = practice.id || practice._id || practice.ID;
            if (!practiceId) {
                console.error('练习创建成功但未获取到ID:', practice);
                return res.status(500).json({ 
                    status: 'error', 
                    errorMsg: '练习创建成功但未获取到ID'
                });
            }
            
            console.log(`创建异步生成任务，练习ID: ${practiceId}`);
            
            // 2. 立即返回practiceId
            console.log('返回新创建的练习:', {
                status: 'success', 
                practiceId: practiceId,
                message: '题目生成中，请稍后...' 
            });
            res.json({ 
                status: 'success', 
                practiceId: practiceId,
                level: levelValue,
                message: '题目生成中，请稍后...' 
            });
            
            // 3. 异步生成题目（不阻塞响应）
            setImmediate(() => {
                const finalPracticeId = practice.id || practice._id || practice.ID;
                console.log(`启动异步生成任务，最终练习ID: ${finalPracticeId}`);
                // 获取token
                const token = req.headers.token || req.headers.authorization || '';
                generateQuestionsAsync(finalPracticeId, chapterId, studentId, levelValue, models, $, db, nm, token);
            });
            
        } catch (error) {
            console.error('异步生成启动失败:', error);
            res.status(500).json({ status: 'error', errorMsg: error.message });
        }
    });

    // 测试专用：创建练习并强制回滚（仅用于测试）
    app.post('/v1/test/create_and_rollback', async function (req, res) {
        try {
            console.log('🧪 测试接口：创建练习并强制回滚');

            // 模拟session，跳过token验证
            if (!req.session) {
                req.session = { id: 'test_session', unitId: 'cqcetSpark_test' };
            }

            // 1. 创建练习记录
            const practiceData = {
                name: `测试回滚练习_${Date.now()}`,
                sp_course_id: '1970303488307105792',
                sp_chapter_id: '2000086776517103616',
                total_score: 0,
                type: 6,
                create_by: '222211112',
                status: 0,
                generation_progress: 0,
                generation_message: '开始生成题目...',
                generation_start_time: Date.now(),
                unitId: 'cqcetSpark_test',
                version: 1
            };

            const practice = await models.sp_practice.insertSync(practiceData);
            const practiceId = practice.id;

            console.log('✅ 练习创建成功，ID:', practiceId);

            // 2. 模拟插入了一些题目（用于测试）
            const mockTopicIds = ['test_topic_1', 'test_topic_2'];

            // 插入一些测试的practice_topic记录
            for (let i = 0; i < mockTopicIds.length; i++) {
                try {
                    await models.practice_topic.insertSync({
                        sp_practice_id: practiceId,
                        sp_topic_id: mockTopicIds[i],
                        grade: 5,
                        order: i + 1,
                        type: 1,
                        difficulty: '1',
                        unitId: 'cqcetSpark_test'
                    });
                } catch (e) {
                    console.log('插入测试题目关联失败:', e.message);
                }
            }

            console.log('✅ 插入了', mockTopicIds.length, '个测试题目关联');

            // 3. 立即触发回滚
            console.log('🛑 触发回滚...');
            await cleanupFailedPractice(practiceId, mockTopicIds, models);

            // 4. 查询回滚结果
            console.log('🔍 查询回滚结果...');

            // 检查sp_practice是否被删除
            const practiceAfter = await models.sp_practice.findSync({ id: practiceId });
            console.log('practiceAfter:', practiceAfter ? {
                id: practiceAfter.id,
                state: practiceAfter.state,
                status: practiceAfter.status
            } : 'null');
            const practiceDeleted = !practiceAfter || practiceAfter.state === 0 || practiceAfter.state === '0';

            // 检查practice_topic是否被删除
            const topicList = await models.practice_topic.listSync({ sp_practice_id: practiceId });
            console.log('topicList:', Array.isArray(topicList) ? topicList.map(t => ({
                id: t.id,
                state: t.state,
                sp_practice_id: t.sp_practice_id
            })) : topicList);
            const topicsDeleted = !topicList || topicList.length === 0 ||
                                 (Array.isArray(topicList) && topicList.every(t => t.state === 0 || t.state === '0'));

            console.log('回滚结果:');
            console.log('- sp_practice已删除:', practiceDeleted);
            console.log('- practice_topic已删除:', topicsDeleted);

            res.json({
                status: 'success',
                message: '测试完成',
                practiceId: practiceId,
                debug: {
                    practiceAfter: practiceAfter ? {
                        id: practiceAfter.id,
                        state: practiceAfter.state,
                        status: practiceAfter.status
                    } : null,
                    topicList: Array.isArray(topicList) ? topicList.map(t => ({
                        id: t.id,
                        state: t.state,
                        sp_practice_id: t.sp_practice_id
                    })) : topicList
                },
                results: {
                    practiceDeleted: practiceDeleted,
                    topicsDeleted: topicsDeleted,
                    mockTopicsGenerated: mockTopicIds.length
                }
            });

        } catch (error) {
            console.error('测试接口失败:', error);
            res.status(500).json({
                status: 'error',
                errorMsg: error.message
            });
        }
    });

    // 测试专用：强制触发回滚接口（仅用于测试）
    app.post('/v1/practice/trigger_rollback_test', async function (req, res) {
        try {
            const { practiceId, forceRollback } = req.body;

            if (!practiceId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少practiceId' });
            }

            console.log('🧪 测试接口：强制触发回滚，practiceId:', practiceId, 'forceRollback:', forceRollback);

            if (forceRollback) {
                // 强制回滚：模拟只生成了很少的题目
                const mockInsertedTopicIds = ['test_topic_1', 'test_topic_2']; // 模拟只生成了2道题

                // 调用回滚函数
                await cleanupFailedPractice(practiceId, mockInsertedTopicIds, models);

                return res.json({
                    status: 'success',
                    message: '强制回滚测试完成',
                    practiceId: practiceId,
                    mockGeneratedTopics: 2
                });
            } else {
                // 正常测试：模拟一些插入的题目ID（用于测试）
                const mockInsertedTopicIds = ['test_topic_1', 'test_topic_2'];

                // 调用回滚函数
                await cleanupFailedPractice(practiceId, mockInsertedTopicIds, models);

                return res.json({
                    status: 'success',
                    message: '回滚测试完成',
                    practiceId: practiceId
                });
            }

        } catch (error) {
            console.error('测试回滚接口失败:', error);
            res.status(500).json({
                status: 'error',
                errorMsg: error.message
            });
        }
    });

    // 查询生成状态接口
    app.get('/v1/practice/generation_status/:practiceId', async function (req, res) {
        try {
            const { practiceId } = req.params;

            const practice = await models.sp_practice.findSync({ id: practiceId });

            if (!practice || practice.state === 0 || practice.state === '0') {
                return res.status(404).json({
                    status: 'error',
                    errorMsg: '练习不存在或已被删除'
                });
            }

            // 检查是否需要清理长时间处于生成中的作业
            const currentTime = Date.now();
            const lastUpdateTime = Math.max(
                practice.updateTime || 0,
                practice.createTime || 0,
                practice.generation_start_time || 0
            );

            // 如果作业处于生成中状态且超过10分钟没有更新，则自动清理
            const tenMinutes = 10 * 60 * 1000; // 10分钟
            if (practice.status === 0 && (currentTime - lastUpdateTime) > tenMinutes) {
                console.log(`检测到长时间未更新的生成中作业 ${practiceId}，自动清理`);

                try {
                    // 删除practice_topic关联记录
                    await models.practice_topic.removeSync({ sp_practice_id: practiceId });
                    console.log(`已清理 practice_topic 记录 for ${practiceId}`);

                    // 删除sp_practice记录
                    await models.sp_practice.removeSync({ id: practiceId });
                    console.log(`已清理 sp_practice 记录 ${practiceId}`);

                    return res.status(404).json({
                        status: 'error',
                        errorMsg: '练习生成超时，已自动清理'
                    });
                } catch (cleanupError) {
                    console.error('清理超时作业失败:', cleanupError);
                    // 清理失败也继续返回原状态，不影响用户体验
                }
            }

            res.json({
                status: 'success',
                data: {
                    practiceId: practice.id,
                    status: practice.status,
                    progress: practice.generation_progress || 0,
                    message: practice.generation_message || '未知状态',
                    startTime: practice.generation_start_time,
                    endTime: practice.generation_end_time,
                    totalScore: practice.total_score
                }
            });

        } catch (error) {
            console.error('查询生成状态失败:', error);
            res.status(500).json({
                status: 'error',
                errorMsg: error.message
            });
        }
    });

    // 原有的同步接口保持不变
    app.post('/v1/practice/auto_generate_legacy', async function (req, res) {
        try {
            const { chapterId, studentId } = req.body;
            if (!chapterId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少章节ID' });
            }
            if (!studentId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少学生学号' });
            }
            // 查询章节和课程信息
            const chapter = await models.sp_chapter.findSync({ id: chapterId });
            if (!chapter) {
                return res.status(400).json({ status: 'error', errorMsg: '章节不存在' });
            }
            const course = await models.sp_course.findSync({ id: chapter.sp_course_id });
            if (!course) {
                return res.status(400).json({ status: 'error', errorMsg: '课程不存在' });
            }

            // 获取正确的unitId（从章节信息中获取）
            const unitId = chapter.unitId;
            if (!unitId) {
                return res.status(400).json({ status: 'error', errorMsg: '章节unitId缺失' });
            }

            // 查询所有子章节（知识点）
            let subChapters = await models.sp_chapter.listSync({ parent_id: chapterId });
            subChapters = Array.isArray(subChapters) ? subChapters : [];

            // 构建章节列表：父章节 + 子章节
            let allChapters = [chapter, ...subChapters];
            console.log(`章节总数: ${allChapters.length} (父章节1个 + 子章节${subChapters.length}个)`);

            // 目标：4个章节，每个章节6道题，总共24道题
            const targetChapterCount = 4;
            const questionsPerChapter = 6;
            const totalTargetQuestions = targetChapterCount * questionsPerChapter; // 24道题

            // 如果章节数少于4个，需要补全到4个章节
            if (allChapters.length < targetChapterCount) {
                console.log(`章节数不足${targetChapterCount}个，需要补全`);

                // 随机选择现有章节来补全
                while (allChapters.length < targetChapterCount) {
                    const randomIndex = Math.floor(Math.random() * allChapters.length);
                    const randomChapter = allChapters[randomIndex];
                    allChapters.push(randomChapter);
                    console.log(`补全章节: ${randomChapter.name}`);
                }
            }

            // 如果章节数超过4个，只取前4个
            if (allChapters.length > targetChapterCount) {
                allChapters = allChapters.slice(0, targetChapterCount);
                console.log(`章节数超过${targetChapterCount}个，只取前${targetChapterCount}个`);
            }

            console.log(`最终章节数: ${allChapters.length}，每个章节${questionsPerChapter}道题，总计${totalTargetQuestions}道题`);

            // 为每个章节分配题目数量（每个章节固定6道题）
            const chapterQuestionCounts = allChapters.map((chap, index) => {
                return { chapter: chap, questionCount: questionsPerChapter };
            });

            console.log('各章节题目分配:', chapterQuestionCounts.map(item =>
                `${item.chapter.name}: ${item.questionCount}题`
            ));

            // 查询学生已完成的题目ID列表
            let completedTopicIds = new Set();
            try {
                const completedTopics = await models.sp_practice_grade.listSync({
                    sp_students_id: studentId,
                    state: 1 // 只查询未逻辑删除的记录
                });
                completedTopics.forEach(record => {
                    if (record.sp_topic_id) {
                        completedTopicIds.add(record.sp_topic_id);
                    }
                });
                console.log(`学生${studentId}已完成的题目数量: ${completedTopicIds.size}`);
            } catch (err) {
                console.error('查询学生已完成题目失败:', err);
                // 不中断流程，继续执行
            }

            // 组卷题目池
            let paperQuestions = [];
            let usedTopicIds = new Set();
            const pythonUrl = getPythonUrl();
            if (!pythonUrl) {
                return res.status(500).json({ status: 'error', errorMsg: 'pythonUrl配置缺失' });
            }

            // 简化的题目分配逻辑：每个章节固定分配6道题
            // 题目结构：2单选 + 1判断 + 1多选 + 1填空 + 1简答
            const chapterQuestionStructure = [
                { type: 1, count: 2, score: 2, name: '单选题' },      // 每个章节2道单选题
                { type: 2, count: 1, score: 3, name: '判断题' },      // 每个章节1道判断题
                { type: 3, count: 1, score: 3, name: '多选题' },      // 每个章节1道多选题
                { type: 4, count: 1, score: 5, name: '填空题' },      // 每个章节1道填空题
                { type: 5, count: 1, score: 10, name: '简答题' }      // 每个章节1道简答题
            ];

            console.log(`开始为${chapterQuestionCounts.length}个章节分配题目，每个章节6道题，总计${chapterQuestionCounts.length * 6}道题`);

            // 按章节和题型顺序生成题目
            for (let chapterInfo of chapterQuestionCounts) {
                const { chapter: currentChapter } = chapterInfo;
                console.log(`开始处理章节: ${currentChapter.name}`);

                // 为当前章节生成每种题型的题目
                for (let questionType of chapterQuestionStructure) {
                    const { type, count, score, name } = questionType;
                    console.log(`章节 ${currentChapter.name} 生成 ${count} 道${name}`);

                    let remain = count;
                    let selected = [];

                    // 1. 题库优先抽题（从当前章节）
                    let topicList = await models.sp_topic.listSync({ sp_chapter_id: currentChapter.id, type });
                    topicList = Array.isArray(topicList) ? topicList : [];
                    // 排除已用题和学生已完成的题目
                    topicList = topicList.filter(q => !usedTopicIds.has(q.id) && !completedTopicIds.has(q.id));
                    if (topicList.length > 0) {
                        const pick = topicList.slice(0, remain);
                        selected = selected.concat(pick);
                        pick.forEach(q => usedTopicIds.add(q.id));
                        remain -= pick.length;
                    }

                    // 2. 不足则AI生成
                    if (remain > 0) {
                        // 构建知识点层级信息
                        const knowledgePoints = await buildKnowledgePointsHierarchy(currentChapter.id, models);

                        // 使用题型专属提示词
                        const promptText = PROMPT_TEMPLATES[type](course.name, currentChapter.name, remain, '2', knowledgePoints); // 默认中等难度
                        let aiQuestions = [];
                        try {
                            // 获取token
                            const token = req.headers.token || req.headers.authorization || '';
                            if (!token) {
                                return res.status(401).json({ status: 'error', errorMsg: '缺少token认证' });
                            }

                            const aiRes = await axios.post(`${pythonUrl}/v1/createTopic`, {
                                type,
                                topicNum: remain,
                                spCourseId: course.id,
                                courseId: course.id,
                                user: studentId,
                                spChapterId: currentChapter.id,
                                level: '2', // 默认中等难度
                                knowledgePoints: currentChapter.name,
                                scenario: 0,
                                promptText: promptText,
                                spCourseName: course.name,
                                unitId: unitId
                            }, {
                                timeout: 600000,
                                headers: {
                                    'Content-Type': 'application/json',
                                    'token': token,
                                    'Authorization': `Bearer ${token}`
                                }
                            });
                            aiQuestions = aiRes.data && aiRes.data.data ? aiRes.data.data : [];

                            console.log(`AI生成${name}，期望${remain}道，实际返回${aiQuestions.length}道`);

                        } catch (e) {
                            console.error('AI题目生成接口调用失败:', e.message);
                            console.error('AI接口错误详情:', e.response?.data || e);
                            return res.status(500).json({ status: 'error', errorMsg: 'AI题目生成失败' });
                        }

                        // 校验、入库并适配字段
                        let validCount = 0;
                        for (let q of aiQuestions) {
                            if (!validateAIQuestion(q, type)) {
                                console.log(`题目校验失败，跳过`);
                                continue;
                            }
                            q.type = type;
                            q.knowledge_points = currentChapter.id;
                            q.sp_course_id = course.id;
                            q.sp_chapter_id = currentChapter.id;
                            q.unitId = unitId;
                            q.lev = '2'; // 默认中等难度
                            // 参考 TopicDialog.js 的选项处理逻辑
                            q.options_lev = normalizeOptionsLev(q, type);
                            console.log(`标准化后的options_lev:`, q.options_lev);
                            if (type === 3 && Array.isArray(q.answer)) {
                                q.answer = q.answer.join(';');
                            }
                            if (type === 4 && Array.isArray(q.answer)) {
                                q.answer = q.answer.join(';');
                            }
                            if (type === 5 && Array.isArray(q.answer)) {
                                q.answer = q.answer.join(' ');
                            }

                            // 处理简答题的answer_comment字段
                            if (type === 5 && q.answer_comment) {
                                if (typeof q.answer_comment === 'object') {
                                    if (q.answer_comment['过程分'] && q.answer_comment['答案分']) {
                                        q.answer_comment = `过程分：${q.answer_comment['过程分']}\n\n答案分：${q.answer_comment['答案分']}`;
                                    } else {
                                        q.answer_comment = JSON.stringify(q.answer_comment);
                                    }
                                }
                            }
                            
                            // 转义SQL特殊字符
                            q = sanitizeTopicForSQL(q);
                            
                            console.log(`准备保存题目到数据库:`, {
                                type: q.type,
                                question: q.question?.substring(0, 50) + '...',
                                options_lev: q.options_lev,
                                answer: q.answer
                            });
                            const newTopic = await models.sp_topic.insertSync(q);
                            console.log(`题目保存成功，ID: ${newTopic.id}`);
                            selected.push(newTopic);
                            usedTopicIds.add(newTopic.id);
                            validCount++;
                        }

                        if (validCount < remain) {
                            return res.status(500).json({ status: 'error', errorMsg: `AI生成题目数量不足，期望${remain}道，实际${validCount}道，请检查AI接口质量` });
                        }
                    }

                    // 将当前题型的题目添加到组卷题目池
                    for (let q of selected) {
                        paperQuestions.push({
                            ...q,
                            _score: score,
                            _type: type,
                            _difficulty: '2'
                        });
                    }
                }
            }

            // 检查题目总数，如果不足24道，随机选择章节继续生成
            const targetQuestionCount = 24; // 4个章节 × 6道题 = 24道题
            while (paperQuestions.length < targetQuestionCount) {
                console.log(`当前题目数: ${paperQuestions.length}，目标: ${targetQuestionCount}，需要继续生成`);

                // 随机选择一个章节
                const randomChapterIndex = Math.floor(Math.random() * chapterQuestionCounts.length);
                const randomChapter = chapterQuestionCounts[randomChapterIndex].chapter;
                console.log(`随机选择章节: ${randomChapter.name} 继续生成题目`);

                // 随机选择一种题型
                const randomQuestionType = chapterQuestionStructure[Math.floor(Math.random() * chapterQuestionStructure.length)];
                const { type, score, name } = randomQuestionType;

                console.log(`为章节 ${randomChapter.name} 生成1道${name}`);

                let selected = [];

                // 1. 题库优先抽题
                let topicList = await models.sp_topic.listSync({ sp_chapter_id: randomChapter.id, type });
                topicList = Array.isArray(topicList) ? topicList : [];
                topicList = topicList.filter(q => !usedTopicIds.has(q.id) && !completedTopicIds.has(q.id));
                if (topicList.length > 0) {
                    const pick = topicList.slice(0, 1);
                    selected = selected.concat(pick);
                    pick.forEach(q => usedTopicIds.add(q.id));
                } else {
                    // 2. AI生成
                    const knowledgePoints = await buildKnowledgePointsHierarchy(randomChapter.id, models);
                    const promptText = PROMPT_TEMPLATES[type](course.name, randomChapter.name, 1, '2', knowledgePoints);
                    let aiQuestions = [];
                    try {
                        const token = req.headers.token || req.headers.authorization || '';
                        if (!token) {
                            return res.status(401).json({ status: 'error', errorMsg: '缺少token认证' });
                        }

                        const aiRes = await axios.post(`${pythonUrl}/v1/createTopic`, {
                            type,
                            topicNum: 1,
                            spCourseId: course.id,
                            courseId: course.id,
                            user: studentId,
                            spChapterId: randomChapter.id,
                            level: '2',
                            knowledgePoints: randomChapter.name,
                            scenario: 0,
                            promptText: promptText,
                            spCourseName: course.name,
                            unitId: unitId
                        }, {
                            timeout: 600000,
                            headers: {
                                'Content-Type': 'application/json',
                                'token': token,
                                'Authorization': `Bearer ${token}`
                            }
                        });
                        aiQuestions = aiRes.data && aiRes.data.data ? aiRes.data.data : [];

                    } catch (e) {
                        console.error('AI题目生成接口调用失败:', e.message);
                        return res.status(500).json({ status: 'error', errorMsg: 'AI题目生成失败' });
                    }

                    // 校验、入库并适配字段
                    for (let q of aiQuestions) {
                        if (!validateAIQuestion(q, type)) {
                            console.log(`题目校验失败，跳过`);
                            continue;
                        }
                        q.type = type;
                        q.knowledge_points = randomChapter.id;
                        q.sp_course_id = course.id;
                        q.sp_chapter_id = randomChapter.id;
                        q.unitId = unitId;
                        q.lev = '2';
                        // 参考 TopicDialog.js 的选项处理逻辑
                        q.options_lev = normalizeOptionsLev(q, type);
                        console.log(`补充题目标准化后的options_lev:`, q.options_lev);
                        if (type === 3 && Array.isArray(q.answer)) {
                            q.answer = q.answer.join(';');
                        }
                        if (type === 4 && Array.isArray(q.answer)) {
                            q.answer = q.answer.join(';');
                        }
                        if (type === 5 && Array.isArray(q.answer)) {
                            q.answer = q.answer.join(' ');
                        }

                        // 处理简答题的answer_comment字段
                        if (type === 5 && q.answer_comment) {
                            if (typeof q.answer_comment === 'object') {
                                if (q.answer_comment['过程分'] && q.answer_comment['答案分']) {
                                    q.answer_comment = `过程分：${q.answer_comment['过程分']}\n\n答案分：${q.answer_comment['答案分']}`;
                                } else {
                                    q.answer_comment = JSON.stringify(q.answer_comment);
                                }
                            }
                        }
                        
                        // 转义SQL特殊字符
                        q = sanitizeTopicForSQL(q);
                        
                        console.log(`准备保存补充题目到数据库:`, {
                            type: q.type,
                            question: q.question?.substring(0, 50) + '...',
                            options_lev: q.options_lev,
                            answer: q.answer
                        });
                        const newTopic = await models.sp_topic.insertSync(q);
                        console.log(`补充题目保存成功，ID: ${newTopic.id}`);
                        selected.push(newTopic);
                        usedTopicIds.add(newTopic.id);
                    }
                }

                // 将生成的题目添加到组卷题目池
                for (let q of selected) {
                    paperQuestions.push({
                        ...q,
                        _score: score,
                        _type: type,
                        _difficulty: '2'
                    });
                }

                console.log(`补充生成完成，当前题目数: ${paperQuestions.length}`);
            }
            // 组卷顺序与结构一致
            // 生成作业
            const now = new Date();
            const formattedDate = now.toISOString().split('T')[0];
            // 计算实际总分：4个章节 × 25分 = 100分
            const actualTotalScore = paperQuestions.reduce((sum, q) => sum + (Number(q._score) || 0), 0);

            const practiceData = {
                name: `自主练习_${chapter.name}_${formattedDate}`,
                sp_course_id: chapter.sp_course_id,
                knowledge_points: chapterId,
                sp_chapter_id: chapterId,
                total_score: actualTotalScore, // 使用实际计算的总分
                type: 6,
                create_by: studentId, // 使用传入的学生学号
                status: 1,
                unitId: unitId // 使用从章节获取的unitId
            };
            const practice = await models.sp_practice.insertSync(practiceData);
            // 写入practice_topic
            let order = 1;
            for (let q of paperQuestions) {
                await models.practice_topic.insertSync({
                    sp_practice_id: practice.id,
                    sp_topic_id: q.id,
                    grade: q._score,
                    order: order++,
                    type: q._type,
                    difficulty: q._difficulty,
                    unitId: unitId // 使用从章节获取的unitId
                });
            }
            res.json({ status: 'success', practiceId: practice.id });
        } catch (err) {
            console.error('自主练习生成失败:', err);
            res.status(500).json({ status: 'error', errorMsg: '服务器内部错误' });
        }
    });

    // 同步生成接口（沿用异步逻辑）
    app.post('/v1/practice/auto_generate', async function (req, res) {
        try {
            const { chapterId, studentId } = req.body;
            const levelRaw = req.body && req.body.level;
            const levelValue = Number(levelRaw) || 1;
            const allowedLevels = [1, 2, 3];

            if (!chapterId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少章节ID' });
            }
            if (!studentId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少学生学号' });
            }
            if (!allowedLevels.includes(levelValue)) {
                return res.status(400).json({ status: 'error', errorMsg: '难度等级需在1-3之间' });
            }

            const chapter = await models.sp_chapter.findSync({ id: chapterId });
            if (!chapter) {
                return res.status(400).json({ status: 'error', errorMsg: '章节不存在' });
            }

            if (levelValue > 1) {
                const unlocked = await isStageUnlocked(models, db, chapterId, studentId, levelValue);
                if (!unlocked) {
                    return res.status(403).json({ status: 'error', errorMsg: '请先将上一阶段正确率提升至80%及以上再解锁该阶段' });
                }
            }

            const now = new Date();
            const formattedDate = now.toISOString().split('T')[0];
            const stageLabel = `L${levelValue}`;
            const practice = await models.sp_practice.insertSync({
                name: `自主练习_${stageLabel}_${chapter.name}_${formattedDate}`,
                sp_course_id: chapter.sp_course_id,
                sp_chapter_id: chapterId,
                total_score: 0,
                type: 6,
                create_by: studentId,
                status: 0,
                generation_progress: 0,
                generation_message: '开始生成题目...',
                generation_start_time: Date.now(),
                unitId: chapter.unitId,
                version: levelValue
            });

            const practiceId = practice.id || practice._id || practice.ID;
            if (!practiceId) {
                throw new Error('练习创建成功但未获取到ID');
            }

            const token = req.headers.token || req.headers.authorization || '';
            await generateQuestionsAsync(practiceId, chapterId, studentId, levelValue, models, $, db, nm, token);

            res.json({ status: 'success', practiceId: practiceId, level: levelValue });
        } catch (err) {
            console.error('自主练习生成失败:', err);
            res.status(500).json({ status: 'error', errorMsg: err.message || '服务器内部错误' });
        }
    });

    // 新增课程题目预生成接口
    app.post('/v1/practice/course_batch_generate', async function (req, res) {
        try {
            const { courseId, studentId = 'SYSTEM_PREGENERATE' } = req.body;
            
            if (!courseId) {
                return res.status(400).json({ 
                    status: 'error', 
                    errorMsg: '缺少课程ID' 
                });
            }
            
            console.log(`开始为课程${courseId}预生成题目到题库`);
            
            // 1. 查询课程信息
            const course = await models.sp_course.findSync({ id: courseId });
            if (!course) {
                return res.status(400).json({ 
                    status: 'error', 
                    errorMsg: '课程不存在' 
                });
            }
            
            // 2. 查询课程下所有type=2的章节
            const chapters = await models.sp_chapter.listSync({ 
                sp_course_id: courseId, 
                type: '2' 
            });
            
            if (!chapters || chapters.length === 0) {
                return res.json({
                    status: 'success',
                    message: '该课程下没有找到二级章节',
                    data: {
                        totalChapters: 0,
                        successCount: 0,
                        failedCount: 0,
                        totalQuestionsGenerated: 0,
                        results: []
                    }
                });
            }
            
            console.log(`找到${chapters.length}个二级章节`);
            
            // 3. 分析题目需求和现有题库情况
            const analysisResult = await analyzeQuestionRequirements(chapters, models, course);
            console.log('题目需求分析结果:', analysisResult);
            
            if (analysisResult.totalRequired === 0) {
                return res.json({
                    status: 'success',
                    message: '题库题目充足，无需生成新题目',
                    data: {
                        totalChapters: chapters.length,
                        successCount: chapters.length,
                        failedCount: 0,
                        totalQuestionsGenerated: 0,
                        analysis: analysisResult,
                        results: chapters.map(chapter => ({
                            chapterId: chapter.id,
                            chapterName: chapter.name,
                            status: 'sufficient',
                            message: '题库题目充足'
                        }))
                    }
                });
            }
            
            // 4. 收集所有需要生成的题目请求
            const pythonUrl = getPythonUrl();
            if (!pythonUrl) {
                return res.status(500).json({ status: 'error', errorMsg: 'pythonUrl配置缺失' });
            }
            
            const token = req.headers.token || req.headers.authorization || '';
            const allRequests = [];
            const requestMetadata = []; // 记录每个请求的元数据（章节、题型等信息）
            
            console.log('开始收集所有题目生成请求...');
            
            for (let chapter of chapters) {
                const chapterAnalysis = analysisResult.chapterDetails.find(c => c.chapterId === chapter.id);
                if (!chapterAnalysis || chapterAnalysis.required === 0) {
                    console.log(`章节"${chapter.name}"题目充足，跳过`);
                    continue;
                }
                
                const unitId = chapter.unitId;
                if (!unitId) {
                    console.warn(`章节"${chapter.name}"缺少unitId，跳过`);
                    continue;
                }
                
                // 为每个题型创建请求（支持拆分）
                for (let typeRequirement of chapterAnalysis.typeRequirements) {
                    const { type, name, required } = typeRequirement;

                    if (required <= 0) {
                        continue;
                    }

                    console.log(`收集请求: 章节"${chapter.name}" - ${name} - ${required}道题`);

                    // 构建知识点层级信息
                    const knowledgePoints = await buildKnowledgePointsHierarchy(chapter.id, models);

                    // 将需求拆分为多个不超过5道的请求
                    const chunks = splitIntoChunks(required);
                    console.log(`拆分为${chunks.length}个请求块: [${chunks.join(', ')}]`);

                    for (const chunkSize of chunks) {
                        // 为每个chunk生成对应的prompt，使用实际的chunkSize而不是总required
                        const promptText = PROMPT_TEMPLATES[type](
                            course.name,
                            chapter.name,
                            chunkSize,
                            '2', // 中等难度
                            knowledgePoints
                        );

                        allRequests.push({
                            chapterId: chapter.id,
                            chapterName: chapter.name,
                            unitId: unitId,
                            type,
                            typeName: name,
                            topicNum: chunkSize,
                            spCourseId: course.id,
                            courseId: course.id,
                            user: studentId,
                            spChapterId: chapter.id,
                            level: '2',
                            knowledgePoints: chapter.name,
                            scenario: 0,
                            promptText: promptText,
                            spCourseName: course.name,
                            unitId: unitId,
                            required: chunkSize // 每个chunk的需求量
                        });
                    }
                }
            }
            
            console.log(`共收集到 ${allRequests.length} 个题目生成请求块，开始并发发送...`);

            // 5. 并发发送所有请求（支持重试）
            const aiResult = await sendRequestsWithRetries(allRequests, token, pythonUrl, 2, 2);

            console.log('所有请求已完成（含重试），开始处理响应...');
            
            // 6. 处理所有响应并保存题目
            const results = [];
            let successCount = 0;
            let failedCount = 0;
            let totalQuestionsGenerated = 0;
            const chapterStatsMap = new Map(); // 记录每个章节的统计信息
            const processedSignatures = new Set(); // 用于本次批量生成会话内的去重

            // 处理AI生成的结果
            for (const result of aiResult.results) {
                const { chapterId, chapterName, type, typeName, totalRequested, totalReceived, errors } = result;

                // 初始化章节统计
                if (!chapterStatsMap.has(chapterId)) {
                    chapterStatsMap.set(chapterId, {
                        chapterId,
                        chapterName,
                        questionsGenerated: {
                            '单选题': 0,
                            '判断题': 0,
                            '多选题': 0,
                            '填空题': 0,
                            '简答题': 0
                        },
                        totalCount: 0,
                        errors: []
                    });
                }

                const chapterStats = chapterStatsMap.get(chapterId);

                console.log(`章节"${chapterName}" ${typeName} 总共请求${totalRequested}道，收到${totalReceived}道`);

                if (errors && errors.length > 0) {
                    console.error(`章节"${chapterName}" ${typeName} 处理出错:`, errors);
                    chapterStats.errors.push(...errors);
                }

                // 处理题目数据
                for (let q of result.allQuestions) {
                    if (!validateAIQuestion(q, type)) {
                        console.log(`题目校验失败，跳过`);
                        continue;
                    }

                    // 生成题目签名用于去重（基于题干和选项的组合）
                    const questionText = (q.question || '').trim().replace(/\s+/g, ' ').toLowerCase();
                    const optionsText = JSON.stringify(q.options_lev || q.options || []);
                    const signature = `${questionText}|${optionsText}`;

                    // 检查本次批量生成会话内是否已处理过相同题目
                    if (processedSignatures.has(signature)) {
                        console.log(`发现重复题目（批量生成会话内），跳过: ${questionText.substring(0, 50)}...`);
                        chapterStats.errors.push(`${typeName}发现重复题目，已跳过`);
                        continue;
                    }

                    // 设置题目字段
                    q.type = type;
                    q.knowledge_points = chapterId;
                    q.sp_course_id = course.id;
                    q.sp_chapter_id = chapterId;
                    q.unitId = result.unitId || chapter.unitId; // 从result中获取unitId
                    q.lev = '2';
                    q.options_lev = normalizeOptionsLev(q, type);

                    // 答案格式处理
                    if (type === 3 && Array.isArray(q.answer)) {
                        q.answer = q.answer.join(';');
                    }
                    if (type === 4 && Array.isArray(q.answer)) {
                        q.answer = q.answer.join(';');
                    }
                    if (type === 5 && Array.isArray(q.answer)) {
                        q.answer = q.answer.join(' ');
                    }

                    // 处理简答题的answer_comment字段
                    if (type === 5 && q.answer_comment) {
                        if (typeof q.answer_comment === 'object') {
                            if (q.answer_comment['过程分'] && q.answer_comment['答案分']) {
                                q.answer_comment = `过程分：${q.answer_comment['过程分']}\n\n答案分：${q.answer_comment['答案分']}`;
                            } else {
                                q.answer_comment = JSON.stringify(q.answer_comment);
                            }
                        }
                    }

                    // 转义SQL特殊字符
                    q = sanitizeTopicForSQL(q);

                    try {
                        // 保存题目到题库
                        const newTopic = await models.sp_topic.insertSync(q);
                        console.log(`题目保存成功，ID: ${newTopic.id}`);

                        // 记录本次会话插入的题目ID，用于失败时审计
                        insertedTopicIds.push(newTopic.id);

                        // 记录签名，防止后续重复
                        processedSignatures.add(signature);

                        chapterStats.questionsGenerated[typeName]++;
                        chapterStats.totalCount++;
                        totalQuestionsGenerated++;
                    } catch (sqlError) {
                        console.error(`题目保存失败:`, sqlError.message);
                        chapterStats.errors.push(`${typeName}保存失败: ${sqlError.message}`);
                    }
                }

                // 检查是否达到预期数量
                const shortage = totalRequested - totalReceived;
                if (shortage >= 2) {
                    console.warn(`章节"${chapterName}" ${typeName} 生成数量不足，期望${totalRequested}道，实际${totalReceived}道，缺口${shortage}道`);
                    chapterStats.errors.push(`${typeName}生成不足: 期望${totalRequested}道，实际${totalReceived}道`);
                }
            }
            
            // 7. 整理章节结果
            for (let [chapterId, stats] of chapterStatsMap.entries()) {
                const chapterAnalysis = analysisResult.chapterDetails.find(c => c.chapterId === chapterId);
                
                results.push({
                    chapterId: stats.chapterId,
                    chapterName: stats.chapterName,
                    status: stats.errors.length === 0 ? 'success' : 'partial',
                    questionsGenerated: stats.questionsGenerated,
                    totalCount: stats.totalCount,
                    existing: chapterAnalysis ? chapterAnalysis.existing : 0,
                    required: chapterAnalysis ? chapterAnalysis.required : 0,
                    errors: stats.errors.length > 0 ? stats.errors : undefined
                });
                
                if (stats.errors.length === 0) {
                    successCount++;
                } else {
                    failedCount++;
                }
            }
            
            // 处理题目充足的章节
            for (let chapter of chapters) {
                const chapterAnalysis = analysisResult.chapterDetails.find(c => c.chapterId === chapter.id);
                if (chapterAnalysis && chapterAnalysis.required === 0 && !chapterStatsMap.has(chapter.id)) {
                    results.push({
                        chapterId: chapter.id,
                        chapterName: chapter.name,
                        status: 'sufficient',
                        message: '题库题目充足',
                        existing: chapterAnalysis.existing,
                        required: 0
                    });
                    successCount++;
                }
            }
            
            console.log(`并发生成完成: 总共生成${totalQuestionsGenerated}道题，成功${successCount}个章节，失败${failedCount}个章节`);
            
            const responseData = {
                status: 'success',
                message: `课程题目预生成完成，处理${chapters.length}个章节`,
                data: {
                    totalChapters: chapters.length,
                    successCount: successCount,
                    failedCount: failedCount,
                    totalQuestionsGenerated: totalQuestionsGenerated,
                    analysis: analysisResult,
                    results: results
                }
            };
            
            console.log('批量题目预生成完成:', responseData);
            res.json(responseData);
            
        } catch (error) {
            console.error('课程题目预生成失败:', error);
            res.status(500).json({ 
                status: 'error', 
                errorMsg: error.message 
            });
        }
    });

// 题目需求分析函数
    async function analyzeQuestionRequirements(chapters, models, course) {
        // 获取课程的中等难度配置作为题库生成基准（level=2）
        const questionStructure = await getQuestionStructureFromConfig(models, course.id, 2);
        
        // 每个章节至少需要的题目数（练习3次，每次24道题 = 72道题）
        // 但考虑到章节可能被重复选择，每个章节需要足够的题目池
        // 设定为每个题型至少需要10道题，确保有足够的题目供多次练习
        const minQuestionsPerType = 10;
        
        const chapterDetails = [];
        let totalRequired = 0;
        
        for (let chapter of chapters) {
            console.log(`分析章节"${chapter.name}"的题目需求`);
            
            // 查询该章节现有的题目数量（按题型统计）
            const existingQuestions = {};
            const typeRequirements = [];
            
            for (let structure of questionStructure) {
                const { type, name } = structure;
                
                // 查询该章节该题型的现有题目数量
                const existingTopics = await models.sp_topic.listSync({
                    sp_chapter_id: chapter.id,
                    type: type,
                    state: 1 // 只统计有效题目
                });
                const existingCount = Array.isArray(existingTopics) ? existingTopics.length : 0;
                
                existingQuestions[name] = existingCount || 0;
                
                // 计算需要生成的数量
                const required = Math.max(0, minQuestionsPerType - existingCount);
                
                typeRequirements.push({
                    type,
                    name,
                    existing: existingCount,
                    required,
                    target: minQuestionsPerType
                });
                
                totalRequired += required;
                
                console.log(`章节"${chapter.name}" ${name}: 现有${existingCount}道，目标${minQuestionsPerType}道，需生成${required}道`);
            }
            
            const chapterTotalExisting = Object.values(existingQuestions).reduce((sum, count) => sum + count, 0);
            const chapterTotalRequired = typeRequirements.reduce((sum, req) => sum + req.required, 0);
            
            chapterDetails.push({
                chapterId: chapter.id,
                chapterName: chapter.name,
                existing: chapterTotalExisting,
                required: chapterTotalRequired,
                typeRequirements,
                existingQuestions
            });
        }
        
        return {
            totalRequired,
            minQuestionsPerType,
            totalChapters: chapters.length,
            chapterDetails,
            summary: {
                chaptersNeedingQuestions: chapterDetails.filter(c => c.required > 0).length,
                chaptersSufficient: chapterDetails.filter(c => c.required === 0).length
            }
        };
    }

    // 错题集查询接口：根据学生、课程、可选章节，返回该章节关联的错误题目
    app.get('/v1/wrong_questions', async function (req, res) {
        try {
            const { studentId, courseId, chapterId } = req.query;
            if (!studentId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少学生ID' });
            }
            if (!courseId) {
                return res.status(400).json({ status: 'error', errorMsg: '缺少课程ID' });
            }

            // 1) 查询该学生的判题记录中错误题目(res=0)，仅保留有效记录
            const gradeList = await models.sp_practice_grade.listSync({
                sp_students_id: studentId,
                res: 0,
                state: 1
            });
            
            if (!Array.isArray(gradeList) || gradeList.length === 0) {
                return res.json({ status: 'success', data: [] });
            }

            // 2) 构建题目ID到判题记录的映射（取最新的记录）
            const topicIdToGrade = {};
            gradeList.forEach(grade => {
                const topicId = grade.sp_topic_id;
                if (!topicId) return;
                // 如果已存在，比较时间，保留最新的
                if (!topicIdToGrade[topicId] || 
                    (grade.createTime && topicIdToGrade[topicId].createTime && 
                     grade.createTime > topicIdToGrade[topicId].createTime)) {
                    topicIdToGrade[topicId] = grade;
                }
            });

            const topicIds = Object.keys(topicIdToGrade);
            if (topicIds.length === 0) {
                return res.json({ status: 'success', data: [] });
            }

            // 3) 查询题目详情，并按课程与可选章节过滤
            const uniqueIds = [...new Set(topicIds)];
            const topics = await models.sp_topic.listSync({ id: { $in: uniqueIds }, state: 1 });
            const filtered = (Array.isArray(topics) ? topics : []).filter(t => {
                if (!t) return false;
                if (String(t.sp_course_id) !== String(courseId)) return false;
                if (chapterId && String(t.sp_chapter_id) !== String(chapterId)) return false;
                return true;
            });

            // 4) 获取章节信息（用于返回章节名称）
            const chapterIds = [...new Set(filtered.map(t => t.sp_chapter_id).filter(Boolean))];
            const chapters = chapterIds.length > 0 
                ? await models.sp_chapter.listSync({ id: { $in: chapterIds }, state: 1 })
                : [];
            const chapterMap = {};
            if (Array.isArray(chapters)) {
                chapters.forEach(ch => {
                    if (ch && ch.id) {
                        chapterMap[ch.id] = ch.name || ch.title || '';
                    }
                });
            }

            // 5) 返回完整字段，包括学生答案、正确答案、章节名称等
            const data = filtered.map(t => {
                const grade = topicIdToGrade[t.id];
                return {
                    id: t.id,
                    type: t.type,
                    sp_course_id: t.sp_course_id,
                    sp_chapter_id: t.sp_chapter_id,
                    chapterName: chapterMap[t.sp_chapter_id] || '未知章节',
                    question: t.question,
                    options_lev: t.options_lev,
                    answer: t.answer,
                    answer_comment: t.answer_comment,
                    analysis: t.analysis,
                    stuAnswer: grade?.stu_answer || '',
                    trueAnswer: grade?.true_answer || t.answer || '',
                    createTimeString: grade?.createTimeString || t.createTimeString || '',
                    createTime: grade?.createTime || t.createTime || null
                };
            });

            return res.json({ status: 'success', data });
        } catch (error) {
            console.error('查询错题集失败:', error);
            return res.status(500).json({ status: 'error', errorMsg: error.message });
        }
    });
} 