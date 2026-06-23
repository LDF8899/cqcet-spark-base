# 实践项目模块页面与数据表对应关系

本文档说明 `adminStu/H5/pages/StudyCareerBridge/ShiJian` 文件夹中各个页面的功能及其对应的数据库表。

## 页面概览

该文件夹包含4个页面，用于学生实践项目的浏览、详情查看和安装学习：

1. **practiceCouse.html** - 实践项目列表页
2. **practiceCourseDetail.html** - 项目详情页
3. **aiChatInstall.html** - AI聊天安装助手页
4. **installProject.html** - 项目安装AI问答页

---

## 1. practiceCouse.html - 实践项目列表页

### 功能描述
- 显示所有可用的实践项目列表
- 支持按项目类型筛选（Web开发、移动应用、数据分析等）
- 支持按适合年级筛选（大一、大二、大三、大四）
- 点击项目卡片跳转到项目详情页

### 使用的数据表

#### 主要表：
- **`project_upload`** (项目上传记录表)
  - 用途：获取所有已上传的项目信息
  - 关键字段：
    - `sp_course_id`: 关联的课程ID
    - `project_imgs`: 项目图片（逗号分隔的图片ID）
    - `video_id`: 项目视频ID
    - `file_name`: 文件名
    - `file_path`: 文件存储路径

- **`sp_course`** (课程管理表)
  - 用途：获取课程详细信息
  - 关键字段：
    - `id`: 课程ID
    - `name`: 课程名称
    - `pro_type`: 项目类型
    - `for_grade`: 适合年级（1-大一，2-大二，3-大三，4-大四）
    - `rating`: 评分
    - `duration`: 预计时长
    - `status`: 状态（1-正常，0-准备中，10-停用）
    - `state`: 是否删除（1-正常，0-已删除）

#### 关联查询：
- 通过 `project_upload.sp_course_id` 关联 `sp_course.id`
- 筛选出 `status=1` 且 `state=1` 的有效课程

### 数据流程
```
1. 获取 project_upload 列表
2. 提取唯一的 sp_course_id
3. 根据 course_id 查询 sp_course 详情
4. 合并数据，生成项目卡片列表
5. 根据筛选条件过滤项目
```

---

## 2. practiceCourseDetail.html - 项目详情页

### 功能描述
- 显示项目的详细信息（视频、图片、介绍）
- 展示项目截图和项目简介
- 显示使用到的软件环境
- 检查学生的学习进度
- 提供"项目安装"或"重新安装项目"按钮
- 提供"项目学习"和"相似项目练习"按钮

### 使用的数据表

#### 主要表：
- **`project_upload`** (通过 `project.practiceItem` 传入)
  - 用途：获取项目上传信息
  - 关键字段：
    - `video_id`: 视频ID（用于播放项目介绍视频）
    - `project_imgs`: 项目图片（逗号分隔，用于展示截图）
    - `sp_course_id`: 关联的课程ID

- **`stu_study_process`** (实践课学习进度表)
  - 用途：检查学生是否已开始学习该项目
  - 查询条件：
    - `sp_student_id`: 学生ID（从sessionStorage获取）
    - `sp_course_id`: 课程ID
    - `status`: 学习状态（0-未安装环境，1-已安装环境）
  - 判断逻辑：如果查询结果长度 > 0，说明学生已开始学习，显示"重新安装项目"和"项目学习"按钮；否则只显示"项目安装"按钮

### 数据流程
```
1. 接收从列表页传入的 project 对象（包含 practiceItem 和 courseItem）
2. 从 project.practiceItem 获取视频和图片信息
3. 查询 stu_study_process 判断学生学习进度
4. 根据学习进度显示不同的操作按钮
```

### 页面跳转
- 点击"项目安装"或"重新安装项目" → 跳转到 `aiChatInstall.html`
- 点击"项目学习" → 跳转到 `/pages/StudyCareerBridge/SelfStudy/index`

---

## 3. aiChatInstall.html - AI聊天安装助手页

### 功能描述
- 提供AI聊天界面，用于项目安装指导
- 显示当前选中的课程信息
- 集成AI助手组件（`/components/AIChatInstall/Index`）
- 支持课程切换

### 使用的数据表

#### 主要表：
- **`course_students`** (课程学生关联表)
  - 用途：获取学生已选课程列表
  - 查询条件：
    - `sp_student_id`: 学生ID（从sessionStorage获取）
  - 关联查询：
    - LEFT JOIN `sp_course` 表
    - 筛选条件：`sp_course.status = 1` 且 `sp_course.state = 1`
    - 投影字段：`sp_course.name` → `csname`

- **`sp_course`** (课程管理表)
  - 用途：获取课程名称等信息
  - 通过 JOIN 关联查询获取

