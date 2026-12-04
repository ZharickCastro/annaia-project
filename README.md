# annaia-project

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
