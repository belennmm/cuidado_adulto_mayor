import { beforeEach, describe, expect, it, vi } from "vitest"

async function flushRequests() {
  await Promise.resolve()
  await Promise.resolve()
}

describe("fichas de medicamentos por adulto mayor", () => {
  beforeEach(async () => {
    document.body.innerHTML = '<div id="professionalAdultsList"></div>'
    await import("../../js/ui-utils.js")
    window.ProfessionalCare = {
      escapeHtml: window.CuidadoUi.escapeHtml,
      fetchJson: vi.fn().mockResolvedValue({
        older_adults: [
          {
            id: 7,
            full_name: "Rosa Martínez",
            age: 82,
            room: "12",
            status: "Estable",
            medications: [
              { name: "Losartán", dosage: "1 tableta", schedule: "08:00", due_today: true, administered_today: false },
              { name: "Vitamina D", dosage: "1 cápsula", schedule: "20:00", is_active: false },
            ],
          },
          {
            id: 9,
            full_name: "Carlos López",
            age: 79,
            room: "B-4",
            status: "Atención",
            medications: [{ name: "Metformina", dosage: "500 mg", schedule: "19:00", due_today: false }],
          },
        ],
      }),
      getStatusClass: () => "status-stable",
      renderEmpty: (message) => `<div>${window.CuidadoUi.escapeHtml(message)}</div>`,
    }
  })

  it("muestra solo los medicamentos activos dentro de la ficha de cada adulto", async () => {
    await import("../../js/cuidador-profesional/adultos-mayores.js")
    document.dispatchEvent(new Event("DOMContentLoaded"))
    await flushRequests()

    const cards = document.querySelectorAll(".professional-card")
    expect(cards).toHaveLength(2)
    expect(cards[0].querySelector(".adult-medication-sheet").textContent).toContain("Losartán")
    expect(cards[0].querySelector(".adult-medication-sheet").textContent).toContain("Pendiente hoy")
    expect(cards[0].querySelector(".adult-medication-sheet").textContent).not.toContain("Vitamina D")
    expect(cards[1].querySelector(".adult-medication-sheet").textContent).toContain("Metformina")
    expect(cards[1].querySelector(".adult-medication-sheet").textContent).not.toContain("Losartán")
  })

  it("muestra una ficha vacía cuando el adulto no tiene medicamentos activos", async () => {
    window.ProfessionalCare.fetchJson.mockResolvedValue({
      older_adults: [{ id: 11, full_name: "Elena Ruiz", medications: [] }],
    })

    await import("../../js/cuidador-profesional/adultos-mayores.js")
    document.dispatchEvent(new Event("DOMContentLoaded"))
    await flushRequests()

    expect(document.querySelector(".adult-medication-empty").textContent)
      .toBe("No tiene medicamentos activos registrados.")
  })
})
