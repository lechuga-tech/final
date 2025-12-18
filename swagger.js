const swaggerJsdoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "BotsCitas API 🤖",
      version: "1.0.0",
      description: "API REST de automatización de citas con IA",
      contact: {
        name: "BotsCitas Support",
        email: "contacto@botscitas.com",
      },
    },
    servers: [
      {
        url: "http://localhost:5000",
        description: "Servidor Local",
      },
      {
        url: process.env.API_URL || "https://api.botscitas.com",
        description: "Servidor Producción",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Token JWT obtenido en login",
        },
      },
    },
  },
  apis: [
    "./src/routes/authRoutes.js",
    "./src/routes/citasRoutes.js",
    "./src/routes/llamadasRoutes.js",
    "./src/routes/pagosRoutes.js",
  ],
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = { swaggerUi, swaggerSpec };
