(() => {
  const api = window.ProfessionalCare

  function renderMedication(medication) {
    const administrationStatus = medication.due_today
      ? medication.administered_today ? "Administrado hoy" : "Pendiente hoy"
      : "No corresponde hoy"

    return `
      <li class="adult-medication-item">
        <div class="adult-medication-heading">
          <strong>${api.escapeHtml(medication.name || "Medicamento")}</strong>
          <span class="adult-medication-status">${api.escapeHtml(administrationStatus)}</span>
        </div>
        <p><span>Dosis:</span> ${api.escapeHtml(medication.dosage || "Sin dosis registrada")}</p>
        <p><span>Horario:</span> ${api.escapeHtml(medication.schedule || "Sin horario registrado")}</p>
        ${medication.notes ? `<p><span>Nota:</span> ${api.escapeHtml(medication.notes)}</p>` : ""}
      </li>
    `
  }

  function renderAdult(adult) {
    const medications = Array.isArray(adult.medications) ? adult.medications : []
    const activeMedications = medications.filter((medication) => medication.is_active !== false)
    const medicationSheet = activeMedications.length
      ? `<ul class="adult-medication-list">${activeMedications.map(renderMedication).join("")}</ul>`
      : '<p class="adult-medication-empty">No tiene medicamentos activos registrados.</p>'

    return `
      <article class="professional-card">
        <div class="professional-card-top">
          <h2>${api.escapeHtml(adult.full_name || "Adulto mayor")}</h2>
          <span class="badge ${api.getStatusClass(adult.status)}">${api.escapeHtml(adult.status || "Estado")}</span>
        </div>
        <p>${api.escapeHtml(adult.age || "Sin edad")} anios &middot; ${api.escapeHtml(adult.room || "Sin habitacion")}</p>
        <p>Familiar: ${api.escapeHtml(adult.family_caregiver_name || "Sin familiar asignado")}</p>
        <section class="adult-medication-sheet" aria-label="Ficha de medicamentos de ${api.escapeHtml(adult.full_name || "adulto mayor")}">
          <h3>Medicamentos <span>${activeMedications.length}</span></h3>
          ${medicationSheet}
        </section>
        <a href="./routines.html?older_adult_id=${encodeURIComponent(String(adult.id ?? ""))}" class="professional-card-link">Ver rutina</a>
      </article>
    `
  }

  async function loadAdults(page = 1) {
    const list = document.getElementById("professionalAdultsList")
    if (!list) return

    try {
      const data = await api.fetchJson(window.CuidadoUi.pagePath("/professional/older-adults", Number.isInteger(page) ? page : 1))
      list.innerHTML = data.older_adults?.length
        ? data.older_adults.map(renderAdult).join("")
        : api.renderEmpty("No tienes adultos mayores asignados por ahora.")
      window.CuidadoUi.pagination(list, data.pagination, loadAdults)
    } catch (error) {
      list.innerHTML = api.renderEmpty(error.message)
    }
  }

  document.addEventListener("DOMContentLoaded", loadAdults)
})()
