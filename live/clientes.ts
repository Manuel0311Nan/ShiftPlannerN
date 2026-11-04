/**
 * Clientes simulados para el live testing (ver docs/PLAN-live-testing.md).
 * Cada uno es una empresa realista de 10–15 usuarios: un admin, varios
 * managers y trabajadores a cargo de cada uno. Solo datos: el seed los crea y
 * el validador los usa como referencia.
 */

export type Dia =
  | "LUNES"
  | "MARTES"
  | "MIERCOLES"
  | "JUEVES"
  | "VIERNES"
  | "SABADO"
  | "DOMINGO";

export const DIAS: Dia[] = [
  "LUNES",
  "MARTES",
  "MIERCOLES",
  "JUEVES",
  "VIERNES",
  "SABADO",
  "DOMINGO",
];
const L_V: Dia[] = DIAS.slice(0, 5);
const L_S: Dia[] = DIAS.slice(0, 6);
const TODOS: Dia[] = DIAS;
const FINDE: Dia[] = ["SABADO", "DOMINGO"];

export type BloqueDef = {
  dias: Dia[];
  nombre: string;
  inicio: string;
  fin: string;
  personas: number;
};

export type FranjaDef = { dias: Dia[]; inicio: string; fin: string };

export type CondicionDef = { tipo: "APERTURA" | "CIERRE" | "PARTIDO"; minimo: number };

export type EmpleadoDef = {
  nombre: string;
  horas: number;
  diasLibres: number;
  disponibilidad: FranjaDef[];
  condiciones?: CondicionDef[];
};

export type LocalDef = {
  nombre: string;
  /** Zona IANA del local. Por defecto, Europe/Madrid. */
  zona?: string;
  /** "admin" o el nombre de uno de los managers del cliente. */
  gestor: string;
  plantilla: BloqueDef[];
  empleados: EmpleadoDef[];
};

/** Estado previo que no sale del seed básico (escenario de cambios). */
export type ExtrasDef = {
  /** Turno puesto a mano antes de generar (metadata.origen = "manual"). */
  turnosManuales?: { empleado: string; dia: Dia; inicio: string; fin: string }[];
  /** Override de disponibilidad aceptado para la semana generada. */
  overrides?: { empleado: string; franjas: FranjaDef[] }[];
};

export type ClienteDef = {
  clave: string;
  nombre: string;
  descripcion: string;
  managers: string[];
  locales: LocalDef[];
  /** Generar con "Permitir horas extra" marcado. */
  horasExtra?: boolean;
  extras?: ExtrasDef;
};

const emp = (
  nombre: string,
  horas: number,
  diasLibres: number,
  disponibilidad: FranjaDef[],
  condiciones?: CondicionDef[],
): EmpleadoDef => ({ nombre, horas, diasLibres, disponibilidad, condiciones });

