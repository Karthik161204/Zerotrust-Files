import { AppError } from '../utils/errors.js';

export function notFound(req, _res, next) {
  next(new AppError(404, 'ROUTE_NOT_FOUND', `No route for ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, next) {
  if (res.headersSent) return next(err);

  let status = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Something went wrong on our side.';
  let details;

  if (err instanceof AppError) {
    ({ status, code, message, details } = err);
  } else if (err?.name === 'ValidationError') {
    status = 400; code = 'INVALID_REQUEST'; message = 'Request validation failed.';
    details = Object.keys(err.errors || {});
  } else if (err?.name === 'CastError') {
    status = 400; code = 'INVALID_ID'; message = 'Invalid identifier.';
  } else if (err?.name === 'MulterError') {
    status = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = err.code === 'LIMIT_FILE_SIZE' ? 'FILE_TOO_LARGE' : 'INVALID_UPLOAD';
    message = err.code === 'LIMIT_FILE_SIZE' ? 'The file exceeds the maximum upload size.' : 'The upload could not be processed.';
  } else if (err?.code === 11000) {
    status = 409; code = 'CONFLICT'; message = 'An item with that name already exists here.';
  } else if (err?.code === 11000) {
    status = 409; code = 'CONFLICT'; message = 'An item with that name already exists here.';
  } else if (err?.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      status = 413; code = 'FILE_TOO_LARGE'; message = 'File exceeds the maximum allowed size.';
    } else {
      status = 400; code = 'INVALID_UPLOAD'; message = 'Invalid upload request.';
    }
  } else if (err?.type === 'entity.parse.failed') {
    status = 400; code = 'INVALID_JSON'; message = 'Malformed JSON body.';
  }

  if (status === 500) console.error(err);
  res.status(status).json({ error: { code, status, message, ...(details ? { details } : {}) } });
}
