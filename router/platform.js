//平台配置信息相关接口
module.exports = function (app, models, $, db, nm) {
    // 获取平台配置信息（无需登录）
    app.get('/api/school/info', async function (req, res) {
        try {
            // 查询sp_platform_config表获取平台配置信息，按创建时间升序排列（取最老的记录）
            const platformInfo = await models.sp_platform_config.listSync({ 
                state: 1 
            }, {
                sort: { 'sp_platform_config.createTime': 1 }  // 按创建时间升序排列，最老的在前（1表示升序，-1表示降序）
            });
            // console.log('platformInfo',platformInfo);
            
            if (platformInfo.errorMsg) {
                res.send({ errorMsg: platformInfo.errorMsg });
                return;
            }
            
            // 获取第一条记录（如果有多条，取创建时间最老的那一条）
            const platform = Array.isArray(platformInfo.rows) ? platformInfo.rows[0] : platformInfo[0];
            
            if (!platform) {
                res.send({ 
                    // errorMsg: '未找到平台配置信息',
                    schoolName: '',
                    faviconUrl: ''
                });
                return;
            }
            
            // 处理logo文件信息
            let faviconUrl = '';
            let files = [];
            
            // 解析files字段（可能是JSON字符串）
            if (platform.files) {
                try {
                    if (typeof platform.files === 'string') {
                        files = JSON.parse(platform.files);
                    } else if (Array.isArray(platform.files)) {
                        files = platform.files;
                    }
                } catch (parseError) {
                    console.error('解析files字段失败:', parseError);
                    files = [];
                }
            }
            
            // 获取第一个文件的URL
            if (files && files.length > 0) {
                const fileInfo = files[0];
                if (fileInfo.url) {
                    faviconUrl = fileInfo.url;
                }
            }
            
            // console.log('解析后的files:', files);
            // console.log('faviconUrl:', faviconUrl);
            
            // 返回平台配置信息
            res.send({
                schoolName: platform.name || '',
                faviconUrl: faviconUrl,
                logo: faviconUrl // 兼容性字段
            });
            
        } catch (error) {
            console.error('获取平台配置信息失败:', error);
            res.send({ 
                errorMsg: '获取平台配置信息失败: ' + error.message,
                schoolName: '',
                faviconUrl: ''
            });
        }
    });
} 