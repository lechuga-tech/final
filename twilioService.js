const twilio = require("twilio");
const dotenv = require("dotenv");

dotenv.config();

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;
const webhookUrl = process.env.TWILIO_WEBHOOK_URL;

// Validar variables de entorno
if (!accountSid || !authToken || !twilioPhoneNumber) {
  console.warn("⚠️ Twilio no configurado. SMS y llamadas no funcionarán.");
}

const client = twilio(accountSid, authToken);

// HACER UNA LLAMADA
async function hacerLlamada(numeroDestino, mensaje) {
  try {
    if (!accountSid || !authToken || !twilioPhoneNumber) {
      console.warn("⚠️ Twilio no configurado");
      return null;
    }

    if (!webhookUrl) {
      console.warn("⚠️ TWILIO_WEBHOOK_URL no configurado");
      return null;
    }

    const call = await client.calls.create({
      url: webhookUrl,
      to: numeroDestino,
      from: twilioPhoneNumber,
    });

    console.log("✅ Llamada iniciada:", call.sid);
    return call;
  } catch (error) {
    console.error("❌ Error en llamada:", error.message);
    return null;
  }
}

// ENVIAR SMS
async function enviarSMS(numeroDestino, mensaje) {
  try {
    if (!accountSid || !authToken || !twilioPhoneNumber) {
      console.warn("⚠️ Twilio no configurado");
      return null;
    }

    if (!mensaje || mensaje.trim().length === 0) {
      console.warn("⚠️ Mensaje vacío");
      return null;
    }

    const sms = await client.messages.create({
      body: mensaje,
      from: twilioPhoneNumber,
      to: numeroDestino,
    });

    console.log("✅ SMS enviado:", sms.sid);
    return sms;
  } catch (error) {
    console.error("❌ Error en SMS:", error.message);
    return null;
  }
}

// ENVIAR SMS DE CONFIRMACIÓN DE CITA
async function enviarConfirmacionCita(numeroDestino, citaData) {
  const mensaje = `✅ Cita confirmada!\n\n📅 Fecha: ${citaData.fechaCita}\n⏰ Duración: ${citaData.duracion} minutos\n💰 Precio: €${citaData.precio}\n\n¡Te esperamos!`;
  return enviarSMS(numeroDestino, mensaje);
}

// ENVIAR RECORDATORIO DE CITA
async function enviarRecordatorioCita(numeroDestino, citaData) {
  const mensaje = `📢 RECORDATORIO\n\nTienes cita mañana a las ${citaData.fechaCita}\n\n¿Necesitas cambiar? Contáctanos.`;
  return enviarSMS(numeroDestino, mensaje);
}

module.exports = {
  hacerLlamada,
  enviarSMS,
  enviarConfirmacionCita,
  enviarRecordatorioCita,
  client,
};
