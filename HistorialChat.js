const mongoose = require("mongoose");

const historialChatSchema = new mongoose.Schema(
  {
    empresaId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Empresa",
      required: true,
    },
    sessionId: {
      type: String,
      required: true,
      index: true,
    },
    nombreCliente: {
      type: String,
      default: "Cliente Anónimo",
    },
    telefonoCliente: {
      type: String,
      default: null,
    },
    mensajes: [
      {
        tipo: {
          type: String,
          enum: ["usuario", "bot"],
          required: true,
        },
        contenido: {
          type: String,
          required: true,
        },
        timestamp: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    citasAgendadas: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Cita",
      },
    ],
    createdAt: {
      type: Date,
      default: Date.now,
    },
    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true },
);

module.exports = mongoose.model("HistorialChat", historialChatSchema);
