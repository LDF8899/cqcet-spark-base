
// entity/quiz_student_answer.js
module.exports = {
    tableName: 'quiz_student_answer',
    fields: {
        id: { type: 'string', key: true },
        quizId: { type: 'string', required: true },
        courseId: { type: 'string' },
        studentId: { type: 'string', required: true },
        studentName: { type: 'string' },
        answer: { type: 'text' },
        answerTime: { type: 'number', default: 0 },
        score: { type: 'number', default: 0 },
        isCorrect: { type: 'number', default: 0 },
        submittedAt: { type: 'date' },
        gradedAt: { type: 'date' },
        gradedBy: { type: 'string' }
    }
};
