// entity/quiz_selection_record.js
module.exports = {
    tableName: 'quiz_selection_record',
    fields: {
        id: { type: 'string', key: true },
        courseId: { type: 'string', required: true },
        studentId: { type: 'string', required: true },
        studentName: { type: 'string', required: true },
        type: { type: 'string', default: 'random' },
        score: { type: 'number', default: 0 },
        reason: { type: 'text' },
        createTime: { type: 'date' }
    }
};
