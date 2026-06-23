// 教师端登录接口（手机号+密码）
module.exports = function (app, models, $, db, nm) {
    // 教师登录（使用手机号）
    app.post('/teachers/login', async function (req, res) {

        let phone = req.body.userName,
            passWord = req.body.passWord;

        if (!phone || !passWord) {
            console.log('空参数拒绝');
            return res.send({ errorMsg: '手机号和密码不能为空' });
        }

        var teacher = await models.sp_teacher.findSync({ phone: phone });
        // console.log('查询结果:', teacher); // 打印查询结果

        if (teacher.errorMsg) {
            console.log('查询出错:', teacher.errorMsg);
            return res.send(teacher);
        }


        // 直接使用前端已加密的值比对 ↓↓↓
        if (teacher.passWord !== passWord) {
            console.log('密码不匹配');
            return res.send({ errorMsg: '密码错误' });
        }




        // 5. 设置登录会话
        nm.setSessionRouter(req, res, {
            unitId: teacher.unitId,
            userId: teacher.id,
            teacher: teacher,      // 完整的教师信息
            userName: teacher.name // 教师姓名
        }, ret => {
            // 6. 返回登录结果
            res.send({ ret });
        });
    });

    app.post('/tjAllSchoolData', async function (req, res) {
        let body = req.body || [];
        try {
            if (!Array.isArray(body)) {
                return res.send({ errorMsg: '数据必须是数组格式' });
            }
            let insertCount = 0;
            let updateCount = 0;
            let failCount = 0;
            const failItems = [];
            for (const item of body) {
                try {
                    item.id = null
                    item.createTime = null
                    item.createTimeString = null
                    item.updateTime = null
                    item.updateTimeString = null
                    const insertResult = await models.sp_course_progress_othor.insertSync(item);
                    if (insertResult.errorMsg) {
                        failCount++;
                        failItems.push({
                            item: item,
                            error: insertResult.errorMsg
                        });
                        console.error('插入单个数据失败:', insertResult.errorMsg);
                    } else {
                        insertCount++;
                    }
                } catch (itemError) {
                    failCount++;
                    failItems.push({
                        item: item,
                        error: itemError.message
                    });
                    console.error('插入单个数据异常:', itemError.message);
                }
            }
            const result = {
                total: body.length,
                successInsert: insertCount,
                successUpdate: updateCount,
                fail: failCount,
                failItems: failCount > 0 ? failItems : undefined
            };
            res.send(result);
        } catch (error) {
            console.error('批量插入失败:', error);
            res.send({ errorMsg: '批量插入数据失败', error: error.message });
        }
    });

    app.post('/getServerVersion', async function (req, res) {
        try {
            let res1 = await models.sp_settings.listSync();
            return res.send(res1)
        } catch (error) {
            console.error('获取失败:', error);
            res.send({ errorMsg: '获取失败', error: error.message });
        }
    });
    app.post('/updateLocalVersion', async function (req, res) {
        console.log("updateLocalVersion", req.body);
        let id = req.body.id || ""
        let version = req.body.version || ""

        try {
            let res1 = await models.sp_settings.updateSync(
                { id: id },
                { valuea: version }
            )
            return res.send(res1)
        } catch (error) {
            console.error('更新失败:', error);
            res.send({ errorMsg: '更新失败', error: error.message });
        }
    });
}
