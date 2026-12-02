const caregiverSelect = document.getElementById("caregiverSelect")
const daySelect = document.getElementById("daySelect")
const startDaySelect = document.getElementById("startDaySelect")
const endDaySelect = document.getElementById("endDaySelect")
const startTimeInput = document.getElementById("startTime")
const endTimeInput = document.getElementById("endTime")
const shiftNotesInput = document.getElementById("shiftNotes")
const shiftForm = document.getElementById("shiftForm")
const shiftMessage = document.getElementById("shiftMessage")
const shiftsTableBody = document.getElementById("shiftsTableBody")
const vacationsTableBody = document.getElementById("vacationsTableBody")
const saveShiftButton = document.getElementById("saveShiftButton")
const cancelEditShiftButton = document.getElementById("cancelEditShiftButton")

const DAY_LABELS = {
  0: "Domingo",
  1: "Lunes",
  2: "Martes",
  3: "Miercoles",
  4: "Jueves",
  5: "Viernes",
  6: "Sabado",
}
const WEEK_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

const state = { caregivers: [], schedules: [], vacations: [], editingScheduleId: null }

const ADMIN_REQUEST_OPTIONS = Object.freeze({
  expectedRoles: ["admin"],
  fallbackError: "No se pudo completar la acción.",
})

const escapeHtml = window.CuidadoUi.escapeHtml

function setMessage(message, isError = false) {
  window.CuidadoUi.setMessage(shiftMessage, message, {
    type: isError ? "error" : "",
  })
}

async function showPopup(message, options = {}) {
  if (window.showAdminAlert) {
    await window.showAdminAlert(message, options)
    return
  }

  console.warn(message)
}

function normalizeTime(value) {
  return String(value || "").slice(0, 5)
}

const formatDate = window.CuidadoUi.formatNumericDate

function statusLabel(status) {
  if (status === "approved") return "Aprobada"
  if (status === "rejected") return "Rechazada"
  return "Pendiente"
}

function formatTimeRange(schedule) {
  return `${normalizeTime(schedule.start_time)} - ${normalizeTime(schedule.end_time)}`
}

async function loadCaregivers() {
  const data = await window.CuidadoApi.fetchJson("/admin/professional-caregivers", ADMIN_REQUEST_OPTIONS)
  state.caregivers = data.users || []
  renderCaregiverOptions()
  window.CuidadoUi.pagedSelect(caregiverSelect, "/admin/professional-caregivers", "users", data, ADMIN_REQUEST_OPTIONS,
    (rows) => { state.caregivers = rows })
}

async function loadSchedules(page = 1) {
  const data = await window.CuidadoApi.fetchJson(window.CuidadoUi.pagePath("/admin/schedules", page), ADMIN_REQUEST_OPTIONS)
  state.schedules = data.schedules || []
  renderSchedules()
  window.CuidadoUi.pagination(shiftsTableBody, data.pagination, loadSchedules)
}

async function loadVacations(page = 1) {
  const data = await window.CuidadoApi.fetchJson(window.CuidadoUi.pagePath("/admin/vacation-requests", page), ADMIN_REQUEST_OPTIONS)
  state.vacations = data.vacation_requests || []
  renderVacations()
  window.CuidadoUi.pagination(vacationsTableBody, data.pagination, loadVacations)
}

const { renderCaregiverOptions, renderVacations, renderSchedules, renderChangeRequest } = window.AdminShiftsView.create({ state, caregiverSelect, shiftsTableBody, vacationsTableBody, DAY_LABELS, formatDate, formatTimeRange, statusLabel, normalizeTime, editSchedule, deleteSchedule, resolveChangeRequest, resolveVacationRequest })

function resetScheduleForm() {
  state.editingScheduleId = null
  shiftForm.reset()
  caregiverSelect.disabled = false
  if (saveShiftButton) saveShiftButton.textContent = "Asignar"
  if (cancelEditShiftButton) cancelEditShiftButton.hidden = true
  if (startDaySelect) startDaySelect.value = "1"
  if (endDaySelect) endDaySelect.value = "1"
}

function editSchedule(scheduleId) {
  const schedule = state.schedules.find((item) => String(item.id) === String(scheduleId))
  if (!schedule) return
  state.editingScheduleId = schedule.id
  caregiverSelect.value = String(schedule.user_id)
  caregiverSelect.disabled = true
  if (startDaySelect) startDaySelect.value = String(schedule.day_of_week)
  if (endDaySelect) endDaySelect.value = String(schedule.day_of_week)
  startTimeInput.value = normalizeTime(schedule.start_time)
  endTimeInput.value = normalizeTime(schedule.end_time)
  shiftNotesInput.value = schedule.notes || ""
  if (saveShiftButton) saveShiftButton.textContent = "Guardar cambios"
  if (cancelEditShiftButton) cancelEditShiftButton.hidden = false
  shiftForm.scrollIntoView?.({ behavior: "smooth", block: "center" })
}

