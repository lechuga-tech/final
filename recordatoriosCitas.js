const cron = require("node-cron");
const Cita = require("../models/Cita");
const { enviarRecordatorioCita } = require("../services/twilioService");
const logger = require("../config/logger");

/**
 * Job que corre cada hora para enviar recordatorios de citas
 * Envía SMS 24 horas antes de la cita
 */
function iniciarJobRecordatorios() {
  console.log("📅 Iniciando job de recordatorios de citas...");

  // Ejecutar cada hora en el minuto 0
  cron.schedule("0 * * * *", async () => {
    try {
      logger.info("🔔 Ejecutando job de recordatorios...");

      // Buscar citas confirmadas en las próximas 24-25 horas
      const ahora = new Date();
      const proximas24h = new Date(ahora.getTime() + 24 * 60 * 60 * 1000);
      const proximas25h = new Date(ahora.getTime() + 25 * 60 * 60 * 1000);

      const citas = await Cita.find({
        fechaCita: {
          $gte: proximas24h,
          $lt: proximas25h,
        },
        estado: "confirmada",
        recordatorioEnviado: false,
      });

      logger.info(`📬 Encontradas ${citas.length} citas para recordar`);

      let enviados = 0;
      let errores = 0;

      for (const cita of citas) {
        try {
          // Validar que tenga teléfono
          if (!cita.telefonoCliente) {
            logger.warn(`⚠️ Cita ${cita._id} sin teléfono`);
            continue;
          }

          // Enviar SMS
          const resultado = await enviarRecordatorioCita(
            cita.telefonoCliente,
            cita,
          );

          if (resultado) {
            // Marcar como enviado
            cita.recordatorioEnviado = true;
            await cita.save();

            logger.info(`✅ Recordatorio enviado a ${cita.telefonoCliente}`, {
              citaId: cita._id,
            });

            enviados++;
          }
        } catch (error) {
          logger.error(
            `❌ Error enviando recordatorio a ${cita.telefonoCliente}`,
            {
              error: error.message,
              citaId: cita._id,
            },
          );
          errores++;
        }
      }

      logger.info(`📊 Resumen: ${enviados} enviados, ${errores} errores`);
    } catch (error) {
      logger.error("❌ Error crítico en job de recordatorios", {
        error: error.message,
        stack: error.stack,
      });
    }
  });
}

module.exports = { iniciarJobRecordatorios };
