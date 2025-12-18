const logger = require("../config/logger");
const AppError = require("../utils/AppError");

/**
 * Middleware global de manejo de errores
 * DEBE ser el último middleware registrado
 */
function errorHandler(err, req, res, next) {
  err.statusCode = err.statusCode || 500;

  // Loguear error
  logger.error(`❌ Error ${err.statusCode}: ${err.message}`, {
    mensaje: err.message,
    stack: err.stack,
    ruta: req.path,
    metodo: req.method,
    usuario: req.usuario?.id || "no-autenticado",
  });

  // Error conocido (AppError)
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      exito: false,
      mensaje: err.message,
    });
  }

  // Error de MongoDB - Duplicate key
  if (err.code === 11000) {
    const campo = Object.keys(err.keyValue)[0];
    return res.status(400).json({
      exito: false,
      mensaje: `❌ El ${campo} ya existe en la base de datos`,
    });
  }

  // Error de validación Mongoose
  if (err.name === "ValidationError") {
    const mensajes = Object.values(err.errors).map((e) => e.message);
    return res.status(400).json({
      exito: false,
      mensaje: "❌ Error de validación",
      detalles: mensajes,
    });
  }

  // Error de JWT
  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({
      exito: false,
      mensaje: "❌ Token inválido",
    });
  }

  // Error genérico
  res.status(err.statusCode).json({
    exito: false,
    mensaje:
      process.env.NODE_ENV === "production"
        ? "❌ Error interno del servidor"
        : err.message,
  });
}

module.exports = errorHandler;
