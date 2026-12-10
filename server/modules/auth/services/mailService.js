/**
 * Auth-domain helper emitting password reset mail events onto the shared mailBus.
 * Keeps auth flows decoupled from Nodemailer transport details while enforcing
 * strict event registration in config/mailBus.js.
 */
import { emitMailEvent, MAIL_EVENTS } from "../../../config/mailBus.js";

/**
 * Emits a forgot-password email event for asynchronous dispatch via mailBus.
 */
export function sendPasswordResetEmail({ to, name, rawToken }) {
  return emitMailEvent(MAIL_EVENTS.FORGOT_PASSWORD, { to, name, rawToken });
}
