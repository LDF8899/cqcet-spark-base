module.exports = {
  tableName: 'quiz',
  fields: {
    id: { type: 'string', key: true },
    title: { type: 'string', required: true },
    content: { type: 'text', required: true },
    options: { type: 'text' },
    correctAnswer: { type: 'string' },
    countdown: { type: 'number', default: 30 },
    score: { type: 'number', default: 10 },
    scoreMode: { type: 'string', default: 'fixed' },
    answerType: { type: 'string', default: 'written' },
    courseId: { type: 'string' },
    status: { type: 'string', default: 'pending' },
    createdBy: { type: 'string' },
    createdAt: { type: 'date' },
    updatedAt: { type: 'date' },
    startedAt: { type: 'date' },
    endedAt: { type: 'date' },
    pausedAt: { type: 'date' },
    resumedAt: { type: 'date' },
    is_paused: { type: 'number', default: 0 },
    remaining_time: { type: 'number', default: 0 }
  }
};