import { api, invalidateApiGetCache } from './api';

export const surveyService = {
  list: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/surveys${qs ? `?${qs}` : ''}`);
  },
  getById: (surveyId) => api.get(`/surveys/${surveyId}`),
  getBySlug: (slug) => api.get(`/surveys/by-slug/${encodeURIComponent(slug)}`),
  create: async (payload) => {
    const res = await api.post('/surveys', payload);
    invalidateApiGetCache('/surveys');
    return res;
  },
  update: async (surveyId, payload) => {
    const res = await api.patch(`/surveys/${surveyId}`, payload);
    invalidateApiGetCache('/surveys');
    return res;
  },
  remove: async (surveyId) => {
    const res = await api.del(`/surveys/${surveyId}`);
    invalidateApiGetCache('/surveys');
    return res;
  },
  publish: async (surveyId) => {
    const res = await api.post(`/surveys/${surveyId}/publish`, {});
    invalidateApiGetCache('/surveys');
    return res;
  },
  pause: async (surveyId) => {
    const res = await api.post(`/surveys/${surveyId}/pause`, {});
    invalidateApiGetCache('/surveys');
    return res;
  },
  resume: async (surveyId) => {
    const res = await api.post(`/surveys/${surveyId}/resume`, {});
    invalidateApiGetCache('/surveys');
    return res;
  },
  close: async (surveyId) => {
    const res = await api.post(`/surveys/${surveyId}/close`, {});
    invalidateApiGetCache('/surveys');
    return res;
  },
  duplicate: async (surveyId) => {
    const res = await api.post(`/surveys/${surveyId}/duplicate`, {});
    invalidateApiGetCache('/surveys');
    return res;
  },
  submitResponse: async (surveyId, payload) => {
    const res = await api.post(`/surveys/${surveyId}/responses`, payload);
    invalidateApiGetCache('/surveys');
    return res;
  },
  addQuestion: (surveyId, question) => api.post(`/surveys/${surveyId}/questions`, question),
  deleteQuestion: (surveyId, questionId) => api.del(`/surveys/${surveyId}/questions/${questionId}`),
  getAnalytics: (surveyId) => api.get(`/surveys/${surveyId}/analytics`, { noCache: true }),
  listResponses: (surveyId, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return api.get(`/surveys/${surveyId}/responses${qs ? `?${qs}` : ''}`, { noCache: true });
  },
  exportCsv: (surveyId) => api.get(`/surveys/${surveyId}/export`, { rawResponse: true }),
  saveDecision: async (surveyId, payload) => {
    const res = await api.post(`/surveys/${surveyId}/decision`, payload);
    invalidateApiGetCache('/surveys');
    return res;
  },
  listTemplates: (category = 'All') =>
    api.get(`/surveys/templates${category && category !== 'All' ? `?category=${encodeURIComponent(category)}` : ''}`, {
      noCache: true
    }),
  createTemplate: (payload) => api.post('/surveys/templates', payload),
  deleteTemplate: (templateId) => api.del(`/surveys/templates/${templateId}`)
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