export const CLIENTES: ClienteDef[] = [
  {
    clave: "A-cafeteria",
    nombre: "Cafeteria Aroma",
    descripcion: "Admin que gestiona su local + 1 manager. Caso feliz.",
    managers: ["Marta Estacion"],
    locales: [
      {
        nombre: "Aroma Centro",
        gestor: "admin",
        plantilla: [
          { dias: L_S, nombre: "Mañana", inicio: "07:00", fin: "15:00", personas: 1 },
          { dias: L_S, nombre: "Tarde", inicio: "15:00", fin: "22:00", personas: 1 },
          { dias: ["DOMINGO"], nombre: "Domingo", inicio: "08:00", fin: "14:00", personas: 1 },
        ],
        empleados: [
          emp("Lucia Barista", 40, 2, [{ dias: TODOS, inicio: "07:00", fin: "22:00" }]),
          emp("Pablo Mañanas", 30, 2, [{ dias: L_S, inicio: "07:00", fin: "15:00" }]),
          emp("Irene Tardes", 20, 3, [{ dias: TODOS, inicio: "15:00", fin: "22:00" }]),
          emp("Oscar Finde", 16, 4, [{ dias: FINDE, inicio: "07:00", fin: "22:00" }]),
        ],
      },
      {
        nombre: "Aroma Estacion",
        gestor: "Marta Estacion",
        plantilla: [
          { dias: L_V, nombre: "Mañana", inicio: "06:00", fin: "14:00", personas: 2 },
          { dias: L_V, nombre: "Tarde", inicio: "14:00", fin: "21:00", personas: 1 },
          { dias: ["SABADO"], nombre: "Sabado", inicio: "07:00", fin: "14:00", personas: 1 },
        ],
        empleados: [
          emp("Nuria Temprano", 40, 2, [{ dias: L_S, inicio: "06:00", fin: "21:00" }]),
          emp("Hugo Temprano", 40, 2, [{ dias: L_S, inicio: "06:00", fin: "14:00" }]),
          emp("Sara Media", 24, 3, [{ dias: L_V, inicio: "06:00", fin: "21:00" }]),
          emp("Teo Tarde", 28, 3, [{ dias: L_V, inicio: "14:00", fin: "21:00" }]),
          emp("Alba Comodin", 16, 4, [{ dias: L_S, inicio: "06:00", fin: "21:00" }]),
        ],
      },
    ],
  },
  {
    clave: "B-retail",
    nombre: "Moda Retail",
    descripcion: "Admin sin local + 3 managers (3 tiendas). Contratos 20/30/40h.",
    managers: ["Rosa Norte", "Diego Sur", "Elena Outlet"],
    locales: [
      {
        nombre: "Tienda Norte",
        gestor: "Rosa Norte",
        plantilla: [
          { dias: L_S, nombre: "Mañana", inicio: "10:00", fin: "14:00", personas: 2 },
          { dias: L_S, nombre: "Tarde", inicio: "17:00", fin: "21:00", personas: 2 },
        ],
        empleados: [
          emp("Ana Norte", 40, 1, [{ dias: L_S, inicio: "10:00", fin: "21:00" }]),
          emp("Bruno Norte", 30, 2, [{ dias: L_S, inicio: "10:00", fin: "21:00" }]),
          emp("Carla Norte", 20, 2, [{ dias: L_S, inicio: "17:00", fin: "21:00" }]),
          emp("Dani Norte", 20, 3, [{ dias: L_S, inicio: "10:00", fin: "14:00" }]),
        ],
      },
      {
        nombre: "Tienda Sur",
        gestor: "Diego Sur",
        plantilla: [
          { dias: L_S, nombre: "Mañana", inicio: "10:00", fin: "14:00", personas: 1 },
          { dias: L_S, nombre: "Tarde", inicio: "17:00", fin: "21:00", personas: 2 },
        ],
        empleados: [
          emp("Eva Sur", 30, 2, [{ dias: L_S, inicio: "10:00", fin: "21:00" }]),
          emp("Fran Sur", 20, 2, [{ dias: L_S, inicio: "10:00", fin: "21:00" }]),
          emp("Gema Sur", 20, 2, [{ dias: L_S, inicio: "17:00", fin: "21:00" }]),
          emp("Ivan Sur", 12, 4, [{ dias: ["VIERNES", "SABADO"], inicio: "10:00", fin: "21:00" }]),
        ],
      },
      {
        nombre: "Outlet",
        gestor: "Elena Outlet",
        plantilla: [
          { dias: TODOS, nombre: "Mañana", inicio: "10:00", fin: "16:00", personas: 1 },
          { dias: TODOS, nombre: "Tarde", inicio: "16:00", fin: "22:00", personas: 1 },
        ],
        empleados: [
          emp("Jon Outlet", 40, 2, [{ dias: TODOS, inicio: "10:00", fin: "22:00" }]),
          emp("Kira Outlet", 30, 2, [{ dias: TODOS, inicio: "10:00", fin: "22:00" }]),
          emp("Leo Outlet", 20, 3, [{ dias: TODOS, inicio: "16:00", fin: "22:00" }]),
        ],
      },
    ],
  },
  {
    clave: "C-restaurante",
    nombre: "Restaurante La Brasa",
    descripcion: "7 días, partidos, refuerzo solapado y condiciones mínimas.",
    managers: ["Pilar Sala", "Ramon Cocina"],
    locales: [
      {
        nombre: "La Brasa Sala",
        gestor: "Pilar Sala",
        plantilla: [
          { dias: TODOS, nombre: "Comidas", inicio: "12:00", fin: "16:00", personas: 2 },
          { dias: TODOS, nombre: "Refuerzo", inicio: "13:00", fin: "15:30", personas: 1 },
          { dias: TODOS, nombre: "Cenas", inicio: "20:00", fin: "23:30", personas: 2 },
        ],
        empleados: [
          emp("Marcos Sala", 40, 2, [{ dias: TODOS, inicio: "12:00", fin: "23:30" }], [
            { tipo: "PARTIDO", minimo: 2 },
          ]),
          emp("Noelia Sala", 30, 2, [{ dias: TODOS, inicio: "12:00", fin: "23:30" }], [
            { tipo: "CIERRE", minimo: 3 },
          ]),
          emp("Oriol Sala", 20, 2, [{ dias: TODOS, inicio: "12:00", fin: "16:00" }]),
          emp("Paula Sala", 25, 2, [{ dias: TODOS, inicio: "20:00", fin: "23:30" }]),
          emp("Quim Sala", 15, 4, [{ dias: TODOS, inicio: "12:00", fin: "23:30" }]),
        ],
      },
      {
        nombre: "La Brasa Cocina",
        gestor: "Ramon Cocina",
        plantilla: [
          { dias: TODOS, nombre: "Apertura", inicio: "10:00", fin: "16:00", personas: 2 },
          { dias: TODOS, nombre: "Cierre", inicio: "19:00", fin: "23:30", personas: 2 },
        ],
        empleados: [
          emp("Raquel Cocina", 40, 2, [{ dias: TODOS, inicio: "10:00", fin: "23:30" }], [
            { tipo: "APERTURA", minimo: 2 },
            { tipo: "CIERRE", minimo: 2 },
          ]),
          emp("Sergio Cocina", 40, 2, [{ dias: TODOS, inicio: "10:00", fin: "23:30" }]),
          emp("Tania Cocina", 30, 2, [{ dias: TODOS, inicio: "10:00", fin: "16:00" }]),
          emp("Unai Cocina", 30, 2, [{ dias: TODOS, inicio: "19:00", fin: "23:30" }]),
          emp("Vera Cocina", 20, 3, [{ dias: TODOS, inicio: "10:00", fin: "23:30" }], [
            { tipo: "PARTIDO", minimo: 1 },
          ]),
        ],
      },
    ],
  },
  {
    clave: "D-escasez",
    nombre: "Logistica Falta",
    descripcion: "Demanda muy por encima de la plantilla; contratos y condiciones imposibles.",
    managers: ["Xavi Almacen"],
    locales: [
      {
        nombre: "Almacen Central",
        gestor: "Xavi Almacen",
        plantilla: [
          { dias: TODOS, nombre: "Mañana", inicio: "08:00", fin: "16:00", personas: 3 },
          { dias: TODOS, nombre: "Tarde", inicio: "16:00", fin: "23:30", personas: 3 },
        ],
        empleados: [
          emp("Yago Poco", 40, 2, [{ dias: ["LUNES", "MARTES"], inicio: "08:00", fin: "16:00" }]),
          emp("Zoe Poco", 40, 2, [{ dias: ["MIERCOLES"], inicio: "08:00", fin: "23:30" }]),
          emp("Adri Mañana", 40, 2, [{ dias: TODOS, inicio: "08:00", fin: "16:00" }], [
            { tipo: "CIERRE", minimo: 3 },
          ]),
          emp("Bea Tarde", 40, 2, [{ dias: TODOS, inicio: "16:00", fin: "23:30" }], [
            { tipo: "APERTURA", minimo: 2 },
          ]),
          emp("Ciro Partido", 30, 2, [{ dias: L_V, inicio: "08:00", fin: "23:30" }], [
            { tipo: "PARTIDO", minimo: 5 },
          ]),
          emp("Dora Corta", 10, 5, [{ dias: TODOS, inicio: "08:00", fin: "23:30" }]),
          emp("Edu Sin Dispo", 20, 2, []),
          emp("Fe Finde", 16, 5, [{ dias: FINDE, inicio: "08:00", fin: "23:30" }]),
        ],
      },
    ],
  },
  {
    clave: "E-clinica",
    nombre: "Clinica San Rafael",
    descripcion: "24h. La noche se modela 00:00–07:00 porque 23:00–07:00 no se puede crear.",
    managers: ["Gloria Urgencias", "Hector Planta"],
    locales: [
      {
        nombre: "Urgencias",
        gestor: "Gloria Urgencias",
        plantilla: [
          { dias: TODOS, nombre: "Noche", inicio: "00:00", fin: "07:00", personas: 1 },
          { dias: TODOS, nombre: "Mañana", inicio: "07:00", fin: "15:00", personas: 2 },
          { dias: TODOS, nombre: "Tarde", inicio: "15:00", fin: "23:00", personas: 1 },
        ],
        empleados: [
          emp("Ines Enfermera", 40, 2, [{ dias: TODOS, inicio: "00:00", fin: "23:00" }]),
          emp("Javi Enfermero", 40, 2, [{ dias: TODOS, inicio: "07:00", fin: "23:00" }]),
          emp("Laia Noches", 35, 2, [{ dias: TODOS, inicio: "00:00", fin: "07:00" }]),
          emp("Manu Mañanas", 40, 2, [{ dias: TODOS, inicio: "07:00", fin: "15:00" }]),
          emp("Nora Tardes", 32, 3, [{ dias: TODOS, inicio: "15:00", fin: "23:00" }]),
        ],
      },
      {
        nombre: "Planta 2",
        gestor: "Hector Planta",
        plantilla: [
          { dias: TODOS, nombre: "Mañana", inicio: "08:00", fin: "15:00", personas: 1 },
          { dias: TODOS, nombre: "Tarde", inicio: "15:00", fin: "22:00", personas: 1 },
        ],
        empleados: [
          emp("Olga Planta", 35, 2, [{ dias: TODOS, inicio: "08:00", fin: "22:00" }]),
          emp("Pere Planta", 35, 2, [{ dias: TODOS, inicio: "08:00", fin: "22:00" }]),
          emp("Rita Planta", 21, 4, [{ dias: TODOS, inicio: "08:00", fin: "22:00" }]),
          emp("Saul Planta", 14, 5, [{ dias: FINDE, inicio: "08:00", fin: "22:00" }]),
        ],
      },
    ],
  },
  {
    clave: "F-cambios",
    nombre: "Panaderia Cambios",
    descripcion: "Turnos manuales previos, override semanal aceptado y regeneración.",
    managers: ["Lola Obrador"],
    locales: [
      {
        nombre: "Tienda Pan",
        gestor: "admin",
        plantilla: [
          { dias: L_S, nombre: "Mañana", inicio: "07:00", fin: "14:00", personas: 1 },
          { dias: L_S, nombre: "Tarde", inicio: "14:00", fin: "20:00", personas: 1 },
        ],
        empleados: [
          emp("Gabi Pan", 35, 2, [{ dias: L_S, inicio: "07:00", fin: "20:00" }]),
          emp("Hana Pan", 30, 2, [{ dias: L_S, inicio: "07:00", fin: "20:00" }]),
          emp("Igor Pan", 20, 3, [{ dias: L_S, inicio: "07:00", fin: "20:00" }]),
          emp("Julia Pan", 12, 4, [{ dias: L_S, inicio: "14:00", fin: "20:00" }]),
        ],
      },
      {
        nombre: "Obrador",
        gestor: "Lola Obrador",
        plantilla: [
          { dias: L_S, nombre: "Hornada", inicio: "04:00", fin: "11:00", personas: 2 },
        ],
        empleados: [
          emp("Kevin Horno", 35, 2, [{ dias: L_S, inicio: "04:00", fin: "11:00" }]),
          emp("Luz Horno", 35, 2, [{ dias: L_S, inicio: "04:00", fin: "11:00" }]),
          emp("Mario Horno", 14, 4, [{ dias: L_S, inicio: "04:00", fin: "11:00" }]),
          emp("Nico Horno", 14, 4, [{ dias: L_S, inicio: "04:00", fin: "11:00" }]),
        ],
      },
    ],
    extras: {
      turnosManuales: [
        // Solapa con "Mañana" del lunes: el motor no debería darle otro turno ese rato.
        { empleado: "Gabi Pan", dia: "LUNES", inicio: "09:00", fin: "13:00" },
        // Cubre exactamente "Hornada" del martes con una persona.
        { empleado: "Kevin Horno", dia: "MARTES", inicio: "04:00", fin: "11:00" },
      ],
      overrides: [
        // Esta semana Hana solo puede martes por la tarde (solicitud aceptada).
        { empleado: "Hana Pan", franjas: [{ dias: ["MARTES"], inicio: "14:00", fin: "20:00" }] },
      ],
    },
  },
  {
    clave: "G-escala",
    nombre: "Hotel Gran Escala",
    descripcion: "1 local, 13 trabajadores, 7 días × 4 bloques × 3 personas.",
    managers: ["Ulises Recepcion"],
    horasExtra: true,
    locales: [
      {
        nombre: "Recepcion y Pisos",
        gestor: "Ulises Recepcion",
        plantilla: [
          { dias: TODOS, nombre: "Mañana", inicio: "06:00", fin: "12:00", personas: 3 },
          { dias: TODOS, nombre: "Refuerzo", inicio: "11:00", fin: "15:00", personas: 2 },
          { dias: TODOS, nombre: "Tarde", inicio: "12:00", fin: "18:00", personas: 3 },
          { dias: TODOS, nombre: "Noche", inicio: "18:00", fin: "23:59", personas: 3 },
        ],
        empleados: [
          emp("H01 Alicia", 40, 2, [{ dias: TODOS, inicio: "06:00", fin: "23:59" }], [
            { tipo: "APERTURA", minimo: 2 },
          ]),
          emp("H02 Benito", 40, 2, [{ dias: TODOS, inicio: "06:00", fin: "23:59" }], [
            { tipo: "CIERRE", minimo: 2 },
          ]),
          emp("H03 Celia", 40, 2, [{ dias: TODOS, inicio: "06:00", fin: "23:59" }], [
            { tipo: "PARTIDO", minimo: 1 },
          ]),
          emp("H04 Dario", 40, 2, [{ dias: TODOS, inicio: "06:00", fin: "18:00" }]),
          emp("H05 Ester", 36, 2, [{ dias: TODOS, inicio: "12:00", fin: "23:59" }]),
          emp("H06 Felix", 36, 2, [{ dias: TODOS, inicio: "06:00", fin: "23:59" }]),
          emp("H07 Gala", 30, 2, [{ dias: TODOS, inicio: "06:00", fin: "15:00" }]),
          emp("H08 Hugo", 30, 2, [{ dias: TODOS, inicio: "18:00", fin: "23:59" }]),
          emp("H09 Ines", 30, 3, [{ dias: TODOS, inicio: "06:00", fin: "23:59" }]),
          emp("H10 Jaime", 24, 3, [{ dias: TODOS, inicio: "06:00", fin: "23:59" }]),
          emp("H11 Karen", 24, 3, [{ dias: L_V, inicio: "06:00", fin: "23:59" }]),
          emp("H12 Lucas", 20, 4, [{ dias: TODOS, inicio: "11:00", fin: "18:00" }]),
          emp("H13 Mila", 16, 5, [{ dias: FINDE, inicio: "06:00", fin: "23:59" }]),
        ],
      },
    ],
  },
  {
    clave: "H-zonas",
    nombre: "Cadena Atlantica",
    descripcion: "Locales en Canarias y en Lima: zona horaria por local (LT-02).",
    managers: ["Rocio Lima"],
    locales: [
      {
        nombre: "Las Palmas",
        zona: "Atlantic/Canary",
        gestor: "admin",
        plantilla: [
          { dias: L_S, nombre: "Mañana", inicio: "08:00", fin: "15:00", personas: 1 },
          { dias: L_S, nombre: "Tarde", inicio: "15:00", fin: "22:00", personas: 1 },
        ],
        empleados: [
          emp("Ayoze Palmas", 35, 2, [{ dias: L_S, inicio: "08:00", fin: "22:00" }]),
          emp("Nayra Palmas", 35, 2, [{ dias: L_S, inicio: "08:00", fin: "22:00" }]),
          emp("Tino Palmas", 14, 4, [{ dias: L_S, inicio: "08:00", fin: "22:00" }]),
        ],
      },
      {
        nombre: "Lima Miraflores",
        zona: "America/Lima",
        gestor: "Rocio Lima",
        plantilla: [
          { dias: L_S, nombre: "Mañana", inicio: "08:00", fin: "16:00", personas: 1 },
          // Cierre tarde en Lima: en Madrid ya es el día siguiente.
          { dias: L_S, nombre: "Noche", inicio: "18:00", fin: "23:30", personas: 1 },
        ],
        empleados: [
          emp("Quispe Lima", 40, 2, [{ dias: L_S, inicio: "08:00", fin: "23:30" }]),
          emp("Mamani Lima", 32, 2, [{ dias: L_S, inicio: "08:00", fin: "23:30" }]),
          emp("Flores Lima", 22, 3, [{ dias: L_S, inicio: "18:00", fin: "23:30" }]),
          emp("Huaman Lima", 16, 4, [{ dias: L_S, inicio: "08:00", fin: "16:00" }]),
        ],
      },
    ],
  },
];
