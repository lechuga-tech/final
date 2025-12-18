const logger = require("../config/logger");

/**
 * Middleware que verifica que el usuario pertenezca a la empresa
 * Protege rutas para que solo accedan a DATOS DE SU EMPRESA
 */
async function verificarEmpresa(req, res, next) {
  try {
    // req.usuario viene del middleware de auth.js
    if (!req.usuario) {
      return res.status(401).json({
        exito: false,
        error: "Token requerido",
      });
    }

    // Obtener empresaId del query o body
    const empresaId = req.params.empresaId || req.body.empresaId;

    if (!empresaId) {
      return res.status(400).json({
        exito: false,
        error: "empresaId requerido",
      });
    }

    // Verificar que usuario pertenece a esa empresa
    if (req.usuario.empresaId.toString() !== empresaId) {
      logger.warn("⚠️ Intento de acceso no autorizado", {
        usuarioId: req.usuario.id,
        empresaIdSolicitada: empresaId,
        empresaIdReal: req.usuario.empresaId,
      });

      return res.status(403).json({
        exito: false,
        error: "No tienes permiso para acceder a esta empresa",
      });
    }

    // Pasar empresaId al siguiente middleware/ruta
    req.empresaId = empresaId;
    next();
  } catch (error) {
    logger.error("❌ Error en verificarEmpresa", { error: error.message });
    res.status(500).json({
      exito: false,
      error: "Error interno",
    });
  }
}

module.exports = verificarEmpresa;
