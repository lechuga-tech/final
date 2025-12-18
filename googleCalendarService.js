const axios = require("axios");
const dotenv = require("dotenv");

dotenv.config();

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID;
const API_KEY = process.env.GOOGLE_CALENDAR_API_KEY;

// Validar variables de entorno
if (!CALENDAR_ID || !API_KEY) {
  console.warn(
    "⚠️ Google Calendar API no configurado. Las citas no se sincronizarán con Calendar.",
  );
}

// CREAR EVENTO EN GOOGLE CALENDAR
async function crearEventoCalendar(citaData) {
  try {
    if (!CALENDAR_ID || !API_KEY) {
      console.warn("⚠️ Google Calendar no configurado");
      return null;
    }

    const evento = {
      summary: `${citaData.nombreCliente} - ${citaData.servicio}`,
      description: `Precio: €${citaData.precio || 0}\nTeléfono: ${citaData.telefonoCliente}`,
      start: {
        dateTime: citaData.fechaCita.toISOString(),
        timeZone: "Europe/Madrid",
      },
      end: {
        dateTime: new Date(
          citaData.fechaCita.getTime() + (citaData.duracion || 30) * 60000,
        ).toISOString(),
        timeZone: "Europe/Madrid",
      },
    };

    const response = await axios.post(
      `https://www.googleapis.com/calendar/v3/calendars/${CALENDAR_ID}/events?key=${API_KEY}`,
      evento,
    );

    console.log("✅ Evento creado en Google Calendar:", response.data.id);
    return response.data;
  } catch (error) {
    console.error("❌ Error al crear evento en Calendar:", error.message);
    // No romper si falla Calendar
    return null;
  }
}

// OBTENER HORARIOS DISPONIBLES
async function obtenerHorariosDisponibles(fechaISO) {
  try {
    if (!CALENDAR_ID || !API_KEY) {
      // Si no está configurado, devolver horarios por defecto
      return ["10:00", "12:00", "14:00", "16:00", "18:00"];
    }

    const response = await axios.get(
      `https://www.googleapis.com/calendar/v3/calendars/${CALENDAR_ID}/events?key=${API_KEY}&timeMin=${fechaISO}T00:00:00Z&timeMax=${fechaISO}T23:59:59Z`,
    );

    const eventos = response.data.items || [];
    const horarios = [];

    // Generar horarios disponibles (cada 30 min, de 9:00 a 18:00)
    for (let hora = 9; hora < 18; hora++) {
      for (let min = 0; min < 60; min += 30) {
        horarios.push(
          `${String(hora).padStart(2, "0")}:${String(min).padStart(2, "0")}`,
        );
      }
    }

    // Filtrar horarios ocupados
    const disponibles = horarios.filter((horario) => {
      return !eventos.some((evento) => {
        const eventoStart = new Date(
          evento.start.dateTime || evento.start.date,
        );
        const eventoHora = `${String(eventoStart.getHours()).padStart(2, "0")}:${String(eventoStart.getMinutes()).padStart(2, "0")}`;
        return eventoHora === horario;
      });
    });

    return disponibles;
  } catch (error) {
    console.error("❌ Error al obtener disponibilidad:", error.message);
    // Si falla, devolver horarios por defecto
    return ["10:00", "12:00", "14:00", "16:00", "18:00"];
  }
}

module.exports = {
  crearEventoCalendar,
  obtenerHorariosDisponibles,
};
