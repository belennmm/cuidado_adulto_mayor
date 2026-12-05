const caregiverSelect = document.getElementById("caregiverSelect")
const daySelect = document.getElementById("daySelect")
const workDayInputs = [...document.querySelectorAll('input[name="work_days"]')]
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

const state = { caregivers: [], schedules: [], vacations: [], editingScheduleIds: [] }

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
  const data = await window.CuidadoApi.fetchJson(`/admin/schedules?per_page=100&page=${page}`, ADMIN_REQUEST_OPTIONS)
  const pages = data.pagination?.last_page > 1
    ? await Promise.all(Array.from({ length: data.pagination.last_page - 1 }, (_, index) =>
        window.CuidadoApi.fetchJson(`/admin/schedules?per_page=100&page=${index + 2}`, ADMIN_REQUEST_OPTIONS)))
    : []
  state.schedules = [data, ...pages].flatMap((response) => response.schedules || [])
  renderSchedules()
}

async function loadVacations(page = 1) {
  const data = await window.CuidadoApi.fetchJson(window.CuidadoUi.pagePath("/admin/vacation-requests", page), ADMIN_REQUEST_OPTIONS)
  state.vacations = data.vacation_requests || []
  renderVacations()
  window.CuidadoUi.pagination(vacationsTableBody, data.pagination, loadVacations)
}

const { renderCaregiverOptions, renderVacations, renderSchedules, renderChangeRequest } = window.AdminShiftsView.create({ state, caregiverSelect, shiftsTableBody, vacationsTableBody, DAY_LABELS, formatDate, formatTimeRange, statusLabel, normalizeTime, editSchedule, deleteSchedule, resolveChangeRequest, resolveVacationRequest })

function resetScheduleForm() {
  state.editingScheduleIds = []
  shiftForm.reset()
  caregiverSelect.disabled = false
  if (saveShiftButton) saveShiftButton.textContent = "Asignar"
  if (cancelEditShiftButton) cancelEditShiftButton.hidden = true
  workDayInputs.forEach((input) => { input.checked = false })
}

function editSchedule(scheduleIds) {
  const ids = String(scheduleIds).split(",")
  const schedules = state.schedules.filter((item) => ids.includes(String(item.id)))
  const schedule = schedules[0]
  if (!schedule) return
  state.editingScheduleIds = schedules.map((item) => item.id)
  caregiverSelect.value = String(schedule.user_id)
  caregiverSelect.disabled = true
  workDayInputs.forEach((input) => {
    input.checked = schedules.some((item) => Number(item.day_of_week) === Number(input.value))
  })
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
    const editingSchedules = state.schedules.filter((item) => state.editingScheduleIds.includes(item.id))
    const editingSchedule = editingSchedules[0]
    const selectedDays = workDayInputs.length
      ? WEEK_DAY_ORDER.filter((day) => workDayInputs.some((input) => input.checked && Number(input.value) === day))
      : [Number(editingSchedule?.day_of_week ?? daySelect?.value)]
    if (!selectedDays.length) {
      throw new Error("Selecciona al menos un día de trabajo.")
    }
    const payload = {
      day_of_week: selectedDays[0],
      start_time: startTimeInput.value,
      end_time: endTimeInput.value,
      notes: shiftNotesInput.value.trim() || null,
    }
    if (!editingSchedules.length) payload.user_id = Number(caregiverSelect.value)

    if (!editingSchedules.length && !payload.user_id) {
      throw new Error("Selecciona un cuidador.")
    }
    const isEditing = editingSchedules.length > 0
    const responses = await Promise.all(selectedDays.map((day) => {
      const existing = editingSchedules.find((item) => Number(item.day_of_week) === day)
      return window.CuidadoApi.fetchJson(existing ? `/schedules/${encodeURIComponent(existing.id)}` : "/admin/schedules", {
        ...ADMIN_REQUEST_OPTIONS,
        method: existing ? "PUT" : "POST",
        body: JSON.stringify({
          ...payload,
          ...(existing ? {} : { user_id: Number(caregiverSelect.value) }),
          day_of_week: day,
        }),
      })
    }))
    const removedSchedules = editingSchedules.filter((item) => !selectedDays.includes(Number(item.day_of_week)))
    await Promise.all(removedSchedules.map((item) => window.CuidadoApi.fetchJson(`/admin/schedules/${encodeURIComponent(item.id)}`, {
      ...ADMIN_REQUEST_OPTIONS,
      method: "DELETE",
    })))
    const data = responses[0] || {}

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

async function deleteSchedule(scheduleIds) {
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
    const ids = String(scheduleIds).split(",").filter(Boolean)
    const responses = await Promise.all(ids.map((scheduleId) => window.CuidadoApi.fetchJson(`/admin/schedules/${encodeURIComponent(scheduleId)}`, {
        ...ADMIN_REQUEST_OPTIONS,
        method: "DELETE",
      })))
    const data = responses[0] || {}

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
