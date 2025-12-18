const express = require("express");
const router = express.Router();
const { verificarToken } = require("../middleware/auth"); // ⭐ AGREGAR ESTA LÍNEA
const Empresa = require("../models/Empresa");
const Usuario = require("../models/Usuario");
const verificarEmpresa = require("../middleware/verificarEmpresa");
const logger = require("../config/logger");

// ============= OBTENER DATOS DE LA EMPRESA =============

/**
 * GET /api/empresas/:empresaId
 * Obtiene datos completos de la empresa (SOLO si usuario pertenece a ella)
 */
router.get(
  "/:empresaId",
  verificarToken,
  verificarEmpresa,
  async (req, res) => {
    try {
      const empresa = await Empresa.findById(req.empresaId);

      if (!empresa) {
        return res.status(404).json({
          exito: false,
          error: "Empresa no encontrada",
        });
      }

      logger.info("📖 Empresa obtenida", { empresaId: req.empresaId });

      res.json({
        exito: true,
        empresa: {
          id: empresa._id,
          nombre: empresa.nombre,
          email: empresa.email,
          telefono: empresa.telefono,
          website: empresa.website,
          logo: empresa.logo,
          servicios: empresa.servicios,
          horarios: empresa.horarios,
          plan: empresa.plan,
          estado: empresa.estado,
          chatbotConfig: empresa.chatbotConfig,
        },
      });
    } catch (error) {
      logger.error("❌ Error al obtener empresa", { error: error.message });
      res.status(500).json({
        exito: false,
        error: error.message,
      });
    }
  },
);

// ============= ACTUALIZAR DATOS DE LA EMPRESA =============

/**
 * PUT /api/empresas/:empresaId
 * Actualiza datos de la empresa
 * Body puede contener: nombre, telefono, servicios, horarios, etc.
 */
router.put(
  "/:empresaId",
  verificarToken,
  verificarEmpresa,
  async (req, res) => {
    try {
      const { nombre, telefono, servicios, horarios, chatbotConfig } = req.body;

      // Construir objeto de actualización
      const actualizacion = {
        updatedAt: Date.now(),
      };

      if (nombre) actualizacion.nombre = nombre;
      if (telefono) actualizacion.telefono = telefono;
      if (servicios) actualizacion.servicios = servicios;
      if (horarios) actualizacion.horarios = horarios;
      if (chatbotConfig) actualizacion.chatbotConfig = chatbotConfig;

      const empresa = await Empresa.findByIdAndUpdate(
        req.empresaId,
        actualizacion,
        { new: true, runValidators: true },
      );

      logger.info("✏️ Empresa actualizada", { empresaId: req.empresaId });

      res.json({
        exito: true,
        mensaje: "Empresa actualizada correctamente",
        empresa,
      });
    } catch (error) {
      logger.error("❌ Error al actualizar empresa", { error: error.message });
      res.status(500).json({
        exito: false,
        error: error.message,
      });
    }
  },
);

// ============= OBTENER DISPONIBILIDAD =============

/**
 * GET /api/empresas/:empresaId/disponibilidad/:fecha
 * Obtiene horarios disponibles para una fecha específica
 * Fecha formato: YYYY-MM-DD
 */
router.get(
  "/:empresaId/disponibilidad/:fecha",
  verificarToken,
  verificarEmpresa,
  async (req, res) => {
    try {
      const { empresaId, fecha } = req.params;
      const Cita = require("../models/Cita");

      // Validar formato de fecha
      if (!fecha.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return res.status(400).json({
          exito: false,
          error: "Formato de fecha inválido (usar YYYY-MM-DD)",
        });
      }

      const empresa = await Empresa.findById(empresaId);
      if (!empresa) {
        return res.status(404).json({
          exito: false,
          error: "Empresa no encontrada",
        });
      }

      // Obtener día de la semana
      const fechaObj = new Date(fecha + "T00:00:00Z");
      const dias = [
        "domingo",
        "lunes",
        "martes",
        "miercoles",
        "jueves",
        "viernes",
        "sabado",
      ];
      const nombreDia = dias[fechaObj.getUTCDay()];

      // Obtener horarios de ese día
      const horarioDia = empresa.horarios[nombreDia];

      if (!horarioDia || !horarioDia.abierto) {
        return res.json({
          exito: true,
          disponibilidad: [],
          mensaje: `Cerrado el ${nombreDia}`,
        });
      }

      // Generar horarios disponibles (cada 30 min)
      const [horaInicio, minInicio] = horarioDia.inicio.split(":").map(Number);
      const [horaFin, minFin] = horarioDia.fin.split(":").map(Number);

      const horarios = [];
      for (let h = horaInicio; h < horaFin; h++) {
        for (let m = 0; m < 60; m += 30) {
          if (h === horaFin && m >= minFin) break;
          horarios.push(
            `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`,
          );
        }
      }

      // Obtener citas ocupadas ese día
      const inicioDelDia = new Date(fecha + "T00:00:00Z");
      const finDelDia = new Date(fecha + "T23:59:59Z");

      const citasOcupadas = await Cita.find({
        empresaId,
        fechaCita: {
          $gte: inicioDelDia,
          $lte: finDelDia,
        },
        estado: { $ne: "cancelada" },
      });

      // Filtrar horarios ocupados
      const disponibles = horarios.filter((horario) => {
        const [h, m] = horario.split(":").map(Number);
        const horaEnMS = h * 60 + m;

        return !citasOcupadas.some((cita) => {
          const citaMS =
            cita.fechaCita.getUTCHours() * 60 + cita.fechaCita.getUTCMinutes();
          return citaMS === horaEnMS;
        });
      });

      logger.info("📅 Disponibilidad consultada", {
        empresaId,
        fecha,
        disponibles: disponibles.length,
      });

      res.json({
        exito: true,
        fecha,
        dia: nombreDia,
        disponibilidad: disponibles,
      });
    } catch (error) {
      logger.error("❌ Error al obtener disponibilidad", {
        error: error.message,
      });
      res.status(500).json({
        exito: false,
        error: error.message,
      });
    }
  },
);
// ============= OBTENER NOMBRE DE EMPRESA (PÚBLICO - SIN AUTENTICACIÓN) =============

/**
 * GET /api/empresas/publica/:empresaId
 * Obtiene SOLO el nombre de la empresa (para el chatbot)
 * SIN VERIFICACIÓN DE TOKEN - Acceso público
 */
router.get("/publica/:empresaId", async (req, res) => {
  try {
    const empresa = await Empresa.findById(req.params.empresaId);

    if (!empresa) {
      return res.status(404).json({
        exito: false,
        error: "Empresa no encontrada",
      });
    }

    logger.info("📖 Nombre de empresa obtenido (público)", {
      empresaId: req.params.empresaId,
    });

    res.json({
      nombre: empresa.nombre,
      logo: empresa.logo || null,
    });
  } catch (error) {
    logger.error("❌ Error al obtener nombre de empresa", {
      error: error.message,
    });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

module.exports = router;
