import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { login } from "../e2e/helpers/auth";
import { hoyEn, lunesDe, sumarDias } from "../src/shared/kernel/zona-horaria";
import { cerrarDb, query } from "../e2e/helpers/db";
import { CLIENTES } from "./clientes";
import {
  PASSWORD_LIVE,
  limpiarLive,
  sembrarCliente,
  type ClienteSembrado,
  type PersonaSembrada,
} from "./seed";
import { validarLocal, type ResultadoValidacion } from "./validar";

/**
 * Live testing: por cada cliente simulado, entra como el gestor de cada local,
 * genera la semana siguiente desde la UI y valida lo guardado en la BD.
 * Los datos quedan en la rama de Neon de `.env.test` para revisarlos a mano.
 */

test.describe.configure({ mode: "serial" });

type Generacion = {
  cliente: string;
  local: string;
  gestor: string;
  intento: number;
  ms: number;
  mensaje: string;
  faltanReportado: number;
  validacion: ResultadoValidacion;
};
type Comprobacion = { nombre: string; ok: boolean; detalle: string };

// Semana siguiente (lunes) según el calendario de España.
const SEMANA = sumarDias(lunesDe(hoyEn("Europe/Madrid")), 7);

const sembrados = new Map<string, ClienteSembrado>();
const generaciones: Generacion[] = [];
const comprobaciones: Comprobacion[] = [];

async function entrar(browser: Browser, persona: PersonaSembrada): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, persona.email, PASSWORD_LIVE);
  return page;
}

/** El formulario de generación (hay otro <form> en el sidebar: cerrar sesión). */
const formGenerar = (page: Page) =>
  page.locator("form").filter({ has: page.getByLabel("Semana (lunes)") });

/** Rangos "HH:MM — HH:MM" que muestran las tarjetas del tablero ahora mismo. */
async function rangosEnTablero(page: Page): Promise<string[]> {
  await page.waitForLoadState("networkidle");
  const textos = await page.getByText(/\d{2}:\d{2} — \d{2}:\d{2}/).allInnerTexts();
  return textos.flatMap((t) => t.match(/\d{2}:\d{2} — \d{2}:\d{2}/g) ?? []);
}

/** Pulsa "Generar horario" y devuelve el texto del resultado y lo que tardó. */
async function generar(
  page: Page,
  localId: string,
  horasExtra: boolean,
): Promise<{ ms: number; mensaje: string; faltanReportado: number }> {
  await page.goto(`/dashboard/horarios?localId=${localId}&semana=${SEMANA}`);
  await page.getByLabel("Semana (lunes)").fill(SEMANA);
  if (horasExtra) await page.getByLabel(/Permitir horas extra/).check();

  const boton = page.getByRole("button", { name: /Generar horario|Generando/ });
  const t0 = Date.now();
  await boton.click();
  const resultado = formGenerar(page)
    .locator("p.text-red-600, div.bg-accent-orange-soft, p.text-accent-green")
    .first();
  await expect(resultado).toBeVisible({ timeout: 120_000 });
  const ms = Date.now() - t0;
  const mensaje = (await formGenerar(page).innerText()).trim();
  const faltanReportado = [...mensaje.matchAll(/\(faltan (\d+)\)/g)].reduce(
    (acc, m) => acc + Number(m[1]),
    0,
  );
  return { ms, mensaje, faltanReportado };
}

test.beforeAll(async () => {
  await limpiarLive();
});

