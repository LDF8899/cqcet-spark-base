const axios = require('axios');
const path = require('path');

module.exports = function (app, models, $, db, nm) {

    async function main() {
        // 先获取数据，再写入数据库
        const units = await models.unit.listSync({ unitId: 'cqcetSpark' });
        // console.log('units>>>', units);
        const sp_course_progress_othors = await models.sp_course_progress.listSync();
        // console.log('sp_course_progress_othors>>>', sp_course_progress_othors);
        const sp_courses = await models.sp_course.listSync();
        // console.log('sp_courses>>>', sp_courses);
        
        // 获取所有unit数据，用于后续匹配
        const allUnits = await models.unit.listSync({});
        const sp_chapters = await models.sp_chapter.listSync();
        const chapterCourseIds = [...new Set(sp_chapters.map(ch => ch.sp_course_id))];
    
        // 检查哪些课程没有章节信息，没有章节的创建默认数据
        console.log('chapterCourseIds>>>', chapterCourseIds);
        const coursesWithoutChapter = sp_courses.filter(course => !chapterCourseIds.includes(course.id));
        console.log('coursesWithoutChapter>>>', coursesWithoutChapter);

        const withoutChapterCourseIds = coursesWithoutChapter.map(c => c.id);
        
        if (coursesWithoutChapter.length > 0) {
            console.log(`发现 ${coursesWithoutChapter.length} 个课程没有章节信息，创建默认数据`);
            const courseStudents = await models.course_students.listSync();
            const sp_teachers = await models.sp_teacher.listSync();
            for (const course of coursesWithoutChapter) {
                const studentCount = courseStudents.filter(cs => cs.sp_course_id === course.id).length;
                const teacher = sp_teachers.find(t => t.id === course.sp_teacher_id);
                const defaultProgress = {
                    sp_course_id: course.id,
                    course_name: course.name,
                    teacher_name: teacher ? teacher.name : (course.sp_teacher_id || ''),
                    teacher_id: course.sp_teacher_id || '',
                    student_num: studentCount,
                    mastery_degree: 0,
                    completion_degree: 0,
                    word_num: 0,
                    video_num: 0,
                    practice_num: 0,
                    grade: course.grade || '',
                    unitId: course.unitId || '', 
                    has_chapter: 0
                };
                sp_course_progress_othors.push(defaultProgress);
            }
        }
        
        // 有章节的课程标记has_chapter为1
        for (const item of sp_course_progress_othors) {
            if (withoutChapterCourseIds.includes(item.sp_course_id)) {
                item.has_chapter = 0;
            } else {
                item.has_chapter = 1;
            }
        }
    
        // 初始化处理后的数据数组
        let processedOthorsWithMajor = [];
    
        // 检查 units 数组是否有元素
        if (units && units.length > 0) {
            // 为 sp_course_progress_othors 数组中的每个元素插入 units[0].name 和对应的课程名称
            processedOthorsWithMajor = sp_course_progress_othors.map(item => {
                // 根据 sp_course_id 查找对应的课程
                const course = sp_courses.find(c => c.id === item.sp_course_id);
                
                // 提取unitId中第二个下划线前的部分
                let majorUnitId = null;
                let majorUnitId1 = null;
                let major_name = null;
                let major_unit_id = null;
                let introduce = null;
                
                if (item.unitId) {
                    // 分割unitId，保留第二个下划线前的部分
                    const parts = item.unitId.split('_');
                    if (parts.length >= 3) {
                        majorUnitId = `${parts[0]}_${parts[1]}_${parts[2]}`;
                        
                        // 使用提取的unitId去匹配unit表
                        const matchedUnit = allUnits.find(unit => unit.unitId === majorUnitId);
                        if (matchedUnit) {
                            major_name = matchedUnit.name;
                        }
                        majorUnitId1 = `${parts[0]}_${parts[1]}`;
                        
                        // 使用提取的unitId去匹配unit表
                        const matchedUnit1 = allUnits.find(unit => unit.unitId === majorUnitId1);
                        if (matchedUnit1) {
                            major_unit_id = matchedUnit1.name;
                        }
                    }
                }
                
                // 获取introduce字段
                if (course) {
                    introduce = course.introduce || '';
                }
    
                return {
                    ...item,
                    school_name: units[0].name,
                    major_name: major_name || null, // 使用匹配到的unit名称或null
                    major_unit_id: major_unit_id || null, // 使用匹配到的unit名称或null
                    introduce: introduce || '' // 添加introduce字段
                };
            });
        } else {
            // 如果 units 数组为空，仍然为每个元素添加 major_name 字段
            processedOthorsWithMajor = sp_course_progress_othors.map(item => {
                // 根据 sp_course_id 查找对应的课程
                const course = sp_courses.find(c => c.id === item.sp_course_id);
                
                // 提取unitId中第二个下划线前的部分
                let majorUnitId = null;
                let major_name = null;
                let major_unit_id = null;
                let introduce = null;
                
                if (item.unitId) {
                    // 分割unitId，保留第二个下划线前的部分
                    const parts = item.unitId.split('_');
                    if (parts.length >= 3) {
                        majorUnitId = `${parts[0]}_${parts[1]}`;
                        
                        // 使用提取的unitId去匹配unit表
                        const matchedUnit = allUnits.find(unit => unit.unitId === majorUnitId);
                        if (matchedUnit) {
                            major_name = matchedUnit.name;
                        }
                    }
                }
                
                // 获取introduce字段
                if (course) {
                    introduce = course.introduce || '';
                }
    
                return {
                    ...item,
                    major_name: major_name || null, // 使用匹配到的unit名称或null
                    major_unit_id: major_unit_id || null, // 使用匹配到的unit名称或null
                    introduce: introduce || '' // 添加introduce字段
                };
            });
        }

        // console.log('processed sp_course_progress_othors with major_name>>>', processedOthorsWithMajor);

        // 检查处理后的数据是否不为空
        if (processedOthorsWithMajor && processedOthorsWithMajor.length > 0) {
            try {
                // 调用接口获取课程token量并添加到processedOthorsWithMajor数组
                const pythonUrl = getPythonUrl();
                console.log('pythonUrl', pythonUrl);


                // 为每个课程获取token量
                for (let i = 0; i < processedOthorsWithMajor.length; i++) {
                    const item = processedOthorsWithMajor[i];

                    // 只处理有course_id的项
                    if (item.sp_course_id) {
                        try {
                            // 调用获取token统计的接口
                            const startTime = new Date();
                            const endTime = new Date();
                            startTime.setDate(startTime.getDate() - 30);
                            const formatDateTime = (date) => {
                                const year = date.getFullYear();
                                const month = String(date.getMonth() + 1).padStart(2, '0');
                                const day = String(date.getDate()).padStart(2, '0');
                                const hours = String(date.getHours()).padStart(2, '0');
                                const minutes = String(date.getMinutes()).padStart(2, '0');
                                const seconds = String(date.getSeconds()).padStart(2, '0');
                                return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
                            };
                            const timeRange = {
                                start_time: formatDateTime(startTime),
                                end_time: formatDateTime(endTime)
                            };
                            const tokenResponse = await axios.get(pythonUrl + '/api/chat-history/token-stat/course', {
                                params: {
                                    course_id: item.sp_course_id,
                                    ...timeRange,
                                    group_by: 'user_type'
                                }
                            });
                            // console.log('tokenResponse.data>>333>', tokenResponse.data.data.total_tokens);


                            // 提取total_tokens并添加到数组项中
                            if (tokenResponse.data) {
                                processedOthorsWithMajor[i].total_tokens = tokenResponse.data.data.total_tokens || 0;
                            } else {
                                // console.log('tokenResponse.data>>>', tokenResponse.data);
                                
                                processedOthorsWithMajor[i].total_tokens = 0;
                            }
                        } catch (tokenError) {
                            console.error(`获取课程ID ${item.sp_course_id} 的token量失败:`, tokenError.message);
                            processedOthorsWithMajor[i].total_tokens = 0; // 出错时设为0
                        }
                    }
                }

                // 现在调用外部API，发送包含total_tokens字段的数据
                console.log('processedOthorsWithMajor123', processedOthorsWithMajor);
                
                const apiResponse = await axios.post('http://123.56.3.98:81/tjAllSchoolData', processedOthorsWithMajor);
                console.log('Successfully called external API:tjAllSchoolData');

            } catch (error) {
                console.error('Error calling external API:', error.response?.data || apiError.message);
            }








            // try {
            //     try {
            //         const apiResponse = await axios.post('http://123.56.3.98:81/tjAllSchoolData', processedOthorsWithMajor);
            //         console.log('Successfully called external API:tjAllSchoolData');
            //     } catch (apiError) {
            //         console.error('Error calling external API:', apiError.response?.data || apiError.message);
            //     }
            // } catch (error) {
            //     console.error('Error inserting data into sp_course_progress_othor table:', error);
            //     // 可以选择抛出错误或继续执行
            //     // throw error;
            // }
        }

        return processedOthorsWithMajor;
    }

    function getPythonUrl() {
        let configObj;
        try {
            configObj = require(path.resolve(__dirname, '../config.js'));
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
    // async function sync_other_school_token(courseList) {
    //     let practice_auto_generate = require('./practice_auto_generate.js')
    //     const pythonUrl = await practice_auto_generate.getPythonUrl();
    //     try {
    //         for (const item of courseList) {

    //             const timeRange = {
    //                 start_time: formatDateTime(startTime),
    //                 end_time: formatDateTime(endTime)
    //             };

    //             const response = await G.get(pythonUrl + '/api/chat-history/token-stat/course', {
    //                 course_id: item.course_id,
    //                 ...timeRange,
    //                 group_by: 'user_type'
    //             }, null, { errNotify: false });

    //             console.log('课程token统计响应:', response.data.group_data[0].total_tokens);
    //         }
    //         const apiResponse = await axios.post(pythonUrl, {
    //             "token": "123456"
    //         });
    //         console.log('Successfully called external API:tjAllSchoolData');
    //     } catch (apiError) {
    //         console.error('Error calling external API:', apiError.response?.data || apiError.message);
    //     }
    // }
    // 返回模块方法
    return {
        main
    };
};