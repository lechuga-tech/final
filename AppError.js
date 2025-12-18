/**
 * Clase personalizada para errores de aplicación
 */
class AppError extends Error {
  constructor(mensaje, statusCode = 500) {
    super(mensaje);
    this.statusCode = statusCode;

    // Captura stack trace
    Error.captureStackTrace(this, this.constructor);
  }
}

module.exports = AppError;
