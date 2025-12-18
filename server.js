const express = require("express");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const cors = require("cors");
const bodyParser = require("body-parser");
const path = require("path");
const empresasRoutes = require("./routes/empresasRoutes"); // ⭐ NUEVO
const helmet = require("helmet");
const mongoSanitize = require("express-mongo-sanitize");
const rateLimit = require("express-rate-limit");

// Cargar variables de entorno
dotenv.config();

const app = express();
app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);
app.use(mongoSanitize());
app.set("trust proxy", 1);
app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 1000,
  }),
);

// Middleware
app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "*",
    credentials: true,
  }),
);
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Servir archivos estáticos
app.use(express.static(path.join(__dirname, "../public")));
app.use("/api/empresas", empresasRoutes); // ⭐ NUEVO

// Conectar a MongoDB
mongoose
  .connect(process.env.MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  })
  .then(() => console.log("✅ MongoDB conectado"))
  .catch((err) => console.log("❌ Error MongoDB:", err));

// Importar rutas
const citasRoutes = require("./routes/citasRoutes");
const llamadasRoutes = require("./routes/llamadasRoutes");
const authRoutes = require("./routes/authRoutes");
const pagosRoutes = require("./routes/pagosRoutes");
const chatbotRoutes = require("./routes/chatbotRoutes");
app.use("/api/chatbot", chatbotRoutes);

// Usar rutas
app.use("/api/citas", citasRoutes);
app.use("/api/llamadas", llamadasRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/pagos", pagosRoutes);

// Rutas principales
app.get("/", (req, res) => {
  res.json({ mensaje: "✅ Servidor funcionando" });
});

// Rutas de páginas HTML
app.get("/dashboard", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/dashboard.html"));
});

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/admin.html"));
});

app.get("/index", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/index.html"));
});

app.get("/success", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/success.html"));
});

app.get("/cancel", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/cancel.html"));
});

// Manejo de errores global
app.use((err, req, res, next) => {
  console.error("❌ Error:", err);
  res.status(err.status || 500).json({
    exito: false,
    error: err.message || "Error interno del servidor",
  });
});
app.get("/booking", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/booking.html"));
});
app.get("/chatbot", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/chatbot.html"));
});

// Iniciar servidor
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
  console.log(`🌍 URL: http://localhost:${PORT}`);
});
