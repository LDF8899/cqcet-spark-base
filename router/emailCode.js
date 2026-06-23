const crypto = require('crypto');
//知识点
module.exports = function (app, models, $, db, nm) {

    // 获取最新记录的验证码
    app.post('/getNewestEmailRecord', async (req, res) => {
        const { email,type } = req.body;
        console.log('email:', email, 'type:', type);
        
        if (!email) {
            return res.send({ "errorMsg": "邮箱地址不能为空" })
        }
        let emailExist = ''
        if(type === 'teacher'){
            emailExist = await models.sp_teacher.listSync({ email: email });
        }
        if(type === 'student'){
            emailExist = await models.sp_students.listSync({ email: email });
        }
        console.log('emailExist:', emailExist);

        if (emailExist.length === 0) {
            return res.send({ "errorMsg": "邮箱不存在" })
        }
        let RecordList = await models.emailCode.listSync({ email: email }, { sort: { id: -1 } });
        console.log('RecordList:', RecordList);

        if (RecordList.length === 0) {
            return res.send({ "success": true })
        }
        return res.send(RecordList[0])
    })
    // 校验邮箱和验证码是否匹配
    async function verifyEmailAndCode(email, code) {
        if (!email) {
            return { "errorMsg": "邮箱地址不能为空" }
        }
        if (!code) {
            return { "errorMsg": "验证码不能为空" }
        }
        let emailExist = await models.emailCode.listSync({ email: email, code: code }, { sort: { id: -1 } });
        console.log('emailExist1:', emailExist);

        if (emailExist.length === 0) {
            return { "errorMsg": "邮箱不存在" }
        }
        return { "success": true }

    }

    // 保存验证码
    app.post("/saveEmailCode", async (req, res) => {
        const { email, code } = req.body;
        console.log('saveEmailCode');


        if (!email) {
            return res.send({ "errorMsg": "邮箱地址不能为空" })
        }
        if (!code) {
            return res.send({ "errorMsg": "验证码不能为空" })
        }
        console.log('email:', email, 'code:', code);

        let res1 = await models.emailCode.insertSync({
            email: email,
            code: code
        })

        return res.send(res1)
    });

    app.post("/resetPassword", async (req, res) => {
        const { type, email, verifiCode, passWord, passWord1 } = req.body;
        if (passWord !== passWord1) {
            return res.send({ status: "error", errorMsg: "两次密码输入不一致" })
        }
        if (!email || !verifiCode || !passWord || !passWord1) {
            return res.send({ status: "error", errorMsg: "邮箱、验证码、新密码和确认密码不能为空" });
        }
        // 获取用户信息
        let userInfo = ''
        if(type === 'teacher'){
            userInfo = await models.sp_teacher.listSync({ email: email });
        }
        if(type === 'student'){
            userInfo = await models.sp_students.listSync({ email: email });
        }
        console.log('userInfo:', userInfo);
        
        // 如果没获取到则报错返回
        if (!userInfo) {
            return res.send({ status: "error", errorMsg: "邮箱不存在" });
        }
        // 校验邮箱验证码
        let response = await verifyEmailAndCode(email, verifiCode)
        console.log('response:', response);
        
        if (response.errorMsg) {
            return res.send({ status: "error", errorMsg: "验证码不正确" });
        }

        // 修改密码
        console.log('md5Hash(passWord):',md5Hash(passWord));
        new_password = md5Hash(passWord);
        console.log('new_password:',new_password);
        
        let ret = ''
        if(type === 'teacher'){
            ret = await models.sp_teacher.updateSync({id: userInfo[0].id}, { passWord: new_password });
        }
        if(type === 'student'){
            ret = await models.sp_students.updateSync({id: userInfo[0].id}, { passWord: new_password });
        }
        console.log('ret:',ret);
        
        if (!ret.errorMsg) {
            return res.send({ status: "success", message: "密码修改成功" });
        } else {
            return res.send({ status: "error", errorMsg: "密码修改失败" });
        }
    });
    // 生成MD5哈希
    function md5Hash(text) {
        return crypto.createHash('md5').update(text).digest('hex');
    }
}