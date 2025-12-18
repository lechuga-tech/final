const Empresa = require("../models/Empresa");
const Cita = require("../models/Cita");
const logger = require("../config/logger");
const NotificacionesService = require("../services/notificacionesService");
const HistorialChat = require("../models/HistorialChat");

const sesionesChat = {};

// 🔧 FUNCIÓN PARA GENERAR CÓDIGO DE CITA
function generarCodigoCita() {
  const timestamp = Date.now().toString().slice(-4);
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `CIT-${random}${timestamp}`;
}

function obtenerDiaSemanaNombre(fecha) {
  const dias = [
    "domingo",
    "lunes",
    "martes",
    "miércoles",
    "jueves",
    "viernes",
    "sábado",
  ];
  return dias[fecha.getDay()];
}

function obtenerHorasDisponibles(horarioDia) {
  const [horaApertura, minutoApertura] = horarioDia.inicio
    .split(":")
    .map(Number);
  const [horaCierre, minutoCierre] = horarioDia.fin.split(":").map(Number);

  const horas = [];
  for (let h = horaApertura; h < horaCierre; h++) {
    horas.push(`${String(h).padStart(2, "0")}:00`);
    horas.push(`${String(h).padStart(2, "0")}:15`);
    horas.push(`${String(h).padStart(2, "0")}:30`);
    horas.push(`${String(h).padStart(2, "0")}:45`);
  }
  return horas;
}

function validarHoraDisponible(empresa, fecha, hora, minuto) {
  const diaNombre = obtenerDiaSemanaNombre(fecha);
  const horarios = empresa.horarios;

  if (!horarios || !horarios[diaNombre]) {
    return {
      disponible: false,
      razon: `No tengo información de horarios para ${diaNombre}. ¿Te gustaría intentar otro día?`,
    };
  }

  const horarioDia = horarios[diaNombre];

  if (!horarioDia.abierto) {
    return {
      disponible: false,
      razon: `Lamentablemente, estamos cerrados el ${diaNombre}. ¿Prefieres seleccionar otro día?`,
    };
  }

  if (minuto !== 0 && minuto !== 15 && minuto !== 30 && minuto !== 45) {
    const horasDisponibles = obtenerHorasDisponibles(horarioDia);
    return {
      disponible: false,
      razon: `Entiendo, pero nuestras citas se agendan en intervalos de 15 minutos. Los minutos válidos son: 00, 15, 30, 45. Por favor, elige uno de estos.`,
      horasDisponibles: horasDisponibles.slice(0, 8),
    };
  }

  const [horaApertura, minutoApertura] = horarioDia.inicio
    .split(":")
    .map(Number);
  const [horaCierre, minutoCierre] = horarioDia.fin.split(":").map(Number);

  const horaEnMinutos = hora * 60 + minuto;
  const aperturaEnMinutos = horaApertura * 60 + minutoApertura;
  const cierreEnMinutos = horaCierre * 60 + minutoCierre;

  if (horaEnMinutos < aperturaEnMinutos || horaEnMinutos >= cierreEnMinutos) {
    const horasDisponibles = obtenerHorasDisponibles(horarioDia);
    return {
      disponible: false,
      razon: `Esa hora está fuera de nuestro horario de atención. Abrimos de ${horarioDia.inicio} a ${horarioDia.fin}. Aquí te muestro las horas disponibles para ese día.`,
      horasDisponibles: horasDisponibles.slice(0, 8),
    };
  }

  return { disponible: true };
}

// ✅ VALIDAR QUE LA FECHA NO SEA PASADA
function validarFechaNoEsPasada(fecha) {
  const hoy = new Date();
  hoy.setHours(0, 0, 0, 0);

  const fechaIngresada = new Date(fecha);
  fechaIngresada.setHours(0, 0, 0, 0);

  if (fechaIngresada < hoy) {
    return {
      valida: false,
      razon:
        "No puedo agendar citas para fechas que ya pasaron. Por favor, elige una fecha futura. ¿Cuál te conviene?",
    };
  }

  return { valida: true };
}

// 📅 OBTENER PRÓXIMAS HORAS DISPONIBLES
async function obtenerProximasHorasDisponibles(empresa, fecha, cantHoras = 5) {
  const diaNombre = obtenerDiaSemanaNombre(fecha);
  const horarioDia = empresa.horarios[diaNombre];

  if (!horarioDia || !horarioDia.abierto) return [];

  const [horaApertura, minutoApertura] = horarioDia.inicio
    .split(":")
    .map(Number);

  const horasDisponibles = [];
  let horaActual = horaApertura;
  let minutoActual = minutoApertura;

  while (horasDisponibles.length < cantHoras) {
    const fechaHora = new Date(fecha);
    fechaHora.setHours(horaActual, minutoActual, 0, 0);

    const citaExistente = await Cita.findOne({
      empresaId: empresa._id,
      fechaCita: fechaHora,
      estado: { $ne: "cancelada" },
    });

    if (!citaExistente) {
      horasDisponibles.push(
        `${String(horaActual).padStart(2, "0")}:${String(minutoActual).padStart(2, "0")}`,
      );
    }

    minutoActual += 15;
    if (minutoActual === 60) {
      minutoActual = 0;
      horaActual += 1;
    }

    const [horaCierre] = horarioDia.fin.split(":").map(Number);
    if (horaActual >= horaCierre) break;
  }

  return horasDisponibles;
}

// 💾 FUNCIÓN AUXILIAR PARA GUARDAR EN HISTORIAL Y RETORNAR
async function retornarConHistorial(
  historial,
  respuesta,
  intencion = "default",
) {
  if (historial) {
    historial.mensajes.push({
      tipo: "bot",
      contenido: respuesta,
    });
    await historial.save();
  }
  return {
    exito: true,
    respuesta: respuesta,
    intencion: intencion,
  };
}

