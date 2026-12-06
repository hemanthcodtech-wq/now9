export function sendSuccess(res, { statusCode = 200, message = 'Operation completed successfully', data = {} } = {}) {
  return res.status(statusCode).json({
    success: true,
    message,
    data
  });
}

export function sendPaginated(res, {
  statusCode = 200,
  message = 'Records fetched successfully',
  data = [],
  page = 1,
  limit = 10,
  total = 0
} = {}) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1
    }
  });
}

export function sendError(res, {
  statusCode = 500,
  message = 'Internal server error',
  code = 'INTERNAL_ERROR',
  errors = [],
  requestId = null
} = {}) {
  const payload = {
    success: false,
    message,
    code,
    requestId: requestId || res.locals?.requestId || null
  };
  if (Array.isArray(errors) && errors.length > 0) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
}
