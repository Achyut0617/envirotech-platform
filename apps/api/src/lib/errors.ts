// One error type for everything the API reports on purpose. The central error
// handler turns it into a consistent JSON body:
//   { "error": { "code": "NOT_FOUND", "message": "...", "details": ..., "requestId": "..." } }

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const badRequest = (message: string, details?: unknown) => new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Please sign in') => new AppError(401, 'UNAUTHORIZED', message);
export const forbidden = (message = 'You do not have permission to do this') => new AppError(403, 'FORBIDDEN', message);
export const notFound = (what = 'Resource') => new AppError(404, 'NOT_FOUND', `${what} not found`);
export const conflict = (message: string) => new AppError(409, 'CONFLICT', message);
export const featureDisabled = (feature: string) =>
  new AppError(403, 'FEATURE_DISABLED', `The "${feature}" module is switched off by an administrator`);
