const twilio = require("twilio");
const nodemailer = require("nodemailer");
const logger = require("../config/logger");

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioClient = twilio(accountSid, authToken);

// Email transporter
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

class NotificacionesService {
  /**
   * Enviar SMS de confirmación de cita
   */
  async enviarSMSConfirmacion(telefono, empresa, cita) {
    try {
      const mensaje = `✅ Cita confirmada en ${empresa.nombre}\n📅 ${new Date(cita.fechaCita).toLocaleDateString()}\n⏰ ${new Date(cita.fechaCita).toLocaleTimeString()}\n📞 ${empresa.telefono}`;

      await twilioClient.messages.create({
        body: mensaje,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: telefono,
      });

      logger.info("✅ SMS enviado", { telefono, empresa: empresa.nombre });
      return { exito: true };
    } catch (error) {
      logger.error("❌ Error enviando SMS", { error: error.message });
      return { exito: false, error: error.message };
    }
  }

  /**
   * Enviar email de confirmación
   */
  async enviarEmailConfirmacion(email, empresa, cita, cliente) {
    try {
      const fecha = new Date(cita.fechaCita).toLocaleDateString("es-ES");
      const hora = new Date(cita.fechaCita).toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });

      const html = `
        <h2>✅ Cita Confirmada</h2>
        <p>Hola ${cliente.nombre},</p>
        <p>Tu cita en <strong>${empresa.nombre}</strong> ha sido confirmada:</p>
        <ul>
          <li><strong>Fecha:</strong> ${fecha}</li>
          <li><strong>Hora:</strong> ${hora}</li>
          <li><strong>Servicio:</strong> ${cita.servicio}</li>
          <li><strong>Teléfono:</strong> ${empresa.telefono}</li>
        </ul>
        <p>Recibirás un recordatorio 24 horas antes.</p>
        <p>¡Gracias!</p>
      `;

      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: email,
        subject: `Cita confirmada en ${empresa.nombre}`,
        html,
      });

      logger.info("✅ Email enviado", { email, empresa: empresa.nombre });
      return { exito: true };
    } catch (error) {
      logger.error("❌ Error enviando email", { error: error.message });
      return { exito: false, error: error.message };
    }
  }

  /**
   * Enviar recordatorio 24h antes
   */
  async enviarRecordatorio24h(telefono, email, empresa, cita, cliente) {
    try {
      const hora = new Date(cita.fechaCita).toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });

      // SMS
      await twilioClient.messages.create({
        body: `⏰ Recordatorio: Mañana tienes cita a las ${hora} en ${empresa.nombre}`,
        from: process.env.TWILIO_PHONE_NUMBER,
        to: telefono,
      });

      // Email
      const html = `
        <h2>⏰ Recordatorio de Cita</h2>
        <p>Hola ${cliente.nombre},</p>
        <p>Te recordamos que mañana tienes cita a las <strong>${hora}</strong> en ${empresa.nombre}.</p>
        <p>Llama al ${empresa.telefono} si necesitas cambiar la hora.</p>
      `;

      await transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to: email,
        subject: `Recordatorio: Cita mañana en ${empresa.nombre}`,
        html,
      });

      logger.info("✅ Recordatorio enviado", {
        email,
        empresa: empresa.nombre,
      });
      return { exito: true };
    } catch (error) {
      logger.error("❌ Error en recordatorio", { error: error.message });
      return { exito: false, error: error.message };
    }
  }
}

module.exports = new NotificacionesService();
