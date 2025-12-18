const express = require("express");
const router = express.Router();
const Cita = require("../models/Cita");
const Empresa = require("../models/Empresa");
const { verificarToken } = require("../middleware/auth");
const logger = require("../config/logger");

// ============= CREAR CITA =============

/**
 * POST /api/citas
 * Crea una nueva cita (desde chatbot o dashboard)
 * Valida disponibilidad automáticamente
 */
router.post("/", verificarToken, async (req, res) => {
  try {
    const {
      empresaId,
      nombreCliente,
      telefonoCliente,
      emailCliente,
      servicio,
      fechaCita,
      duracion,
      canalOrigen,
    } = req.body;

    // Validar que usuario pertenezca a empresa
    if (req.usuario.empresaId.toString() !== empresaId) {
      return res.status(403).json({
        exito: false,
        error: "No tienes permiso",
      });
    }

    // 1. VERIFICAR DISPONIBILIDAD
    const citaExistente = await Cita.findOne({
      empresaId,
      fechaCita: new Date(fechaCita),
      estado: { $ne: "cancelada" },
    });

    if (citaExistente) {
      return res.status(400).json({
        exito: false,
        error: "Esa hora ya está ocupada",
        sugerencia: "Por favor elige otro horario",
      });
    }

    // 2. CREAR CITA
    const cita = new Cita({
      empresaId,
      nombreCliente,
      telefonoCliente,
      emailCliente,
      servicio,
      fechaCita: new Date(fechaCita),
      duracion,
      canalOrigen: canalOrigen || "web",
      estado: "confirmada",
    });

    await cita.save();

    logger.info("✅ Cita creada", {
      citaId: cita._id,
      empresaId,
      cliente: nombreCliente,
    });

    res.json({
      exito: true,
      mensaje: "Cita confirmada",
      cita: {
        id: cita._id,
        cliente: nombreCliente,
        servicio,
        fecha: cita.fechaCita,
        estado: cita.estado,
      },
    });
  } catch (error) {
    logger.error("❌ Error al crear cita", { error: error.message });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

// ============= OBTENER CITAS DE LA EMPRESA =============

/**
 * GET /api/citas?empresaId=xxx
 * Obtiene todas las citas de una empresa
 */
router.get("/", verificarToken, async (req, res) => {
  try {
    const empresaId = req.query.empresaId;

    if (!empresaId) {
      return res.status(400).json({
        exito: false,
        error: "empresaId requerido",
      });
    }

    // Verificar que usuario pertenezca a esa empresa
    if (req.usuario.empresaId.toString() !== empresaId) {
      return res.status(403).json({
        exito: false,
        error: "No tienes permiso",
      });
    }

    const citas = await Cita.find({ empresaId }).sort({ fechaCita: -1 });

    logger.info("📖 Citas obtenidas", { empresaId, total: citas.length });

    res.json({
      exito: true,
      total: citas.length,
      citas,
    });
  } catch (error) {
    logger.error("❌ Error al obtener citas", { error: error.message });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

// ============= CANCELAR CITA =============

/**
 * DELETE /api/citas/:citaId
 * Cancela una cita
 */
router.delete("/:citaId", verificarToken, async (req, res) => {
  try {
    const cita = await Cita.findById(req.params.citaId);

    if (!cita) {
      return res.status(404).json({
        exito: false,
        error: "Cita no encontrada",
      });
    }

    // Verificar permisos
    if (cita.empresaId.toString() !== req.usuario.empresaId.toString()) {
      return res.status(403).json({
        exito: false,
        error: "No tienes permiso",
      });
    }

    cita.estado = "cancelada";
    await cita.save();

    logger.info("❌ Cita cancelada", { citaId: cita._id });

    res.json({
      exito: true,
      mensaje: "Cita cancelada",
    });
    // AGREGAR ESTAS LÍNEAS
    const notificacionesService = require("../services/notificacionesService");

    // Enviar SMS al cliente
    await notificacionesService.enviarSMSConfirmacion(
      telefonoCliente,
      empresa,
      cita,
    );

    // Enviar email al cliente
    await notificacionesService.enviarEmailConfirmacion(
      emailCliente,
      empresa,
      cita,
      { nombre: nombreCliente },
    );

    // Enviar SMS al negocio
    await notificacionesService.enviarSMSConfirmacion(
      empresa.telefono,
      empresa,
      {
        ...cita.toObject(),
        servicio: `NUEVA CITA: ${nombreCliente} - ${servicio}`,
      },
    );
  } catch (error) {
    logger.error("❌ Error al cancelar cita", { error: error.message });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

module.exports = router;
