const mongoose = require("mongoose");

const llamadaSchema = new mongoose.Schema({
  // ⭐ NUEVA LÍNEA
  empresaId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Empresa",
    required: true,
  },

  numeroCliente: String,
  numeroEmpresa: String,
  duracion: Number, // segundos

  estadoLlamada: {
    type: String,
    enum: ["iniciada", "conectada", "completada", "perdida"],
    default: "iniciada",
  },

  grabacionUrl: String,
  transcripcion: String,

  sentimiento: {
    type: String,
    enum: ["positivo", "negativo", "neutro"],
  },

  citaCreada: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Cita",
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
});

llamadaSchema.index({ empresaId: 1, createdAt: 1 });

module.exports = mongoose.model("Llamada", llamadaSchema);
