(function (G) {
    window["components_CourseDetail_CourseDetail"]({
        "component": true,
        "usingComponents": {}
    }, {
        template: '#TEMPLATE_components_CourseDetail_CourseDetail',

        props: {
            // 当前激活的标签索引（由父组件传入）
            activeTab: {
                type: Number,
                default: 0
            },
            // 标签配置
            tabs: {
                type: Array,
                default: function () {
                    return [
                        {label: '自主学习', emptyText: '自主学习内容将在此展示...'},
                        {label: '能力画像', emptyText: '能力画像内容将在此展示...'},

                        {label: '课程作业', emptyText: '课程作业内容将在此展示...'},
                        {label: '错题集', emptyText: '错题集内容将在此展示...'},
                        {label: '实验项目', emptyText: '实验项目内容将在此展示...'} ,
                        {label: '课堂抢答', emptyText: '课堂抢答内容将在此展示...'},
                    ];
                }
            },
            // 进度数据（由父组件传入，如果传入则组件不请求接口）
            progressData: {
                type: Object,
                default: null
            }
        },

        data: function () {
            return {
                showIntro: false,
                loading: false,
                courseInfo: {
                    courseId: '',
                    courseName: '',
                    courseType: '必修课',
                    teacherName: '',
                    studentCount: 0,
                    semester: '',
                    progress: 0,
                    learnedPoints: 0,
                    totalPoints: 0,
                    courseIntro: ''
                },
                courseProgress: 0,
                chapterProgressList: [],
                level3ChapterProgressList: [],
                loginCheckInterval: null,
                loginTimeoutId: null
            };
        },

        computed: {
            courseTypeClass() {
                return this.courseInfo.courseType === '必修课' ? 'required' : 'optional';
            },
            courseName() {
                return this.courseInfo.courseName || '课程名称';
            },
            courseType() {
                return this.courseInfo.courseType;
            },
            teacherName() {
                return this.courseInfo.teacherName || '未知教师';
            },
            studentCount() {
                return this.courseInfo.studentCount;
            },
            semester() {
                return this.courseInfo.semester;
            },
            progress() {
                return this.courseInfo.progress;
            },
            learnedPoints() {
                return this.courseInfo.learnedPoints;
            },
            totalPoints() {
                return this.courseInfo.totalPoints;
            },
            courseIntro() {
                return this.courseInfo.courseIntro || '暂无课程简介';
            }
        },

        watch: {
            // 监听 progressData 的变化，如果父组件传入了数据，则更新组件数据
            progressData: {
                handler(newVal) {
                    if (newVal && newVal.data) {
                        // 父组件传入了进度数据，更新组件数据
                        const progressData = newVal.data;
                        this.courseProgress = progressData.courseProgress || 0;
                        this.chapterProgressList = progressData.chapterProgressList || [];
                        this.level3ChapterProgressList = progressData.level3ChapterProgressList || [];
                        this.courseInfo.progress = Math.round(this.courseProgress);
                        // 如果章节数据已加载，更新知识点统计
                        this.updateKnowledgePointsIfReady();
                        console.log('进度数据已更新（来自父组件）');
                    }
                },
                immediate: false,
                deep: true
            }
        },

        mounted() {
            // 检查登录状态，如果已登录则直接初始化，否则等待登录完成
            this.checkLoginAndInit();
        },

        beforeDestroy() {
            // 清理定时器
            if (this.loginCheckInterval) {
                clearInterval(this.loginCheckInterval);
                this.loginCheckInterval = null;
            }
            if (this.loginTimeoutId) {
                clearTimeout(this.loginTimeoutId);
                this.loginTimeoutId = null;
            }
        },

        methods: {
            // 检查登录状态并初始化
            checkLoginAndInit() {
                // 检查是否已经有 token 和用户信息
                const userInfo = sessionStorage.getItem('user');
                const isLogined = G.Storage.get('logined');

                // 更严格的登录检查：需要有用户信息、登录标记，且用户信息中有 token
                let hasValidToken = false;
                if (userInfo) {
                    try {
                        const user = JSON.parse(userInfo);
                        hasValidToken = !!(user && user.token);
                    } catch (e) {
                        console.warn('解析用户信息失败:', e);
                    }
                }

                if (userInfo && isLogined && hasValidToken) {
                    // 已登录，直接初始化
                    console.log('用户已登录，开始初始化课程数据');
                    this.initCourseData();
                } else {
                    // 未登录，等待登录完成
                    console.log('等待用户登录完成...');
                    this.waitForLogin();
                }
            },

            // 等待登录完成
            waitForLogin() {
                let hasInitialized = false; // 防止重复初始化

                const checkInterval = setInterval(() => {
                    const userInfo = sessionStorage.getItem('user');
                    const isLogined = G.Storage.get('logined');

                    // 检查是否有有效的 token
                    let hasValidToken = false;
                    if (userInfo) {
                        try {
                            const user = JSON.parse(userInfo);
                            hasValidToken = !!(user && user.token);
                        } catch (e) {
                            // 忽略解析错误，继续等待
                        }
                    }

                    if (userInfo && isLogined && hasValidToken && !hasInitialized) {
                        console.log('登录完成，开始初始化课程数据');
                        hasInitialized = true;
                        clearInterval(checkInterval);
                        this.initCourseData();
                    }
                }, 100); // 每 100ms 检查一次

                // 设置超时，避免无限等待
                const timeoutId = setTimeout(() => {
                    if (!hasInitialized) {
                        console.warn('等待登录超时，使用默认数据');
                        hasInitialized = true;
                        clearInterval(checkInterval);
                        this.initCourseData();
                    }
                }, 5000); // 5 秒超时

                // 保存定时器 ID，以便在组件销毁时清理
                this.loginCheckInterval = checkInterval;
                this.loginTimeoutId = timeoutId;
            },

            // 初始化课程数据
            async initCourseData() {
                this.loading = true;
                try {
                    await Promise.all([
                        this.getCourseInfo(),
                        this.initChaptersAndProgress()
                    ]);
                } catch (error) {
                    console.error('初始化课程数据失败:', error);
                } finally {
                    this.loading = false;
                }
            },

            // 获取课程信息
            async getCourseInfo() {
                try {
                    // 从 sessionStorage 获取课程信息
                    const courseStr = sessionStorage.getItem('course');
                    if (courseStr) {
                        const courseData = JSON.parse(courseStr);

                        // 映射课程信息
                        this.courseInfo.courseId = courseData.sp_course_id || '';
                        this.courseInfo.courseName = courseData.csname || '';
                        this.courseInfo.teacherName = courseData.teacherName || '未知教师';
                        this.courseInfo.courseType = courseData.type === '高校' ? '必修课' : (courseData.type || '必修课');
                        this.courseInfo.semester = courseData.introduce ? this.formatSemester(courseData.introduce) : '';
                        this.courseInfo.courseIntro = courseData.remark || '暂无课程简介';

                        // 设置默认值（可以从 API 获取实际数据）
                        try {
                            const studentCountRes = await G.get(`/api/model/course_students`, {
                                sp_course_id: this.courseInfo.courseId
                            });
                            if (studentCountRes && Array.isArray(studentCountRes)) {
                                // 提取所有学生 ID 并去重
                                const uniqueStudentIds = [...new Set(studentCountRes.map(item => item.sp_student_id))];
                                this.courseInfo.studentCount = uniqueStudentIds.length;
                            } else {
                                this.courseInfo.studentCount = 128; // 默认值
                            }
                        } catch (error) {
                            console.warn('获取学生数量失败，使用默认值:', error);
                            this.courseInfo.studentCount = 128; // 默认值
                        }
                        this.courseInfo.progress = 0;
                        this.courseInfo.learnedPoints = 0;
                        this.courseInfo.totalPoints = 0;

                        console.log('课程信息已加载:', this.courseInfo);
                    } else {
                        console.warn('未找到课程信息，请先选择课程');
                    }
                } catch (e) {
                    console.error('解析课程信息失败:', e);
                }
            },

            // 获取章节与进度数据并映射
            async initChaptersAndProgress() {
                try {
                    const userInfo = JSON.parse(sessionStorage.getItem('user')) || {};
                    const course = JSON.parse(sessionStorage.getItem('course')) || {};
                    const sp_students_id = userInfo?.stu?.student_id;
                    const sp_course_id = course?.sp_course_id;

                    if (!sp_course_id) {
                        console.warn('未找到课程 ID');
                        return;
                    }

                    // 1) 获取进度 - 如果父组件传入了 progressData，则使用传入的数据，否则请求接口
                    if (this.progressData && this.progressData.data) {
                        // 使用父组件传入的进度数据
                        const progressData = this.progressData.data;
                        this.courseProgress = progressData.courseProgress || 0;
                        this.chapterProgressList = progressData.chapterProgressList || [];
                        this.level3ChapterProgressList = progressData.level3ChapterProgressList || [];
                        this.courseInfo.progress = Math.round(this.courseProgress);
                        console.log('使用父组件传入的进度数据');
                    } else if (sp_students_id && sp_course_id) {
                        // 没有传入数据，自己请求接口
                        try {
                            const progressRes = await G.get(`/v1/chapter/student/progress`, {
                                sp_students_id,
                                sp_course_id
                            });
                            if (progressRes && progressRes.success && progressRes.data) {
                                this.courseProgress = progressRes.data.courseProgress || 0;
                                this.chapterProgressList = progressRes.data.chapterProgressList || [];
                                this.level3ChapterProgressList = progressRes.data.level3ChapterProgressList || [];
                                this.courseInfo.progress = Math.round(this.courseProgress);
                            } else {
                                console.warn('进度数据格式不正确:', progressRes);
                                this.setDefaultProgressData();
                            }
                        } catch (error) {
                            console.warn('获取进度数据失败，使用默认值:', error);
                            this.setDefaultProgressData();
                        }
                    }

                    // 2) 获取章节树（sp_chapter），仅使用 2 级->3 级
                    let all = [];
                    try {
                        const chapterRes = await G.get('/api/model/sp_chapter', { sp_course_id });
                        all = Array.isArray(chapterRes) ? chapterRes : [];
                    } catch (error) {
                        console.warn('获取章节数据失败:', error);
                        all = [];
                    }

                    // 提取三级章节
                    const rawLevel3 = all.filter(ch => String(ch.type) === '3');

                    // 3) 统计课程知识点（按三级计）
                    const totalPoints = rawLevel3.length;
                    const learnedPoints = this.level3ChapterProgressList.filter(
                        x => x.hasContent && (x.chapterProgress || 0) >= 100
                    ).length;
                    this.courseInfo.totalPoints = totalPoints;
                    this.courseInfo.learnedPoints = learnedPoints;
                } catch (e) {
                    console.error('加载章节或进度失败:', e);
                    this.setDefaultProgressData();
                }
            },

            // 设置默认进度数据
            setDefaultProgressData() {
                this.courseProgress = 0;
                this.chapterProgressList = [];
                this.level3ChapterProgressList = [];
                this.courseInfo.progress = 0;
            },

            // 如果章节数据已加载，更新知识点统计
            async updateKnowledgePointsIfReady() {
                try {
                    const course = JSON.parse(sessionStorage.getItem('course')) || {};
                    const sp_course_id = course?.sp_course_id;
                    if (!sp_course_id) return;

                    // 获取章节树（sp_chapter），仅使用 2 级->3 级
                    let all = [];
                    try {
                        const chapterRes = await G.get('/api/model/sp_chapter', { sp_course_id });
                        all = Array.isArray(chapterRes) ? chapterRes : [];
                    } catch (error) {
                        console.warn('获取章节数据失败:', error);
                        return;
                    }

                    // 提取三级章节
                    const rawLevel3 = all.filter(ch => String(ch.type) === '3');

                    // 统计课程知识点（按三级计）
                    const totalPoints = rawLevel3.length;
                    const learnedPoints = this.level3ChapterProgressList.filter(
                        x => x.hasContent && (x.chapterProgress || 0) >= 100
                    ).length;
                    this.courseInfo.totalPoints = totalPoints;
                    this.courseInfo.learnedPoints = learnedPoints;
                } catch (e) {
                    console.error('更新知识点统计失败:', e);
                }
            },

            // 格式化学期显示
            formatSemester(semesterCode) {
                if (!semesterCode || typeof semesterCode !== 'string') {
                    return '';
                }
                // 处理格式：2024-2025-02 或 2024-2025-01
                const parts = semesterCode.split('-');
                if (parts.length >= 2) {
                    const startYear = parts[0];
                    const endYear = parts[1];
                    let semester = '';
                    if (parts.length === 3) {
                        semester = parts[2] === '01' ? '秋季学期' : (parts[2] === '02' ? '春季学期' : '');
                    }
                    return semester ? `${startYear}-${endYear}学年${semester}` : `${startYear}-${endYear}学年`;
                }
                return semesterCode;
            },

            // 切换标签
            switchTab(index) {
                // 直接发出事件，让父组件处理 activeTab 的更新
                this.$emit('tab-change', index, this.tabs[index]);

                // 确保 courseId 存在且有效
                const courseId = this.courseInfo.courseId || '';
                if (!courseId) {
                    console.warn('CourseId 为空，无法进行页面跳转');
                    return;
                }

                // 为不同标签添加跳转逻辑
                switch (index) {
                    case 0: // 自主学习
                        if (typeof G !== 'undefined' && G.$go) {
                            G.$go('/pages/StudyCareerBridge/SelfStudy/index?courseId=' + encodeURIComponent(courseId));
                        }
                        break;
                    case 1: // 能力画像
                        if (typeof G !== 'undefined' && G.$go) {
                            G.$go('/pages/StudyCareerBridge/AbilityProfile/index?courseId=' + encodeURIComponent(courseId));
                        }
                        break;
                    case 2: // 课程作业
                        if (typeof G !== 'undefined' && G.$go) {
                            G.$go('/pages/StudyCareerBridge/practice/index?courseId=' + encodeURIComponent(courseId));
                        }
                        break;
                    case 3: // 错题集
                        if (typeof G !== 'undefined' && G.$go) {
                            G.$go('/pages/StudyCareerBridge/WrongQuestions/index?courseId=' + encodeURIComponent(courseId));
                        }
                        break;
                    case 4: // 项目实验
                        if (typeof G !== 'undefined' && G.$go) {
                            var projectPath = '/pages/StudyCareerBridge/project/list?type=2&courseId=' + encodeURIComponent(courseId);
                            G.$go(projectPath);
                        }
                        break;
                    case 5: // 课堂抢答 - 跳转到独立页面
                        if (typeof G !== 'undefined' && G.$go) {
                            G.$go('/pages/StudyCareerBridge/quiz/index?courseId=' + encodeURIComponent(courseId));
                        }
                        break;
                }
            },

            // 切换课程简介显示/隐藏
            toggleIntro() {
                this.showIntro = !this.showIntro;
                this.$emit('intro-toggle', this.showIntro);
            },

            // 处理切换按钮点击
            handleSwitch() {
                G.$go('/pages/StudyCareerBridge/CourseSelection/index');
            },

            // 刷新课程数据（供外部调用）
            refreshCourseData() {
                return this.initCourseData();
            }
        }
    });
})(Y);