// 🔍 VERIFICAR SI CLIENTE EXISTE (PARA SALUDAR POR NOMBRE)
async function verificarClienteExistente(empresaId, nombre, telefono) {
  const citasAnteriores = await Cita.find({
    empresaId,
    $or: [
      { nombreCliente: new RegExp(nombre, "i") },
      { telefonoCliente: telefono },
    ],
    estado: "completada",
  })
    .sort({ createdAt: -1 })
    .limit(1);

  if (citasAnteriores.length > 0) {
    return {
      existe: true,
      ultimoServicio: citasAnteriores[0].servicio,
      ultimaFecha: citasAnteriores[0].fechaCita,
    };
  }

  return { existe: false };
}

async function procesarMensaje(mensaje, empresaId, sessionId) {
  try {
    const empresa = await Empresa.findById(empresaId);
    if (!empresa) {
      return { exito: false, respuesta: "Empresa no encontrada" };
    }

    const texto = mensaje.toLowerCase().trim();
    if (!sesionesChat[sessionId]) {
      sesionesChat[sessionId] = {
        paso: 0,
        datos: {},
        accion: null,
        reintentos: 0,
      };
    }

    const sesion = sesionesChat[sessionId];

    // 💾 GUARDAR MENSAJE DEL USUARIO EN HISTORIAL
    let historial = await HistorialChat.findOne({ sessionId });

    if (!historial) {
      historial = new HistorialChat({
        empresaId,
        sessionId,
      });
    }

    historial.mensajes.push({
      tipo: "usuario",
      contenido: mensaje,
    });

    await historial.save();

    // PALABRAS CLAVE PARA PREGUNTAS FRECUENTES
    const palabrasFAQ = [
      "cómo funciona",
      "qué es",
      "ayuda",
      "información",
      "cómo usar",
      "cuáles son los pasos",
      "how does",
      "what is",
      "help",
      "info",
    ];
    const tienePalabrasFAQ = palabrasFAQ.some((p) => texto.includes(p));

    // PALABRAS CLAVE PARA HORARIOS DISPONIBLES
    const palabrasDisponibilidad = [
      "disponibles",
      "próximas horas",
      "cuándo",
      "horarios libres",
      "cuándo están libres",
      "cuándo puedo",
      "available",
      "next times",
    ];
    const tienePalabrasDisponibilidad = palabrasDisponibilidad.some((p) =>
      texto.includes(p),
    );

    // PALABRAS CLAVE PARA MODIFICAR
    const palabrasModificar = [
      "cambiar",
      "modificar",
      "actualizar",
      "mover cita",
      "cambiar hora",
      "cambiar fecha",
      "quiero cambiar",
      "necesito cambiar",
      "quisiera cambiar",
      "reschedule",
      "change appointment",
      "mover",
      "postergar",
      "adelantar",
    ];

    const tienepalabrasModificar = palabrasModificar.some((p) =>
      texto.includes(p),
    );

    // PALABRAS CLAVE PARA CANCELAR
    const palabrasCancelar = [
      "cancelar",
      "cancelación",
      "quiero cancelar",
      "necesito cancelar",
      "me gustaría cancelar",
      "borrar cita",
      "eliminar cita",
      "quitar cita",
      "anular",
      "anulación",
      "deshacer",
      "no puedo ir",
      "no voy a poder",
      "tengo que cancelar",
      "ya no puedo",
      "cancel",
      "delete",
      "borrar",
      "eliminar",
      "quitar",
      "me arrepiento",
    ];

    const tienePalabrasCancelar = palabrasCancelar.some((p) =>
      texto.includes(p),
    );

    // PALABRAS CLAVE PARA RESERVAR
    const palabrasCita = [
      "cita",
      "reservar",
      "agendar",
      "quiero una",
      "necesito una",
      "me gustaría",
      "puedo reservar",
      "poder reservar",
      "quisiera",
      "solicitar",
      "booking",
      "appointment",
      "horario disponible",
      "cuando",
      "disponibilidad",
      "quiero reserva",
      "dame una",
      "hacer una",
      "concertar",
      "programar",
      "agendar cita",
    ];

    const tienePalabrasCita = palabrasCita.some((p) => texto.includes(p));

    // ❓ RESPONDER PREGUNTAS FRECUENTES
    if (sesion.paso === 0 && tienePalabrasFAQ) {
      return await retornarConHistorial(
        historial,
        `¡Excelente pregunta! Te lo explico detalladamente:\n\nSoy un asistente de citas inteligente que funciona de la siguiente manera:\n\n1️⃣ **Solicitas una cita**: Me dices que necesitas agendar una cita para cualquier servicio que ofrecemos.\n\n2️⃣ **Datos personales**: Te pido tu nombre completo y tu número de teléfono para poder contactarte posteriormente con confirmaciones y recordatorios.\n\n3️⃣ **Elección del servicio**: Me cuentas exactamente qué tipo de servicio necesitas (puede ser corte de pelo, masaje, consulta, depilación, o cualquier otro servicio que ofrecemos).\n\n4️⃣ **Fecha y hora**: Seleccionas la fecha que más te convenga (en formato DD/MM/AAAA) y la hora exacta (en formato HH:MM) que mejor se adapte a tu disponibilidad.\n\n5️⃣ **Notas opcionales**: Puedes agregar observaciones especiales si lo necesitas, como alergias, preferencias particulares o instrucciones especiales.\n\n6️⃣ **Confirmación**: Una vez confirmada tu cita, recibirás un código único que podrás usar para futuras búsquedas, modificaciones o cancelaciones.\n\n7️⃣ **Notificaciones**: Te enviaremos un SMS y/o email de confirmación con todos los detalles de tu cita.\n\n**Además**, en cualquier momento puedes:\n✅ Cancelar una cita si no puedes asistir\n✅ Cambiar la fecha o hora de tu cita existente\n✅ Ver disponibilidad de horarios próximos\n✅ Hacer preguntas sobre nuestros servicios, precios u horarios\n\n¿Te gustaría que te ayude a agendar una cita ahora mismo?`,
        "faq",
      );
    }

    // 📅 MOSTRAR HORARIOS DISPONIBLES
    if (
      sesion.paso === 0 &&
      tienePalabrasDisponibilidad &&
      !tienePalabrasCita
    ) {
      const mañana = new Date();
      mañana.setDate(mañana.getDate() + 1);

      const horasDisponibles = await obtenerProximasHorasDisponibles(
        empresa,
        mañana,
        8,
      );

      if (horasDisponibles.length === 0) {
        return await retornarConHistorial(
          historial,
          "Entiendo que quieres conocer nuestra disponibilidad. Lamentablemente, mañana no tenemos espacios disponibles en nuestro horario. ¿Te gustaría que te muestre disponibilidad para otro día? Puedo buscar opciones para los próximos días.",
          "disponibilidad",
        );
      }

      const fechaFormato = mañana.toLocaleDateString("es-ES", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });

      return await retornarConHistorial(
        historial,
        `¡Perfecto! Te muestro la disponibilidad que tenemos para ${fechaFormato}:\n\nHoras disponibles: ${horasDisponibles.join(" • ")}\n\n¿Alguno de estos horarios te va bien? Si te interesa agendar, solo dime la hora o escribe "agendar" y te guiaré a través del proceso.`,
        "disponibilidad",
      );
    }

    // INICIAR FLUJO DE MODIFICACIÓN
    if (sesion.paso === 0 && tienepalabrasModificar) {
      sesion.accion = "modificar";
      sesion.paso = 1;
      return await retornarConHistorial(
        historial,
        "Entendido, te ayudaré a cambiar tu cita. Para poder localizarla, necesito que me proporciones tu nombre completo o el número de teléfono con el que agendaste. ¿Cuál prefieres proporcionar?",
        "flujo_modificacion",
      );
    }

    // PASO 1 DE MODIFICACIÓN: BUSCAR CITA
    if (sesion.paso === 1 && sesion.accion === "modificar") {
      const datosBusqueda = mensaje.trim();

      const citas = await Cita.find({
        empresaId,
        estado: { $ne: "cancelada" },
        $or: [
          { telefonoCliente: datosBusqueda },
          { nombreCliente: new RegExp(datosBusqueda, "i") },
        ],
      }).sort({ fechaCita: 1 });

      if (citas.length === 0) {
        sesion.reintentos++;
        if (sesion.reintentos > 2) {
          sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };
          return await retornarConHistorial(
            historial,
            "No hemos podido encontrar ninguna cita registrada con esa información. Hemos intentado varias veces y parece que los datos no coinciden. ¿Te gustaría agendar una cita nueva en lugar de modificar una existente?",
            "default",
          );
        }
        return await retornarConHistorial(
          historial,
          "No hemos encontrado ninguna cita con esa información. ¿Podrías revisar y proporcionar el nombre o teléfono correctos? Asegúrate de que sean los mismos datos con los que agendaste originalmente.",
          "flujo_modificacion",
        );
      }

      sesion.reintentos = 0;

      if (citas.length === 1) {
        sesion.citaParaModificar = citas[0];
        sesion.paso = 2;

        const fechaFormato = citas[0].fechaCita.toLocaleDateString("es-ES");
        const horaFormato = citas[0].fechaCita.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        });

        return await retornarConHistorial(
          historial,
          `¡Excelente! Encontré tu cita:\n\n📅 Fecha: ${fechaFormato}\n⏰ Hora: ${horaFormato}\n🎯 Servicio: ${citas[0].servicio}\n\n¿Qué deseas cambiar? Puedo cambiar la fecha, la hora o ambas cosas. ¿Cuál prefieres?`,
          "flujo_modificacion",
        );
      }

      sesion.citasMultiples = citas;
      sesion.paso = 1.5;

      let citasText =
        "Excelente, encontré varias citas registradas a tu nombre. Aquí te las muestro:\n\n";
      citas.forEach((cita, i) => {
        const fecha = cita.fechaCita.toLocaleDateString("es-ES");
        const hora = cita.fechaCita.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        });
        citasText += `${i + 1}. ${fecha} a las ${hora} - ${cita.servicio}\n`;
      });
      citasText +=
        "\n¿Cuál de estas citas deseas cambiar? Por favor, ingresa el número correspondiente.";

      return await retornarConHistorial(
        historial,
        citasText,
        "flujo_modificacion",
      );
    }

    // PASO 1.5: SELECCIONAR CITA DE MÚLTIPLES (MODIFICACIÓN)
    if (sesion.paso === 1.5 && sesion.accion === "modificar") {
      const indice = parseInt(mensaje.trim()) - 1;

      if (
        isNaN(indice) ||
        indice < 0 ||
        indice >= sesion.citasMultiples.length
      ) {
        return await retornarConHistorial(
          historial,
          "El número que ingresaste no es válido. Por favor, elige uno de los números que aparecen en la lista anterior.",
          "flujo_modificacion",
        );
      }

      sesion.citaParaModificar = sesion.citasMultiples[indice];
      sesion.paso = 2;

      const cita = sesion.citaParaModificar;
      const fechaFormato = cita.fechaCita.toLocaleDateString("es-ES");
      const horaFormato = cita.fechaCita.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });

      return await retornarConHistorial(
        historial,
        `Perfecto, has seleccionado:\n\n📅 Fecha: ${fechaFormato}\n⏰ Hora: ${horaFormato}\n🎯 Servicio: ${cita.servicio}\n\n¿Qué deseas cambiar? Puedo modificar la fecha, la hora o ambas. ¿Cuál prefieres?`,
        "flujo_modificacion",
      );
    }

    // PASO 2: ELEGIR QUÉ MODIFICAR
    if (sesion.paso === 2 && sesion.accion === "modificar") {
      const opcion = mensaje.toLowerCase().trim();

      if (opcion.includes("fecha")) {
        sesion.paso = 3;
        return await retornarConHistorial(
          historial,
          "Entendido, vamos a cambiar la fecha. ¿Para cuándo te gustaría mover la cita? Por favor, proporciona la nueva fecha en formato DD/MM/AAAA (ejemplo: 25/12/2025).",
          "flujo_modificacion",
        );
      }

      if (opcion.includes("hora")) {
        sesion.paso = 4;
        return await retornarConHistorial(
          historial,
          "Perfecto, cambiaremos la hora. ¿A qué hora te gustaría reprogramar la cita? Por favor, usa el formato HH:MM (ejemplo: 14:30).",
          "flujo_modificacion",
        );
      }

      if (opcion.includes("ambas") || opcion.includes("ambos")) {
        sesion.paso = 3;
        return await retornarConHistorial(
          historial,
          "Excelente, cambiaremos tanto la fecha como la hora. Comenzaremos por la fecha. ¿Para cuándo te gustaría reagendar? Por favor, proporciona la fecha en formato DD/MM/AAAA.",
          "flujo_modificacion",
        );
      }

      return await retornarConHistorial(
        historial,
        "Para poder ayudarte correctamente, necesito que me especifiques qué deseas cambiar. Puedes responder: 'fecha', 'hora' o 'ambas'.",
        "flujo_modificacion",
      );
    }

    // PASO 3: NUEVA FECHA
    if (sesion.paso === 3 && sesion.accion === "modificar") {
      const fechaTexto = mensaje.trim();
      const partes = fechaTexto.split("/");

      if (partes.length !== 3) {
        return await retornarConHistorial(
          historial,
          "El formato de fecha no es correcto. Por favor, utiliza el formato DD/MM/AAAA (ejemplo: 25/12/2025). Intenta de nuevo.",
          "flujo_modificacion",
        );
      }

      const [dia, mes, anio] = partes.map(Number);
      const fecha = new Date(anio, mes - 1, dia, 0, 0, 0);

      if (isNaN(fecha.getTime())) {
        return await retornarConHistorial(
          historial,
          "La fecha que ingresaste no es válida. Por favor, verifica que el día, mes y año sean correctos e intenta nuevamente.",
          "flujo_modificacion",
        );
      }

      const validacion = validarFechaNoEsPasada(fecha);
      if (!validacion.valida) {
        return await retornarConHistorial(
          historial,
          validacion.razon,
          "flujo_modificacion",
        );
      }

      sesion.nuevaFecha = fecha;
      sesion.paso = 4;

      return await retornarConHistorial(
        historial,
        "Perfecto, anotada la nueva fecha. Ahora necesito que me indiques a qué hora deseas la cita. Por favor, usa el formato HH:MM (ejemplo: 14:30).",
        "flujo_modificacion",
      );
    }

    // PASO 4: NUEVA HORA
    if (sesion.paso === 4 && sesion.accion === "modificar") {
      const horaTexto = mensaje.trim();
      const partesHora = horaTexto.split(":");

      if (partesHora.length !== 2) {
        return await retornarConHistorial(
          historial,
          "El formato de hora no es correcto. Por favor, utiliza el formato HH:MM (ejemplo: 14:30). Intenta de nuevo.",
          "flujo_modificacion",
        );
      }

      const [hora, minuto] = partesHora.map(Number);

      if (isNaN(hora) || isNaN(minuto)) {
        return await retornarConHistorial(
          historial,
          "La hora que ingresaste no es válida. Por favor, verifica que sea un formato correcto e intenta nuevamente.",
          "flujo_modificacion",
        );
      }

      sesion.nuevaHora = { hora, minuto };
      sesion.paso = 5;

      return await retornarConHistorial(
        historial,
        "Excelente. Revisa los cambios que realizaremos:\n\n¿Está todo correcto? Por favor, confirma escribiendo 'sí' o 'no'.",
        "flujo_modificacion",
      );
    }

    // PASO 5: CONFIRMAR CAMBIOS
    if (sesion.paso === 5 && sesion.accion === "modificar") {
      const confirmacion = mensaje.toLowerCase().trim();

      if (
        confirmacion.includes("sí") ||
        confirmacion.includes("si") ||
        confirmacion.includes("yes")
      ) {
        let fechaFinal;
        if (sesion.nuevaFecha) {
          fechaFinal = new Date(sesion.nuevaFecha);
        } else {
          fechaFinal = new Date(sesion.citaParaModificar.fechaCita);
        }

        let horaFinal = sesion.citaParaModificar.fechaCita.getHours();
        let minutoFinal = sesion.citaParaModificar.fechaCita.getMinutes();

        if (sesion.nuevaHora) {
          horaFinal = sesion.nuevaHora.hora;
          minutoFinal = sesion.nuevaHora.minuto;
        }

        fechaFinal.setHours(horaFinal, minutoFinal, 0, 0);

        const validacion = validarHoraDisponible(
          empresa,
          fechaFinal,
          horaFinal,
          minutoFinal,
        );
        if (!validacion.disponible) {
          return await retornarConHistorial(
            historial,
            `${validacion.razon}\n\n¿Te gustaría probar con otro horario o día?`,
            "flujo_modificacion",
          );
        }

        const citaExistente = await Cita.findOne({
          empresaId,
          _id: { $ne: sesion.citaParaModificar._id },
          fechaCita: fechaFinal,
          estado: { $ne: "cancelada" },
        });

        if (citaExistente) {
          return await retornarConHistorial(
            historial,
            "Lo siento, ese horario ya está ocupado. ¿Te gustaría seleccionar otro horario o día diferente?",
            "flujo_modificacion",
          );
        }

        await Cita.findByIdAndUpdate(sesion.citaParaModificar._id, {
          fechaCita: fechaFinal,
          updatedAt: Date.now(),
        });

        logger.info("Cita modificada desde chatbot", {
          empresaId,
          citaId: sesion.citaParaModificar._id,
        });

        if (sesion.citaParaModificar.telefonoCliente) {
          await NotificacionesService.enviarSMSModificacion(
            sesion.citaParaModificar.telefonoCliente,
            empresa,
            { ...sesion.citaParaModificar, fechaCita: fechaFinal },
          );
        }

        if (sesion.citaParaModificar.emailCliente) {
          await NotificacionesService.enviarEmailModificacion(
            sesion.citaParaModificar.emailCliente,
            empresa,
            { ...sesion.citaParaModificar, fechaCita: fechaFinal },
            { nombre: sesion.citaParaModificar.nombreCliente },
          );
        }

        sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };

        const formatoFecha = fechaFinal.toLocaleDateString("es-ES", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        });
        const formatoHora = fechaFinal.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        });

        return await retornarConHistorial(
          historial,
          `✅ ¡Excelente! Tu cita ha sido modificada exitosamente.\n\n📅 Nueva fecha: ${formatoFecha}\n⏰ Nueva hora: ${formatoHora}\n\nRecibirás un SMS de confirmación con los detalles actualizados. ¿Hay algo más en lo que pueda ayudarte?`,
          "modificacion_completa",
        );
      } else {
        sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };
        return await retornarConHistorial(
          historial,
          "Entendido, no se realizaron cambios en tu cita. ¿Hay algo más en lo que pueda ayudarte?",
          "default",
        );
      }
    }

    // INICIAR FLUJO DE CANCELACIÓN
    if (sesion.paso === 0 && tienePalabrasCancelar) {
      sesion.accion = "cancelar";
      sesion.paso = 1;
      return await retornarConHistorial(
        historial,
        "Entendido, te ayudaré a cancelar tu cita. Para poder localizarla, necesito que me proporciones tu nombre completo o el número de teléfono con el que agendaste la cita. ¿Cuál prefieres proporcionar?",
        "flujo_cancelacion",
      );
    }

    // PASO 1 DE CANCELACIÓN: BUSCAR CITA
    if (sesion.paso === 1 && sesion.accion === "cancelar") {
      const datosBusqueda = mensaje.trim();

      const citas = await Cita.find({
        empresaId,
        estado: { $ne: "cancelada" },
        $or: [
          { telefonoCliente: datosBusqueda },
          { nombreCliente: new RegExp(datosBusqueda, "i") },
        ],
      }).sort({ fechaCita: 1 });

      if (citas.length === 0) {
        sesion.reintentos++;
        if (sesion.reintentos > 2) {
          sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };
          return await retornarConHistorial(
            historial,
            "No hemos podido encontrar ninguna cita registrada con esa información después de varios intentos. ¿Te gustaría agendar una cita nueva en lugar de cancelar una?",
            "default",
          );
        }
        return await retornarConHistorial(
          historial,
          "No encontré ninguna cita con esa información. ¿Podrías verificar y proporcionarme el nombre o teléfono correctos? Asegúrate de que sean exactamente los mismos con los que agendaste.",
          "flujo_cancelacion",
        );
      }

      sesion.reintentos = 0;

      if (citas.length === 1) {
        sesion.citaParaCancelar = citas[0];
        sesion.paso = 2;

        const fechaFormato = citas[0].fechaCita.toLocaleDateString("es-ES", {
          weekday: "long",
          year: "numeric",
          month: "long",
          day: "numeric",
        });
        const horaFormato = citas[0].fechaCita.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        });

        return await retornarConHistorial(
          historial,
          `He encontrado tu cita:\n\n📅 Fecha: ${fechaFormato}\n⏰ Hora: ${horaFormato}\n🎯 Servicio: ${citas[0].servicio}\n\n¿Confirmas que deseas cancelarla? Por favor, responde con 'sí' o 'no'.`,
          "flujo_cancelacion",
        );
      }

      sesion.citasMultiples = citas;
      sesion.paso = 1.5;

      let citasText =
        "Excelente, encontré varias citas registradas a tu nombre:\n\n";
      citas.forEach((cita, i) => {
        const fecha = cita.fechaCita.toLocaleDateString("es-ES", {
          weekday: "short",
          month: "short",
          day: "numeric",
        });
        const hora = cita.fechaCita.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        });
        citasText += `${i + 1}. ${fecha} a las ${hora} - ${cita.servicio}\n`;
      });

      citasText +=
        "\n¿Cuál de estas citas deseas cancelar? Por favor, ingresa el número correspondiente.";

      return await retornarConHistorial(
        historial,
        citasText,
        "flujo_cancelacion",
      );
    }

    // PASO 1.5: SELECCIONAR CITA DE MÚLTIPLES (CANCELACIÓN)
    if (sesion.paso === 1.5 && sesion.accion === "cancelar") {
      const indice = parseInt(mensaje.trim()) - 1;

      if (
        isNaN(indice) ||
        indice < 0 ||
        indice >= sesion.citasMultiples.length
      ) {
        return await retornarConHistorial(
          historial,
          "El número que ingresaste no es válido. Por favor, elige uno de los números que aparecen en la lista anterior.",
          "flujo_cancelacion",
        );
      }

      sesion.citaParaCancelar = sesion.citasMultiples[indice];
      sesion.paso = 2;

      const cita = sesion.citaParaCancelar;
      const fechaFormato = cita.fechaCita.toLocaleDateString("es-ES", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      const horaFormato = cita.fechaCita.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });

      return await retornarConHistorial(
        historial,
        `Has seleccionado:\n\n📅 Fecha: ${fechaFormato}\n⏰ Hora: ${horaFormato}\n🎯 Servicio: ${cita.servicio}\n\n¿Confirmas que deseas cancelarla? Por favor, responde con 'sí' o 'no'.`,
        "flujo_cancelacion",
      );
    }

    // PASO 2: CONFIRMAR CANCELACIÓN
    if (sesion.paso === 2 && sesion.accion === "cancelar") {
      const confirmacion = texto;

      if (
        confirmacion.includes("sí") ||
        confirmacion.includes("si") ||
        confirmacion.includes("yes") ||
        confirmacion.includes("confirmo") ||
        confirmacion.includes("adelante") ||
        confirmacion.includes("ok")
      ) {
        await Cita.findByIdAndUpdate(sesion.citaParaCancelar._id, {
          estado: "cancelada",
        });

        logger.info("Cita cancelada desde chatbot", {
          empresaId,
          citaId: sesion.citaParaCancelar._id,
        });

        if (sesion.citaParaCancelar.telefonoCliente) {
          await NotificacionesService.enviarSMSCancelacion(
            sesion.citaParaCancelar.telefonoCliente,
            empresa,
            sesion.citaParaCancelar,
          );
        }

        if (sesion.citaParaCancelar.emailCliente) {
          await NotificacionesService.enviarEmailCancelacion(
            sesion.citaParaCancelar.emailCliente,
            empresa,
            sesion.citaParaCancelar,
            { nombre: sesion.citaParaCancelar.nombreCliente },
          );
        }

        sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };

        return await retornarConHistorial(
          historial,
          `✅ Tu cita ha sido cancelada exitosamente. Entendemos que tus planes han cambiado. Si en el futuro deseas agendar una nueva cita, estaremos aquí para ayudarte. ¿Hay algo más en lo que pueda asistirte?`,
          "cancelacion_completa",
        );
      } else {
        sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };
        return await retornarConHistorial(
          historial,
          "Perfecto, tu cita continúa vigente sin cambios. ¿Hay algo más en lo que pueda ayudarte?",
          "default",
        );
      }
    }

    // INICIAR FLUJO DE RESERVA
    if (sesion.paso === 0 && tienePalabrasCita) {
      sesion.accion = "reservar";
      sesion.paso = 1;
      sesion.datos = {};
      return await retornarConHistorial(
        historial,
        "¡Excelente! Me encantaría ayudarte a agendar una cita. Vamos a hacerlo juntos. Para comenzar, ¿cuál es tu nombre completo?",
        "flujo_reserva",
      );
    }

    // FLUJO DE RESERVA
    if (sesion.paso === 1 && sesion.accion === "reservar") {
      sesion.datos.nombreCliente = mensaje.trim();
      sesion.paso = 2;

      const clienteExistente = await verificarClienteExistente(
        empresaId,
        sesion.datos.nombreCliente,
        "",
      );

      if (clienteExistente.existe) {
        const ultimaFecha = new Date(
          clienteExistente.ultimaFecha,
        ).toLocaleDateString("es-ES", {
          day: "numeric",
          month: "long",
          year: "numeric",
        });
        return await retornarConHistorial(
          historial,
          `¡${sesion.datos.nombreCliente}! ¡Qué gusto volverte a ver! 😊\n\nRecuerdo que la última vez viniste para un servicio de ${clienteExistente.ultimoServicio} el ${ultimaFecha}. ¡Esperamos que haya sido de tu agrado!\n\nAhora, para continuar con tu nueva cita, necesito tu número de teléfono.`,
          "flujo_reserva",
        );
      }

      return await retornarConHistorial(
        historial,
        `¡Perfecto, ${sesion.datos.nombreCliente}! Mucho gusto. Para poder contactarte y enviarte confirmaciones y recordatorios, necesito tu número de teléfono. ¿Cuál es?`,
        "flujo_reserva",
      );
    }

    if (sesion.paso === 2 && sesion.accion === "reservar") {
      sesion.datos.telefonoCliente = mensaje.trim();
      sesion.paso = 2.5;
      return await retornarConHistorial(
        historial,
        "Gracias por proporcionar tu teléfono. Ahora, ¿puedes darme tu correo electrónico? Este es completamente opcional, pero nos ayuda a enviarte confirmaciones adicionales y reminders de tu cita. Si prefieres no proporcionarlo, simplemente escribe 'no'.",
        "flujo_reserva",
      );
    }

    // NUEVO PASO 2.5: EMAIL (OPCIONAL)
    if (sesion.paso === 2.5 && sesion.accion === "reservar") {
      const emailInput = mensaje.trim().toLowerCase();

      if (
        emailInput === "no" ||
        emailInput === "omitir" ||
        emailInput === "sin email" ||
        emailInput === "skip"
      ) {
        sesion.datos.emailCliente = "";
        sesion.paso = 3;
      } else if (emailInput.includes("@")) {
        sesion.datos.emailCliente = emailInput;
        sesion.paso = 3;
      } else {
        return await retornarConHistorial(
          historial,
          "El correo electrónico que proporcionaste no parece ser válido (debe incluir un '@'). ¿Podrías verificarlo e intentar de nuevo? O si prefieres, simplemente escribe 'no' para omitir este paso.",
          "flujo_reserva",
        );
      }

      return await retornarConHistorial(
        historial,
        "Excelente. Ahora bien, ¿qué tipo de servicio necesitas? Por ejemplo: corte de cabello, masaje, consulta, depilación, tinte, revisión, etc. ¿Cuál es el servicio que buscas?",
        "flujo_reserva",
      );
    }

    if (sesion.paso === 3 && sesion.accion === "reservar") {
      sesion.datos.servicio = mensaje.trim();
      sesion.paso = 4;
      return await retornarConHistorial(
        historial,
        `Perfecto, anotado que necesitas un servicio de ${sesion.datos.servicio}. Ahora necesito saber para cuándo te gustaría agendar. ¿Para qué fecha te vendría bien? Por favor, proporciona la fecha en formato DD/MM/AAAA (ejemplo: 25/12/2025).`,
        "flujo_reserva",
      );
    }

    if (sesion.paso === 4 && sesion.accion === "reservar") {
      const fechaTexto = mensaje.trim();
      const partes = fechaTexto.split("/");
      if (partes.length !== 3) {
        return await retornarConHistorial(
          historial,
          "El formato de fecha no es correcto. Por favor, utiliza el formato DD/MM/AAAA (ejemplo: 25/12/2025). Intenta de nuevo.",
          "flujo_reserva",
        );
      }

      const [dia, mes, anio] = partes.map(Number);
      const fecha = new Date(anio, mes - 1, dia, 0, 0, 0);

      if (isNaN(fecha.getTime())) {
        return await retornarConHistorial(
          historial,
          "La fecha que ingresaste no es válida. Por favor, verifica que el día, mes y año sean correctos e intenta nuevamente.",
          "flujo_reserva",
        );
      }

      const validacion = validarFechaNoEsPasada(fecha);
      if (!validacion.valida) {
        return await retornarConHistorial(
          historial,
          validacion.razon,
          "flujo_reserva",
        );
      }

      sesion.datos.fechaCita = fecha;
      sesion.paso = 5;
      return await retornarConHistorial(
        historial,
        "Excelente. Ya casi terminamos. Ahora necesito que me indiques a qué hora te gustaría agendar la cita. Por favor, usa el formato HH:MM (ejemplo: 14:30 para las 2:30 de la tarde).",
        "flujo_reserva",
      );
    }

    if (sesion.paso === 5 && sesion.accion === "reservar") {
      const horaTexto = mensaje.trim();
      const partesHora = horaTexto.split(":");
      if (partesHora.length !== 2) {
        return await retornarConHistorial(
          historial,
          "El formato de hora no es correcto. Por favor, utiliza el formato HH:MM (ejemplo: 14:30). Intenta de nuevo.",
          "flujo_reserva",
        );
      }

      const [hora, minuto] = partesHora.map(Number);
      if (isNaN(hora) || isNaN(minuto)) {
        return await retornarConHistorial(
          historial,
          "La hora que ingresaste no es válida. Por favor, verifica que sea un formato correcto e intenta nuevamente.",
          "flujo_reserva",
        );
      }

      const validacion = validarHoraDisponible(
        empresa,
        sesion.datos.fechaCita,
        hora,
        minuto,
      );
      if (!validacion.disponible) {
        let mensajeError = validacion.razon;
        if (
          validacion.horasDisponibles &&
          validacion.horasDisponibles.length > 0
        ) {
          mensajeError += `\n\nAquí te muestro las horas disponibles para ese día: ${validacion.horasDisponibles.join(", ")}\n\n¿Te vendría bien alguna de estas opciones, o prefieres intentar otro día?`;
        }
        return await retornarConHistorial(
          historial,
          mensajeError,
          "flujo_reserva",
        );
      }

      const fechaFinal = new Date(sesion.datos.fechaCita);
      fechaFinal.setHours(hora, minuto, 0, 0);

      const citaExistente = await Cita.findOne({
        empresaId,
        fechaCita: fechaFinal,
        estado: { $ne: "cancelada" },
      });

      if (citaExistente) {
        return await retornarConHistorial(
          historial,
          "Lo siento, esa hora ya está ocupada en esa fecha. ¿Te gustaría probar con otro horario o día diferente?",
          "flujo_reserva",
        );
      }

      sesion.paso = 6;

      const formatoFecha = fechaFinal.toLocaleDateString("es-ES", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      const formatoHora = fechaFinal.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });

      return await retornarConHistorial(
        historial,
        `Perfecto. Aquí está el resumen completo de tu cita:\n\n👤 Nombre: ${sesion.datos.nombreCliente}\n📱 Teléfono: ${sesion.datos.telefonoCliente}\n${sesion.datos.emailCliente ? `📧 Email: ${sesion.datos.emailCliente}\n` : ""}🎯 Servicio: ${sesion.datos.servicio}\n📅 Fecha: ${formatoFecha}\n⏰ Hora: ${formatoHora}\n\n¿Hay algo especial que deba saber? Por ejemplo, ¿tienes alergias, preferencias especiales o alguna nota importante? Puedes escribirlo aquí, o simplemente escribe 'no' si no hay nada que agregar.`,
        "flujo_reserva",
      );
    }

    // PASO 6: NOTAS ADICIONALES - CREAR CITA AUTOMÁTICAMENTE
    if (sesion.paso === 6 && sesion.accion === "reservar") {
      const notasInput = mensaje.trim().toLowerCase();

      if (
        notasInput === "no" ||
        notasInput === "está bien" ||
        notasInput === "ninguna" ||
        notasInput === "nada"
      ) {
        sesion.datos.notas = "";
      } else {
        sesion.datos.notas = mensaje.trim();
      }

      // CREAR CITA DIRECTAMENTE SIN ESPERAR RESPUESTA
      const fechaFinal = new Date(sesion.datos.fechaCita);
      const horaTexto = sesion.datos.fechaCita.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });
      const partesHora = horaTexto.split(":");
      const [hora, minuto] = partesHora.map(Number);

      fechaFinal.setHours(hora, minuto, 0, 0);

      const codigoCita = generarCodigoCita();

      const cita = new Cita({
        empresaId,
        nombreCliente: sesion.datos.nombreCliente,
        telefonoCliente: sesion.datos.telefonoCliente,
        emailCliente: sesion.datos.emailCliente || "",
        servicio: sesion.datos.servicio,
        fechaCita: fechaFinal,
        duracion: 30,
        notas: sesion.datos.notas || "",
        canalOrigen: "chatbot",
        estado: "confirmada",
      });

      await cita.save();

      logger.info("Cita creada desde chatbot", {
        empresaId,
        citaId: cita.id,
        codigoCita: codigoCita,
      });

      if (sesion.datos.telefonoCliente) {
        await NotificacionesService.enviarSMSConfirmacion(
          sesion.datos.telefonoCliente,
          empresa,
          cita,
        );
      }

      if (sesion.datos.emailCliente) {
        await NotificacionesService.enviarEmailConfirmacion(
          sesion.datos.emailCliente,
          empresa,
          cita,
          { nombre: sesion.datos.nombreCliente },
        );
      }

      const formatoFecha = fechaFinal.toLocaleDateString("es-ES", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
      const formatoHora = fechaFinal.toLocaleTimeString("es-ES", {
        hour: "2-digit",
        minute: "2-digit",
      });

      sesion.paso = 7;
      return await retornarConHistorial(
        historial,
        `✅ ¡Excelente! Tu cita ha sido confirmada exitosamente. Aquí están los detalles:\n\n📅 Fecha: ${formatoFecha}\n⏰ Hora: ${formatoHora}\n🎯 Servicio: ${sesion.datos.servicio}\n\n🎟️ Código de cita: ${codigoCita}\n(Guarda este código, lo necesitarás si quieres cancelar o modificar tu cita en el futuro)\n\nRecibirás un SMS de confirmación en tu teléfono con todos los detalles. ¡Te esperamos! ¿Hay algo más en lo que pueda ayudarte?`,
        "flujo_reserva_completo",
      );
    }

    // PASO 7: PREGUNTAR SATISFACCIÓN
    if (sesion.paso === 7 && sesion.accion === "reservar") {
      const respuesta = mensaje.trim().toLowerCase();

      if (
        respuesta === "no" ||
        respuesta === "nada" ||
        respuesta === "ninguno"
      ) {
        sesion.paso = 8;
        return await retornarConHistorial(
          historial,
          "Fantástico. Antes de terminar, me gustaría conocer tu opinión sobre la experiencia que tuviste conmigo. ¿Cómo fue tu experiencia al agendar esta cita? Por favor, califica del 1 al 5, donde 1 es muy insatisfecho y 5 es muy satisfecho.\n\n1️⃣ Muy insatisfecho\n2️⃣ Insatisfecho\n3️⃣ Neutro\n4️⃣ Satisfecho\n5️⃣ Muy satisfecho",
          "rating",
        );
      } else {
        sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };
        return await retornarConHistorial(
          historial,
          "Claro, ¿qué más necesitas? Estoy aquí para ayudarte.",
          "default",
        );
      }
    }

    // PASO 8: RECIBIR RATING
    if (sesion.paso === 8 && sesion.accion === "reservar") {
      const rating = parseInt(mensaje.trim());

      if (isNaN(rating) || rating < 1 || rating > 5) {
        return await retornarConHistorial(
          historial,
          "Por favor, proporciona una calificación válida entre 1 y 5.",
          "rating",
        );
      }

      if (historial) {
        historial.rating = rating;
        await historial.save();
      }

      const mensajes = {
        1: "Lamentamos que tu experiencia no haya sido satisfactoria. Tu feedback es muy importante para nosotros y nos ayuda a mejorar. Por favor, no dudes en contactarnos si hay algo específico que podamos hacer mejor.",
        2: "Agradecemos tu honestidad. Tus comentarios nos son de gran valor y nos ayudan a mejorar nuestro servicio día a día.",
        3: "Gracias por tu feedback neutral. Siempre buscamos mejorar y proporcionar el mejor servicio posible.",
        4: "¡Qué bueno saber que tuviste una buena experiencia! Tu satisfacción es importante para nosotros.",
        5: "¡Excelente! Nos alegra mucho que tu experiencia haya sido excelente. Tu satisfacción es nuestro éxito, y esperamos verte pronto nuevamente.",
      };

      sesionesChat[sessionId] = { paso: 0, datos: {}, accion: null };

      return await retornarConHistorial(
        historial,
        `${mensajes[rating]}\n\nGracias por usar nuestro servicio y por tomarte el tiempo de darnos tu feedback. ¡Esperamos verte pronto! 🙌\n\n¿Hay algo más en lo que pueda asistirte?`,
        "rating_completo",
      );
    }

    const respuestaGeneral = obtenerRespuestaGeneral(texto, empresa);
    return await retornarConHistorial(historial, respuestaGeneral, "default");
  } catch (error) {
    logger.error("Error en procesarMensaje", { error: error.message });
    return {
      exito: false,
      respuesta:
        "Oops, ha ocurrido un error inesperado. Por favor, intenta de nuevo más tarde. Disculpa las molestias.",
    };
  }
}

