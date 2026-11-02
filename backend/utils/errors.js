export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const BadRequest = (message = 'Invalid request.', details) => new AppError(400, 'INVALID_REQUEST', message, details);
export const Unauthenticated = (message = 'Authentication is required.') => new AppError(401, 'UNAUTHENTICATED', message);
export const Forbidden = (message = 'You are authenticated, but you do not have permission to access this resource.', details) =>
  new AppError(403, 'FORBIDDEN', message, details);
export const NotFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found. It may not exist or is no longer available.`);
export const Conflict = (message = 'The request conflicts with the current state.') => new AppError(409, 'CONFLICT', message);
export const NotImplemented = (message) => new AppError(501, 'NOT_IMPLEMENTED', message);
export const PayloadTooLarge = (message = 'File exceeds the maximum allowed size.') => new AppError(413, 'FILE_TOO_LARGE', message);
export const UnsupportedType = (message = 'This file type is not allowed.') => new AppError(415, 'UNSUPPORTED_FILE_TYPE', message);
