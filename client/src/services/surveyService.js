import { api } from './api';

export const surveyService = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/surveys${qs ? `?${qs}` : ''}`);
  },
  getBySlug: (slug) => api.get(`/surveys/by-slug/${encodeURIComponent(slug)}`),
  submitResponse: (surveyId, payload) => api.post(`/surveys/${surveyId}/responses`, payload),
  addQuestion: (surveyId, question) => api.post(`/surveys/${surveyId}/questions`, question),
  deleteQuestion: (surveyId, questionId) => api.del(`/surveys/${surveyId}/questions/${questionId}`),
  getAnalytics: (surveyId) => api.get(`/surveys/${surveyId}/analytics`)
};

export const pollService = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/polls${qs ? `?${qs}` : ''}`);
  },
  getById: (pollId) => api.get(`/polls/${pollId}`),
  create: (payload) => api.post('/polls', payload),
  update: (pollId, payload) => api.patch(`/polls/${pollId}`, payload),
  remove: (pollId) => api.del(`/polls/${pollId}`),
  publish: (pollId) => api.post(`/polls/${pollId}/publish`, {}),
  pause: (pollId) => api.post(`/polls/${pollId}/pause`, {}),
  resume: (pollId) => api.post(`/polls/${pollId}/resume`, {}),
  close: (pollId) => api.post(`/polls/${pollId}/close`, {}),
  vote: (pollId, selectedOptionIds) => api.post(`/polls/${pollId}/vote`, { selectedOptionIds }),
  getMyVote: (pollId) => api.get(`/polls/${pollId}/my-vote`),
  getResults: (pollId) => api.get(`/polls/${pollId}/results`),
  getAnalytics: (pollId) => api.get(`/polls/${pollId}/analytics`),
  castBallot: (payload) => api.post('/ballots', payload),
  getMyBallot: (constituencyKey) =>
    api.get(`/ballots/my-vote${constituencyKey ? `?constituencyKey=${encodeURIComponent(constituencyKey)}` : ''}`),
  getBallotStandings: () => api.get('/ballots/standings'),
  resetBallots: () => api.post('/ballots/reset', {})
};
