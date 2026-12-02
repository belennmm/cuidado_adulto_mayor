(() => {
  function create({ state, caregiverSelect, shiftsTableBody, vacationsTableBody, DAY_LABELS, formatDate, formatTimeRange, statusLabel,
    normalizeTime = (value) => String(value || "").slice(0, 5),
    editSchedule = () => {}, deleteSchedule = () => {}, resolveChangeRequest = () => {}, resolveVacationRequest = () => {},
  }) {
    const el = window.CuidadoUi.element
    function caregiverHue(user) {
      const numericId = Number(user?.id)
      if (Number.isFinite(numericId) && numericId > 0) return Math.round((numericId * 137.508) % 360)
      return [...String(user?.email || user?.name || "cuidador")]
        .reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) % 360, 0)
    }
    function caregiverInitials(name) {
      const parts = String(name || "").trim().split(/\s+/).filter(Boolean)
      if (!parts.length) return "C"
      const first = parts[0][0]
      const last = parts.length > 1 ? parts[parts.length - 1][0] : ""
      return `${first}${last}`.toLocaleUpperCase("es")
    }
    const cell = (label, text, children = [], extraClass = "") => {
      const node = el("div", `shift-cell ${extraClass}`.trim(), text, children)
      node.dataset.label = label
      return node
    }
    const caregiverCell = (user) => {
      const avatar = el("div", "shift-avatar", caregiverInitials(user?.name))
      avatar.style.backgroundColor = `hsl(${caregiverHue(user)} 68% 52%)`
      avatar.setAttribute("aria-label", `Iniciales de ${user?.name || "cuidador"}`)
      return cell("Cuidador", null, [
        avatar, el("div", "shift-name-group", null, [el("span", "", user?.name || "Cuidador"), el("span", "shift-email", user?.email || "")]),
      ], "shift-caregiver")
    }
    const button = (className, text, id, action) => {
      const node = el("button", className, text)
      node.type = "button"
      node.dataset.id = String(id ?? "")
      node.addEventListener("click", () => action(node.dataset.id))
      return node
    }
    function renderCaregiverOptions() {
      const option = (value, label) => {
        const node = el("option", "", label)
        node.value = String(value ?? "")
        return node
      }
      caregiverSelect.replaceChildren(option("", "Seleccionar cuidador"), ...state.caregivers.map((user) => option(user.id, `${user.name} (${user.email})`)))
      if (!state.caregivers.length) caregiverSelect.append(option("", "No hay cuidadores aprobados"))
    }
    function renderVacations() {
      if (!vacationsTableBody) return
      vacationsTableBody.replaceChildren()
      if (!state.vacations.length) {
        vacationsTableBody.append(el("div", "empty-state", "Todavía no hay solicitudes de vacaciones."))
        return
      }
      for (const request of state.vacations) {
        const status = ["pending", "approved", "rejected"].includes(request.status) ? request.status : "pending"
        const actions = request.status === "pending" ? [
          button("approve-vacation-button", "Aprobar", request.id, (id) => resolveVacationRequest(id, "approve")),
          button("reject-vacation-button", "Rechazar", request.id, (id) => resolveVacationRequest(id, "reject")),
        ] : [el("span", "request-empty", "Revisada")]
        vacationsTableBody.append(el("article", "vacation-admin-row", null, [
          caregiverCell(request.user), cell("Fechas", `${formatDate(request.start_date)} - ${formatDate(request.end_date)}`),
          cell("Motivo", request.reason || "Sin motivo"), cell("Estado", null, [el("span", `vacation-status vacation-status-${status}`, statusLabel(request.status))]),
          cell("Acción", null, actions),
        ]))
      }
    }
    function renderChangeRequest(schedule) {
      const request = schedule.change_request
      if (!request || request.status !== "pending") return el("span", "request-empty", "Sin solicitud")
      return el("div", "request-card", null, [
        el("strong", "", `${normalizeTime(request.start_time)} - ${normalizeTime(request.end_time)}`),
        el("span", "", request.notes || "Sin notas"), el("p", "", request.message || ""),
      ])
    }
    function renderSchedules() {
      shiftsTableBody.replaceChildren()
      if (!state.schedules.length) {
        shiftsTableBody.append(el("div", "empty-state", "Todavía no hay turnos asignados."))
        return
      }
      const groupedSchedules = [...state.schedules.reduce((groups, schedule) => {
        const key = String(schedule.user_id ?? schedule.user?.id ?? schedule.id)
        if (!groups.has(key)) groups.set(key, [])
        groups.get(key).push(schedule)
        return groups
      }, new Map()).values()]
      const orderedDayLabels = (schedules) => [1, 2, 3, 4, 5, 6, 0]
        .filter((day) => schedules.some((schedule) => Number(schedule.day_of_week) === day))
        .map((day) => DAY_LABELS[day])
        .join(", ")
      for (const schedules of groupedSchedules) {
        const schedule = schedules[0]
        const scheduleIds = schedules.map((item) => item.id).join(",")
        const actions = []
        if (schedule.change_request?.status === "pending") actions.push(
          button("approve-request-button", "Aprobar", schedule.id, (id) => resolveChangeRequest(id, "approve")),
          button("reject-request-button", "Rechazar", schedule.id, (id) => resolveChangeRequest(id, "reject")),
        )
        actions.push(el("div", "shift-action-buttons", null, [
          button("edit-shift-button", "Editar", scheduleIds, editSchedule),
          button("delete-shift-button danger-soft-button", "Eliminar", scheduleIds, deleteSchedule),
        ]))
        const timeRanges = [...new Set(schedules.map(formatTimeRange))].join(" / ")
        const notes = [...new Set(schedules.map((item) => item.notes || "Sin notas"))].join(" / ")
        shiftsTableBody.append(el("article", "shift-row", null, [
          caregiverCell(schedule.user), cell("Día", orderedDayLabels(schedules) || "Sin día"), cell("Horario", timeRanges),
          cell("Notas", notes), cell("Solicitud", null, [renderChangeRequest(schedule)], "shift-request"), cell("Acción", null, actions),
        ]))
      }
    }
    return Object.freeze({ renderCaregiverOptions, renderVacations, renderSchedules, renderChangeRequest })
  }
  window.AdminShiftsView = Object.freeze({ create })
})()
