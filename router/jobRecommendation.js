// 岗位推荐路由
const axios = require('axios');
// 配置直接从 Config 全局变量获取，不需要单独导入

module.exports = function (app, models, $, db, nm) {
    
    /**
     * B站图片代理接口（解决防盗链403问题）
     * GET /api/bilibili-image-proxy?url=xxx
     */
    app.get('/api/bilibili-image-proxy', async function (req, res) {
        try {
            const imageUrl = req.query.url;
            if (!imageUrl) {
                return res.status(400).json({ errorMsg: '缺少图片URL参数' });
            }
            
            // 通过后端代理请求，带上正确的 Referer 头
            const response = await axios.get(imageUrl, {
                responseType: 'arraybuffer',
                headers: {
                    'Referer': 'https://www.bilibili.com',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                timeout: 10000
            });
            
            // 设置正确的 Content-Type
            const contentType = response.headers['content-type'] || 'image/jpeg';
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'public, max-age=86400'); // 缓存1天
            res.send(response.data);
        } catch (error) {
            console.error('B站图片代理请求失败:', error.message);
            res.status(500).json({ errorMsg: '图片加载失败' });
        }
    });
    
    /**
     * 获取岗位推荐
     * GET /api/job-recommendation/recommend
     * @param {string} studentId - 学生ID
     * @param {string} major - 专业名称
     * @param {boolean} forceRefresh - 是否强制刷新（可选）
     */
    app.get('/api/job-recommendation/recommend', async function (req, res) {
        try {
            const { studentId, major } = req.query;
            
            if (!studentId) {
                return res.status(400).json({ errorMsg: '缺少学生ID参数' });
            }

            // 获取学生详细信息
            const student = await models.sp_students.findSync({ student_id: studentId });
            if (!student || student.errorMsg) {
                return res.status(404).json({ errorMsg: '未找到学生信息' });
            }

            // 获取实际专业信息：优先用 major 字段，为空则查 unit 表取 level=3 的专业名
            let actualMajor = student.major;
            console.log(`[DEBUG] 学生${studentId} | student.major="${student.major}" | student.unitId="${student.unitId}" | student.college="${student.college}"`);
            if (!actualMajor && student.unitId) {
                try {
                    const unitRecord = await models.unit.findSync({ unitId: student.unitId });
                    console.log(`[DEBUG] unit表查询结果:`, JSON.stringify(unitRecord));
                    if (unitRecord && !unitRecord.errorMsg) {
                        const unit = Array.isArray(unitRecord) ? unitRecord[0] : unitRecord;
                        console.log(`[DEBUG] unit.name="${unit?.name}" | unit.level=${unit?.level}`);
                        if (unit && unit.name && unit.level === 3) {
                            actualMajor = unit.name;
                        }
                    }
                } catch (e) {
                    console.log('查询unit表获取专业名失败:', e.message);
                }
            }
            console.log(`[DEBUG] 最终 actualMajor="${actualMajor}"`);

            // 获取学院名称（用于补充信息）
            let actualCollege = student.college;
            if (!actualCollege && student.unitId) {
                try {
                    const unitRecord = await models.unit.findSync({ unitId: student.unitId });
                    if (unitRecord && !unitRecord.errorMsg) {
                        const unit = Array.isArray(unitRecord) ? unitRecord[0] : unitRecord;
                        if (unit && unit.parentUnitId) {
                            const collegeRecord = await models.unit.findSync({ unitId: unit.parentUnitId });
                            if (collegeRecord && !collegeRecord.errorMsg) {
                                const college = Array.isArray(collegeRecord) ? collegeRecord[0] : collegeRecord;
                                if (college && college.name) {
                                    actualCollege = college.name;
                                }
                            }
                        }
                    }
                } catch (e) {
                    console.log('查询unit表获取学院名失败:', e.message);
                }
            }

            console.log(`[岗位推荐] 学生${studentId} | 学院:${actualCollege || '未知'} | 专业:${actualMajor || '未知'}`);

            // 调用Python AI服务获取岗位推荐
            let recommendedJobs = [];
            try {
                const pythonUrl = Config.PYTHON_SERVICE_URL || Config.PYTHONURL || 'http://localhost:8000';
                const forceRefresh = req.query.forceRefresh === 'true';
                const token = req.headers.token || req.headers.authorization || 'test-token';

                // 使用POST请求，支持force_refresh参数
                const aiResponse = await axios.post(
                    `${pythonUrl}/v1/job-recommendation/recommend`,
                    {
                        student_id: studentId,
                        major: actualMajor || '通用专业',
                        college: actualCollege || '',
                        name: student.name || '',
                        force_refresh: forceRefresh
                    },
                    {
                        timeout: 180000,  // 3分钟超时（大模型推理较慢）
                        headers: { 'token': token }
                    }
                );

                if (aiResponse.data && aiResponse.data.jobs) {
                    recommendedJobs = aiResponse.data.jobs;
                }
            } catch (aiError) {
                console.error('AI服务调用失败:', aiError.message);
                // AI服务失败时使用默认推荐
                recommendedJobs = getDefaultJobRecommendations(actualMajor || student.college);
            }

            res.json({
                success: true,
                jobs: recommendedJobs,
                studentInfo: {
                    name: student.name,
                    college: actualCollege || student.college,
                    major: actualMajor || student.major
                }
            });

        } catch (error) {
            console.error('岗位推荐接口错误:', error);
            res.status(500).json({ errorMsg: '服务器内部错误', detail: error.message });
        }
    });

    /**
     * 获取知识点掌握度
     * GET /api/job-recommendation/knowledge
     * @param {string} studentId - 学生ID
     * @param {string} jobName - 岗位名称
     */
    app.get('/api/job-recommendation/knowledge', async function (req, res) {
        try {
            const { studentId, jobName } = req.query;

            if (!studentId || !jobName) {
                return res.status(400).json({ errorMsg: '缺少必要参数' });
            }

            // 先检查学生是否已选课
            // 修复：与 CourseSelection 页面保持一致，使用 /api/model/course_students 的查询逻辑
            let hasSelectedCourse = false;
            let courseStudentRows = [];
            try {
                // 直接用 db._evalSync 执行原始 SQL，避免 models.listSync 的 schema 字段过滤问题
                // 查询条件与 CourseSelection 页面一致：sp_student_id + state=1
                const sql = `SELECT cs.*, sc.name as csname, sc.introduce as course_introduce,
                             sc.remark as course_remark, sc.class_hour as course_class_hour,
                             sc.type as course_type, sc.state as course_state
                             FROM course_students cs
                             LEFT JOIN sp_course sc ON cs.sp_course_id = sc.id
                             WHERE cs.sp_student_id = '${studentId}' AND cs.state = 1`;
                const result = await db._evalSync(sql);
                courseStudentRows = Array.isArray(result) ? result : [];
                if (courseStudentRows.length > 0) {
                    hasSelectedCourse = true;
                }
            } catch (e) {
                console.error('检查学生选课状态失败:', e.message);
                // 出错时打印 SQL 便于排查
                console.error(`SQL查询失败: SELECT * FROM course_students WHERE sp_student_id='${studentId}' AND state=1`);
            }

            // 如果没有选课，返回未选课提示
            if (!hasSelectedCourse) {
                console.log(`[知识点掌握度] 学生${studentId} — 数据库查询结果为空，hasCourse=false`);
                return res.json({
                    success: true,
                    hasCourse: false,
                    message: '你还没有选课，无法显示知识点掌握度',
                    knowledge: []
                });
            }

            // 根据岗位名称映射相关知识点
            const knowledgePoints = mapJobToKnowledgePoints(jobName);

            // 获取学生的学习进度数据（关联课程表获取课程名）
            let courseProgressRows = [];
            try {
                if (models.sp_students_course_progress && models.sp_students_course_progress.listSync) {
                    // 查询学生课程进度
                    const courseProgress = await models.sp_students_course_progress.listSync({
                        sp_student_id: studentId,
                        state: 1
                    });
                    courseProgressRows = courseProgress.rows || [];

                    // 如果有进度数据，关联课程表获取课程名称
                    if (courseProgressRows.length > 0) {
                        const courseIds = courseProgressRows.map(p => p.sp_course_id).filter(id => id);
                        if (courseIds.length > 0) {
                            // 批量查询课程信息
                            const courseQuery = { id: { $in: courseIds }, state: 1 };
                            const courses = await models.sp_course.listSync(courseQuery);
                            const courseRows = courses.rows || courses;
                            const courseMap = {};
                            courseRows.forEach(c => { courseMap[c.id] = c; });

                            // 为每条进度数据添加课程名称
                            courseProgressRows = courseProgressRows.map(progress => {
                                const course = courseMap[progress.sp_course_id];
                                return {
                                    ...progress,
                                    course_name: course ? course.name : ''
                                };
                            });
                        }
                    }
                }
            } catch (e) {
                console.log('获取课程进度失败:', e.message);
            }

            // 计算每个知识点的掌握度
            const knowledgeData = knowledgePoints.map(point => {
                const score = calculateKnowledgeScore(point, courseProgressRows, []);
                return {
                    name: point.name,
                    score: score,
                    description: point.description
                };
            });

            res.json({
                success: true,
                hasCourse: true,
                knowledge: knowledgeData
            });

        } catch (error) {
            console.error('知识点掌握度接口错误:', error);
            res.status(500).json({ errorMsg: '服务器内部错误', detail: error.message });
        }
    });

    /**
     * 刷新岗位推荐（强制重新生成）
     * GET /api/job-recommendation/refresh
     * @param {string} studentId - 学生ID
     * @param {string} major - 专业名称
     */
    app.get('/api/job-recommendation/refresh', async function (req, res) {
        try {
            const { studentId, major } = req.query;
            
            if (!studentId) {
                return res.status(400).json({ errorMsg: '缺少学生ID' });
            }

            // 获取学生详细信息
            const student = await models.sp_students.findSync({ student_id: studentId });
            if (!student || student.errorMsg) {
                return res.status(404).json({ errorMsg: '未找到学生信息' });
            }

            // 获取实际专业信息：优先用 major 字段，为空则查 unit 表取 level=3 的专业名
            let actualMajor = student.major;
            console.log(`[DEBUG] 学生${studentId} | student.major="${student.major}" | student.unitId="${student.unitId}" | student.college="${student.college}"`);
            if (!actualMajor && student.unitId) {
                try {
                    const unitRecord = await models.unit.findSync({ unitId: student.unitId });
                    console.log(`[DEBUG] unit表查询结果:`, JSON.stringify(unitRecord));
                    if (unitRecord && !unitRecord.errorMsg) {
                        const unit = Array.isArray(unitRecord) ? unitRecord[0] : unitRecord;
                        console.log(`[DEBUG] unit.name="${unit?.name}" | unit.level=${unit?.level}`);
                        if (unit && unit.name && unit.level === 3) {
                            actualMajor = unit.name;
                        }
                    }
                } catch (e) {
                    console.log('查询unit表获取专业名失败:', e.message);
                }
            }
            console.log(`[DEBUG] 最终 actualMajor="${actualMajor}"`);

            // 获取学院名称（用于补充信息）
            let actualCollege = student.college;
            if (!actualCollege && student.unitId) {
                try {
                    const unitRecord = await models.unit.findSync({ unitId: student.unitId });
                    if (unitRecord && !unitRecord.errorMsg) {
                        const unit = Array.isArray(unitRecord) ? unitRecord[0] : unitRecord;
                        if (unit && unit.parentUnitId) {
                            const collegeRecord = await models.unit.findSync({ unitId: unit.parentUnitId });
                            if (collegeRecord && !collegeRecord.errorMsg) {
                                const college = Array.isArray(collegeRecord) ? collegeRecord[0] : collegeRecord;
                                if (college && college.name) {
                                    actualCollege = college.name;
                                }
                            }
                        }
                    }
                } catch (e) {
                    console.log('查询unit表获取学院名失败:', e.message);
                }
            }

            console.log(`[刷新岗位推荐] 学生${studentId} | 学院:${actualCollege || '未知'} | 专业:${actualMajor || '未知'}`);

            // 调用Python AI服务获取岗位推荐，强制刷新
            let recommendedJobs = [];
            try {
                const pythonUrl = Config.PYTHON_SERVICE_URL || 'http://localhost:8000';
                const token = req.headers.token || req.headers.authorization || 'test-token';
                const response = await axios.post(
                    `${pythonUrl}/v1/job-recommendation/recommend`,
                    {
                        student_id: studentId,
                        major: actualMajor || '通用专业',
                        college: actualCollege || '',
                        name: student.name || '',
                        force_refresh: true  // 强制刷新
                    },
                    {
                        timeout: 180000,  // 3分钟超时（大模型推理较慢）
                        headers: { 'token': token }
                    }
                );

                if (response.data && response.data.jobs) {
                    recommendedJobs = response.data.jobs;
                } else {
                    console.log('AI服务返回空数据，使用默认推荐');
                    recommendedJobs = getDefaultJobRecommendations(actualMajor || '');
                }
            } catch (error) {
                console.error('调用Python AI服务失败:', error.message);
                // 降级到默认推荐
                recommendedJobs = getDefaultJobRecommendations(actualMajor || '');
            }

            res.json({
                success: true,
                jobs: recommendedJobs,
                total: recommendedJobs.length,
                message: '已刷新岗位推荐'
            });

        } catch (error) {
            console.error('刷新岗位推荐接口错误:', error);
            res.status(500).json({ errorMsg: '服务器内部错误', detail: error.message });
        }
    });

    /**
     * 搜索岗位
     * GET /api/job-recommendation/search
     * @param {string} keyword - 搜索关键词
     * @param {string} studentId - 学生ID（可选）
     */
    app.get('/api/job-recommendation/search', async function (req, res) {
        try {
            const { keyword, studentId } = req.query;
            
            if (!keyword) {
                return res.status(400).json({ errorMsg: '缺少搜索关键词' });
            }

            // 获取岗位搜索库
            const jobLibrary = getJobSearchLibrary();
            
            // 根据关键词过滤
            const searchLower = keyword.toLowerCase();
            const searchResults = jobLibrary.filter(job => {
                return (
                    job.name.toLowerCase().includes(searchLower) ||
                    job.description.toLowerCase().includes(searchLower) ||
                    job.tags.some(tag => tag.toLowerCase().includes(searchLower)) ||
                    job.keySkills.some(skill => skill.toLowerCase().includes(searchLower))
                );
            });

            // 如果有学生ID，可以基于学生专业调整匹配度
            let finalResults = searchResults;
            if (studentId) {
                try {
                    const student = await models.sp_students.findSync({ student_id: studentId });
                    if (student && student.college) {
                        finalResults = adjustMatchScoreByMajor(searchResults, student.college);
                    }
                } catch (e) {
                    console.log('获取学生信息失败，使用原始搜索结果:', e.message);
                }
            }

            res.json({
                success: true,
                jobs: finalResults,
                total: finalResults.length,
                keyword: keyword
            });

        } catch (error) {
            console.error('岗位搜索接口错误:', error);
            res.status(500).json({ errorMsg: '服务器内部错误', detail: error.message });
        }
    });

    /**
     * 获取推荐视频资源
     * GET /api/job-recommendation/videos
     * @param {string} jobName - 岗位名称
     * @param {string} tags - 岗位标签（逗号分隔）
     */
    app.get('/api/job-recommendation/videos', async function (req, res) {
        try {
            const { jobName, tags } = req.query;
            
            if (!jobName) {
                return res.status(400).json({ errorMsg: '缺少岗位名称参数' });
            }

            // 调用Python AI服务获取视频推荐
            let videos = [];
            try {
                const pythonUrl = Config.PYTHON_SERVICE_URL || Config.PYTHONURL || 'http://localhost:8000';
                const aiResponse = await axios.get(`${pythonUrl}/api/job-videos`, {
                    params: {
                        job_name: jobName,
                        tags: tags || ''
                    },
                    timeout: 30000
                });
                
                if (aiResponse.data && aiResponse.data.videos) {
                    videos = aiResponse.data.videos;
                }
            } catch (aiError) {
                console.error('AI服务调用失败:', aiError.message);
                // 使用默认视频资源
                videos = getDefaultVideoResources(jobName);
            }

            // 处理封面URL：将B站直接链接替换为代理链接（解决防盗链403问题）
            videos = videos.map(video => {
                if (video.coverUrl && video.coverUrl.includes('hdslb.com')) {
                    // 使用代理接口
                    video.coverUrl = `/api/bilibili-image-proxy?url=${encodeURIComponent(video.coverUrl)}`;
                }
                return video;
            });

            res.json({
                success: true,
                videos: videos
            });

        } catch (error) {
            console.error('视频资源接口错误:', error);
            res.status(500).json({ errorMsg: '服务器内部错误', detail: error.message });
        }
    });

    // 辅助函数：根据专业获取默认岗位推荐 - 增加到6个岗位，包含入门级到高级
    function getDefaultJobRecommendations(major) {
        const majorLower = (major || '').toLowerCase();
        
        // 根据专业返回不同的默认推荐
        if (majorLower.includes('软件') || majorLower.includes('计算机') || majorLower.includes('程序')) {
            return [
                {
                    name: '软件开发工程师',
                    description: '负责软件系统的设计、开发、测试和维护工作',
                    icon: 'el-icon-monitor',
                    matchScore: 92,
                    tags: ['Java', 'Python', 'Spring Boot', 'MySQL'],
                    salary: '8K-18K',
                    keySkills: ['编程基础扎实', '熟悉常用框架', '数据库设计能力']
                },
                {
                    name: '前端开发工程师',
                    description: '负责Web应用的前端开发和用户体验优化',
                    icon: 'el-icon-s-platform',
                    matchScore: 88,
                    tags: ['HTML/CSS', 'JavaScript', 'Vue.js', 'React'],
                    salary: '7K-16K',
                    keySkills: ['前端框架熟练', 'UI/UX理解', '响应式开发']
                },
                {
                    name: '全栈开发工程师',
                    description: '能够独立完成前后端开发，具备完整的项目开发能力',
                    icon: 'el-icon-cpu',
                    matchScore: 85,
                    tags: ['全栈开发', 'Node.js', 'Vue', '数据库'],
                    salary: '10K-20K',
                    keySkills: ['前后端技术栈', '系统架构设计', '独立开发能力']
                },
                {
                    name: '测试工程师',
                    description: '负责软件质量保证，设计测试用例，执行自动化测试',
                    icon: 'el-icon-check',
                    matchScore: 78,
                    tags: ['自动化测试', 'Selenium', '性能测试', '缺陷管理'],
                    salary: '6K-14K',
                    keySkills: ['测试方法论', '自动化工具', '质量意识']
                },
                {
                    name: '运维工程师',
                    description: '负责系统部署、监控、维护和性能优化',
                    icon: 'el-icon-setting',
                    matchScore: 72,
                    tags: ['Linux', 'Docker', 'Kubernetes', 'CI/CD'],
                    salary: '7K-15K',
                    keySkills: ['系统管理', '容器技术', '自动化运维']
                },
                {
                    name: '技术支持工程师',
                    description: '为客户提供技术支持和解决方案，解决技术问题',
                    icon: 'el-icon-service',
                    matchScore: 65,
                    tags: ['沟通', '问题解决', '客户服务', '技术文档'],
                    salary: '5K-12K',
                    keySkills: ['技术基础', '沟通能力', '服务意识']
                }
            ];
        } else if (majorLower.includes('数据') || majorLower.includes('大数据')) {
            return [
                {
                    name: '数据分析师',
                    description: '运用数据分析工具和技术，从数据中发现价值，支持业务决策',
                    icon: 'el-icon-data-line',
                    matchScore: 90,
                    tags: ['Python', 'SQL', '数据可视化', '统计分析'],
                    salary: '8K-18K',
                    keySkills: ['数据分析能力', '统计学基础', '业务理解']
                },
                {
                    name: '大数据开发工程师',
                    description: '负责大数据平台的开发和数据处理，构建数据仓库',
                    icon: 'el-icon-coin',
                    matchScore: 88,
                    tags: ['Hadoop', 'Spark', 'Kafka', 'Hive'],
                    salary: '10K-22K',
                    keySkills: ['分布式系统', '数据仓库', 'ETL开发']
                },
                {
                    name: '算法工程师',
                    description: '开发和优化机器学习算法，解决实际业务问题',
                    icon: 'el-icon-magic-stick',
                    matchScore: 85,
                    tags: ['机器学习', '深度学习', 'Python', 'TensorFlow'],
                    salary: '12K-25K',
                    keySkills: ['算法基础', '模型优化', '数学功底']
                },
                {
                    name: '数据产品经理',
                    description: '负责数据产品的规划、设计和落地，推动数据驱动决策',
                    icon: 'el-icon-s-management',
                    matchScore: 80,
                    tags: ['产品设计', '数据分析', '用户研究', '项目管理'],
                    salary: '9K-18K',
                    keySkills: ['产品思维', '数据分析', '沟通协调']
                },
                {
                    name: '数据仓库工程师',
                    description: '负责数据仓库的设计、构建和维护，支持数据分析和报表',
                    icon: 'el-icon-office-building',
                    matchScore: 75,
                    tags: ['ETL', '数据建模', 'SQL', '数据治理'],
                    salary: '8K-16K',
                    keySkills: ['数据建模', 'SQL优化', 'ETL开发']
                },
                {
                    name: '商业智能分析师',
                    description: '通过数据分析提供商业洞察，支持业务决策和战略规划',
                    icon: 'el-icon-trend-charts',
                    matchScore: 70,
                    tags: ['商业分析', '数据可视化', '报表开发', '业务理解'],
                    salary: '7K-15K',
                    keySkills: ['业务分析', '数据可视化', '沟通能力']
                }
            ];
        } else {
            // 通用推荐 - 提供6个多样化岗位，包含入门级到高级
            return [
                {
                    name: '软件开发工程师',
                    description: '负责软件系统的设计、开发、测试和维护工作',
                    icon: 'el-icon-monitor',
                    matchScore: 85,
                    tags: ['Java', 'Python', 'Vue', 'MySQL'],
                    salary: '8K-16K',
                    keySkills: ['编程基础', '逻辑思维', '学习能力']
                },
                {
                    name: '前端开发工程师',
                    description: '负责Web应用的前端开发和用户体验优化',
                    icon: 'el-icon-s-platform',
                    matchScore: 82,
                    tags: ['HTML/CSS', 'JavaScript', 'Vue/React', '响应式'],
                    salary: '7K-15K',
                    keySkills: ['前端框架', 'UI设计', '响应式开发']
                },
                {
                    name: '测试工程师',
                    description: '负责软件质量保证和测试工作',
                    icon: 'el-icon-check',
                    matchScore: 75,
                    tags: ['自动化测试', '性能测试', '缺陷管理', '测试用例'],
                    salary: '6K-13K',
                    keySkills: ['测试方法', '自动化工具', '质量意识']
                },
                {
                    name: '运维工程师',
                    description: '负责系统部署、监控和维护',
                    icon: 'el-icon-setting',
                    matchScore: 70,
                    tags: ['Linux', 'Docker', 'K8s', 'CI/CD'],
                    salary: '7K-14K',
                    keySkills: ['系统管理', '容器技术', '自动化运维']
                },
                {
                    name: '产品经理助理',
                    description: '协助产品经理进行需求分析、产品设计和项目管理',
                    icon: 'el-icon-s-management',
                    matchScore: 65,
                    tags: ['需求分析', '产品设计', '用户研究', '项目管理'],
                    salary: '6K-12K',
                    keySkills: ['逻辑思维', '沟通能力', '文档能力']
                },
                {
                    name: '技术支持工程师',
                    description: '为客户提供技术支持和解决方案',
                    icon: 'el-icon-service',
                    matchScore: 60,
                    tags: ['沟通', '问题解决', '客户服务', '技术文档'],
                    salary: '5K-11K',
                    keySkills: ['技术基础', '沟通能力', '服务意识']
                }
            ];
        }
    }

    // 辅助函数：岗位映射到知识点
    function mapJobToKnowledgePoints(jobName) {
        const jobLower = jobName.toLowerCase();
        
        if (jobLower.includes('前端')) {
            return [
                { name: 'HTML/CSS基础', description: '掌握网页结构和样式设计' },
                { name: 'JavaScript编程', description: '掌握JS语法和DOM操作' },
                { name: '前端框架', description: '熟悉Vue/React等框架使用' },
                { name: '响应式设计', description: '掌握移动端适配技术' },
                { name: '前端工程化', description: '了解Webpack/Vite等工具'
                }
            ];
        } else if (jobLower.includes('数据')) {
            return [
                { name: 'SQL数据库', description: '掌握SQL查询和数据库设计' },
                { name: 'Python数据分析', description: '使用Pandas等库进行数据分析' },
                { name: '统计学基础', description: '理解统计概念和数据分布' },
                { name: '数据可视化', description: '使用图表展示数据洞察' },
                { name: '机器学习基础', description: '了解常用机器学习算法'
                }
            ];
        } else {
            // 默认软件开发岗位
            return [
                { name: '编程语言基础', description: '掌握Java/Python等编程语言' },
                { name: '数据结构与算法', description: '理解常用数据结构和算法' },
                { name: '数据库操作', description: '熟悉SQL语言和数据库设计' },
                { name: '软件工程', description: '掌握软件开发流程和方法' },
                { name: '版本控制', description: '熟练使用Git进行代码管理'
                }
            ];
        }
    }

    // 辅助函数：计算知识点掌握度
    function calculateKnowledgeScore(knowledgePoint, courseProgress, chapterProgress) {
        // 基于真实课程进度计算知识点掌握度
        let totalProgress = 0;
        let count = 0;
        
        // 根据知识点名称匹配相关课程
        courseProgress.forEach(progress => {
            if (isRelatedCourse(progress, knowledgePoint)) {
                totalProgress += progress.mastery_degree || 0;
                count++;
            }
        });

        // 如果有课程数据，返回真实掌握度
        if (count > 0) {
            return Math.round(totalProgress / count);
        }

        // 如果没有相关课程数据，基于章节进度估算
        // 注意：这是估算值，会标注为"预估"
        const avgChapterProgress = chapterProgress.length > 0 
            ? chapterProgress.reduce((sum, cp) => sum + (cp.progress || 0), 0) / chapterProgress.length 
            : 0;
        
        // 返回估算值，但会低于实际可能值，鼓励学生继续学习
        return Math.round(avgChapterProgress * 80);
    }

    // 辅助函数：判断课程是否与知识点相关
    function isRelatedCourse(progress, knowledgePoint) {
        // 根据知识点关键词匹配课程名称
        const courseName = (progress.course_name || '').toLowerCase();
        const knowledgeName = (knowledgePoint.name || '').toLowerCase();
        
        // 定义知识点与课程的映射关系
        const keywordMap = {
            'html': ['web', '前端', 'html', '网页'],
            'css': ['web', '前端', 'css', '样式'],
            'javascript': ['js', 'javascript', '前端', '脚本'],
            'vue': ['vue', '前端', '框架'],
            'react': ['react', '前端', '框架'],
            'java': ['java', '编程', '后端'],
            'python': ['python', '编程', '数据'],
            'sql': ['sql', '数据库', 'mysql'],
            '数据库': ['sql', '数据库', 'mysql', 'data'],
            '算法': ['算法', '数据结构', 'algorithm'],
            '数据结构': ['算法', '数据结构', 'data structure'],
            'git': ['git', '版本控制', 'github'],
            'linux': ['linux', '运维', '系统'],
            'docker': ['docker', '容器', '运维'],
            '测试': ['测试', 'test', 'qa'],
            '数据分析': ['数据', 'python', 'pandas'],
            '机器学习': ['机器学习', 'ml', 'ai', '人工智能']
        };
        
        // 检查知识点关键词是否匹配课程
        for (const [keyword, relatedTerms] of Object.entries(keywordMap)) {
            if (knowledgeName.includes(keyword)) {
                for (const term of relatedTerms) {
                    if (courseName.includes(term)) {
                        return true;
                    }
                }
            }
        }
        
        // 默认不相关
        return false;
    }

    // 辅助函数：获取岗位搜索库
    function getJobSearchLibrary() {
        return [
            {
                name: 'Java开发工程师',
                description: '使用Java语言进行企业级应用开发，熟悉Spring全家桶',
                icon: 'el-icon-coffee-cup',
                matchScore: 85,
                tags: ['Java', 'Spring Boot', 'MySQL', 'Redis', '微服务'],
                salary: '9K-18K',
                keySkills: ['Java基础扎实', 'Spring框架', '数据库设计', '分布式系统']
            },
            {
                name: 'Python开发工程师',
                description: '使用Python进行Web开发、数据分析或人工智能项目',
                icon: 'el-icon-snake',
                matchScore: 82,
                tags: ['Python', 'Django', 'Flask', '数据分析', '机器学习'],
                salary: '8K-16K',
                keySkills: ['Python熟练', 'Web框架', '数据处理', '算法基础']
            },
            {
                name: 'Go开发工程师',
                description: '使用Go语言进行高并发、高性能的后端服务开发',
                icon: 'el-icon-go',
                matchScore: 80,
                tags: ['Go', 'Gin', '微服务', '高并发', '分布式'],
                salary: '10K-20K',
                keySkills: ['Go语言', '并发编程', '微服务架构', '性能优化']
            },
            {
                name: '前端开发工程师',
                description: '负责Web应用的前端开发和用户体验优化',
                icon: 'el-icon-s-platform',
                matchScore: 88,
                tags: ['HTML/CSS', 'JavaScript', 'Vue.js', 'React', 'TypeScript'],
                salary: '7K-16K',
                keySkills: ['前端框架熟练', 'UI/UX理解', '响应式开发', '性能优化']
            },
            {
                name: '移动端开发工程师',
                description: '负责iOS或Android移动应用开发',
                icon: 'el-icon-mobile-phone',
                matchScore: 78,
                tags: ['iOS', 'Android', 'Flutter', 'React Native', '跨平台'],
                salary: '8K-17K',
                keySkills: ['移动开发', 'UI适配', '性能优化', '原生开发']
            },
            {
                name: '全栈开发工程师',
                description: '能够独立完成前后端开发，具备完整的项目开发能力',
                icon: 'el-icon-cpu',
                matchScore: 85,
                tags: ['全栈开发', 'Node.js', 'Vue', '数据库', 'DevOps'],
                salary: '10K-20K',
                keySkills: ['前后端技术栈', '系统架构设计', '独立开发能力', '项目管理']
            },
            {
                name: '数据分析师',
                description: '运用数据分析工具和技术，从数据中发现价值，支持业务决策',
                icon: 'el-icon-data-line',
                matchScore: 90,
                tags: ['Python', 'SQL', '数据可视化', '统计分析', '业务分析'],
                salary: '8K-18K',
                keySkills: ['数据分析能力', '统计学基础', '业务理解', '数据可视化']
            },
            {
                name: '大数据开发工程师',
                description: '负责大数据平台的开发和数据处理，构建数据仓库',
                icon: 'el-icon-coin',
                matchScore: 88,
                tags: ['Hadoop', 'Spark', 'Kafka', 'Hive', '数据仓库'],
                salary: '10K-22K',
                keySkills: ['分布式系统', '数据仓库', 'ETL开发', '数据治理']
            },
            {
                name: '算法工程师',
                description: '开发和优化机器学习算法，解决实际业务问题',
                icon: 'el-icon-magic-stick',
                matchScore: 85,
                tags: ['机器学习', '深度学习', 'Python', 'TensorFlow', 'PyTorch'],
                salary: '12K-25K',
                keySkills: ['算法基础', '模型优化', '数学功底', '工程实现']
            },
            {
                name: '测试工程师',
                description: '负责软件质量保证，设计测试用例，执行自动化测试',
                icon: 'el-icon-check',
                matchScore: 78,
                tags: ['自动化测试', 'Selenium', '性能测试', '缺陷管理', '测试开发'],
                salary: '6K-14K',
                keySkills: ['测试方法论', '自动化工具', '质量意识', '编程能力']
            },
            {
                name: '运维工程师',
                description: '负责系统部署、监控、维护和性能优化',
                icon: 'el-icon-setting',
                matchScore: 72,
                tags: ['Linux', 'Docker', 'Kubernetes', 'CI/CD', '监控'],
                salary: '7K-15K',
                keySkills: ['系统管理', '容器技术', '自动化运维', '故障排查']
            },
            {
                name: '网络安全工程师',
                description: '负责系统安全防护、漏洞检测和安全加固',
                icon: 'el-icon-lock',
                matchScore: 68,
                tags: ['网络安全', '渗透测试', '安全防护', '漏洞扫描', '安全加固'],
                salary: '10K-20K',
                keySkills: ['安全知识', '渗透测试', '安全加固', '应急响应']
            },
            {
                name: '云计算工程师',
                description: '负责云平台部署、运维和优化',
                icon: 'el-icon-cloudy',
                matchScore: 65,
                tags: ['AWS', '阿里云', 'Docker', 'K8s', '云原生'],
                salary: '9K-19K',
                keySkills: ['云平台', '容器技术', '自动化运维', '成本优化']
            },
            {
                name: '区块链开发工程师',
                description: '负责区块链应用开发和智能合约编写',
                icon: 'el-icon-link',
                matchScore: 62,
                tags: ['区块链', '智能合约', 'Solidity', 'Web3', '去中心化'],
                salary: '12K-25K',
                keySkills: ['区块链原理', '智能合约', '密码学', '分布式系统']
            },
            {
                name: 'UI设计师',
                description: '负责产品界面设计，提升用户体验',
                icon: 'el-icon-picture',
                matchScore: 75,
                tags: ['UI设计', '用户体验', 'Figma', 'Sketch', '交互设计'],
                salary: '7K-14K',
                keySkills: ['设计软件', '审美能力', '用户体验', '设计规范']
            },
            {
                name: '产品经理',
                description: '负责产品规划、需求分析和项目管理',
                icon: 'el-icon-s-management',
                matchScore: 72,
                tags: ['产品设计', '需求分析', '项目管理', '用户研究', '市场分析'],
                salary: '8K-16K',
                keySkills: ['产品思维', '沟通能力', '项目管理', '数据分析']
            },
            {
                name: '项目经理',
                description: '负责项目计划、进度控制和团队协调',
                icon: 'el-icon-timer',
                matchScore: 70,
                tags: ['项目管理', '团队协作', '进度控制', '风险管理', '沟通协调'],
                salary: '9K-18K',
                keySkills: ['项目管理', '沟通协调', '风险控制', '团队管理']
            },
            {
                name: '技术支持工程师',
                description: '为客户提供技术支持和解决方案',
                icon: 'el-icon-service',
                matchScore: 65,
                tags: ['沟通', '问题解决', '客户服务', '技术文档', '故障排除'],
                salary: '5K-12K',
                keySkills: ['技术基础', '沟通能力', '服务意识', '问题解决']
            },
            {
                name: '数据产品经理',
                description: '负责数据产品的规划、设计和落地，推动数据驱动决策',
                icon: 'el-icon-s-data',
                matchScore: 80,
                tags: ['产品设计', '数据分析', '用户研究', '项目管理', '数据驱动'],
                salary: '9K-18K',
                keySkills: ['产品思维', '数据分析', '沟通协调', '业务理解']
            },
            {
                name: '数据仓库工程师',
                description: '负责数据仓库的设计、构建和维护，支持数据分析和报表',
                icon: 'el-icon-office-building',
                matchScore: 75,
                tags: ['ETL', '数据建模', 'SQL', '数据治理', '数据仓库'],
                salary: '8K-16K',
                keySkills: ['数据建模', 'SQL优化', 'ETL开发', '数据质量']
            },
            {
                name: '商业智能分析师',
                description: '通过数据分析提供商业洞察，支持业务决策和战略规划',
                icon: 'el-icon-trend-charts',
                matchScore: 70,
                tags: ['商业分析', '数据可视化', '报表开发', '业务理解', '战略分析'],
                salary: '7K-15K',
                keySkills: ['业务分析', '数据可视化', '沟通能力', '商业敏感度']
            }
        ];
    }

    // 辅助函数：根据专业调整匹配度
    function adjustMatchScoreByMajor(jobs, major) {
        const majorLower = (major || '').toLowerCase();
        
        return jobs.map(job => {
            let adjustedScore = job.matchScore;
            
            // 根据专业相关性调整匹配度
            if (majorLower.includes('软件') || majorLower.includes('计算机') || majorLower.includes('程序')) {
                if (job.tags.some(tag => ['Java', 'Python', '前端', '后端', '全栈'].includes(tag))) {
                    adjustedScore = Math.min(job.matchScore + 10, 95);
                }
            } else if (majorLower.includes('数据') || majorLower.includes('大数据')) {
                if (job.tags.some(tag => ['数据分析', '大数据', '算法', '数据仓库'].includes(tag))) {
                    adjustedScore = Math.min(job.matchScore + 12, 95);
                }
            } else if (majorLower.includes('网络') || majorLower.includes('安全')) {
                if (job.tags.some(tag => ['网络安全', '安全防护', '渗透测试'].includes(tag))) {
                    adjustedScore = Math.min(job.matchScore + 15, 95);
                }
            }
            
            return {
                ...job,
                matchScore: adjustedScore
            };
        });
    }

    // 辅助函数：获取默认视频资源 - 使用B站搜索链接
    function getDefaultVideoResources(jobName) {
        // B站统一占位封面（搜索页通用图）
        const DEFAULT_COVER = 'https://i0.hdslb.com/bfs/archive/placeholder_cover.png';
        
        const jobLower = jobName.toLowerCase();
        
        if (jobLower.includes('前端')) {
            return [
                {
                    title: 'Vue3完整开发教程',
                    description: '从入门到实战，掌握Vue3核心特性',
                    coverUrl: 'https://i0.hdslb.com/bfs/archive/placeholder_cover.png',
                    duration: '52:30',
                    source: 'B站',
                    views: '25.6万',
                    url: 'https://search.bilibili.com/all?keyword=Vue3%E5%AE%8C%E6%95%B4%E5%BC%80%E5%8F%91%E6%95%99%E7%A8%8B'
                },
                {
                    title: 'JavaScript高级程序设计',
                    description: '深入理解JS核心概念和高级特性',
                    coverUrl: DEFAULT_COVER,
                    duration: '38:45',
                    source: 'B站',
                    views: '15.3万',
                    url: 'https://search.bilibili.com/all?keyword=JavaScript%E9%AB%98%E7%BA%A7%E7%A8%8B%E5%BA%8F%E8%AE%BE%E8%AE%A1'
                },
                {
                    title: 'React18新特性实战',
                    description: '学习React18的并发特性和Hooks最佳实践',
                    coverUrl: DEFAULT_COVER,
                    duration: '42:20',
                    source: 'B站',
                    views: '18.9万',
                    url: 'https://search.bilibili.com/all?keyword=React18%E6%96%B0%E7%89%B9%E6%80%A7%E5%AE%9E%E6%88%98'
                },
                {
                    title: 'TypeScript从入门到精通',
                    description: '掌握TS类型系统，提升代码质量和开发效率',
                    coverUrl: DEFAULT_COVER,
                    duration: '48:00',
                    source: 'B站',
                    views: '20.1万',
                    url: 'https://search.bilibili.com/all?keyword=TypeScript%E4%BB%8E%E5%85%A5%E9%97%A8%E5%88%B0%E7%B2%BE%E9%80%9A'
                },
                {
                    title: '前端工程化与性能优化',
                    description: 'Webpack5配置、代码分割、懒加载等优化技巧',
                    coverUrl: DEFAULT_COVER,
                    duration: '35:15',
                    source: 'B站',
                    views: '12.4万',
                    url: 'https://search.bilibili.com/all?keyword=%E5%89%8D%E7%AB%AF%E5%B7%A5%E7%A8%8B%E5%8C%96%E4%B8%8E%E6%80%A7%E8%83%BD%E4%BC%98%E5%8C%96'
                },
                {
                    title: 'CSS3动画与特效实战',
                    description: '学习CSS3动画、过渡效果和视觉特效制作',
                    coverUrl: DEFAULT_COVER,
                    duration: '32:15',
                    source: 'B站',
                    views: '11.8万',
                    url: 'https://search.bilibili.com/all?keyword=CSS3%E5%8A%A8%E7%94%BB%E4%B8%8E%E7%89%B9%E6%95%88%E5%AE%9E%E6%88%98'
                }
            ];
        } else if (jobLower.includes('数据')) {
            return [
                {
                    title: 'Python数据分析实战',
                    description: '使用Pandas进行数据处理和分析',
                    coverUrl: DEFAULT_COVER,
                    duration: '45:20',
                    source: 'B站',
                    views: '18.7万',
                    url: 'https://search.bilibili.com/all?keyword=Python%E6%95%B0%E6%8D%AE%E5%88%86%E6%9E%90%E5%AE%9E%E6%88%98'
                },
                {
                    title: 'SQL从入门到精通',
                    description: '数据库查询和优化技巧',
                    coverUrl: DEFAULT_COVER,
                    duration: '35:15',
                    source: 'B站',
                    views: '22.1万',
                    url: 'https://search.bilibili.com/all?keyword=SQL%E4%BB%8E%E5%85%A5%E9%97%A8%E5%88%B0%E7%B2%BE%E9%80%9A'
                },
                {
                    title: '数据可视化与报表制作',
                    description: '使用Matplotlib、ECharts制作专业数据图表',
                    coverUrl: DEFAULT_COVER,
                    duration: '28:40',
                    source: 'B站',
                    views: '14.5万',
                    url: 'https://search.bilibili.com/all?keyword=%E6%95%B0%E6%8D%AE%E5%8F%AF%E8%A7%86%E5%8C%96%E4%B8%8E%E6%8A%A5%E8%A1%A8%E5%88%B6%E4%BD%9C'
                },
                {
                    title: '机器学习入门到实战',
                    description: 'sklearn机器学习算法原理和应用实例',
                    coverUrl: DEFAULT_COVER,
                    duration: '55:30',
                    source: 'B站',
                    views: '32.8万',
                    url: 'https://search.bilibili.com/all?keyword=%E6%9C%BA%E5%99%A8%E5%AD%A6%E4%B9%A0%E5%85%A5%E9%97%A8%E5%88%B0%E5%AE%9E%E6%88%98'
                },
                {
                    title: '数据挖掘与特征工程',
                    description: '数据预处理、特征提取和模型评估方法',
                    coverUrl: DEFAULT_COVER,
                    duration: '42:15',
                    source: 'B站',
                    views: '16.3万',
                    url: 'https://search.bilibili.com/all?keyword=%E6%95%B0%E6%8D%AE%E6%8C%96%E6%8E%98%E4%B8%8E%E7%89%B9%E5%BE%81%E5%B7%A5%E7%A8%8B'
                },
                {
                    title: '大数据技术栈入门',
                    description: 'Hadoop、Spark、Hive等大数据技术介绍',
                    coverUrl: DEFAULT_COVER,
                    duration: '38:30',
                    source: 'B站',
                    views: '19.5万',
                    url: 'https://search.bilibili.com/all?keyword=%E5%A4%A7%E6%95%B0%E6%8D%AE%E6%8A%80%E6%9C%AF%E6%A0%88%E5%85%A5%E9%97%A8'
                }
            ];
        } else {
            return [
                {
                    title: 'Java开发工程师成长路线',
                    description: '从入门到精通的完整学习路径',
                    coverUrl: DEFAULT_COVER,
                    duration: '45:30',
                    source: 'B站',
                    views: '12.5万',
                    url: 'https://search.bilibili.com/all?keyword=Java%E5%BC%80%E5%8F%91%E5%B7%A5%E7%A8%8B%E5%B8%88%E6%88%90%E9%95%BF%E8%B7%AF%E7%BA%BF'
                },
                {
                    title: '数据结构与算法精讲',
                    description: '面试必备的数据结构与算法知识点',
                    coverUrl: DEFAULT_COVER,
                    duration: '32:15',
                    source: 'B站',
                    views: '8.3万',
                    url: 'https://search.bilibili.com/all?keyword=%E6%95%B0%E6%8D%AE%E7%BB%93%E6%9E%84%E4%B8%8E%E7%AE%97%E6%B3%95%E7%B2%BE%E8%AE%B2'
                },
                {
                    title: 'Spring Boot实战教程',
                    description: '企业级应用开发实战，手把手教你搭建项目',
                    coverUrl: DEFAULT_COVER,
                    duration: '58:20',
                    source: 'B站',
                    views: '15.2万',
                    url: 'https://search.bilibili.com/all?keyword=Spring%20Boot%E5%AE%9E%E6%88%98%E6%95%99%E7%A8%8B'
                },
                {
                    title: 'MySQL数据库优化技巧',
                    description: '数据库性能优化和索引设计最佳实践',
                    coverUrl: DEFAULT_COVER,
                    duration: '28:45',
                    source: 'B站',
                    views: '6.7万',
                    url: 'https://search.bilibili.com/all?keyword=MySQL%E6%95%B0%E6%8D%AE%E5%BA%93%E4%BC%98%E5%8C%96%E6%8A%80%E5%B7%A7'
                },
                {
                    title: 'Redis缓存技术详解',
                    description: 'Redis数据结构和分布式缓存应用场景',
                    coverUrl: DEFAULT_COVER,
                    duration: '36:20',
                    source: 'B站',
                    views: '9.8万',
                    url: 'https://search.bilibili.com/all?keyword=Redis%E7%BC%93%E5%AD%98%E6%8A%80%E6%9C%AF%E8%AF%A6%E8%A7%A3'
                },
                {
                    title: 'Git版本控制入门',
                    description: 'Git常用命令和团队协作工作流',
                    coverUrl: DEFAULT_COVER,
                    duration: '25:10',
                    source: 'B站',
                    views: '21.4万',
                    url: 'https://search.bilibili.com/all?keyword=Git%E7%89%88%E6%9C%AC%E6%8E%A7%E5%88%B6%E5%85%A5%E9%97%A8'
                }
            ];
        }
    }
};
