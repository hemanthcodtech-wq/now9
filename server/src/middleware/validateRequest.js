import { ValidationError } from '../utils/ApiError.js';

export function validateRequest(schemas = {}) {
  return (req, _res, next) => {
    const errors = [];

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({ field: `params.${issue.path.join('.')}`, message: issue.message });
        }
      } else {
        req.params = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({ field: `query.${issue.path.join('.')}`, message: issue.message });
        }
      } else {
        req.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        for (const issue of result.error.issues) {
          errors.push({ field: issue.path.join('.') || 'body', message: issue.message });
        }
      } else {
        req.body = result.data;
      }
    }

    if (errors.length > 0) {
      return next(new ValidationError('Request validation failed', errors));
    }
    return next();
  };
}
