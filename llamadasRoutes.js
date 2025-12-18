const express = require("express");
const router = express.Router();
const Llamada = require("../models/Llamada");
const { enviarSMS } = require("../services/twilioService");

// WEBHOOK PARA RECIBIR LLAMADAS
router.post("/webhook/llamada-entrante", async (req, res) => {
  const VoiceResponse = require("twilio").twiml.VoiceResponse;
  const response = new VoiceResponse();

  // Saludo inicial
  response.say("¡Hola! Bienvenido a nuestra empresa.");
  response.say("Para agendar una cita, presiona 1");
  response.say("Para hablar con un operador, presiona 2");

  // Grabar el audio
  response.record({
    transcribe: true,
    transcribeCallback: "/api/llamadas/webhook/transcripcion",
  });

  res.type("text/xml");
  res.send(response.toString());
});

// WEBHOOK PARA TRANSCRIPCIÓN
router.post("/webhook/transcripcion", async (req, res) => {
  try {
    const { CallSid, TranscriptionText } = req.body;

    console.log("📞 Transcripción:", TranscriptionText);

    // Guardar llamada
    const llamada = new Llamada({
      numeroCliente: req.body.From,
      numeroEmpresa: req.body.To,
      transcripcion: TranscriptionText,
      duracion: req.body.Duration,
    });

    await llamada.save();

    // Enviar SMS de confirmación
    await enviarSMS(
      req.body.From,
      "✅ Tu cita ha sido agendada. Te enviaremos más detalles por aquí.",
    );

    res.json({ exito: true, mensaje: "✅ Llamada procesada" });
  } catch (error) {
    console.error("❌ Error en transcripción:", error);
    res.status(400).json({ exito: false, error: error.message });
  }
});

// OBTENER LLAMADAS
router.get("/", async (req, res) => {
  try {
    const llamadas = await Llamada.find();
    res.json({ exito: true, llamadas });
  } catch (error) {
    res.status(400).json({ exito: false, error: error.message });
  }
});

module.exports = router;
