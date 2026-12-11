import { DatabaseSync } from 'node:sqlite';
import { crearCuenta, restablecer, tablasAcceso } from './acceso.js';
import { rutasAula } from './gestion-aula.js';

const [accion,usuario,clave] = process.argv.slice(2);
const db = new DatabaseSync(process.env.DB_PATH || 'anna.db');
try {
  rutasAula(db);
  tablasAcceso(db);
  if (accion === 'crear-admin') {
    await crearCuenta(db,usuario,clave,'admin');
  } else if (accion === 'restablecer' && usuario) {
    const cuenta = db.prepare('SELECT id FROM acceso_cuentas WHERE usuario=?').get(usuario);
    if (!cuenta) throw new Error('No existe esa cuenta.');
    await restablecer(db,cuenta.id,clave);
  } else if (accion === 'listar') {
    console.table(db.prepare('SELECT usuario, rol FROM acceso_cuentas ORDER BY usuario').all());
  } else throw new Error('Uso: node cuentas.js listar o crear-admin|restablecer <usuario> <clave>');
  if (accion !== 'listar') console.log('Cuenta actualizada.');
} catch (error) { console.error(error.message); process.exitCode=1; }
finally { db.close(); }
