const express = require("express");
const router = express.Router();
const { procesarMensaje } = require("../services/aiService");
const logger = require("../config/logger");

/**
 * POST /api/chatbot/mensaje
 * Envía mensaje al chatbot
 */
router.post("/mensaje", async (req, res) => {
  try {
    const { empresaId, mensaje } = req.body;

    if (!empresaId || !mensaje) {
      return res.status(400).json({
        exito: false,
        error: "empresaId y mensaje requeridos",
      });
    }

    // Procesar mensaje con sessionId fijo para empezar
    const resultado = await procesarMensaje(
      mensaje,
      empresaId,
      "chat-sesion-1",
    );

    if (!resultado.exito) {
      return res.status(400).json(resultado);
    }

    logger.info("✅ Respuesta del chatbot enviada", {
      empresaId,
      intencion: resultado.intencion,
    });

    res.json({
      exito: true,
      respuesta: resultado.respuesta,
      intencion: resultado.intencion,
      timestamp: new Date(),
    });
  } catch (error) {
    logger.error("❌ Error en chatbot", { error: error.message });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

module.exports = router;