test.afterAll(async () => {
  const dir = path.join(__dirname, "out");
  mkdirSync(dir, { recursive: true });
  const tz = (process.env.TZ ?? "local").replace(/\//g, "-");
  writeFileSync(
    path.join(dir, `resultados-${tz}.json`),
    JSON.stringify({ semana: SEMANA, tz, generaciones, comprobaciones }, null, 2),
  );
  await cerrarDb();
});

for (const def of CLIENTES) {
  test(`Cliente ${def.clave}`, async ({ browser }) => {
    test.setTimeout(600_000);
    const cliente = await sembrarCliente(def, SEMANA);
    sembrados.set(def.clave, cliente);

    const intentos = def.extras ? 2 : 1;
    const paginas = new Map<string, Page>();
    for (const local of cliente.locales) {
      let page = paginas.get(local.gestor.id);
      if (!page) {
        page = await entrar(browser, local.gestor);
        paginas.set(local.gestor.id, page);
      }
      for (let intento = 1; intento <= intentos; intento++) {
        const { ms, mensaje, faltanReportado } = await generar(
          page,
          local.id,
          def.horasExtra ?? false,
        );
        const validacion = await validarLocal({
          localId: local.id,
          semana: SEMANA,
          horasExtra: def.horasExtra ?? false,
        });

        // Lo que ve el gestor: cada tarjeta debe mostrar la hora de un bloque
        // de la plantilla del local (o de un turno manual), en hora del local.
        await page.goto(`/dashboard/horarios?localId=${local.id}&semana=${SEMANA}`);
        const vistos = await rangosEnTablero(page);
        const localDef = def.locales.find((l) => l.nombre === local.nombre)!;
        const permitidos = new Set([
          ...localDef.plantilla.map((b) => `${b.inicio} — ${b.fin}`),
          ...(def.extras?.turnosManuales ?? []).map((m) => `${m.inicio} — ${m.fin}`),
        ]);
        const raros = vistos.filter((r) => !permitidos.has(r));
        if (raros.length > 0 || vistos.length !== validacion.turnos) {
          validacion.incidencias.push({
            severidad: "ERROR",
            regla: "TABLERO_HORA",
            detalle: `El tablero muestra ${vistos.length} turnos (BD: ${validacion.turnos}); fuera de plantilla: ${[...new Set(raros)].join(", ") || "ninguno"}`,
          });
        }
        generaciones.push({
          cliente: def.clave,
          local: local.nombre,
          gestor: local.gestor.nombre,
          intento,
          ms,
          mensaje,
          faltanReportado,
          validacion,
        });
      }
    }
    for (const page of paginas.values()) await page.context().close();
  });
}

test("Permisos y aislamiento entre empresas", async ({ browser }) => {
  test.setTimeout(300_000);
  const retail = sembrados.get("B-retail")!;
  const hotel = sembrados.get("G-escala")!;
  const cafeteria = sembrados.get("A-cafeteria")!;
  const norte = retail.locales.find((l) => l.nombre === "Tienda Norte")!;
  const sur = retail.locales.find((l) => l.nombre === "Tienda Sur")!;

  // 1. Un manager no puede generar el local de otro manager (forzando el input).
  const rosa = await entrar(browser, norte.gestor);
  await rosa.goto(`/dashboard/horarios?semana=${SEMANA}`);
  await rosa.locator('input[name="localId"]').evaluate(
    (el, id) => ((el as HTMLInputElement).value = id),
    sur.id,
  );
  await rosa.getByLabel("Semana (lunes)").fill(SEMANA);
  await rosa.getByRole("button", { name: "Generar horario" }).click();
  const error1 = formGenerar(rosa).locator("p.text-red-600");
  const bloqueado = await error1
    .waitFor({ timeout: 60_000 })
    .then(() => true)
    .catch(() => false);
  comprobaciones.push({
    nombre: "Manager genera local ajeno (misma empresa)",
    ok: bloqueado && /no es tuyo/i.test(await error1.innerText().catch(() => "")),
    detalle: bloqueado ? await error1.innerText() : "No apareció error: se generó",
  });

  // 2. Un manager abre por URL el tablero del local de otro manager.
  await rosa.goto(`/dashboard/horarios?localId=${sur.id}&semana=${SEMANA}`);
  const veAjenos = await rosa
    .getByText(sur.empleados[0].nombre)
    .first()
    .isVisible()
    .catch(() => false);
  comprobaciones.push({
    nombre: "Manager ve por URL el tablero de otro manager",
    ok: !veAjenos,
    detalle: veAjenos
      ? `Rosa ve a ${sur.empleados[0].nombre} (Tienda Sur) cambiando ?localId`
      : "No ve trabajadores ajenos",
  });
  await rosa.context().close();

  // 3. Un admin abre por URL el tablero de un local de OTRA empresa.
  const adminCafe = await entrar(browser, cafeteria.admin);
  await adminCafe.goto(`/dashboard/horarios?localId=${norte.id}&semana=${SEMANA}`);
  await adminCafe.waitForLoadState("networkidle");
  // Se mira el HTML entero (incluye el payload de React), no solo lo visible:
  // un nombre ajeno en un popover oculto también es una fuga.
  const html = await adminCafe.content();
  const ajenos = norte.empleados.map((e) => e.nombre).filter((n) => html.includes(n));
  comprobaciones.push({
    nombre: "Admin ve por URL datos de otra empresa",
    ok: ajenos.length === 0,
    detalle:
      ajenos.length > 0
        ? `Admin de ${cafeteria.def.nombre} ve trabajadores de ${retail.def.nombre}: ${ajenos.join(", ")}`
        : "Sin fuga entre empresas",
  });
  await adminCafe.context().close();

  // 4. Un admin genera (forzando el input) un local de otra empresa.
  const adminHotel = await entrar(browser, hotel.admin);
  await adminHotel.goto(`/dashboard/horarios?semana=${SEMANA}`);
  const antes = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM "Turno" WHERE "empresaId" = $1`,
    [retail.empresaId],
  );
  await adminHotel.locator('input[name="localId"]').evaluate(
    (el, id) => ((el as HTMLInputElement).value = id),
    norte.id,
  );
  await adminHotel.getByLabel("Semana (lunes)").fill(SEMANA);
  await adminHotel.getByRole("button", { name: "Generar horario" }).click();
  const error4 = formGenerar(adminHotel).locator("p.text-red-600");
  const bloqueado4 = await error4
    .waitFor({ timeout: 60_000 })
    .then(() => true)
    .catch(() => false);
  const despues = await query<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM "Turno" WHERE "empresaId" = $1`,
    [retail.empresaId],
  );
  comprobaciones.push({
    nombre: "Admin genera local de otra empresa",
    ok: bloqueado4 && antes[0].n === despues[0].n,
    detalle: `${bloqueado4 ? await error4.innerText() : "sin error"}; turnos de la otra empresa ${antes[0].n} → ${despues[0].n}`,
  });
  await adminHotel.context().close();

  // 5. Un empleado solo ve sus propios turnos y no entra en pantallas de gestión.
  const empleado = norte.empleados[0];
  const pageEmp = await entrar(browser, empleado);
  await pageEmp.goto(`/dashboard/horarios?semana=${SEMANA}`);
  await pageEmp.waitForLoadState("networkidle");
  const companeros = [];
  for (const e of norte.empleados.slice(1)) {
    if (await pageEmp.getByText(e.nombre).first().isVisible().catch(() => false)) {
      companeros.push(e.nombre);
    }
  }
  comprobaciones.push({
    nombre: "Empleado ve turnos de compañeros",
    ok: companeros.length === 0,
    detalle: companeros.length ? `Ve a: ${companeros.join(", ")}` : "Solo ve los suyos",
  });
  for (const ruta of ["/dashboard/equipo", "/dashboard/empleados", "/dashboard/managers"]) {
    await pageEmp.goto(ruta);
    await pageEmp.waitForLoadState("networkidle");
    const url = pageEmp.url();
    const fuera = !url.includes(ruta);
    const muestraOtros = await pageEmp
      .getByText(norte.empleados[1].nombre)
      .first()
      .isVisible()
      .catch(() => false);
    comprobaciones.push({
      nombre: `Empleado abre ${ruta}`,
      ok: fuera || !muestraOtros,
      detalle: fuera ? `Redirigido a ${url}` : muestraOtros ? "Entra y ve datos del equipo" : "Entra pero sin datos ajenos",
    });
  }
  await pageEmp.context().close();
});

