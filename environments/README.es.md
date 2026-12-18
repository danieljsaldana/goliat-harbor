# Referencia de entornos

[English](README.md) · **Español**

La [raíz compartida](../stacks/shared/) gestiona el registro de contenedores del equipo. Cada [entorno](../stacks/environment/) tiene su propio proyecto, VPC, clústeres PostgreSQL y Valkey, bucket privado y aplicación de App Platform. El ejemplo utiliza la misma rama en ambos entornos. Selecciona una rama protegida para cada web estática y revisa también la etiqueta de la imagen de DOCR.

| Archivo | Función |
| --- | --- |
| [common.tfvars](common.tfvars) | Valores de ejemplo de la plantilla |
| [common.auto.tfvars.example](common.auto.tfvars.example) | Identidad local que genera `./harbor init` |
| [dev.tfvars](dev.tfvars) y [prod.tfvars](prod.tfvars) | Capacidad, rama y red de cada entorno |
| [dev.auto.tfvars.example](dev.auto.tfvars.example) y [prod.auto.tfvars.example](prod.auto.tfvars.example) | Activación local y monitorización opcional tras la preparación inicial |

Harbor carga los archivos correspondientes en ese orden. Al volver a asignar un objeto se sustituye entero, incluidos sus valores opcionales. Mantén sincronizados los dos contratos `common.tf`. La CLI usa el espacio de trabajo predeterminado para el registro y los espacios `dev` y `prod` para los entornos. Para compartir el estado utiliza un backend cifrado con control de acceso, bloqueo y soporte para espacios de trabajo. El estado y los planes guardados pueden incluir las credenciales de las bases de datos aunque las salidas las omitan.

## Cómo adaptar la plantilla

1. Elige nombres globalmente únicos para el registro y los dos buckets generados con el patrón `<nombre>-<entorno>-reports`. Revisa la [compatibilidad regional](https://docs.digitalocean.com/products/app-platform/how-to/enable-vpc/), elige redes sin solapamientos y comprueba el coste de cada servicio. La preparación inicial ya crea **recursos de pago**.
2. Comparte el registro entre entornos. Si quieres incorporar uno existente a Terraform, comprueba su titularidad antes de importarlo en la raíz compartida como `module.registry.digitalocean_container_registries.this`. Si otro proyecto lo gestiona, conserva un único propietario. En equipos que requieren seleccionar explícitamente el registro puedes usar `multiple_registries = true` dentro de `common`. Consulta la [referencia de App Platform](https://docs.digitalocean.com/products/app-platform/reference/app-spec/).
3. La primera fase publica una página provisional. Configura [Doppler Direct Sync](https://docs.doppler.com/docs/digitalocean-app-platform) en cada aplicación con las URL privadas de PostgreSQL y Valkey mediante TLS, los certificados de autoridad PEM necesarios y credenciales con acceso limitado a su bucket. Revisa los permisos de compilación y el alcance efectivo de las variables. Terraform configura `SPACES_REGION` y `SPACES_BUCKET`. Usa claves distintas para aprovisionar la infraestructura y para ejecutar la aplicación.
4. Los cortafuegos de las dos bases de datos admiten inicialmente el rango privado dedicado del entorno. Para limitarlo, indica todas las IP privadas de salida de la aplicación en `app_egress_ips`. Compruébalas al cambiar de aplicación o red.
5. Tras publicar la imagen, copia el ejemplo de activación en `dev.auto.tfvars` o `prod.auto.tfvars` y sustituye la etiqueta. Conserva el archivo en despliegues posteriores. Terraform bloquea el retorno a la fase inicial y protege el registro, las bases de datos y los buckets mientras se mantengan sus declaraciones. Para revertir una publicación, elige una imagen anterior compatible y revisa la versión de la web estática.
6. Usa [workload.tfvars.example](workload.tfvars.example) como archivo de activación para sustituir la aplicación de prueba por la tuya. En `common.auto.tfvars` indica el directorio de compilación con `source_dir` y el repositorio de imágenes con `image_name`. Actualiza las salidas compartidas si cambias de repositorio de imágenes. Publica la imagen con tu CI o ejecuta `./harbor image dev --context apps/orders` para compilar un directorio ya confirmado en Git.

## Configuración de la aplicación

El [módulo de aplicación](../modules/workload/) lee `workload` del archivo del entorno. Usa `commands.web` y `output_dir` para compilar la web estática. La API, el worker y los trabajos usan comandos distintos en una imagen común. Activa `worker_enabled`, `migration_enabled` y `job_enabled` de forma independiente según necesites cada proceso. La migración se ejecuta antes del despliegue y el mantenimiento después. La aplicación de prueba también ejecuta el mantenimiento cada hora dentro del worker.

Configura `api_port`, `api_prefix`, `liveness_path` y `readiness_path` para tu servicio. El enrutamiento conserva los prefijos. Las rutas de la API y sus sondas son públicas, así que evita devolver información confidencial. El worker carece de acceso público. Si tu consumidor no dispone de servidor HTTP, define `worker_probe_enabled = false`. Si dispone de él, ajusta el puerto y la ruta internos. Elige un endpoint público en `monitoring_path` para las comprobaciones externas. Con `uptime_enabled = true` DigitalOcean Uptime comprueba esa ruta por HTTPS. Configura `alert_emails` para recibir avisos tras cinco minutos de caída global.

## Planificar con Terraform directamente

Copia `common.auto.tfvars.example` a `common.auto.tfvars` dentro de `environments/` y edita los valores. Trabaja desde la raíz del repositorio. La infraestructura compartida usa el espacio de trabajo predeterminado. Revisa su plan y aprovisiona el registro antes de publicar imágenes. Cada entorno requiere un espacio de trabajo independiente. Los comandos siguientes inicializan, seleccionan el espacio de trabajo y generan los planes.

```bash
terraform -chdir=stacks/shared init -lockfile=readonly
terraform -chdir=stacks/shared workspace select default
terraform -chdir=stacks/shared plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars

terraform -chdir=stacks/environment init -lockfile=readonly
terraform -chdir=stacks/environment workspace select -or-create dev
terraform -chdir=stacks/environment plan \
  -var-file=../../environments/common.tfvars \
  -var-file=../../environments/common.auto.tfvars \
  -var-file=../../environments/dev.tfvars
```

Tras la preparación inicial, añade `-var-file=../../environments/dev.auto.tfvars` como **último** argumento en todos los planes siguientes. Para producción sustituye `dev` por `prod` tanto en el espacio de trabajo como en los archivos. Mantén el mismo backend a lo largo del ciclo de vida.
