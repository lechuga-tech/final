const express = require("express");
const router = express.Router();
const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);
const Empresa = require("../models/Empresa");
const logger = require("../config/logger");

// Webhook para Stripe
router.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  async (req, res) => {
    const sig = req.headers["stripe-signature"];
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    let event;

    try {
      event = stripe.webhooks.constructEvent(req.body, sig, endpointSecret);
    } catch (err) {
      logger.error("⚠️ Webhook error", { error: err.message });
      return res.status(400).send(`Webhook Error: ${err.message}`);
    }

    // Manejar eventos
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;

      try {
        // Actualizar empresa
        const empresa = await Empresa.findOneAndUpdate(
          { email: session.customer_email },
          {
            stripeCustomerId: session.customer,
            stripePlanId: session.subscription,
            estado: "activo",
            proximoBillingDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
            plan: session.metadata.plan || "profesional",
          },
          { new: true },
        );

        if (empresa) {
          logger.info("✅ Empresa activada", {
            empresaId: empresa._id,
            plan: empresa.plan,
          });

          // Aquí puedes enviar email de bienvenida
        }
      } catch (error) {
        logger.error("❌ Error procesando webhook", { error: error.message });
      }
    }

    res.json({ received: true });
  },
);

module.exports = router;
