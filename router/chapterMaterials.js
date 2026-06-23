module.exports = function(app, models, $, db, nm) {
    // 课程资料列表接口（带分页功能）
    app.get('/api/chapter/materials/list', async function(req, res) {
        try {
            // 获取请求参数
            const { sp_course_id, chapterId, sp_students_id, pageNum = 1, pageSize = 4 } = req.query;
            
            if (!sp_course_id || !chapterId) {
                return res.json({ error: 1, errorMsg: '缺少必要参数' });
            }
            
            // 1. 获取章节资料关联关系
            const relationRes = await models.sp_chapter_material_relation.listSync({ sp_course_id });
            const relationData = Array.isArray(relationRes) ? relationRes : [];
            
            // 2. 获取章节信息
            const chapterRes = await models.sp_chapter.listSync({ sp_course_id });
            const allChapters = Array.isArray(chapterRes) ? chapterRes : (chapterRes?.rows || []);
            
            // 3. 收集当前章节及其所有后代章节ID
            const getChildren = (pid) => allChapters.filter(x => x.parent_id === pid).map(x => [x.id, ...getChildren(x.id)]).flat();
            const allIds = [chapterId, ...getChildren(chapterId)];
            
            // 4. 过滤出当前章节及其后代的资料ID
            const materialIds = relationData
                .filter(r => allIds.includes(r.sp_chapter_id))
                .map(r => r.sp_chapter_material_id);
            
            // 5. 获取所有资料文件（过滤出非视频文件作为课程资料）
            const videoTypes = ['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm'];
            
            // 获取完整资料列表
            const listRes = await models.sp_chapter_material.listSync({ sp_course_id });
            const allMaterials = Array.isArray(listRes) ? listRes : (listRes?.rows || []);
            
            // 6. 构建资料ID到章节ID的映射
            const idToChapter = {};
            relationData.forEach(r => {
                idToChapter[r.sp_chapter_material_id] = r.sp_chapter_id;
            });
            
            // 7. 过滤出当前章节的非视频资料
            let materials = allMaterials
                .filter(m => materialIds.includes(m.id))
                .map(m => {
                    const chapter = allChapters.find(ch => String(ch.id) === String(idToChapter[m.id]));
                    return {
                        ...m,
                        sp_chapter_id: idToChapter[m.id],
                        name: m.name || m.file_url?.split('/').pop() || '未知文件',
                        type: m.type || m.file_url?.split('.').pop() || '未知',
                        chapterName: chapter?.name || '未知章节'
                    };
                })
                .filter(m => {
                    const type = (m.type || '').toLowerCase().replace('.', '');
                    return !videoTypes.includes(type); // 只保留非视频文件
                });
            
            // 8. 获取学生学习记录（如果提供了学生ID）
            let learnRecords = [];
            if (sp_students_id) {
                const recordsRes = await models.sp_students_material_record.listSync({ sp_students_id });
                learnRecords = Array.isArray(recordsRes) ? recordsRes : (recordsRes?.rows || []);
            }
            
            // 9. 计算统计信息
            const materialRecords = learnRecords.filter(record =>
                materialIds.some(materialId => materialId === record.sp_chapter_material_id)
            );
            const completedMaterials = materialRecords.filter(r => r?.learning_status === 2).length;
            const totalMaterials = materials.length;
            const materialRatio = totalMaterials > 0 ? completedMaterials / totalMaterials : 0;
            const materialStatus = totalMaterials > 0 ?
                (materialRatio === 1 ? '已完成' :
                materialRatio > 0 ? '进行中' : '待完成') : '无资料';
            
            // 计算学习次数（所有记录的learn_count总和）
            const learnCount = materialRecords.reduce((sum, r) => sum + parseInt(r?.learn_count || 0), 0);
            
            // 10. 为每个资料添加下载状态
            materials = materials.map(m => {
                const record = materialRecords.find(r => r.sp_chapter_material_id === m.id);
                return {
                    ...m,
                    downloadStatus: record?.learning_status === 2 ? 'completed' : 'pending'
                };
            });
            
            // 11. 实现分页功能
            const start = (pageNum - 1) * pageSize;
            const end = start + pageSize;
            const paginatedMaterials = materials.slice(start, end);
            
            // 12. 返回结果
            res.json({
                materials: paginatedMaterials,
                pagination: {
                    total: totalMaterials,
                    pageNum: parseInt(pageNum),
                    pageSize: parseInt(pageSize),
                    pages: Math.ceil(totalMaterials / pageSize)
                },
                stats: {
                    fileCount: totalMaterials,
                    completedCount: completedMaterials,
                    learnCount: learnCount,
                    progress: Math.round(materialRatio * 100),
                    status: materialStatus
                }
            });
            
        } catch (error) {
            console.error('获取课程资料失败:', error);
            res.json({ error: 1, errorMsg: '获取课程资料失败: ' + error.message });
        }
    });
    
    // 课程视频列表接口（带分页功能）
    app.get('/api/chapter/videos/list', async function(req, res) {
        try {
            // 获取请求参数
            const { sp_course_id, chapterId, sp_students_id, pageNum = 1, pageSize = 4 } = req.query;
            
            if (!sp_course_id || !chapterId) {
                return res.json({ error: 1, errorMsg: '缺少必要参数' });
            }
            
            // 1. 获取章节资料关联关系
            const relationRes = await models.sp_chapter_material_relation.listSync({ sp_course_id });
            const relationData = Array.isArray(relationRes) ? relationRes : [];
            
            // 2. 获取章节信息
            const chapterRes = await models.sp_chapter.listSync({ sp_course_id });
            const allChapters = Array.isArray(chapterRes) ? chapterRes : (chapterRes?.rows || []);
            
            // 3. 收集当前章节及其所有后代章节ID
            const getChildren = (pid) => allChapters.filter(x => x.parent_id === pid).map(x => [x.id, ...getChildren(x.id)]).flat();
            const allIds = [chapterId, ...getChildren(chapterId)];
            
            // 4. 过滤出当前章节及其后代的资料ID
            const materialIds = relationData
                .filter(r => allIds.includes(r.sp_chapter_id))
                .map(r => r.sp_chapter_material_id);
            
            // 5. 获取所有资料文件（过滤出视频文件）
            const videoTypes = ['mov', 'mp4', 'avi', 'wmv', 'mkv', 'flv', 'mpeg', 'mpg', '3gp', 'webm'];
            
            // 获取完整资料列表
            const listRes = await models.sp_chapter_material.listSync({ sp_course_id });
            const allMaterials = Array.isArray(listRes) ? listRes : (listRes?.rows || []);
            
            // 6. 过滤出当前章节的视频资料
            let videos = allMaterials
                .filter(m => materialIds.includes(m.id))
                .filter(m => {
                    const type = (m.type || '').toLowerCase().replace('.', '');
                    return videoTypes.includes(type);
                })
                .map(m => ({
                    ...m,
                    name: m.name || m.file_url?.split('/').pop() || '未知视频',
                    type: m.type || m.file_url?.split('.').pop() || '未知'
                }));
            
            // 7. 获取学生学习记录（如果提供了学生ID）
            let learnRecords = [];
            if (sp_students_id) {
                const recordsRes = await models.sp_students_material_record.listSync({ sp_students_id });
                learnRecords = Array.isArray(recordsRes) ? recordsRes : (recordsRes?.rows || []);
            }
            
            // 8. 为每个视频添加状态信息
            videos = videos.map(video => {
                const record = learnRecords.find(r => r.sp_chapter_material_id === video.id);
                return {
                    ...video,
                    status: record?.learning_status === 2 ? 'completed' : (record?.learning_status === 1 ? 'playing' : 'pending'),
                    progress: record?.progress || 0,
                    lastWatchTime: record?.last_watch_time || 0,
                    learnCount: record?.learn_count || 0
                };
            });
            
            // 9. 计算统计信息
            const videoRecords = learnRecords.filter(record =>
                videos.some(video => video.id === record.sp_chapter_material_id)
            );
            const completedVideos = videoRecords.filter(r => r?.learning_status === 2).length;
            const totalVideos = videos.length;
            const videoRatio = totalVideos > 0 ? completedVideos / totalVideos : 0;
            const videoStatus = totalVideos > 0 ?
                (videoRatio === 1 ? '已完成' :
                videoRatio > 0 ? '进行中' : '待完成') : '无视频';
            
            // 10. 实现分页功能
            const start = (pageNum - 1) * pageSize;
            const end = start + pageSize;
            const paginatedVideos = videos.slice(start, end);
            
            // 11. 返回结果
            res.json({
                videos: paginatedVideos,
                pagination: {
                    total: totalVideos,
                    pageNum: parseInt(pageNum),
                    pageSize: parseInt(pageSize),
                    pages: Math.ceil(totalVideos / pageSize)
                },
                stats: {
                    fileCount: totalVideos,
                    duration: totalVideos, // 暂时用文件数占位
                    watchedDuration: completedVideos,
                    progress: Math.round(videoRatio * 100),
                    status: videoStatus
                }
            });
            
        } catch (error) {
            console.error('获取课程视频失败:', error);
            res.json({ error: 1, errorMsg: '获取课程视频失败: ' + error.message });
        }
    });
};
