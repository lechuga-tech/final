const mongoose = require("mongoose");

const citaSchema = new mongoose.Schema({
  // ⭐ NUEVA LÍNEA - REFERENCIA A EMPRESA
  empresaId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Empresa",
    required: true,
  },

  nombreCliente: {
    type: String,
    required: true,
  },
  telefonoCliente: {
    type: String,
    required: true,
  },
  emailCliente: String,

  servicio: {
    type: String,
    required: true,
  },

  fechaCita: {
    type: Date,
    required: true,
  },

  duracion: Number, // minutos

  precio: Number,

  estado: {
    type: String,
    enum: ["confirmada", "cancelada", "completada", "no-presentado"],
    default: "confirmada",
  },

  profesional: String,
  notas: String,

  canalOrigen: {
    type: String,
    enum: ["whatsapp", "llamada", "web", "chatbot"],
    default: "chatbot",
  },

  recordatorioEnviado: {
    type: Boolean,
    default: false,
  },

  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
});

// Índices para performance
citaSchema.index({ empresaId: 1, fechaCita: 1 });
citaSchema.index({ estado: 1 });

module.exports = mongoose.model("Cita", citaSchema);
