const express = require("express");
const router = express.Router();
const Usuario = require("../models/Usuario");
const bcrypt = require("bcrypt");
const logger = require("../config/logger");
const { verificarToken } = require("../middleware/auth");

// REGISTRO
router.post("/registro", async (req, res) => {
  try {
    const {
      nombre,
      email,
      contraseña,
      nombreEmpresa,
      telefonoEmpresa,
      servicios,
      horarios,
    } = req.body;

    // Validar que no exista usuario
    let usuario = await Usuario.findOne({ email });
    if (usuario) {
      return res.status(400).json({
        exito: false,
        error: "Email ya registrado",
      });
    }

    // 1. CREAR EMPRESA
    const Empresa = require("../models/Empresa");
    const empresa = new Empresa({
      nombre: nombreEmpresa || "Mi Negocio",
      email,
      telefono: telefonoEmpresa,
      servicios: servicios || [],
      horarios: horarios || {
        lunes: { abierto: true, inicio: "09:00", fin: "18:00" },
        martes: { abierto: true, inicio: "09:00", fin: "18:00" },
        miercoles: { abierto: true, inicio: "09:00", fin: "18:00" },
        jueves: { abierto: true, inicio: "09:00", fin: "18:00" },
        viernes: { abierto: true, inicio: "09:00", fin: "18:00" },
        sabado: { abierto: false, inicio: "10:00", fin: "14:00" },
        domingo: { abierto: false, inicio: "", fin: "" },
      },
      plan: "basico",
      estado: "trial", // 7 días gratis
      chatbotConfig: {
        tono: "amigable",
        idioma: "es",
        mensajeBienvenida: `Hola, soy el bot de ${nombreEmpresa || "Mi Negocio"}. ¿En qué puedo ayudarte?`,
      },
    });

    await empresa.save();
    logger.info("✅ Empresa creada", { empresaId: empresa._id });

    // 2. CREAR USUARIO CON REFERENCIA A EMPRESA
    usuario = new Usuario({
      nombre,
      email,
      contraseña,
      empresaId: empresa._id, // ⭐ IMPORTANTE
      rol: "admin",
    });

    await usuario.save();
    logger.info("✅ Usuario creado", { usuarioId: usuario._id });

    // 3. GENERAR TOKEN
    const { generarToken } = require("../middleware/auth");
    const token = generarToken(usuario._id, email);

    res.json({
      exito: true,
      mensaje: "Registro completado. Bienvenido!",
      token,
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        empresaId: usuario.empresaId,
      },
      empresa: {
        id: empresa._id,
        nombre: empresa.nombre,
      },
    });
  } catch (error) {
    logger.error("❌ Error en registro", { error: error.message });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

// LOGIN
router.post("/login", async (req, res) => {
  try {
    const { email, contraseña } = req.body;

    const usuario = await Usuario.findOne({ email }).populate("empresaId");

    if (!usuario || !(await usuario.compararContraseña(contraseña))) {
      return res.status(401).json({
        exito: false,
        error: "Email o contraseña incorrectos",
      });
    }

    const { generarToken } = require("../middleware/auth");
    const token = generarToken(usuario._id, email);

    logger.info("✅ Login exitoso", { usuarioId: usuario._id });

    res.json({
      exito: true,
      token,
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        empresaId: usuario.empresaId._id,
        rol: usuario.rol,
      },
      empresa: {
        id: usuario.empresaId._id,
        nombre: usuario.empresaId.nombre,
        plan: usuario.empresaId.plan,
        estado: usuario.empresaId.estado,
      },
    });
  } catch (error) {
    logger.error("❌ Error en login", { error: error.message });
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});
router.get("/me", verificarToken, async (req, res) => {
  try {
    const usuario = await Usuario.findById(req.usuario.id).populate(
      "empresaId",
    );

    if (!usuario) {
      return res.status(404).json({
        exito: false,
        error: "Usuario no encontrado",
      });
    }

    res.json({
      exito: true,
      usuario: {
        id: usuario._id,
        nombre: usuario.nombre,
        email: usuario.email,
        empresaId: usuario.empresaId._id,
        rol: usuario.rol,
      },
      empresa: {
        id: usuario.empresaId._id,
        nombre: usuario.empresaId.nombre,
      },
    });
  } catch (error) {
    res.status(500).json({
      exito: false,
      error: error.message,
    });
  }
});

module.exports = router;
