const jwt = require("jsonwebtoken");

// Middleware para verificar JWT
function verificarToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ exito: false, mensaje: "Token requerido" });
    }

    const token = authHeader.split(" ")[1];
    if (!token) {
      return res
        .status(401)
        .json({ exito: false, mensaje: "Formato de token inválido" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.usuario = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      exito: false,
      mensaje: "Token inválido o expirado",
      error: error.message,
    });
  }
}

// Generar JWT después de login
function generarToken(usuarioId, email) {
  const token = jwt.sign(
    { id: usuarioId.toString(), email },
    process.env.JWT_SECRET,
    { expiresIn: "30d" },
  );
  return token;
}

module.exports = { verificarToken, generarToken };
