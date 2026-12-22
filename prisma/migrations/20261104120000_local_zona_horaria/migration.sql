-- Zona horaria por local (LT-02). Los locales existentes quedan en Madrid.
ALTER TABLE "Local" ADD COLUMN "zonaHoraria" TEXT NOT NULL DEFAULT 'Europe/Madrid';

-- La semana de solicitudes y overrides pasa a guardarse como medianoche UTC de
-- la fecha (antes: medianoche en la zona del servidor que la escribió, p. ej.
-- 23:00 UTC del domingo en un servidor en Madrid). Redondear al día más cercano
-- vale para cualquier zona entre UTC-12 y UTC+12.
UPDATE "SolicitudDisponibilidad"
   SET "semanaInicio" = date_trunc('day', "semanaInicio" + interval '12 hours');
UPDATE "DisponibilidadSemana"
   SET "semanaInicio" = date_trunc('day', "semanaInicio" + interval '12 hours');
