const http = require('http');
const https = require('https');

module.exports = function(app, models) {
  // 代理下载文件
  app.get('/download/:os', async (req, res) => {
    const { os } = req.params;
    if (!['mac', 'win'].includes(os)) {
      return res.status(400).send('不支持的操作系统类型');
    }

    try {
      // 获取下载URL (这里需要从数据库或其他配置获取)
      const downloadUrl = await getDownloadUrl(os);
      if (!downloadUrl) {
        return res.status(404).send('未找到下载URL');
      }

      // 根据URL协议选择http或https模块
      const client = downloadUrl.startsWith('https') ? https : http;
      
      client.get(downloadUrl, (proxyRes) => {
        // 设置响应头
        res.set({
          'Content-Disposition': `attachment; filename="${getFilename(os)}"`,
          'Content-Type': proxyRes.headers['content-type']
        });
        
        // 管道传输数据
        proxyRes.pipe(res);
      }).on('error', (err) => {
        console.error('下载失败:', err);
        res.status(500).send('下载失败');
      });

    } catch (error) {
      console.error('下载出错:', error);
      res.status(500).send('下载出错');
    }
  });

  // 获取下载URL (示例实现)
  async function getDownloadUrl(os) {
    // 这里应该从数据库或配置获取实际URL
    return os === 'win' 
      ? 'http://example.com/win/latest.exe'
      : 'http://example.com/mac/latest.dmg';
  }

  // 获取文件名
  function getFilename(os) {
    return os === 'win' 
      ? 'CqcetSparkTeacher-setup.exe' 
      : 'CqcetSparkTeacher.dmg';
  }
};
