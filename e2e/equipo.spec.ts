import { expect, test } from "@playwright/test";
import {
  condicionesDe,
  contarDisponibilidad,
  contarPlantilla,
  contarUsuariosPorEmail,
  emailE2E,
  localesDeManager,
  usuarioPorEmail,
} from "./helpers/db";
import { seedEmpresa } from "./helpers/factories";
import { login } from "./helpers/auth";
import {
  anadirBloqueSemanal,
  seleccionarOpcion,
} from "./helpers/weekly-blocks";

test.describe("Alta de personas en el equipo", () => {
  test("CrearManager_ConLocalYPlantilla_CreaCuentaLocalYBloques", async ({
    page,
  }) => {
    const semilla = await seedEmpresa({ etiqueta: "alta-manager" });
    const email = emailE2E("manager");

    await login(page, semilla.admin.email, semilla.admin.password);
    await page.goto("/dashboard/equipo?rol=MANAGER");
    await expect(page.getByRole("heading", { name: "Nuevo manager" })).toBeVisible();

    await page.getByLabel("Nombre", { exact: true }).fill("Marta Manager");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Nombre del local").fill("Local Nuevo");
    await anadirBloqueSemanal(page, { copiarATodaLaSemana: true });

    await page.getByRole("button", { name: "Crear cuenta" }).click();

    // Al crear un manager la app navega a su ficha.
    await page.waitForURL("**/dashboard/managers/**", { timeout: 45_000 });

    const creado = await usuarioPorEmail(email);
    expect(creado?.rol).toBe("MANAGER");
    expect(creado?.empresaId).toBe(semilla.empresaId);

    const locales = await localesDeManager(creado!.id);
    expect(locales).toHaveLength(1);
    expect(locales[0].nombre).toBe("Local Nuevo");
    expect(await contarPlantilla(locales[0].id)).toBe(7);
  });

  test("CrearTrabajador_ConDisponibilidad_QuedaAsignadoAlManagerYSuLocal", async ({
    page,
  }) => {
    const semilla = await seedEmpresa({ etiqueta: "alta-trabajador" });
    const email = emailE2E("trabajador");

    await login(page, semilla.admin.email, semilla.admin.password);
    await page.goto("/dashboard/equipo?rol=EMPLOYEE");
    await expect(
      page.getByRole("heading", { name: "Nuevo trabajador" }),
    ).toBeVisible();

    await page.getByLabel("Nombre", { exact: true }).fill("Tomás Trabajador");
    await page.getByLabel("Email").fill(email);
    await seleccionarOpcion(page, "Manager", semilla.admin.nombre);
    await page.getByLabel("Horas de contrato (semanales)").fill("30");
    await page.getByLabel("Días de libranza (por semana)").fill("2");
    // La disponibilidad parte de la plantilla del local (L–V, un bloque por
    // día) con todos los bloques marcados.
    await expect(page.getByText(/Disponible 40h a la semana en 5 días/)).toBeVisible();

    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Trabajador creado")).toBeVisible({
      timeout: 45_000,
    });

    const creado = await usuarioPorEmail(email);
    expect(creado?.rol).toBe("EMPLOYEE");
    expect(creado?.managerId).toBe(semilla.admin.id);
    expect(creado?.localId).toBe(semilla.localId);
    expect(creado?.horasContrato).toBe(30);
    expect(creado?.diasLibres).toBe(2);
    expect(await contarDisponibilidad(creado!.id)).toBe(5);
    // La contraseña temporal se guarda hasheada (formato "salt:clave").
    expect(creado?.passwordHash).toContain(":");
  });

  test("CrearTrabajador_QuitaBloquesDeLaPlantilla_GuardaSoloLosMarcados", async ({ page }) => {
    const semilla = await seedEmpresa({ etiqueta: "alta-plantilla" });
    const email = emailE2E("trabajador");

    await login(page, semilla.admin.email, semilla.admin.password);
    await page.goto("/dashboard/equipo?rol=EMPLOYEE");
    await page.getByLabel("Nombre", { exact: true }).fill("Paula Parcial");
    await page.getByLabel("Email").fill(email);
    await seleccionarOpcion(page, "Manager", semilla.admin.nombre);

    // Desmarca dos de los cinco bloques (lunes y martes).
    const bloques = page.locator("button[aria-pressed]");
    await expect(bloques).toHaveCount(5);
    await bloques.nth(0).click();
    await bloques.nth(1).click();
    await expect(page.getByText(/en 3 días/)).toBeVisible();

    await page.getByRole("button", { name: "Crear cuenta" }).click();
    await expect(page.getByText("Trabajador creado")).toBeVisible({ timeout: 45_000 });
    const creado = await usuarioPorEmail(email);
    expect(await contarDisponibilidad(creado!.id)).toBe(3);
  });

  test("EditarTrabajador_CambiaCondiciones_SeGuardan", async ({ page }) => {
    const semilla = await seedEmpresa({ etiqueta: "editar-condiciones" });
    const empleado = semilla.empleados[0];

    await login(page, semilla.admin.email, semilla.admin.password);
    await page.goto(`/dashboard/empleados/${empleado.id}`);

    const fila = (tipo: string) =>
      page.locator("div").filter({ has: page.getByText(tipo, { exact: true }) }).filter({
        has: page.getByRole("button", { name: "Aumentar" }),
      }).last();
    await fila("Cierre").getByRole("button", { name: "Aumentar" }).click();
    await fila("Cierre").getByRole("button", { name: "Aumentar" }).click();
    await fila("Partido").getByRole("button", { name: "Aumentar" }).click();

    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Cambios guardados.")).toBeVisible({ timeout: 30_000 });
    expect(await condicionesDe(empleado.id)).toEqual([
      { tipo: "CIERRE", minimo: 2 },
      { tipo: "PARTIDO", minimo: 1 },
    ]);

    // Al volver a la ficha, el editor muestra lo guardado.
    await page.reload();
    await expect(fila("Cierre").getByText("2", { exact: true })).toBeVisible();
  });

  test("CrearTrabajador_EmailYaEnUso_MuestraErrorYNoDuplica", async ({ page }) => {
    const semilla = await seedEmpresa({
      etiqueta: "alta-duplicada",
      empleados: [{ nombre: "Ya Existe" }],
    });
    const emailExistente = semilla.empleados[0].email;

    await login(page, semilla.admin.email, semilla.admin.password);
    await page.goto("/dashboard/equipo?rol=EMPLOYEE");

    await page.getByLabel("Nombre", { exact: true }).fill("Repetido");
    await page.getByLabel("Email").fill(emailExistente);
    await seleccionarOpcion(page, "Manager", semilla.admin.nombre);
    await page.getByRole("button", { name: "Crear cuenta" }).click();

    await expect(page.getByText("Ya existe una cuenta con ese email")).toBeVisible({
      timeout: 45_000,
    });
    expect(await contarUsuariosPorEmail(emailExistente)).toBe(1);
  });

  test("Equipo_ListadoDeTrabajadores_MuestraLosDelaEmpresa", async ({ page }) => {
    const semilla = await seedEmpresa({
      etiqueta: "listado",
      empleados: [{ nombre: "Lucía Listada" }, { nombre: "Mario Listado" }],
    });

    await login(page, semilla.admin.email, semilla.admin.password);
    await page.goto("/dashboard/empleados");

    await expect(page.getByText("Lucía Listada")).toBeVisible();
    await expect(page.getByText("Mario Listado")).toBeVisible();
  });
});
