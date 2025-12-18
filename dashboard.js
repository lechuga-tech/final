let empresaId = null;
let token = null;
let citas = [];

// Al cargar página
document.addEventListener("DOMContentLoaded", async () => {
  token = localStorage.getItem("token");

  if (!token) {
    window.location.href = "/login";
    return;
  }

  // Obtener empresaId del token
  const payload = JSON.parse(atob(token.split(".")));
  const usuario = await obtenerDatosUsuario();
  empresaId = usuario.empresaId;

  cargarDatos();
});

async function obtenerDatosUsuario() {
  const response = await fetch("/api/auth/me", {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.json();
}

async function cargarDatos() {
  // Cargar empresa
  const empresaRes = await fetch(`/api/empresas/${empresaId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const empresaData = await empresaRes.json();

  if (empresaData.exito) {
    document.querySelector(".empresa-nombre").textContent =
      empresaData.empresa.nombre;
    document.querySelector(".empresa-plan").textContent =
      `Plan: ${empresaData.empresa.plan}`;
  }

  // Cargar citas
  const citasRes = await fetch(`/api/citas?empresaId=${empresaId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const citasData = await citasRes.json();

  if (citasData.exito) {
    citas = citasData.citas;
    renderCitas();
  }
}

function renderCitas() {
  const tabla = document.querySelector("table tbody");
  tabla.innerHTML = "";

  citas.forEach((cita) => {
    const fila = document.createElement("tr");
    const fecha = new Date(cita.fechaCita).toLocaleDateString("es-ES");
    const hora = new Date(cita.fechaCita).toLocaleTimeString("es-ES", {
      hour: "2-digit",
      minute: "2-digit",
    });

    fila.innerHTML = `
      <td>${cita.nombreCliente}</td>
      <td>${cita.telefonoCliente}</td>
      <td>${cita.servicio}</td>
      <td>${fecha} ${hora}</td>
      <td><span class="badge ${cita.estado}">${cita.estado}</span></td>
      <td>
        ${
          cita.estado !== "cancelada"
            ? `<button onclick="cancelarCita('${cita._id}')">Cancelar</button>`
            : ""
        }
      </td>
    `;
    tabla.appendChild(fila);
  });
}

async function cancelarCita(citaId) {
  if (!confirm("¿Confirmar cancelación?")) return;

  const res = await fetch(`/api/citas/${citaId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await res.json();
  if (data.exito) {
    alert("Cita cancelada");
    cargarDatos();
  }
}

// Logout
document.querySelector(".btn-logout")?.addEventListener("click", () => {
  localStorage.removeItem("token");
  window.location.href = "/";
});
