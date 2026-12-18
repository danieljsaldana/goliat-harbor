# Prueba opcional con Marea

[Home](Home.md) · [English](Example-application.md)

La plantilla completa incluye un pequeño generador de informes. Con Python 3.9 o posterior, Node 24 y npm, ejecuta `./harbor demo`. Abre [localhost](http://127.0.0.1:8080), selecciona junio de 2026 y solicita el informe. Obtendrás cuatro filas con 114 escalas y 24.800 toneladas. La demo utiliza memoria, prescinde de credenciales y pierde los datos al cerrarla.

Para probar los procesos por separado, detén la demo y entra en `apps/marea`. Ejecuta `docker compose up --build -d`, espera a que la API esté disponible, ejecuta `npm run test:stack` y después `docker compose down`. Se utilizan PostgreSQL, Valkey y un emulador compatible con S3. La integración continua repite la prueba en Linux.

En App Platform, la API registra el mes en PostgreSQL. El worker procesa la solicitud y guarda el CSV en Spaces. Antes de leer la caché o el fichero, la API comprueba su estado. El worker ejecuta la limpieza cada hora y la tarea posterior la ejecuta al desplegar. Los seis meses son ficticios y de acceso anónimo. Antes de usar datos reales añade autenticación, permisos por objeto, límites y una política de retención.

[Código de la prueba](https://github.com/danieljsaldana/goliat-harbor/tree/main/apps/marea) · [Sustituir Marea](Configuracion.md)
