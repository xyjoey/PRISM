/** A problem that the user can solve. Shown as a plain message, without a stack trace. */
export class UserError extends Error {
  override name = 'UserError';
}