async function saveSchedule(event) {
  event.preventDefault()
  setMessage("")

  try {
    const editingSchedule = state.schedules.find((item) => String(item.id) === String(state.editingScheduleId))
    const firstDay = Number(startDaySelect?.value ?? editingSchedule?.day_of_week ?? daySelect?.value)
    const lastDay = Number(endDaySelect?.value ?? firstDay)
    const firstIndex = WEEK_DAY_ORDER.indexOf(firstDay)
    const lastIndex = WEEK_DAY_ORDER.indexOf(lastDay)
    const selectedDays = firstIndex <= lastIndex
      ? WEEK_DAY_ORDER.slice(firstIndex, lastIndex + 1)
      : [...WEEK_DAY_ORDER.slice(firstIndex), ...WEEK_DAY_ORDER.slice(0, lastIndex + 1)]
    const payload = {
      day_of_week: selectedDays[0],
      start_time: startTimeInput.value,
      end_time: endTimeInput.value,
      notes: shiftNotesInput.value.trim() || null,
    }
    if (!state.editingScheduleId) payload.user_id = Number(caregiverSelect.value)

    if (!state.editingScheduleId && !payload.user_id) {
      throw new Error("Selecciona un cuidador.")
    }
    const isEditing = Boolean(state.editingScheduleId)
    const requestPath = isEditing
      ? `/schedules/${encodeURIComponent(state.editingScheduleId)}`
      : "/admin/schedules"
    const data = await window.CuidadoApi.fetchJson(requestPath, {
      ...ADMIN_REQUEST_OPTIONS,
      method: isEditing ? "PUT" : "POST",
      body: JSON.stringify(payload),
    })
    if (selectedDays.length > 1) {
      await Promise.all(selectedDays.slice(1).map((day) => window.CuidadoApi.fetchJson("/admin/schedules", {
        ...ADMIN_REQUEST_OPTIONS,
        method: "POST",
        body: JSON.stringify({ ...payload, user_id: Number(caregiverSelect.value), day_of_week: day }),
      })))
    }

    const message = data.message || (isEditing ? "Turno actualizado correctamente." : "Turno asignado correctamente.")
    setMessage(message)
    resetScheduleForm()
    await loadSchedules()
    if (typeof window.refreshShiftsCalendar === "function") await window.refreshShiftsCalendar()
    await showPopup(message, { variant: "success" })
  } catch (error) {
    setMessage(error.message, true)
    await showPopup(error.message, { variant: "error" })
  }
}

async function deleteSchedule(scheduleId) {
  const confirmed = window.showAdminConfirm
    ? await window.showAdminConfirm("Seguro que deseas eliminar este turno?", {
        title: "Eliminar turno",
        confirmText: "Eliminar",
      })
    : false

  if (!confirmed) {
    return
  }

  try {
    const data = await window.CuidadoApi.fetchJson(`/admin/schedules/${encodeURIComponent(scheduleId)}`, {
      ...ADMIN_REQUEST_OPTIONS,
      method: "DELETE",
    })

    const message = data.message || "Turno eliminado correctamente."
    setMessage(message)
    await loadSchedules()
    if (typeof window.refreshShiftsCalendar === "function") await window.refreshShiftsCalendar()
    await showPopup(message, { variant: "success" })
  } catch (error) {
    setMessage(error.message, true)
    await showPopup(error.message, { variant: "error" })
  }
}

async function resolveChangeRequest(scheduleId, action) {
  const label = action === "approve" ? "aprobar" : "rechazar"
  const confirmed = window.showAdminConfirm
    ? await window.showAdminConfirm(`Seguro que deseas ${label} esta solicitud?`, {
        title: action === "approve" ? "Aprobar solicitud" : "Rechazar solicitud",
        confirmText: action === "approve" ? "Aprobar" : "Rechazar",
        variant: action === "approve" ? "info" : "danger",
      })
    : false

  if (!confirmed) {
    return
  }

  try {
    const data = await window.CuidadoApi.fetchJson(`/admin/schedules/${encodeURIComponent(scheduleId)}/change-request/${action}`, {
      ...ADMIN_REQUEST_OPTIONS,
      method: "PATCH",
    })

    const message = data.message || "Solicitud actualizada correctamente."
    setMessage(message)
    await loadSchedules()
    await showPopup(message, { variant: "success" })
  } catch (error) {
    setMessage(error.message, true)
    await showPopup(error.message, { variant: "error" })
  }
}

async function resolveVacationRequest(requestId, action) {
  const label = action === "approve" ? "aprobar" : "rechazar"
  const confirmed = window.showAdminConfirm
    ? await window.showAdminConfirm(`Seguro que deseas ${label} esta solicitud de vacaciones?`, {
        title: action === "approve" ? "Aprobar vacaciones" : "Rechazar vacaciones",
        confirmText: action === "approve" ? "Aprobar" : "Rechazar",
        variant: action === "approve" ? "info" : "danger",
      })
    : false

  if (!confirmed) {
    return
  }

  try {
    const data = await window.CuidadoApi.fetchJson(`/admin/vacation-requests/${encodeURIComponent(requestId)}/${action}`, {
      ...ADMIN_REQUEST_OPTIONS,
      method: "PATCH",
    })

    const message = data.message || "Solicitud de vacaciones actualizada."
    setMessage(message)
    await loadVacations()
    await showPopup(message, { variant: "success" })
  } catch (error) {
    setMessage(error.message, true)
    await showPopup(error.message, { variant: "error" })
  }
}

async function initShiftsPage() {
  try {
    await Promise.all([loadCaregivers(), loadSchedules(), loadVacations()])
  } catch (error) {
    shiftsTableBody.innerHTML = `
      <div class="empty-state">
        ${escapeHtml(error.message)}
      </div>
    `
    if (vacationsTableBody) {
      vacationsTableBody.innerHTML = `
        <div class="empty-state">
          ${escapeHtml(error.message)}
        </div>
      `
    }
  }
}

if (shiftForm) {
  shiftForm.addEventListener("submit", saveSchedule)
}

cancelEditShiftButton?.addEventListener("click", () => {
  resetScheduleForm()
  setMessage("")
})

initShiftsPage()
