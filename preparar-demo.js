import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { crearCuenta, proteger, tablasAcceso } from './acceso.js';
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
  if (!db.prepare('SELECT 1 FROM demo_preparada WHERE version=2').get()) {
    const materias = [
      ['Matemáticas', 'Números, fracciones y geometría'],
      ['Ciencias Naturales', 'Seres vivos, agua y energía'],
      ['Español y Literatura', 'Lectura, escritura y gramática'],
      ['Cultura Wayúu', 'Historia, lengua y tradiciones'],
      ['Historia', 'Colombia y el mundo'],
      ['Geografía', 'Mapas, climas y regiones'],
    ];
    const fecha = new Date().toISOString();
    const existe = db.prepare('SELECT id FROM aula_materias WHERE nombre=? COLLATE NOCASE');
    if (!existe.get('Ciencias Naturales')) {
      db.prepare('UPDATE aula_materias SET nombre=?, descripcion=?, actualizadoEn=? WHERE nombre=? AND descripcion=?')
        .run(...materias[1], fecha, 'Ciencias', 'Agua, ambiente y territorio');
    }
    const alta = db.prepare('INSERT INTO aula_materias(nombre,descripcion,creadoEn,actualizadoEn) VALUES(?,?,?,?)');
    for (const [nombre, descripcion] of materias) {
      if (!existe.get(nombre)) alta.run(nombre, descripcion, fecha, fecha);
    }
    const claveDemo = await proteger('admin');
    db.prepare('INSERT INTO acceso_cuentas(usuario,clave,rol) VALUES(?,?,?)').run('admin', claveDemo, 'admin');
    db.prepare('INSERT INTO demo_preparada(version) VALUES(2)').run();
  }
  db.exec('COMMIT');
  console.log('Base de demostración lista: anna.db.demo');
} catch (error) {
  db.exec('ROLLBACK');
  throw error;
} finally {
  db.close();
}
