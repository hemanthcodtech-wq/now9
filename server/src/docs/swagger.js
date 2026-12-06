export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'NOW 9 Platform REST API',
    version: '1.0.0',
    description:
      'Production REST API for NOW 9 Survey, Polling, Constituency Ballot, Live Broadcast, Common Talks, News, Boss of House, and Analytics Platform.'
  },
  servers: [
    { url: '/api/v1', description: 'API v1 Base URL' }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    },
    schemas: {
      SuccessResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: true },
          message: { type: 'string' },
          data: { type: 'object' }
        }
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          message: { type: 'string' },
          code: { type: 'string' },
          requestId: { type: 'string' }
        }
      }
    }
  },
  paths: {
    '/health': {
      get: { summary: 'Liveness probe', tags: ['System'], responses: { 200: { description: 'OK' } } }
    },
    '/ready': {
      get: { summary: 'Readiness probe (MongoDB)', tags: ['System'], responses: { 200: { description: 'Ready' }, 503: { description: 'Not ready' } } }
    },
    '/auth/register': {
      post: { summary: 'Register a new user', tags: ['Auth'], responses: { 201: { description: 'Created' }, 409: { description: 'Conflict' } } }
    },
    '/auth/login': {
      post: { summary: 'Login with email and password', tags: ['Auth'], responses: { 200: { description: 'Authenticated' }, 401: { description: 'Unauthorized' } } }
    },
    '/auth/admin/login': {
      post: { summary: 'Admin login', tags: ['Auth'], responses: { 200: { description: 'Authenticated' }, 403: { description: 'Forbidden' } } }
    },
    '/auth/otp/send': {
      post: { summary: 'Send mobile login OTP', tags: ['Auth'], responses: { 200: { description: 'Dispatched' } } }
    },
    '/auth/otp/verify': {
      post: { summary: 'Verify mobile OTP and issue tokens', tags: ['Auth'], responses: { 200: { description: 'Verified' } } }
    },
    '/auth/refresh': {
      post: { summary: 'Rotate refresh token and issue new access token', tags: ['Auth'], responses: { 200: { description: 'Refreshed' } } }
    },
    '/auth/logout': {
      post: { summary: 'Revoke current refresh token', tags: ['Auth'], responses: { 200: { description: 'Logged out' } } }
    },
    '/auth/me': {
      get: { summary: 'Get authenticated user profile', security: [{ bearerAuth: [] }], tags: ['Auth'], responses: { 200: { description: 'OK' } } }
    },
    '/surveys': {
      get: { summary: 'List surveys with pagination, search, category filter', tags: ['Surveys'], responses: { 200: { description: 'Paginated surveys' } } },
      post: { summary: 'Create draft survey', security: [{ bearerAuth: [] }], tags: ['Surveys'], responses: { 201: { description: 'Created' } } }
    },
    '/surveys/{id}/publish': {
      post: { summary: 'Publish survey and snapshot version', security: [{ bearerAuth: [] }], tags: ['Surveys'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: 'Published' } } }
    },
    '/surveys/{id}/responses': {
      post: { summary: 'Submit survey response', tags: ['Surveys'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Submitted' } } }
    },
    '/polls': {
      get: { summary: 'List polls', tags: ['Polls'], responses: { 200: { description: 'OK' } } },
      post: { summary: 'Create poll', security: [{ bearerAuth: [] }], tags: ['Polls'], responses: { 201: { description: 'Created' } } }
    },
    '/polls/{id}/vote': {
      post: { summary: 'Cast vote atomically', tags: ['Polls'], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], responses: { 201: { description: 'Voted' }, 409: { description: 'Duplicate vote' } } }
    },
    '/ballots': {
      post: { summary: 'Cast NOW 9 constituency ballot & 5-step pulse', tags: ['Ballots'], responses: { 201: { description: 'Recorded' } } }
    },
    '/ballots/standings': {
      get: { summary: 'Get constituency ballot standings (respects embargo)', tags: ['Ballots'], responses: { 200: { description: 'Standings' } } }
    },
    '/news': {
      get: { summary: 'List news articles', tags: ['News'], responses: { 200: { description: 'OK' } } },
      post: { summary: 'Publish news bulletin', security: [{ bearerAuth: [] }], tags: ['News'], responses: { 201: { description: 'Published' } } }
    },
    '/broadcasts': {
      get: { summary: 'Get active live broadcast and recorded debates', tags: ['Broadcasts'], responses: { 200: { description: 'OK' } } }
    },
    '/videos': {
      get: { summary: 'List Common Talks video reels', tags: ['Videos'], responses: { 200: { description: 'OK' } } },
      post: { summary: 'Publish Common Talks video reel', tags: ['Videos'], responses: { 201: { description: 'Created' } } }
    },
    '/boss/contestants': {
      get: { summary: 'List Boss of House contestants and vote percentages', tags: ['Boss of House'], responses: { 200: { description: 'OK' } } }
    },
    '/boss/vote': {
      post: { summary: 'Vote for a Boss of House contestant', tags: ['Boss of House'], responses: { 201: { description: 'Voted' } } }
    },
    '/admin/dashboard': {
      get: { summary: 'Admin dashboard KPIs and live aggregations', security: [{ bearerAuth: [] }], tags: ['Admin'], responses: { 200: { description: 'Dashboard data' } } }
    },
    '/admin/analytics': {
      get: { summary: 'Growth, category, and demographic analytics', security: [{ bearerAuth: [] }], tags: ['Admin'], responses: { 200: { description: 'Analytics' } } }
    },
    '/admin/export': {
      get: { summary: 'Export CSV or XLSX report', security: [{ bearerAuth: [] }], tags: ['Admin'], responses: { 200: { description: 'File download' } } }
    },
    '/media/upload': {
      post: { summary: 'Upload single media file to S3', tags: ['Media'], responses: { 201: { description: 'Uploaded' } } }
    }
  }
};
