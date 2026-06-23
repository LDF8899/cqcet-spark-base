//知识点
module.exports = function (app, models, $, db, nm) {
    // 获取所有子知识点
    async function getAllKnowledgePoints(courseId) {
        let chapters = await models.sp_chapter.listSync({ sp_course_id: courseId });
        // 获取chapters中的所有parent_id
        let parentIds = chapters.map(chapter => chapter.parent_id);
        // 获取chapters中的所有id
        let ids = chapters.map(chapter => chapter.id);
        // 筛选所有ids中不包含parentIds的选项，即为最终的子节点
        let knowledgePoints = ids.filter(id => !parentIds.includes(id));
        // console.log('knowledgePoints1:', knowledgePoints);

        return { knowledgePoints: knowledgePoints, chapters: chapters }
    }
    // // 获取知识点关联的题目，返回题目数少于5的所有知识点id
    async function getKnowledgePointsRelatedTopics(knowledgePoints) {
        // 获取知识点关联的题目
        let topics = await models.sp_topic.listSync({ sp_chapter_id: { $in: knowledgePoints } });

        // 统计每个知识点的题目数量
        let knowledgePointsRes = topics.reduce((acc, topic) => {
            let knowledgePointId = topic.sp_chapter_id;

            // Convert IDs to consistent type (e.g., number)
            const id = Number(knowledgePointId);

            if (!acc[id]) {
                acc[id] = 0;
            }
            acc[id]++;
            return acc;
        }, {});

        // 筛选题目数量少于5的知识点
        let knowledgePointsrr = knowledgePoints.filter(id => {
            const count = knowledgePointsRes[Number(id)] || 0;
            return count < 5;
        });

        return { knowledgePointsrr: knowledgePointsrr, topics: topics };
    }
    // 如果题目少于5个，则生成新题目
    async function main1(token) {
        // console.log('main1=========================');

        let courseList = await models.sp_course.listSync({courseId: '1950454965403258880'});
        // console.log('courseList:', courseList);
        for (let i = 0; i < courseList.length; i++) {
            let item = courseList[i];
            // console.log('item:', item.name);

            let knowledgePoints = await getAllKnowledgePoints(item.id);
            // 获取所有子知识点
            let AllKnowledgePoints = knowledgePoints.knowledgePoints;
            // console.log('AllKnowledgePoints:', AllKnowledgePoints.length);

            // 所有知识点
            let chapters = knowledgePoints.chapters;
            // console.log('AllKnowledgePoints123:', AllKnowledgePoints.length);
            if (AllKnowledgePoints.length == 0) {
                continue
            }
            // 获取知识点关联的题目，返回题目数少于5的所有知识点id
            let knowledgePointsrr = await getKnowledgePointsRelatedTopics(AllKnowledgePoints);
            // 少于5个题目的知识点id
            let KnowledgePointsRelatedTopics = knowledgePointsrr.knowledgePointsrr;
            console.log('KnowledgePointsRelatedTopics.length:', KnowledgePointsRelatedTopics.length);

            // 所有的题目
            let topics = knowledgePointsrr.topics;
            // 遍历KnowledgePointsRelatedTopics，调用generateNewTopics生成题目
            for (let j = 0; j < KnowledgePointsRelatedTopics.length; j++) {
                let knowledgePoint = KnowledgePointsRelatedTopics[j];
                let oldTopicList = topics.filter(topic => topic.knowledge_points === knowledgePoint);
                console.log(item.name + '-' + knowledgePoint + '-oldTopicList:', oldTopicList.length);
                let newTopicList = await generateNewTopics(oldTopicList, knowledgePoint, item, token, chapters);
            }
        }
    }
    function getParentChapter(chapterId, chapters) {
        // 创建章节映射表提高查找效率
        const chapterMap = new Map();
        chapters.forEach(chapter => {
            chapterMap.set(chapter.id, chapter);
        });

        const chapterChain = [];
        let currentChapter = chapterMap.get(chapterId);

        if (!currentChapter) {
            return chapterChain; // 如果找不到指定章节，返回空数组
        }

        // 向上追溯父章节，最多追溯10层防止无限循环
        for (let i = 0; i < 10 && currentChapter; i++) {
            chapterChain.push(currentChapter);

            if (currentChapter.parent_id === 0) {
                break; // 到达根节点
            }

            currentChapter = chapterMap.get(currentChapter.parent_id);
        }

        return chapterChain;
    }

    // 生成新题目
    async function generateNewTopics(oldTopicList, chapterId, course, token, chapters) {
        console.log('***************生成新题目***************');
        
        let chapterList = getParentChapter(chapterId, chapters);
        // console.log('chapterList:', chapterList);

        const courseName = course.name;
        const neededCount = 5 - oldTopicList.length;
        // 获取chapterList数组中的每个原始的name，然后从后到前的顺序，用中文顿号连接
        const chapterName = chapterList.map(chapter => chapter.name).reverse().join('、');
        const promptText = buildPromptText(courseName, chapterName, neededCount);
        // console.log('生成题目提示：', promptText, '');

        let PYTHONURL = Config.PYTHONURL;
        let body = JSON.stringify({
            userName: 'admin',
            type: 1,
            topicNum: neededCount,
            spCourseId: course.id,
            courseId: course.id,
            user: JSON.parse(sessionStorage.getItem('user')).userId,
            spChapterId: chapterId,
            level: '1',
            knowledgePoints: chapterList[0].name,
            scenario: 0,
            promptText: promptText,
            spCourseName: courseName,
        })
        // console.log('body:', body);

        const resa = await $.node.fetch({
            url: PYTHONURL + '/v1/createTopic',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'token': token,
            },
            data: body
        })


        console.log('生成题目结果:', resa);
        if (resa.errorMsg || resa.data.length == 0) {
            return oldTopicList
        }

        const result = await resa.data.map(question => {
            question.knowledge_points = chapterId
            question.sp_course_id = course.id;
            question.sp_chapter_id = chapterId;
            question.unitId = course.unitId;

            // 如果 answer_comment 为空字符串，则从 options_lev 提取答案内容
            if (!question.answer_comment) {
                const optionLetter = question.answer; // e.g., 'B'
                const optionIndex = optionLetter.charCodeAt(0) - 'A'.charCodeAt(0); // Convert 'B' -> index 1

                if (optionIndex >= 0 && optionIndex < question.options_lev.length) {
                    const selectedOption = question.options_lev[optionIndex]; // e.g., 'B、链表'
                    question.answer_comment = selectedOption; // Assign extracted option
                } else {
                    question.answer_comment = "error"; // Fallback for invalid answer letter
                }
            }
            return models.sp_topic.insertSync(question);
        });
        let topicList2 = await Promise.all(result);
        // console.log('topicList2：', topicList2);


        return [...oldTopicList, ...topicList2];
    }

    function buildPromptText(courseName, chapterName, neededCount) {
        return `你是一个资深的课程《${courseName}》专家，请按照以下要求帮我出题：
                一、题目要求：
                1. 题型：单项选择题
                2. 考察知识点：课程《${courseName}》、${chapterName}
                3. 难易度：简单
                4. 题目数量：${neededCount}道
                二、输出要求：
                1. 输出内容必须包括：题目、参考答案、解析
                2. 题目数量必须严格等于${neededCount}道
                3. 以JSON格式输出
                4. 题目内容必须与考察知识点紧密相关
                5. 题目难度必须符合简单的要求
                6. 输出格式示例：
                [
                  {
                    "question": "题干信息",
                    "optionArr": ["A、选项1", "B、选项2", "C、选项3", "D、选项4"],
                    "answer": "A、 正确选项1",
                    "analysis": "解析内容",
                    "type": "1"
                  }
                ]
                7. 每个题目必须有且仅有4个选项
                8. 答案必须是选项字母（如A、B等）加上正确选项`;
    }
    return {
        main1: main1,
        test: 1
    }
}