const mongoose = require("mongoose");

const empresaSchema = new mongoose.Schema({
  // IDENTIDAD
  nombre: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
  },
  telefono: {
    type: String,
    required: true,
  },
  website: String,
  logo: String,

  // SERVICIOS
  servicios: [
    {
      nombre: String,
      duracion: Number, // minutos
      precio: Number,
      descripcion: String,
    },
  ],

  // HORARIOS (L-D)
  horarios: {
    lunes: { abierto: Boolean, inicio: String, fin: String }, // "09:00", "20:00"
    martes: { abierto: Boolean, inicio: String, fin: String },
    miercoles: { abierto: Boolean, inicio: String, fin: String },
    jueves: { abierto: Boolean, inicio: String, fin: String },
    viernes: { abierto: Boolean, inicio: String, fin: String },
    sabado: { abierto: Boolean, inicio: String, fin: String },
    domingo: { abierto: Boolean, inicio: String, fin: String },
  },

  // PLAN Y ESTADO
  plan: {
    type: String,
    enum: ["basico", "profesional", "enterprise"],
    default: "basico",
  },
  estado: {
    type: String,
    enum: ["trial", "activo", "cancelado", "suspendido"],
    default: "trial",
  },

  // STRIPE
  stripeCustomerId: String,
  stripePlanId: String,
  stripeSubscriptionId: String,
  proximoBillingDate: Date,

  // CONFIGURACIÓN DEL CHATBOT
  chatbotConfig: {
    tono: {
      type: String,
      enum: ["profesional", "amigable", "formal"],
      default: "amigable",
    },
    idioma: {
      type: String,
      default: "es",
    },
    mensajeBienvenida: String,
    colorPrimario: String,
    colorSecundario: String,
  },

  // CONFIGURACIÓN SMS/EMAIL
  configuracionNotificaciones: {
    smsActivo: { type: Boolean, default: true },
    emailActivo: { type: Boolean, default: true },
    templateSMS: String,
    templateEmail: String,
  },

  // INTEGRACIONES
  integraciones: {
    googleCalendarId: String,
    googleCalendarAccessToken: String,
    twilio: {
      phoneNumber: String,
      accountSid: String,
    },
  },

  // AUDITORÍA
  createdAt: {
    type: Date,
    default: Date.now,
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
  deletedAt: Date, // Soft delete para GDPR
});

// Índices para rendimiento
empresaSchema.index({ email: 1 });
empresaSchema.index({ website: 1 });
empresaSchema.index({ estado: 1 });

module.exports = mongoose.model("Empresa", empresaSchema);
