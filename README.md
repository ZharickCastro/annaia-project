# annaia-project

## Demostración del parcial en Windows

Desde la carpeta que contiene `server.js`, utiliza Node.js 24 con npm y ejecuta en PowerShell:

```powershell
npm.cmd ci
node preparar-demo.js
$env:DB_PATH = 'anna.db.demo'
.\Iniciar-Gestion.ps1 -Usb
```

Mantén la terminal del servidor abierta. El preparador crea una base SQLite independiente junto al servidor, con datos ficticios para los siete módulos. Se puede repetir y conserva los cambios de la práctica. Las consultas se generan al preguntarle a Anna. El servidor abre el archivo elegido mediante `DB_PATH`, prepara las tablas y comprueba sus relaciones. Para trabajar con la base habitual abre otra terminal sin esa variable.

Para entrar como administrador de la base de demostración, selecciona Docente y usa `admin` / `admin`. La biblioteca de prueba incluye las seis materias del catálogo original. La cuenta ficticia de docente es `docente.demo`, con clave `AnnaAula2026`. El estudiante de muestra entra seleccionando **Ana Aula**. Usa estas credenciales únicamente con la base de práctica. Para probar el rol de rector, en otra terminal del backend selecciona la misma base con `$env:DB_PATH='anna.db.demo'` y ejecuta `node cuentas.js crear-admin rector <clave-propia>` sustituyendo el último argumento por tu contraseña.

Para el chat instala Ollama y descarga previamente el modelo con `ollama pull qwen3.5:9b`. La carpeta de recursos debe contener `kiwix-tools/kiwix-serve.exe` y `wikipedia_es_all_nopic_2026-08.zim`. Si están en otra carpeta, añade `-Recursos 'ruta-de-recursos'` al comando del servidor. Comprueba `http://127.0.0.1:3000/health` desde el PC: `kiwix` y `ollama` deben devolver `true`; envía una pregunta para verificar que el modelo y el libro responden. Las pruebas automatizadas se ejecutan con `npm.cmd test`.

Proyecto PIN4 implementado con Angular.

## Flujo de trabajo

- `master`: rama protegida. Solo recibe cambios mediante Pull Request aprobado por la propietaria del repositorio.
- `develop`: rama de integración.
- Ramas de trabajo: `feature/<nombre>` creadas desde `develop`.

1. `git checkout develop && git pull`
2. `git checkout -b feature/mi-cambio`
3. Commit y `git push -u origin feature/mi-cambio`
4. Abrir Pull Request hacia `develop`.
5. Cuando `develop` esté estable, se abre un PR `develop` → `master` para revisión y aprobación.


## Probar la gestión del aula en Android

Desde PowerShell, ejecuta `.\Iniciar-Gestion.ps1` para usar el emulador o `.\Iniciar-Gestion.ps1 -Usb` para un teléfono con depuración USB y la variante Android compilada con `-PurlAula=http://127.0.0.1:3000/`. El servidor escucha en el PC en el puerto 3000. El script inicia la biblioteca Kiwix y Ollama si están instalados. Usa `-Recursos` para indicar la carpeta que contiene `kiwix-tools` y el archivo ZIM.

Las rutas de gestión comienzan con `/api/v1/` y usan SQLite. `npm.cmd test` comprueba el contrato CRUD de los siete módulos con una base en memoria. La ruta original de preguntas de la web también está disponible.

## Acceso de la aplicación móvil
Desde este directorio, crea la primera cuenta con `node cuentas.js crear-admin <usuario> <contraseña>` y cambia una contraseña olvidada con `node cuentas.js restablecer <usuario> <contraseña>`. Los docentes y administradores usan sus credenciales. Los estudiantes seleccionan su nombre en la red de confianza del aula. Cada token dura ocho horas.
Para el teléfono por Wi-Fi utiliza `.\Iniciar-Gestion.ps1 -Wifi -Direccion <IPv4-del-PC>`. Kiwix y Ollama deben estar en el PC. Pasa `-Recursos` si la biblioteca está en otra carpeta y `-ProyectoAndroid` si el proyecto está en otra ruta.

## Recursos de la demostración

1. Instala [Ollama para Windows](https://ollama.com/download/windows), ejecuta `ollama pull qwen3.5:9b` con internet y comprueba el modelo con `ollama list`. Si el servicio está detenido, abre Ollama o ejecuta `ollama serve`.
2. Descarga el paquete **kiwix-tools para Windows x64** del [directorio oficial](https://download.kiwix.org/release/kiwix-tools/) y extrae todos sus archivos en `C:\AnnaRecursos\kiwix-tools`. Comprueba que allí esté `kiwix-serve.exe`.
3. Coloca `wikipedia_es_all_nopic_2026-08.zim` en `C:\AnnaRecursos`. La copia utilizada ocupa 12 267 703 387 bytes. Consulta el [directorio de Wikipedia de Kiwix](https://download.kiwix.org/zim/wikipedia/) o copia esa edición desde el PC de la demostración. El script espera esa edición concreta.
4. Con la base de demostración seleccionada y el teléfono autorizado, ejecuta `.\Iniciar-Gestion.ps1 -Usb -Recursos C:\AnnaRecursos` desde el backend. El script inicia Kiwix en 8080 y el backend en 3000. Ollama utiliza 11434. En Android abre Configuración y comprueba que los tres servicios estén disponibles. Desde Biblioteca elige una materia, envía una pregunta y abre su respuesta en Mis consultas.
