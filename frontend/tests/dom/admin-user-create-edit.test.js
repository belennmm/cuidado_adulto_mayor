import { describe, expect, it, vi } from "vitest"
import { readFileSync } from "node:fs"

async function flushRequests() {
  await Promise.resolve()
  await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

function renderUserForm(id) {
  document.body.innerHTML = `
    <form id="${id}">
      <select id="userType"><option value="">Seleccione</option><option value="cuidador_familiar">Familiar</option><option value="cuidador_profesional">Profesional</option></select>
      <input id="username"><input id="firstName"><input id="lastName"><input id="email"><input id="password" type="password"><input id="location"><input id="phone"><input id="birthdate" type="date">
      <select id="status"><option value="Pendiente">Pendiente</option><option value="Activo">Activo</option></select>
      <button id="togglePassword" type="button"><i class="bx bx-hide"></i></button><button type="submit">Guardar</button>
    </form>
  `
}

describe("creación y edición de usuarios", () => {
  it("carga las utilidades de interfaz antes del script de edición", () => {
    const html = readFileSync("pages/admin/edit-user.html", "utf8")

    expect(html.indexOf("../../js/ui-utils.js")).toBeGreaterThan(-1)
    expect(html.indexOf("../../js/ui-utils.js")).toBeLessThan(html.indexOf("../../js/admin/edit-user.js"))
  })

  it.each([false, true])("requiere confirmar un cambio de rol (confirmado: %s)", async (confirmed) => {
    window.history.replaceState({}, "", "?id=12")
    renderUserForm("editUserForm")
    window.navigateWithLoading = vi.fn()
    window.showAdminAlert = vi.fn().mockResolvedValue()
    window.showAdminConfirm = vi.fn().mockResolvedValue(confirmed)
    window.CuidadoApi = {
      hasSession: vi.fn(() => "admin-token"),
      fetchJson: vi.fn((path, options = {}) => Promise.resolve(options.method === "PUT"
        ? { message: "Actualizado" }
        : { user: { id: 12, name: "Luis Díaz", email: "luis@example.test", role: "cuidador_profesional", is_approved: true } })),
    }
    await import("../../js/ui-utils.js")
    await import("../../js/form-utils.js")
    await import("../../js/admin/user-form.js")
    await import("../../js/admin/edit-user.js")
    await flushRequests()
    document.getElementById("userType").value = "cuidador_familiar"
    document.getElementById("editUserForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()
    expect(window.showAdminConfirm).toHaveBeenCalledOnce()
    expect(window.CuidadoApi.fetchJson.mock.calls.filter(([, options]) => options.method === "PUT")).toHaveLength(confirmed ? 1 : 0)
  })

  it("envía un usuario nuevo válido", async () => {
    renderUserForm("newUserForm")
    document.body.insertAdjacentHTML("beforeend", '<div id="requestList"></div>')
    window.showAdminAlert = vi.fn().mockResolvedValue()
    window.CuidadoApi = {
      hasSession: vi.fn(() => "admin-token"),
      fetchJson: vi.fn((path, options = {}) => {
        if (options.method === "POST") return Promise.resolve({ message: "Usuario creado correctamente." })
        return Promise.resolve({ users: [] })
      }),
    }

    await import("../../js/ui-utils.js")
    await import("../../js/form-utils.js")
    await import("../../js/admin/user-form.js")
    await import("../../js/admin/new-user.js")
    await flushRequests()
    document.getElementById("userType").value = "cuidador_familiar"
    document.getElementById("firstName").value = "Ana"
    document.getElementById("lastName").value = "Pérez"
    document.getElementById("email").value = "ana@example.test"
    document.getElementById("password").value = "secreto123"
    document.getElementById("newUserForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()

    expect(window.CuidadoApi.fetchJson).toHaveBeenCalledWith("/admin/users", expect.objectContaining({
      method: "POST", body: expect.stringContaining('"name":"Ana Pérez"'),
    }))
    expect(window.showAdminAlert).toHaveBeenCalledWith("Usuario creado correctamente.", { variant: "success" })
  })

  it("carga y actualiza un usuario existente", async () => {
    window.history.replaceState({}, "", "?id=12")
    renderUserForm("editUserForm")
    window.navigateWithLoading = vi.fn()
    window.showAdminAlert = vi.fn().mockResolvedValue()
    window.CuidadoApi = {
      hasSession: vi.fn(() => "admin-token"),
      fetchJson: vi.fn((path, options = {}) => {
        if (options.method === "PUT") return Promise.resolve({ message: "Usuario actualizado correctamente." })
        return Promise.resolve({ user: {
          id: 12,
          name: "Luis Díaz",
          email: "luis@example.test",
          role: "cuidador_profesional",
          is_approved: true,
          location: "Zona 1",
          phone: "5555-0101",
          birthdate: "1980-05-03",
        } })
      }),
    }

    await import("../../js/ui-utils.js")
    await import("../../js/form-utils.js")
    await import("../../js/admin/user-form.js")
    await import("../../js/admin/edit-user.js")
    await flushRequests()
    expect(document.getElementById("firstName").value).toBe("Luis")
    expect(document.getElementById("lastName").value).toBe("Díaz")
    expect(document.getElementById("email").value).toBe("luis@example.test")
    expect(document.getElementById("location").value).toBe("Zona 1")
    expect(document.getElementById("phone").value).toBe("5555-0101")
    expect(document.getElementById("birthdate").value).toBe("1980-05-03")
    expect(document.getElementById("status").value).toBe("Activo")
    document.getElementById("lastName").value = "Gómez"
    document.getElementById("editUserForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()

    expect(window.CuidadoApi.fetchJson).toHaveBeenCalledWith("/admin/users/12", expect.objectContaining({
      method: "PUT", body: expect.stringContaining('"name":"Luis Gómez"'),
    }))
    const updateBody = JSON.parse(window.CuidadoApi.fetchJson.mock.calls.find(([, options]) => options.method === "PUT")[1].body)
    expect(updateBody.password).toBeUndefined()
    expect(window.navigateWithLoading).toHaveBeenCalledWith("./users.html")

    const password = document.getElementById("password")
    password.dispatchEvent(new FocusEvent("focus"))
    password.value = "Nueva-Clave!2026"
    document.getElementById("editUserForm").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))
    await flushRequests()

    const updateCalls = window.CuidadoApi.fetchJson.mock.calls.filter(([, options]) => options.method === "PUT")
    const passwordUpdateBody = JSON.parse(updateCalls.at(-1)[1].body)
    expect(passwordUpdateBody.password).toBe("Nueva-Clave!2026")
  })
})
