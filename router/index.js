var fs = require('fs');
var files = fs.readdirSync('./router');

module.exports = function(nm){
    // 检查 Config 是否已定义
    if (typeof Config !== 'undefined' && Config.authRouter) {
        nm.app.use(Config.authRouter, nm.loginRouter);
    }

    for(var i = 0; i < files.length; i++) {
        if(files[i] != 'index.js' && /\.js$/.test(files[i])) {
            try {
                console.log('加载路由:', files[i]);
                require('./' + files[i])(nm.app, nm.models(), nm.$, nm.db, nm);
            } catch(err) {
                console.error('加载路由失败', files[i], ':', err.message);
            }
        }
    }
};