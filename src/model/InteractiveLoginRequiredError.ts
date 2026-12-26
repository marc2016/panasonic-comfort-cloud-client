import { AuthenticationError } from './AuthenticationError.js'

/**
 * Panasonic accepted the request but did not finish the login, usually because it asks for SMS verification.
 * Log in with `startBrowserLogin` and `completeBrowserLogin` instead.
 */
export class InteractiveLoginRequiredError extends AuthenticationError {
  constructor(message: string = 'Panasonic requires an additional login step, e.g. SMS verification.') {
    super(message, -1)
    Object.setPrototypeOf(this, new.target.prototype);
    this.name = 'InteractiveLoginRequiredError'
  }
}
