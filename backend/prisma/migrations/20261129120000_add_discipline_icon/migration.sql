-- Icono de la disciplina, elegido por el admin ("futbol", "voley", ...).
--
-- Columna nueva, nullable y aditiva: no toca ninguna fila existente. Las
-- disciplinas sin icono siguen mostrando el que el frontend deduce del nombre.
ALTER TABLE "disciplines" ADD COLUMN "icon" TEXT;