test("Zonas horarias por local (LT-02)", async ({ browser }) => {
  test.setTimeout(300_000);
  const cadena = sembrados.get("H-zonas")!;
  const lima = cadena.locales.find((l) => l.nombre === "Lima Miraflores")!;
  const palmas = cadena.locales.find((l) => l.nombre === "Las Palmas")!;

  // 1. El admin (navegador en Madrid) ve Lima en hora de Lima y puede pasar a "Mi hora".
  const admin = await entrar(browser, cadena.admin);
  await admin.goto(`/dashboard/horarios?localId=${lima.id}&semana=${SEMANA}`);
  const enLocal = await rangosEnTablero(admin);
  const toggle = admin.getByRole("button", { name: "Mi hora" });
  const hayToggle = await toggle.isVisible().catch(() => false);
  let enMiHora: string[] = [];
  if (hayToggle) {
    await toggle.click();
    enMiHora = await rangosEnTablero(admin);
  }
  // Noviembre: Lima = Madrid − 6 h. 08:00–16:00 en Lima = 14:00–22:00 en Madrid.
  comprobaciones.push({
    nombre: "Admin: tablero de Lima en hora del local y en 'Mi hora'",
    ok: enLocal.includes("08:00 — 16:00") && hayToggle && enMiHora.includes("14:00 — 22:00"),
    detalle: `hora local: ${[...new Set(enLocal)].join(", ")} | mi hora: ${hayToggle ? [...new Set(enMiHora)].join(", ") : "sin selector"}`,
  });

  // 2. El manager de Lima no tiene selector: siempre hora de su local.
  const rocio = await entrar(browser, lima.gestor);
  await rocio.goto(`/dashboard/horarios?semana=${SEMANA}`);
  await rocio.waitForLoadState("networkidle");
  const toggleManager = await rocio
    .getByRole("button", { name: "Mi hora" })
    .isVisible()
    .catch(() => false);
  comprobaciones.push({
    nombre: "Manager de Lima sin selector 'Mi hora'",
    ok: !toggleManager,
    detalle: toggleManager ? "Ve el selector" : "Solo hora del local",
  });
  await rocio.context().close();

  // 3. El admin cambia Las Palmas de Canarias a Madrid: los turnos conservan su hora.
  const antes = await validarLocal({ localId: palmas.id, semana: SEMANA, horasExtra: false });
  await admin.goto(`/dashboard/locales/${palmas.id}`);
  await admin.getByLabel("Zona horaria del local").click();
  await admin.getByRole("option", { name: "España (península y Baleares)" }).click();
  const aviso = await admin
    .getByText(/Se ajustarán \d+ turnos?/)
    .innerText()
    .catch(() => "sin aviso");
  await admin.getByRole("button", { name: "Guardar cambios" }).click();
  const confirmacion = await admin
    .getByText(/Se ajustaron \d+ turnos?/)
    .innerText({ timeout: 60_000 })
    .catch(() => "sin confirmación");
  const [{ zonaHoraria }] = await query<{ zonaHoraria: string }>(
    `SELECT "zonaHoraria" FROM "Local" WHERE "id" = $1`,
    [palmas.id],
  );
  const despues = await validarLocal({ localId: palmas.id, semana: SEMANA, horasExtra: false });
  const sinBloque = despues.incidencias.filter((i) => i.regla === "TURNO_SIN_BLOQUE").length;
  comprobaciones.push({
    nombre: "Cambio de zona Canarias → Madrid conserva el horario",
    ok:
      zonaHoraria === "Europe/Madrid" &&
      sinBloque === 0 &&
      despues.turnos === antes.turnos &&
      despues.plazasCubiertas === antes.plazasCubiertas,
    detalle: `zona=${zonaHoraria}; ${aviso}; ${confirmacion}; turnos ${antes.turnos}→${despues.turnos}, cubiertas ${antes.plazasCubiertas}→${despues.plazasCubiertas}, sin bloque ${sinBloque}`,
  });
  await admin.context().close();
});
