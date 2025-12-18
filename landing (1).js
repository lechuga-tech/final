// Scroll suave a secciones
function scrollTo(id) {
  const element = document.getElementById(id);
  if (element) {
    element.scrollIntoView({ behavior: "smooth" });
  }
}

// Abrir demo - CAMBIAR AQUÍ LA URL
function openDemo() {
  window.location.href = "/dashboard";
}

// Contactar ventas - Abre WhatsApp
function contactSales() {
  window.location.href =
    "https://wa.me/34666777888?text=Hola%20BotsCitas%20Enterprise";
}

console.log("✨ BotsCitas Landing Loaded");
