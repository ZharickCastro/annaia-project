import { Router } from 'express';

const modulos = {
  escuelas: {
    campos: ['nombre', 'municipio', 'rancheria'],
    opcionales: ['rancheria'],
  },
  docentes: {
    campos: ['nombre', 'documento', 'telefono', 'especialidad', 'escuelaId'],
    opcionales: ['telefono', 'especialidad'],
    relaciones: { escuelaId: 'escuelas' },
  },
  grupos: {
    campos: ['nombre', 'jornada', 'anio', 'escuelaId', 'docenteId'],
    relaciones: { escuelaId: 'escuelas', docenteId: 'docentes' },
  },
  estudiantes: {
    campos: ['nombre', 'documento', 'fechaNacimiento', 'acudiente', 'grupoId'],
    opcionales: ['fechaNacimiento', 'acudiente'],
    relaciones: { grupoId: 'grupos' },
  },
  materias: {
    campos: ['nombre', 'descripcion'],
    opcionales: ['descripcion'],
  },
  tareas: {
    campos: ['titulo', 'descripcion', 'fechaEntrega', 'estado', 'nota', 'estudianteId', 'materiaId', 'docenteId'],
    opcionales: ['descripcion', 'nota'],
    relaciones: { estudianteId: 'estudiantes', materiaId: 'materias', docenteId: 'docentes' },
  },
  consultas: {
    campos: ['pregunta', 'estudianteId'],
    relaciones: { estudianteId: 'estudiantes' },
  },
};

function error(estado, mensaje) {
  return Object.assign(new Error(mensaje), { estado });
}

function entero(valor) {
  return Number.isSafeInteger(valor) && valor > 0;
}

function fechaValida(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(valor + 'T00:00:00Z');
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().startsWith(valor);
}

function validar(campo, valor, opcional) {
  if (valor == null || (typeof valor === 'string' && !valor.trim())) {
    if (opcional) return null;
    throw error(400, 'El campo ' + campo + ' es obligatorio.');
  }
  if (campo.endsWith('Id') || campo === 'anio') {
    if (!entero(valor)) throw error(400, 'Revisa el valor de ' + campo + '.');
    return valor;
  }
  if (campo === 'nota') {
    if (!Number.isFinite(valor) || valor < 0 || valor > 5) throw error(400, 'La nota debe estar entre 0 y 5.');
    return valor;
  }
  if (typeof valor !== 'string') throw error(400, 'Se esperaba texto en ' + campo + '.');
  const texto = valor.trim();
  if (campo === 'pregunta' && texto.length > 1000) throw error(400, 'La pregunta admite hasta 1000 caracteres.');
  if (campo.startsWith('fecha') && !fechaValida(texto)) throw error(400, 'Ingresa una fecha válida en formato AAAA-MM-DD.');
  if (campo === 'estado' && !['Pendiente','Entregada','Revisada'].includes(texto)) throw error(400, 'Selecciona un estado válido.');
  if (campo === 'jornada' && !['Mañana','Tarde','Única'].includes(texto)) throw error(400, 'Selecciona una jornada válida.');
  return texto;
}

function crearTabla(db, nombre, modulo) {
  const columnas = modulo.campos.map(campo => {
    const destino = modulo.relaciones?.[campo];
    const tipo = destino || campo === 'anio' ? 'INTEGER' : campo === 'nota' ? 'REAL' : 'TEXT';
    const requerido = modulo.opcionales?.includes(campo) ? '' : ' NOT NULL';
    const relacion = destino ? ' REFERENCES aula_' + destino + '(id) ON DELETE RESTRICT' : '';
    return campo + ' ' + tipo + requerido + relacion;
  });
  if (nombre === 'consultas') columnas.push('respuesta TEXT NOT NULL', 'fuentes TEXT NOT NULL');
  db.exec(`CREATE TABLE IF NOT EXISTS aula_${nombre} (
    id INTEGER PRIMARY KEY AUTOINCREMENT, ${columnas.join(', ')}, creadoEn TEXT NOT NULL, actualizadoEn TEXT NOT NULL)`);
}

function consultaLectura(nombre, relaciones) {
  let tablas = ' FROM aula_' + nombre + ' AS registro';
  const columnas = ['registro.*'];
  for (const [campo, destino] of Object.entries(relaciones)) {
    tablas += ` JOIN aula_${destino} ON aula_${destino}.id = registro.${campo}`;
    columnas.push(`aula_${destino}.nombre AS ${campo.slice(0, -2)}Nombre`);
  }
  return 'SELECT ' + columnas.join(', ') + tablas;
}

function mostrar(fila) {
  if (fila?.fuentes !== undefined) return { ...fila, fuentes: JSON.parse(fila.fuentes) };
  return fila;
}

