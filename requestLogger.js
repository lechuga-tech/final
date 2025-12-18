const logger = require("../config/logger");

/**
 * Middleware para loguear todas las requests
 */
function loggerMiddleware(req, res, next) {
  const start = Date.now();

  // Loguear request entrante (excepto /api-docs)
  if (!req.path.includes("/api-docs")) {
    logger.info(`📍 ${req.method} ${req.path}`, {
      ip: req.ip,
      userAgent: req.get("user-agent"),
    });
  }

  // Interceptar response para loguear salida
  const originalSend = res.send;
  res.send = function (data) {
    const duration = Date.now() - start;

    // Determinar nivel según status code
    const level = res.statusCode >= 400 ? "error" : "info";

    if (!req.path.includes("/api-docs")) {
      logger.log(
        level,
        `📍 ${req.method} ${req.path} - ${res.statusCode} (${duration}ms)`,
        {
          statusCode: res.statusCode,
          duracion_ms: duration,
        },
      );
    }

    return originalSend.call(this, data);
  };

  next();
}

module.exports = loggerMiddleware;