### 数据流程
```
1. 从 sessionStorage 获取当前用户信息
2. 查询 course_students 获取学生已选课程
3. JOIN sp_course 获取课程详情
4. 如果 sessionStorage 中没有 course，则使用第一个课程
5. 将课程信息传递给 AI 聊天组件
```

### 组件参数
- `chat_id`: 课程ID（`course.id`）
- `user`: 用户ID（`user.userId`）
- `agent_info`: 包含用户和课程信息的对象

---

## 4. installProject.html - 项目安装AI问答页

### 功能描述
- AI问答界面，用于项目安装指导
- 提供项目指南、环境搭建、检测项目安装等功能按钮
- 支持Markdown渲染和代码块操作（复制、引用、暗黑模式、最大化）
- 提供附件资料下载功能
- 支持评论功能

### 使用的数据表

#### 主要表：
- **`project_upload`** (可能使用，但当前代码中未直接调用API)
  - 用途：可能用于获取项目安装相关资源
  - 关键字段：
    - `file_path`: 文件路径（源代码包）
    - `pdf_id`: PDF文件ID（操作手册）

### 功能说明
- 当前页面主要是前端展示和交互功能
- 项目信息可能是硬编码或通过路由参数传入
- 附件下载功能需要后端API支持

---

## 数据表详细说明

### project_upload (项目上传记录表)
**表说明**：存储用户上传的项目压缩包信息

**关键字段**：
- `sp_course_id`: 课程ID（关联 sp_course 表）
- `file_name`: 文件名
- `video_id`: 视频ID（项目介绍视频）
- `pdf_id`: PDF文件ID（操作手册）
- `project_imgs`: 项目图片（逗号分隔的图片ID）
- `file_path`: 文件存储路径
- `file_size`: 文件大小（字节）
- `status`: 处理状态（0-处理中，1-处理完成，-1-处理失败）
- `sp_teacher_id`: 上传用户ID

### sp_course (课程管理表)
**表说明**：课程基本信息表

**关键字段**：
- `id`: 课程ID
- `name`: 课程名称
- `pro_type`: 项目类型（Web开发、移动应用、数据分析等）
- `for_grade`: 适合年级（1-大一，2-大二，3-大三，4-大四）
- `introduce`: 课程介绍
- `class_hour`: 学分
- `status`: 状态（1-正常，0-准备中，10-停用）
- `state`: 是否删除（1-正常，0-已删除）
- `dify_knowledge_id`: 知识库ID（用于AI助手）
- `dify_api_key`: Dify会话ID
- `sp_teacher_id`: 教师ID

### course_students (课程学生关联表)
**表说明**：记录学生选课关系

**关键字段**：
- `sp_student_id`: 学生ID（关联 sp_students 表）
- `sp_course_id`: 课程ID（关联 sp_course 表）
- `score`: 评分
- `completion`: 完成度（0-100）

### stu_study_process (实践课学习进度表)
**表说明**：记录学生学习实践课的进度

**关键字段**：
- `sp_student_id`: 学生ID
- `sp_course_id`: 课程ID
- `project_upload_id`: 项目ID（关联 project_upload 表）
- `status`: 学习进度（0-未安装环境，1-已安装环境）

---

## 数据流转关系图

```
┌─────────────────┐
│ practiceCouse   │ (列表页)
│   .html         │
└────────┬────────┘
         │ 查询
         ├─→ project_upload (获取项目列表)
         └─→ sp_course (获取课程详情)
         │
         │ 点击项目卡片
         ↓
┌─────────────────┐
│practiceCourse   │ (详情页)
│Detail.html      │
└────────┬────────┘
         │ 查询
         ├─→ stu_study_process (检查学习进度)
         │
         │ 点击"项目安装"
         ↓
┌─────────────────┐
│ aiChatInstall   │ (AI安装助手)
│   .html         │
└────────┬────────┘
         │ 查询
         ├─→ course_students (获取学生课程)
         └─→ sp_course (获取课程信息)
         │
         │ 传递给AI组件
         ↓
┌─────────────────┐
│ installProject  │ (安装问答页)
│   .html         │
└─────────────────┘
```

---

## 注意事项

1. **数据关联**：
   - `project_upload.sp_course_id` → `sp_course.id`
   - `course_students.sp_course_id` → `sp_course.id`
   - `course_students.sp_student_id` → `sp_students.student_id`
   - `stu_study_process.sp_course_id` → `sp_course.id`
   - `stu_study_process.sp_student_id` → `sp_students.student_id`

2. **状态筛选**：
   - `sp_course.status = 1` 且 `sp_course.state = 1` 才显示在列表中
   - `project_upload.status = 1` 表示项目处理完成

3. **用户信息获取**：
   - 学生信息从 `sessionStorage.getItem('user')` 获取
   - 包含 `stu.student_id` 和 `userId` 字段

4. **文件访问**：
   - 图片和视频通过 `/file/{file_id}` 路径访问
   - 文件ID存储在对应表的 `video_id`、`pdf_id`、`project_imgs` 字段中

