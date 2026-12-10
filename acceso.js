
import { Router } from 'express';
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derivar = promisify(scrypt);
const huella = token => createHash('sha256').update(token).digest('hex');
const ochoHoras = 8 * 60 * 60 * 1000;
function exigir(valor, estado, mensaje) {
  if (!valor) throw Object.assign(new Error(mensaje), { estado });
}
export function tablasAcceso(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS acceso_cuentas (
    id INTEGER PRIMARY KEY, usuario TEXT NOT NULL COLLATE NOCASE UNIQUE, clave TEXT NOT NULL,
    rol TEXT NOT NULL, docenteId INTEGER UNIQUE REFERENCES aula_docentes(id) ON DELETE RESTRICT,
    intentos INTEGER NOT NULL DEFAULT 0, hasta INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS acceso_sesiones (
    huella TEXT PRIMARY KEY, cuenta INTEGER REFERENCES acceso_cuentas(id) ON DELETE CASCADE,
    estudiante INTEGER REFERENCES aula_estudiantes(id) ON DELETE CASCADE, vence INTEGER NOT NULL);`);
}
export async function proteger(clave,sal=randomBytes(16).toString('hex')) {
  return sal + ':' + (await derivar(clave,sal,64)).toString('hex');
}
function validarClave(clave) {
  exigir(typeof clave==='string' && clave.length>=8 && clave.length<=128,400,'Usa de 8 a 128 caracteres.');
}
async function coincide(clave,registro) {
  const base=registro?.clave ?? '0'.repeat(32)+':'+'0'.repeat(128);
  const valor=await proteger(typeof clave==='string' && clave.length<=128 ? clave : '',base.split(':')[0]);
  return timingSafeEqual(Buffer.from(base),Buffer.from(valor));
}
export async function crearCuenta(db,usuario,clave,rol,docenteId=null) {
  exigir(typeof usuario==='string' && /^[a-zA-Z0-9_.-]{3,40}$/.test(usuario),400,'Revisa el nombre de usuario.');
  validarClave(clave);
  const hash=await proteger(clave);
  if (rol==='docente') exigir(db.prepare('SELECT id FROM aula_docentes WHERE id=?').get(docenteId),400,'Selecciona un docente existente.');
  return db.prepare('INSERT INTO acceso_cuentas(usuario,clave,rol,docenteId) VALUES(?,?,?,?)').run(usuario,hash,rol,docenteId).lastInsertRowid;
}
export async function restablecer(db,id,clave) {
  validarClave(clave);
  const valor=await proteger(clave);
  exigir(db.prepare('UPDATE acceso_cuentas SET clave=?,intentos=0,hasta=0 WHERE id=?').run(valor,id).changes,404,'Cuenta no disponible.');
  db.prepare('DELETE FROM acceso_sesiones WHERE cuenta=?').run(id);
}
export function accesoAula(db) {
  tablasAcceso(db);
  const api=Router();
  const cuentas='SELECT c.id,c.usuario,c.rol,c.docenteId,d.nombre AS docenteNombre,c.hasta FROM acceso_cuentas c LEFT JOIN aula_docentes d ON d.id=c.docenteId';
  function publica(c) { const {hasta,...datos}=c; return {...datos,bloqueado:hasta>Date.now()}; }
  function leer(token) {
    return db.prepare("SELECT s.cuenta,s.estudiante AS estudianteId,c.docenteId,coalesce(c.rol,'estudiante') AS rol,coalesce(d.nombre,c.usuario,e.nombre) AS nombre,s.vence FROM acceso_sesiones s LEFT JOIN acceso_cuentas c ON c.id=s.cuenta LEFT JOIN aula_estudiantes e ON e.id=s.estudiante LEFT JOIN aula_docentes d ON d.id=c.docenteId WHERE s.huella=? AND s.vence>?").get(huella(token),Date.now());
  }
  function salida(s) {return {nombre:s.nombre,rol:s.rol,docenteId:s.docenteId,estudianteId:s.estudianteId,venceEn:new Date(s.vence).toISOString()};}
  function emitir(cuenta,estudiante) {
    const token=randomBytes(32).toString('hex');
    db.prepare('DELETE FROM acceso_sesiones WHERE vence<=?').run(Date.now());
    db.prepare('INSERT INTO acceso_sesiones VALUES(?,?,?,?)').run(huella(token),cuenta,estudiante,Date.now()+ochoHoras);
    return {...salida(leer(token)),token};
  }
  api.get('/auth/estudiantes',(_req,res)=>res.json(db.prepare('SELECT e.id,e.nombre,g.nombre AS grupoNombre FROM aula_estudiantes e JOIN aula_grupos g ON e.grupoId=g.id ORDER BY e.nombre').all()));
  api.post('/auth/estudiante',(req,res)=>{
    const id=req.body?.estudianteId;
    exigir(Number.isSafeInteger(id) && db.prepare('SELECT id FROM aula_estudiantes WHERE id=?').get(id),400,'Selecciona un estudiante.');
    res.json(emitir(null,id));
  });
  api.post('/auth/login',async(req,res)=>{
    const nombre=String(req.body?.usuario??'').trim();
    const inicial=db.prepare('SELECT * FROM acceso_cuentas WHERE usuario=?').get(nombre);
    const valida=await coincide(req.body?.clave,inicial);
    const c=db.prepare('SELECT * FROM acceso_cuentas WHERE usuario=?').get(nombre);
    if (!c || c.hasta>Date.now() || !valida || c.clave!==inicial?.clave) {
      if (c && c.hasta<=Date.now()) {
        const fallos=(c.hasta ? 0 : c.intentos)+1;
        db.prepare('UPDATE acceso_cuentas SET intentos=?,hasta=? WHERE id=?').run(fallos,fallos>=5 ? Date.now()+300000 : 0,c.id);
      }
      exigir(false,401,'Usuario o contraseña incorrectos.');
    }
    db.prepare('UPDATE acceso_cuentas SET intentos=0,hasta=0 WHERE id=?').run(c.id);
    res.json(emitir(c.id,null));
  });
  api.use((req,res,next)=>{
    req.token=req.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    req.sesion=req.token && leer(req.token);
    exigir(req.sesion,401,'Vuelve a ingresar.');
    next();
  });
  api.get('/auth/sesion',(req,res)=>res.json(salida(req.sesion)));
  api.post('/auth/logout',(req,res)=>{db.prepare('DELETE FROM acceso_sesiones WHERE huella=?').run(huella(req.token));res.sendStatus(204);});
  api.put('/auth/clave',async(req,res)=>{
    const id=req.sesion.cuenta;
    exigir(id,403,'Acceso exclusivo de cuentas con contraseña.');
    const c=db.prepare('SELECT clave FROM acceso_cuentas WHERE id=?').get(id);
    exigir(await coincide(req.body?.actual,c),400,'Contraseña actual incorrecta.');
    validarClave(req.body?.nueva);
    const nueva=await proteger(req.body.nueva);
    exigir(leer(req.token) && db.prepare('UPDATE acceso_cuentas SET clave=?,intentos=0,hasta=0 WHERE id=? AND clave=?').run(nueva,id,c.clave).changes,409,'La cuenta cambió. Vuelve a ingresar.');
    db.prepare('DELETE FROM acceso_sesiones WHERE cuenta=?').run(id);
    res.json(emitir(id,null));
  });
  api.use('/auth/usuarios',(req,res,next)=>{exigir(req.sesion.rol==='admin',403,'Se requiere administrador.');next();});
  api.get('/auth/usuarios',(_req,res)=>res.json(db.prepare(cuentas+" WHERE c.rol='docente' ORDER BY c.usuario").all().map(publica)));
  api.post('/auth/usuarios',async(req,res)=>{
    const {usuario,clave,docenteId}=req.body;
    const id=await crearCuenta(db,usuario,clave,'docente',docenteId);
    res.status(201).json(publica(db.prepare(cuentas+' WHERE c.id=?').get(id)));
  });
  api.use('/auth/usuarios/:id',(req,res,next)=>{exigir(db.prepare("SELECT id FROM acceso_cuentas WHERE rol='docente' AND id=?").get(req.params.id),404,'Cuenta docente no disponible.');next();});
  api.put('/auth/usuarios/:id/clave',async(req,res)=>{await restablecer(db,req.params.id,req.body.clave);res.json(publica(db.prepare(cuentas+' WHERE c.id=?').get(req.params.id)));});
  api.delete('/auth/usuarios/:id',(req,res)=>{db.prepare('DELETE FROM acceso_cuentas WHERE id=?').run(req.params.id);res.sendStatus(204);});
  api.use((err,req,res,next)=>res.status(err.estado || (err.code?.includes('SQLITE') ? 409 : 500)).json({error:err.estado ? err.message : 'No se pudo guardar la cuenta.'}));
  return api;
}