export function rutasAula(db, preguntarAnna) {
  const api = Router();
  db.exec('PRAGMA foreign_keys=ON');
  for (const [nombre, modulo] of Object.entries(modulos)) {
    crearTabla(db, nombre, modulo);
    const tabla = 'aula_' + nombre;
    const ruta = '/' + nombre;
    const relaciones = modulo.relaciones || {};
    const lectura = consultaLectura(nombre, relaciones);
    const detalle = db.prepare(lectura + ' WHERE registro.id = ?');

    function obtener(id) {
      const fila = detalle.get(id);
      if (!fila) throw error(404, 'El registro solicitado ya no está disponible.');
      return mostrar(fila);
    }

    api.use(ruta, (req,res,next) => {
      if (req.sesion?.rol === 'estudiante') {
        const lectura = ['GET','HEAD'].includes(req.method);
        const permitido = nombre === 'consultas' || (lectura && ['materias','tareas','estudiantes'].includes(nombre));
        if (!permitido) return res.status(403).json({error:'Se requiere un docente.'});
        if (!lectura && ['POST','PUT'].includes(req.method) && req.body?.estudianteId !== req.sesion.estudianteId)
          return res.status(403).json({error:'La consulta pertenece a otro estudiante.'});
      }
      next();
    });
    function propio(req,registro) {
      if (req.sesion?.rol === 'estudiante' && nombre !== 'materias' &&
          (nombre === 'estudiantes' ? registro.id : registro.estudianteId) !== req.sesion.estudianteId)
        throw error(403,'Registro de otro estudiante.');
      return registro;
    }
    api.get(ruta, (req, res) => {
      const criterios = [];
      const valores = [];
      for (const campo of Object.keys(relaciones)) {
        if (req.query[campo] !== undefined) {
          criterios.push('registro.' + campo + ' = ?');
          valores.push(Number(req.query[campo]));
        }
      }
      if (req.sesion?.rol === 'estudiante' && nombre !== 'materias') {
        criterios.push(nombre === 'estudiantes' ? 'registro.id=?' : 'registro.estudianteId=?');
        valores.push(req.sesion.estudianteId);
      }
      const condiciones = criterios.length ? ' WHERE ' + criterios.join(' AND ') : '';
      let filas = db.prepare(lectura + condiciones + ' ORDER BY registro.id DESC').all(...valores).map(mostrar);
      const q = String(req.query.q || '').trim().toLocaleLowerCase('es');
      if (q) filas = filas.filter(fila => Object.values(fila).some(v => v != null && String(v).toLocaleLowerCase('es').includes(q)));
      res.json(filas);
    });
    api.get(ruta + '/:id', (req, res) => res.json(propio(req,obtener(req.params.id))));

    async function guardar(req, res) {
      const id = req.params.id;
      const anterior = id ? propio(req,obtener(id)) : null;
      const datos = {};
      for (const campo of modulo.campos) {
        datos[campo] = validar(campo, req.body?.[campo], modulo.opcionales?.includes(campo));
      }
      for (const [campo, destino] of Object.entries(relaciones)) {
        if (!db.prepare('SELECT id FROM aula_' + destino + ' WHERE id=?').get(datos[campo])) {
          throw error(400, 'Selecciona un registro existente para ' + campo + '.');
        }
      }
      if (nombre === 'grupos' && !db.prepare('SELECT id FROM aula_docentes WHERE id=? AND escuelaId=?').get(datos.docenteId, datos.escuelaId)) {
        throw error(400, 'Selecciona un director de la misma escuela que el grupo.');
      }
      if (nombre === 'docentes' && id && db.prepare('SELECT id FROM aula_grupos WHERE docenteId=? AND escuelaId<>?').get(id,datos.escuelaId)) {
        throw error(409, 'Reasigna los grupos antes de cambiar al docente de escuela.');
      }
      if (nombre === 'consultas') {
        const resultado = anterior?.pregunta === datos.pregunta ? anterior : await preguntarAnna(datos.pregunta);
        datos.respuesta = resultado.respuesta;
        datos.fuentes = JSON.stringify(resultado.fuentes);
      }
      const ahora = new Date().toISOString();
      datos.actualizadoEn = ahora;
      if (id) {
        const cambios = Object.keys(datos).map(campo => campo + '=?').join(', ');
        const resultado = db.prepare(`UPDATE ${tabla} SET ${cambios} WHERE id=? AND actualizadoEn=?`).run(...Object.values(datos), id, anterior.actualizadoEn);
        if (!resultado.changes) throw error(409,'El registro cambió durante la operación. Vuelve a abrirlo.');
        return res.json(obtener(id));
      }
      datos.creadoEn = ahora;
      const campos = Object.keys(datos).join(', ');
      const marcas = Object.keys(datos).map(() => '?').join(', ');
      const resultado = db.prepare(`INSERT INTO ${tabla} (${campos}) VALUES (${marcas})`).run(...Object.values(datos));
      res.status(201).json(obtener(resultado.lastInsertRowid));
    }

    api.post(ruta, guardar);
    api.put(ruta + '/:id', guardar);
    api.delete(ruta + '/:id', (req, res) => {
      propio(req,obtener(req.params.id));
      db.prepare('DELETE FROM ' + tabla + ' WHERE id=?').run(req.params.id);
      res.sendStatus(204);
    });
  }
  api.use((e, req, res, next) => {
    if (e.errcode === 787 || e.message?.includes('FOREIGN KEY constraint failed')) {
      return res.status(409).json({ error: 'Hay registros relacionados. Revisa las asociaciones antes de continuar.' });
    }
    res.status(e.estado || 500).json({ error: e.estado ? e.message : 'No se pudo completar la operación.' });
  });
  return api;
}
