// Admin Panel: Analytics y gestión

async function cargarAdminDatos() {
  try {
    const resCitas = await fetch("/api/citas");
    const dataCitas = await resCitas.json();

    if (!dataCitas.exito) {
      console.error("Error citas:", dataCitas.error);
      return;
    }

    const citas = dataCitas.citas || [];

    // ESTADÍSTICAS GLOBALES
    const totalIngresos = citas.reduce((sum, c) => sum + (c.precio || 0), 0);
    const clientesUnicos = new Set(citas.map((c) => c.telefonoCliente)).size;
    const promedioPorCliente =
      clientesUnicos > 0 ? (totalIngresos / clientesUnicos).toFixed(2) : 0;
    const citasCompletadas = citas.filter(
      (c) => c.estado === "completada",
    ).length;

    document.getElementById("ingresos-totales").textContent =
      `€${totalIngresos}`;
    document.getElementById("total-clientes").textContent = clientesUnicos;
    document.getElementById("promedio-cliente").textContent =
      `€${promedioPorCliente}`;
    document.getElementById("citas-completadas").textContent = citasCompletadas;

    // TOP CLIENTES (agrupar por teléfono)
    const clientesCitas = {};
    citas.forEach((cita) => {
      const tel = cita.telefonoCliente || "Sin número";
      if (!clientesCitas[tel]) {
        clientesCitas[tel] = {
          nombre: cita.nombreCliente,
          telefono: tel,
          citas: 0,
          ingresos: 0,
          ultimaCita: cita.fechaCita,
        };
      }
      clientesCitas[tel].citas++;
      clientesCitas[tel].ingresos += cita.precio || 0;
      if (new Date(cita.fechaCita) > new Date(clientesCitas[tel].ultimaCita)) {
        clientesCitas[tel].ultimaCita = cita.fechaCita;
      }
    });

    const topClientes = Object.values(clientesCitas)
      .sort((a, b) => b.ingresos - a.ingresos)
      .slice(0, 10);

    const adminTbody = document.querySelector(".admin-tbody");
    adminTbody.innerHTML = "";

    if (topClientes.length === 0) {
      adminTbody.innerHTML =
        '<tr><td colspan="5" style="text-align: center; padding: 30px;">Sin clientes aún</td></tr>';
    } else {
      topClientes.forEach((cliente) => {
        const ultimaFecha = new Date(cliente.ultimaCita).toLocaleDateString(
          "es-ES",
        );
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td>${cliente.nombre}</td>
          <td>${cliente.telefono}</td>
          <td>${cliente.citas}</td>
          <td>€${cliente.ingresos}</td>
          <td>${ultimaFecha}</td>
        `;
        adminTbody.appendChild(tr);
      });
    }

    // TODAS LAS CITAS (tabla completa)
    const allCitasTbody = document.querySelector(".all-citas-tbody");
    allCitasTbody.innerHTML = "";

    if (citas.length === 0) {
      allCitasTbody.innerHTML =
        '<tr><td colspan="6" style="text-align: center; padding: 30px;">Sin citas</td></tr>';
    } else {
      citas
        .sort((a, b) => new Date(b.fechaCita) - new Date(a.fechaCita))
        .slice(0, 50)
        .forEach((cita) => {
          const fecha = new Date(cita.fechaCita).toLocaleDateString("es-ES");
          const estado = cita.estado || "confirmada";
          const badgeClass =
            estado === "confirmada" ? "confirmada" : "cancelada";

          const tr = document.createElement("tr");
          tr.innerHTML = `
          <td>${fecha}</td>
          <td>${cita.nombreCliente}</td>
          <td>${cita.servicio}</td>
          <td>€${cita.precio || 0}</td>
          <td>${cita.canalOrigen}</td>
          <td><span class="badge ${badgeClass}">${estado}</span></td>
        `;
          allCitasTbody.appendChild(tr);
        });
    }
  } catch (err) {
    console.error("Error admin:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  cargarAdminDatos();
  setInterval(cargarAdminDatos, 30000);
});

document.querySelector(".btn-logout").addEventListener("click", () => {
  alert("Logout en desarrollo");
});
function logout() {
  if (confirm("¿Desconectar?")) {
    window.location.href = "/";
  }
}
