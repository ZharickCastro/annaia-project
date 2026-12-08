import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { crearCuenta, tablasAcceso } from './acceso.js';
import { rutasAula } from './gestion-aula.js';

const db = new DatabaseSync(fileURLToPath(new URL('./anna.db.demo', import.meta.url)));
try {
  db.exec('BEGIN IMMEDIATE');
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='demo_preparada'").get()) {
    rutasAula(db);
    tablasAcceso(db);
    const ahora = new Date().toISOString();
    function insertar(tabla, datos) {
      const fila = { ...datos, creadoEn: ahora, actualizadoEn: ahora };
      const campos = Object.keys(fila);
      const marcas = campos.map(() => '?').join(', ');
      return Number(db.prepare('INSERT INTO aula_' + tabla + ' (' + campos.join(', ') + ') VALUES (' + marcas + ')').run(...Object.values(fila)).lastInsertRowid);
    }
    const escuelaId = insertar('escuelas', { nombre: 'Escuela del Sol', municipio: 'Uribia', rancheria: 'Aula de muestra' });
    const docenteId = insertar('docentes', { nombre: 'Luz Aula', documento: 'DEMO-D1', especialidad: 'Ciencias', escuelaId });
    const grupoId = insertar('grupos', { nombre: 'Sexto A', jornada: 'Mañana', anio: 2026, escuelaId, docenteId });
    const estudianteId = insertar('estudiantes', { nombre: 'Ana Aula', documento: 'DEMO-E1', grupoId });
    const materiaId = insertar('materias', { nombre: 'Ciencias', descripcion: 'Agua, ambiente y territorio' });
    insertar('tareas', { titulo: 'Explorar el agua', descripcion: 'Consulta a Anna sobre el agua y anota una fuente.', fechaEntrega: '2026-12-15', estado: 'Pendiente', estudianteId, materiaId, docenteId });
    await crearCuenta(db, 'docente.demo', 'AnnaAula2026', 'docente', docenteId);
    db.exec('CREATE TABLE demo_preparada (version INTEGER PRIMARY KEY)');
  }
  db.exec('COMMIT');
  console.log('Base de demostración lista: anna.db.demo');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
} finally {
  db.close();
}
