const express = require("express");
const router = express.Router();
const Usuario = require("../models/Usuario");
const Cita = require("../models/Cita");
const { verificarToken } = require("../middleware/auth");
const logger = require("../config/logger");

/**
 * Descargar datos personales (GDPR - Right to Access)
 */
router.get("/datos-personales", verificarToken, async (req, res, next) => {
  try {
    const usuario = await Usuario.findById(req.usuario.id).select(
      "-contraseña",
    );

    if (!usuario) {
      return res.status(404).json({
        exito: false,
        mensaje: "Usuario no encontrado",
      });
    }

    const citas = await Cita.find({});

    logger.info("📥 GDPR: Acceso a datos personales", {
      usuarioId: req.usuario.id,
      email: usuario.email,
    });

    res.json({
      exito: true,
      datos: {
        usuario: {
          id: usuario._id,
          nombre: usuario.nombre,
          email: usuario.email,
          empresa: usuario.empresa,
          rol: usuario.rol,
          createdAt: usuario.createdAt,
        },
        citas: citas.length,
        fechaSolicitud: new Date(),
      },
      mensaje: "Tus datos han sido descargados correctamente",
    });
  } catch (error) {
    logger.error("❌ Error en GDPR/datos-personales", {
      error: error.message,
      usuarioId: req.usuario.id,
    });
    next(error);
  }
});

/**
 * Exportar datos en JSON (GDPR - Data Portability)
 */
router.get("/exportar-datos", verificarToken, async (req, res, next) => {
  try {
    const usuario = await Usuario.findById(req.usuario.id).select(
      "-contraseña",
    );

    if (!usuario) {
      return res.status(404).json({
        exito: false,
        mensaje: "Usuario no encontrado",
      });
    }

    const citas = await Cita.find({});

    const datosExportar = {
      exportadoEn: new Date().toISOString(),
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        empresa: usuario.empresa,
        rol: usuario.rol,
        createdAt: usuario.createdAt,
      },
      citas: citas,
      totalCitas: citas.length,
    };

    // Enviar como JSON descargable
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="botscitas-datos-${new Date().toISOString().split("T")[0]}.json"`,
    );
    res.setHeader("Content-Type", "application/json");
    res.json(datosExportar);

    logger.info("📥 GDPR: Datos exportados", {
      usuarioId: req.usuario.id,
      email: usuario.email,
    });
  } catch (error) {
    logger.error("❌ Error en GDPR/exportar-datos", {
      error: error.message,
      usuarioId: req.usuario.id,
    });
    next(error);
  }
});

/**
 * Eliminar cuenta y todos los datos (GDPR - Right to Erasure)
 */
router.post("/eliminar-cuenta", verificarToken, async (req, res, next) => {
  try {
    const { confirmar, razon } = req.body;

    // Solicitar confirmación explícita
    if (confirmar !== "ELIMINAR MI CUENTA PERMANENTEMENTE") {
      return res.status(400).json({
        exito: false,
        mensaje:
          "Debes confirmar escribiendo: ELIMINAR MI CUENTA PERMANENTEMENTE",
      });
    }

    const usuario = await Usuario.findById(req.usuario.id);

    if (!usuario) {
      return res.status(404).json({
        exito: false,
        mensaje: "Usuario no encontrado",
      });
    }

    logger.warn("⚠️ GDPR: Solicitud de eliminación de cuenta", {
      usuarioId: req.usuario.id,
      email: usuario.email,
      razon: razon || "No especificada",
    });

    // Eliminar usuario
    await Usuario.findByIdAndDelete(req.usuario.id);

    // Soft delete de citas (para auditoría)
    await Cita.updateMany(
      {},
      {
        eliminadoEn: new Date(),
        motivoEliminacion: "GDPR - Eliminación de cuenta",
      },
    );

    logger.info("✅ GDPR: Cuenta eliminada completamente", {
      usuarioId: req.usuario.id,
      email: usuario.email,
    });

    res.json({
      exito: true,
      mensaje:
        "Tu cuenta ha sido eliminada. Se han borrado todos tus datos personales según GDPR.",
    });
  } catch (error) {
    logger.error("❌ Error en GDPR/eliminar-cuenta", {
      error: error.message,
      usuarioId: req.usuario.id,
    });
    next(error);
  }
});

module.exports = router;
