const fs = require("fs");
const path = require("path");

module.exports = function (app, models, $, db, nm) {


// 获取数据库中的更新信息
async function getUpdateInfo(query) {
    try {
        // 使用模型的 findSync 方法来查询更新信息
        let args = {
            projection: {
                version: 1, // 版本号
                os_type: 1, // 操作系统类型 (win/mac)
                file_name: 1, // 文件名
                yml_data: 1, // YML 数据
            },
            join: {
                // 如果需要关联其他表，也可以在这里添加
            }
        };

        // let whereClause = {
        //     pageNum: query.pageNum || 1,  
        //     pageSize: query.pageSize || 999
        // };

        // 查询 sp_update_info 表，获取所有符合条件的记录
        let result = await models.sp_update_info.listSync( args);

        if (!result || result.length === 0) {
            console.error("No update info found");
            return { latestWinVersion: null, latestMacVersion: null };
        }

        // 过滤并获取 win 和 mac 的最新版本
        const winData = result.filter(item => item.os_type === 'win');
        const macData = result.filter(item => item.os_type === 'mac');

        // 获取最大版本号的 Windows 和 macOS 数据
        const latestWinVersion = winData.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];
        const latestMacVersion = macData.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0];

        return { latestWinVersion, latestMacVersion };
    } catch (error) {
        console.error("获取更新信息失败:", error);
        return { latestWinVersion: null, latestMacVersion: null };
    }
}

// 直接返回 YML 数据 (macOS)
app.get("/update/darwin/latest-mac.yml", async (req, res) => {
    const { latestMacVersion } = await getUpdateInfo();

    if (!latestMacVersion) {
        return res.status(404).send("No macOS versions found");
    }

    // 获取 YML 数据
    const ymlData = latestMacVersion.yml_data;

    if (ymlData) {
        return res.send(ymlData); // 返回 YML 文件内容给客户端
    } else {
        return res.status(404).send("macOS YML data not found");
    }
});

// 直接返回 YML 数据 (Windows)
app.get("/update/win32/latest.yml", async (req, res) => {
    const { latestWinVersion } = await getUpdateInfo();

    if (!latestWinVersion) {
        return res.status(404).send("No Windows versions found");
    }

    // 获取 YML 数据
    const ymlData = latestWinVersion.yml_data;

    if (ymlData) {
        return res.send(ymlData); // 返回 YML 文件内容给客户端
    } else {
        return res.status(404).send("Windows YML data not found");
    }
});

// 下载最新版本文件(优先使用URL下载，失败后回退到文件下载)
app.get("/update/:os/download-latest", async (req, res) => {
    const { os } = req.params;
    
    if (!["darwin", "win"].includes(os)) {
        return res.status(400).send("Unsupported OS type");
    }

    const { latestWinVersion, latestMacVersion } = await getUpdateInfo();
    const versionData = os === "win32" ? latestWinVersion : latestMacVersion;

    if (!versionData) {
        return res.status(404).send(`No ${os} version found`);
    }

    // 1. 先尝试从yml_data获取URL进行重定向

    const filePath = path.join(
        G.Storage.get('APIURL')`/teacher/releases`,
        os === "win32" ? `win/${versionData.version}` : `mac/${versionData.version}`,
        versionData.file_name
    );
    
    if (fs.existsSync(filePath)) {
        console.log(`开始下载最新版本文件: ${filePath}`);
        return res.download(filePath);
    }

    console.error(`下载文件未找到: ${filePath}`);
    res.status(404).send("Download file not found");
});

// 处理下载请求，根据系统和版本号下载文件
app.get("/update/:os/download", async (req, res) => {
    const { os } = req.params; // 操作系统 (darwin / win32)
    const { version } = req.query; // 指定版本号

    if (!["darwin", "win32"].includes(os)) {
        return res.status(400).send("Unsupported OS type");
    }

    if (!version) {
        return res.status(400).send("Version is required");
    }

    const { latestWinVersion, latestMacVersion } = await getUpdateInfo();

    // 根据操作系统和版本判断是否需要更新
    let versionData;
    if (os === "darwin") {
        versionData = latestMacVersion && latestMacVersion.version === version ? latestMacVersion : null;
    } else if (os === "win32") {
        versionData = latestWinVersion && latestWinVersion.version === version ? latestWinVersion : null;
    }

    if (!versionData) {
        return res.status(404).send(`Version ${version} not found for ${os}`);
    }

    const filePath = path.join(
        `${G.Storage.get('APIURL')}/student/releases`,
        os === "win32" ? `win/${versionData.version}` : `mac/${versionData.version}`,
        versionData.file_name
    );
    
    if (fs.existsSync(filePath)) {
        console.log(`开始下载文件: ${filePath}`);
        return res.download(filePath);
    }

    console.error(`下载文件未找到: ${filePath}`);
    res.status(404).send("Download file not found");
});
};
