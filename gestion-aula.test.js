import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { DatabaseSync } from 'node:sqlite';
import express from 'express';
import { rutasAula } from './gestion-aula.js';

test('Contrato de Android para los siete módulos', async t => {
  const db = new DatabaseSync(':memory:');
  const app = express();
  app.use(express.json());
  app.use('/api/v1', rutasAula(db, async pregunta => ({
    respuesta: 'Respuesta de prueba a ' + pregunta, fuentes: ['Agua'],
  })));
  const servidor = app.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  t.after(async () => {
    await new Promise(resolve => servidor.close(resolve));
    db.close();
  });
  async function api(metodo, ruta, esperado, datos) {
    const respuesta = await fetch('http://127.0.0.1:' + servidor.address().port + '/api/v1/' + ruta, {
      method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos),
    });
    assert.equal(respuesta.status, esperado, metodo + ' ' + ruta);
    if (esperado !== 204) return respuesta.json();
  }
  const registros = {
    escuelas: { nombre:'Escuela del ejemplo', municipio:'Uribia', rancheria:'Norte' },
    docentes: { nombre:'Docente de prueba', documento:'D01', escuelaId:1 },
    grupos: { nombre:'Séptimo A', jornada:'Mañana', anio:2026, escuelaId:1, docenteId:1 },
    estudiantes: { nombre:'Estudiante de prueba', documento:'E01', grupoId:1 },
    materias: { nombre:'Ciencias' },
    tareas: { titulo:'Investigar el agua', fechaEntrega:'2026-12-04', estado:'Pendiente', estudianteId:1, materiaId:1, docenteId:1 },
    consultas: { pregunta:'¿Qué es el agua?', estudianteId:1 },
  };
  for (const [modulo, datos] of Object.entries(registros)) {
    await t.test('Alta, listado, búsqueda, detalle y edición de ' + modulo, async () => {
      const creado = await api('POST',modulo,201,datos);
      assert.equal(creado.id,1);
      assert.ok(creado.creadoEn);
      if (modulo === 'consultas') assert.deepEqual(creado.fuentes,['Agua']);
      assert.equal((await api('GET', modulo,200)).length,1);
      assert.equal((await api('GET', modulo+'?q=inexistente',200)).length,0);
      const campo = Object.keys(datos)[0];
      assert.equal((await api('GET', modulo+'?q='+encodeURIComponent(datos[campo]),200)).length,1);
      assert.deepEqual(await api('GET',modulo+'/1',200),creado);
      const editado = await api('PUT',modulo+'/1',200,{...datos,[campo]:datos[campo]+' (editado)'});
      assert.equal(editado[campo],datos[campo]+' (editado)');
      if (modulo === 'consultas') assert.ok(editado.respuesta.includes('(editado)'));
    });
  }
  await t.test('Relaciones, validación y borrado protegido', async () => {
    assert.equal((await api('GET','tareas?materiaId=1',200))[0].estudianteNombre,'Estudiante de prueba (editado)');
    assert.equal((await api('GET','tareas?materiaId=2',200)).length,0);
    await api('DELETE','escuelas/1',409);
    await api('POST','grupos',400,{...registros.grupos,docenteId:998});
    await api('PUT','tareas/1',400,{...registros.tareas,nota:6});
    await api('PUT','tareas/1',400,{...registros.tareas,fechaEntrega:'2026-02-31'});
    await api('POST','materias',400,{nombre:' '});
    for(const modulo of Object.keys(registros).reverse()){
      await api('DELETE',modulo+'/1',204);
      await api('GET',modulo+'/1',404);
    }
  });
});
