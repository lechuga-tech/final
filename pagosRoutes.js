const express = require("express");
const router = express.Router();
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

// CREAR SESIÓN DE CHECKOUT
router.post("/checkout", async (req, res) => {
  try {
    const { plan } = req.body;

    let price = 14900; // €149 en centavos
    let planName = "Profesional";

    if (plan === "basico") {
      price = 7900;
      planName = "Básico";
    } else if (plan === "empresarial") {
      price = 29900;
      planName = "Empresarial";
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: `Plan ${planName} - BotsCitas`,
              description: "Automatización de citas 24/7",
            },
            unit_amount: price,
            recurring: {
              interval: "month",
            },
          },
          quantity: 1,
        },
      ],
      mode: "subscription",
      success_url: `${process.env.DOMAIN_URL || "https://localhost:3000"}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.DOMAIN_URL || "https://localhost:3000"}/cancel`,
      billing_address_collection: "auto",
      customer_email: req.body.email || undefined,
    });

    res.json({ exito: true, url: session.url, sessionId: session.id });
  } catch (error) {
    res.status(400).json({ exito: false, error: error.message });
  }
});

// VERIFICAR PAGO
router.get("/verificar/:sessionId", async (req, res) => {
  try {
    const session = await stripe.checkout.sessions.retrieve(
      req.params.sessionId,
    );

    res.json({
      exito: true,
      estado: session.payment_status,
      cliente: session.customer_email,
    });
  } catch (error) {
    res.status(400).json({ exito: false, error: error.message });
  }
});

// WEBHOOK DE STRIPE
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    let event;

    try {
      // ⚠️ Solo para desarrollo: usar directamente el body como evento
      event = req.body;
    } catch (error) {
      console.error("❌ Error en webhook:", error.message);
      return res.status(400).send(`Webhook Error: ${error.message}`);
    }

    try {
      switch (event.type) {
        case "customer.subscription.updated":
        case "customer.subscription.created":
          console.log(
            "✅ Suscripción creada/actualizada:",
            event.data.object.id,
          );
          break;

        case "invoice.payment_succeeded":
          console.log("✅ Pago exitoso:", event.data.object.id);
          break;

        case "invoice.payment_failed":
          console.log("❌ Pago fallido:", event.data.object.id);
          break;

        case "customer.subscription.deleted":
          console.log("🗑️ Suscripción cancelada:", event.data.object.id);
          break;

        default:
          console.log("ℹ️ Evento sin manejar:", event.type);
      }

      res.json({ received: true });
    } catch (error) {
      console.error("❌ Error procesando webhook:", error);
      res.status(500).json({ error: error.message });
    }
  },
);

module.exports = router;