function obtenerRespuestaGeneral(texto, empresa) {
  if (texto.match(/hola|hi|hey|buenos|buenas|qué tal|saludos|cómo estás|ey/i)) {
    return `¡Hola! Bienvenido a ${empresa.nombre}. Soy tu asistente virtual de citas y estoy aquí para ayudarte en todo lo que necesites. ¿Qué puedo hacer por ti? 😊`;
  }

  if (
    texto.includes("disponibilidad") ||
    texto.includes("horarios") ||
    texto.includes("horas libres")
  ) {
    if (!empresa.horarios || Object.keys(empresa.horarios).length === 0) {
      return "Lo siento, nuestros horarios aún no están disponibles en el sistema. ¿Hay algo más en lo que pueda asistirte?";
    }
    const horariosText = Object.entries(empresa.horarios)
      .map(([dia, horario]) => {
        if (!horario || !horario.abierto) return `${dia}: Cerrado`;
        return `${dia}: ${horario.inicio} - ${horario.fin}`;
      })
      .join("\n");
    return `Aquí están nuestros horarios de atención:\n${horariosText}\n\n¿Qué día te vendría bien agendar?`;
  }

  if (
    texto.includes("servicios") ||
    texto.includes("ofreces") ||
    texto.includes("qué tienes")
  ) {
    if (!empresa.servicios || empresa.servicios.length === 0) {
      return "Lo siento, nuestros servicios aún no están configurados en el sistema. ¿Hay algo más en lo que pueda ayudarte?";
    }
    const serviciosText = empresa.servicios
      .map(
        (s) =>
          `• ${s.nombre} - $${s.precio} (Duración: ${s.duracion || 30} minutos)`,
      )
      .join("\n");
    return `Aquí están todos nuestros servicios disponibles:\n${serviciosText}\n\n¿Te interesa agendar alguno de estos servicios?`;
  }

  if (
    texto.includes("precio") ||
    texto.includes("costo") ||
    texto.includes("cuánto") ||
    texto.includes("tarifa")
  ) {
    if (!empresa.servicios || empresa.servicios.length === 0) {
      return "Lo siento, los precios de nuestros servicios aún no están disponibles. ¿Hay algo más en lo que pueda asistirte?";
    }
    const preciosText = empresa.servicios
      .map((s) => `• ${s.nombre}: $${s.precio}`)
      .join("\n");
    return `Aquí están nuestros precios:\n${preciosText}\n\n¿Te interesa conocer más detalles de algún servicio o agendar una cita?`;
  }

  if (
    texto.includes("dónde") ||
    texto.includes("donde") ||
    texto.includes("ubicación") ||
    texto.includes("dirección")
  ) {
    return `Nos encuentras en:\n\n${empresa.nombre}\n📞 ${empresa.telefono}\n\nSi necesitas indicaciones más específicas o tienes otras preguntas, ¡no dudes en preguntarme!`;
  }

  if (
    texto.includes("contacto") ||
    texto.includes("teléfono") ||
    texto.includes("llamar") ||
    texto.includes("email")
  ) {
    return `Aquí está nuestra información de contacto:\n\n📞 Teléfono: ${empresa.telefono}\n📧 Email: ${empresa.email || "No disponible"}\n\n¿En qué más puedo ayudarte?`;
  }

  if (
    texto.includes("gracias") ||
    texto.includes("thanks") ||
    texto.includes("adiós") ||
    texto.includes("bye")
  ) {
    return `¡De nada! Fue un placer poder ayudarte. Espero verte pronto en ${empresa.nombre}. ¡Que tengas un excelente día! 👋`;
  }

  return "¿Hay algo que pueda hacer por ti? Puedo ayudarte a agendar una cita, cancelarla, modificarla, o responder preguntas sobre nuestros servicios, horarios y precios.";
}

module.exports = { procesarMensaje };
