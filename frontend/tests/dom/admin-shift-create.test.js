import { describe, expect, it, vi } from "vitest"

async function flushRequests() {
  await Promise.resolve()
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function renderShiftsPage() {
  document.body.innerHTML = `
    <form id="shiftForm"><select id="caregiverSelect"></select><select id="daySelect"><option value="1" selected>Lunes</option></select><input id="startTime"><input id="endTime"><input id="shiftNotes"><button type="submit">Asignar</button></form>
    <p id="shiftMessage"></p><div id="shiftsTableBody"></div><div id="vacationsTableBody"></div>
  `
}

describe("asignación de turnos", () => {
  it("crea un turno para el cuidador seleccionado y actualiza el listado", async () => {
    renderShiftsPage()
    window.showAdminAlert = vi.fn().mockResolvedValue()
    window.CuidadoApi = {
      fetchJson: vi.fn((path, options = {}) => {
        if (options.method === "POST") return Promise.resolve({ message: "Turno asignado correctamente." })
        if (path === "/admin/professional-caregivers") return Promise.resolve({ users: [{ id: 6, name: "Marta", email: "marta@example.test" }] })
        if (path.startsWith("/admin/schedules")) return Promise.resolve({ schedules: [] })
        return Promise.resolve({ vacation_requests: [] })
      }),
    }

    await import("../../js/ui-utils.js")
    await import("../../js/admin/shifts-view.js")
    await import("../../js/admin/shifts.js")
    await flushRequests()
    document.getElementById("caregiverSelect").value = "6"
    document.getElementById("startTime").value = "08:00"
    document.getElementById("endTime").value = "16:00"
    document.getElementById("shiftNotes").value = "Turno de mañana"
    document.getElementById("shiftForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()

    expect(window.CuidadoApi.fetchJson).toHaveBeenCalledWith("/admin/schedules", expect.objectContaining({
      method: "POST",
      body: expect.stringContaining('"user_id":6'),
    }))
    expect(window.showAdminAlert).toHaveBeenCalledWith("Turno asignado correctamente.", { variant: "success" })
    expect(document.getElementById("shiftMessage").textContent).toContain("Turno asignado correctamente.")
  })

  it("crea turnos para los días de trabajo seleccionados", async () => {
    document.body.innerHTML = `
      <form id="shiftForm"><select id="caregiverSelect"><option value="6">Marta</option></select><input type="checkbox" name="work_days" value="1"><input type="checkbox" name="work_days" value="2"><input type="checkbox" name="work_days" value="3"><input id="startTime"><input id="endTime"><input id="shiftNotes"><button type="submit">Asignar</button></form>
      <p id="shiftMessage"></p><div id="shiftsTableBody"></div><div id="vacationsTableBody"></div>
    `
    window.showAdminAlert = vi.fn().mockResolvedValue()
    window.CuidadoApi = {
      fetchJson: vi.fn((path, options = {}) => {
        if (options.method === "POST") return Promise.resolve({ message: "Turno asignado correctamente." })
        if (path === "/admin/professional-caregivers") return Promise.resolve({ users: [{ id: 6, name: "Marta", email: "marta@example.test" }] })
        if (path.startsWith("/admin/schedules")) return Promise.resolve({ schedules: [] })
        return Promise.resolve({ vacation_requests: [] })
      }),
    }

    await import("../../js/ui-utils.js")
    await import("../../js/admin/shifts-view.js")
    await import("../../js/admin/shifts.js?weekday-range")
    await flushRequests()
    document.getElementById("caregiverSelect").value = "6"
    document.querySelector('input[name="work_days"][value="1"]').checked = true
    document.querySelector('input[name="work_days"][value="3"]').checked = true
    document.getElementById("startTime").value = "08:00"
    document.getElementById("endTime").value = "16:00"
    document.getElementById("shiftForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()

    const createdDays = window.CuidadoApi.fetchJson.mock.calls
      .filter(([path, options]) => path === "/admin/schedules" && options?.method === "POST")
      .map(([, options]) => JSON.parse(options.body).day_of_week)
    expect(createdDays).toEqual([1, 3])
  })

  it("carga un turno existente y guarda sus cambios", async () => {
    document.body.innerHTML = `
      <form id="shiftForm"><select id="caregiverSelect"><option value="6">Marta</option></select><input type="checkbox" name="work_days" value="4"><input id="startTime"><input id="endTime"><input id="shiftNotes"><button id="saveShiftButton" type="submit">Asignar</button><button id="cancelEditShiftButton" type="button" hidden>Cancelar</button></form>
      <p id="shiftMessage"></p><div id="shiftsTableBody"></div><div id="vacationsTableBody"></div>
    `
    window.showAdminAlert = vi.fn().mockResolvedValue()
    window.CuidadoApi = {
      fetchJson: vi.fn((path, options = {}) => {
        if (options.method === "PUT") return Promise.resolve({ message: "Horario actualizado correctamente." })
        if (path === "/admin/professional-caregivers") return Promise.resolve({ users: [{ id: 6, name: "Marta", email: "marta@example.test" }] })
        if (path.startsWith("/admin/schedules")) return Promise.resolve({ schedules: [{ id: 12, user_id: 6, user: { name: "Marta" }, day_of_week: 4, start_time: "08:00:00", end_time: "16:00:00", notes: "Original" }] })
        return Promise.resolve({ vacation_requests: [] })
      }),
    }

    await import("../../js/ui-utils.js")
    await import("../../js/admin/shifts-view.js")
    await import("../../js/admin/shifts.js?edit-shift")
    await flushRequests()
    document.querySelector(".edit-shift-button").click()
    expect(document.getElementById("saveShiftButton").textContent).toBe("Guardar cambios")
    document.getElementById("endTime").value = "17:00"
    document.getElementById("shiftForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()

    expect(window.CuidadoApi.fetchJson).toHaveBeenCalledWith("/schedules/12", expect.objectContaining({
      method: "PUT",
      body: expect.stringContaining('"end_time":"17:00"'),
    }))
  })
})
