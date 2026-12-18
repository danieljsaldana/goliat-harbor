# Marea

[English](README.md) · **Español** · [Goliat Harbor](../../README.es.md)

Marea genera un CSV por mes con la actividad de un puerto ficticio. Elige junio de 2026, genera el informe y descarga cuatro filas que suman 114 escalas y 24.800 toneladas. Si dos personas piden el mismo mes, comparten el resultado. Los seis periodos contienen datos públicos inventados para la demostración.

## Prueba local

Ejecuta estos comandos desde esta carpeta con Node.js 24 o 26 y npm. El contenedor usa Node.js 26 LTS.

```sh
npm ci --ignore-scripts
npm test
npm run build:web
npm run demo
```

Abre [Marea](http://127.0.0.1:8080). Pulsa ES o EN para cambiar de idioma. La demo escucha en la interfaz local y mantiene la cola y los archivos en memoria. Al reiniciarla se pierde el estado. Funciona sin credenciales. Puedes cambiar el puerto 8080 con `PORT`. Las pruebas de SQL utilizan un motor PostgreSQL integrado con PGlite y simulan la caché y el almacenamiento de objetos.

## Prueba los procesos por separado

Usa Docker Compose v2 con la demo parada. Se inician PostgreSQL 18, Valkey 9, el emulador S3Mock, la preparación del bucket local, la migración, la API, un worker y una tarea de mantenimiento. En Compose la API sirve también la web estática.

```sh
docker compose up --build -d
docker compose ps -a
npm run test:stack
docker compose logs worker job
docker compose down
```

Compose usa Valkey 9 por defecto. Para probar con Valkey 8, la versión que aprovisiona Terraform, añade `-f compose.yaml -f test/valkey8.yaml` después de `docker compose` en cada comando anterior. La integración continua prueba ambas configuraciones y comprueba que el CSV se guarda en caché.

Espera a que la API figure como saludable antes de lanzar la prueba. Solo se publica el puerto 8080 en la interfaz local. La red de prueba usa autenticación de confianza para PostgreSQL y conexiones sin cifrar a los nombres de los servicios locales. Deja `MAREA_COMPOSE` sin definir fuera de esta red. Al reiniciar el entorno, recrea juntos los servicios porque el emulador y la base de datos tienen ciclos de vida independientes.

## App Platform

Usa `apps/marea` como directorio de origen. Ejecuta `npm ci --ignore-scripts && npm run build:web` y publica `dist` como sitio estático. La compilación solo copia cuatro archivos del cliente y prescinde de las variables de ejecución. Dirige las peticiones del mismo dominio que empiecen por `/api` a la API, conservando el prefijo. Construye una imagen con el Dockerfile de esta carpeta y reutilízala para los cuatro componentes.

| Comando | Función |
| --- | --- |
| `npm run migrate` | Ejecuta la migración idempotente antes del despliegue. |
| `npm run start:api` | Escucha en el puerto 8080 y sirve las rutas JSON y las descargas. |
| `npm run start:worker` | Consulta la cola cada dos segundos cuando está libre, genera archivos y ejecuta la limpieza cada hora. |
| `npm run job` | Ejecuta la misma limpieza una vez tras el despliegue y termina. |

### Configuración de ejecución

En el [despliegue de Harbor](../../README.es.md), Terraform configura los dos parámetros públicos de Spaces en los componentes que los utilizan. Configura las credenciales de cada entorno en Doppler y sincronízalas como **secretos de ejecución**. Mantén las credenciales de la aplicación fuera de la compilación estática, el historial de Git, las capas del contenedor, los registros de CI y los archivos de variables de Terraform.

| Variable | Origen y formato |
| --- | --- |
| `DATABASE_URL` | Doppler. URI privada de PostgreSQL. La migración necesita permisos para crear tablas en el esquema. Los otros procesos leen y modifican filas. |
| `DATABASE_CA_CERT` | Doppler. Certificado de la autoridad del clúster en formato PEM si la cadena de confianza es privada. |
| `VALKEY_URL` | Doppler. La API se conecta al [servicio privado de Valkey](https://docs.digitalocean.com/products/databases/valkey/how-to/connect/) mediante `rediss://`. |
| `VALKEY_CA_CERT` | Doppler. Certificado PEM opcional para Valkey si lo exige la cadena de confianza. |
| `SPACES_BUCKET`, `SPACES_REGION` | Terraform. Nombre del bucket privado de este entorno e identificador de su región. |
| `SPACES_ACCESS_KEY_ID`, `SPACES_SECRET_ACCESS_KEY` | Doppler. Usa una [clave limitada](https://docs.digitalocean.com/products/spaces/how-to/manage-access/) al bucket con permisos de lectura, escritura y borrado. |

Usa nombres de host privados que coincidan con los certificados y codifica los caracteres reservados de las credenciales en las URI. Los clientes verifican la identidad del servidor y requieren TLS 1.2 o superior en modo gestionado. Los valores PEM admiten saltos de línea o secuencias literales `\n`. La aplicación fija las opciones de conexión y descarta parámetros de consulta como `sslmode`. El [cliente S3](https://docs.digitalocean.com/products/spaces/reference/aws-sdks/) accede a la dirección regional de Spaces. El ajuste de firma `us-east-1` es independiente de la región del bucket.

Solo la migración necesita crear tablas. Cuando Doppler sincroniza los secretos de la aplicación, todos los componentes pueden recibir las mismas credenciales. Si necesitas separar permisos por función, aísla los despliegues o usa credenciales de ejecución distintas. Concede a la API lectura de objetos, al worker escritura y borrado y al mantenimiento borrado. Separa también las credenciales de migración.

### Sigue una petición

```sh
curl -fsS http://127.0.0.1:8080/api/readyz
curl -fsS -H 'Content-Type: application/json' \
  -d '{"month":"2026-06"}' http://127.0.0.1:8080/api/reports
curl -fsS http://127.0.0.1:8080/api/reports
```

Consulta la lista hasta que el informe figure como `ready`. Abre [el CSV](http://127.0.0.1:8080/api/reports/2026-06.csv). Una descarga anticipada devuelve 409. La API responde en `/healthz` y `/api/healthz` mientras está activa. Las sondas de disponibilidad de `/readyz` y `/api/readyz` consultan la tabla de informes. El worker ofrece solo una sonda de actividad. Genera un informe para verificar el recorrido completo.

PostgreSQL mantiene la cola. La clave primaria evita solicitudes duplicadas. El worker bloquea una fila con `FOR UPDATE SKIP LOCKED` mientras sube el archivo con un tiempo máximo de espera. Cada reintento escribe en la misma clave. Tras tres fallos separados por 30 segundos, el informe queda marcado como fallido. La limpieza elimina los informes terminados o fallidos de más de 24 horas. Borra primero el objeto y después su fila. Si la limpieza falla, se revierte la operación en la base de datos. Si Valkey falla o falta el archivo en la caché, la API lo recupera desde Spaces. La caché dura hasta cinco minutos y cada descarga comprueba primero el estado de la fila en PostgreSQL.

## Adapta el ejemplo

Sustituye los datos en [reports.mjs](src/reports.mjs), actualiza [el esquema](src/migration.sql) con una migración versionada y adapta [la interfaz](web/app.js) y sus pruebas. Para tareas largas usa una reserva breve de la fila y transmite los archivos por partes. Para trabajar con datos de clientes añade autenticación, permisos por organización y objeto, límites de peticiones, protección frente a fórmulas CSV y controles de retención. Cualquier visitante puede solicitar o descargar los seis informes ficticios. El bucket privado impide acceder directamente a los objetos de forma anónima.

[Licencia](LICENSE) · [Aviso](NOTICE)
