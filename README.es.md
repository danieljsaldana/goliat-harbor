# Goliat Harbor

[English](README.md) · **Español** · [Wiki](https://github.com/danieljsaldana/goliat-harbor/wiki) · [Web](https://danieljsaldana.github.io/goliat-harbor/) · [Paquetes Terraform](https://github.com/danieljsaldana/goliat-harbor/actions/workflows/ci.yml) · [Patrocinar](https://github.com/sponsors/danieljsaldana)

**Una plantilla Terraform para DigitalOcean App Platform.** Crea un registro compartido y despliega tu propia web estática, API, worker, migración y tarea de mantenimiento. Cada entorno tiene su propio proyecto, VPC, PostgreSQL, Valkey y bucket privado en Spaces. Configura sondas, rutas, comandos y procesos desde los archivos tfvars.

[Usar la plantilla](https://github.com/danieljsaldana/goliat-harbor/generate) · [Desplegar directamente con Terraform](docs/wiki/Despliegue-con-Terraform.md) · [Ejemplos de Dev, Prod y aplicaciones](environments/README.es.md)

![Arquitectura de Goliat Harbor con registro compartido y entornos Dev y Prod independientes](site/assets/social-card.png)

## Empezar por la infraestructura

Crea un repositorio con la plantilla o descarga **terraform-template** desde una ejecución correcta de [Validate product](https://github.com/danieljsaldana/goliat-harbor/actions/workflows/ci.yml). Descomprime el ZIP interior. El paquete independiente contiene Terraform, ejemplos, pruebas y guías. Admite tu repositorio de GitHub y tu imagen. Instala [la versión indicada de Terraform](.terraform-version). Estos comandos descargan el proveedor y ejecutan planes simulados sin credenciales de nube.

```sh
terraform -chdir=stacks/shared init -backend=false -lockfile=readonly
terraform -chdir=stacks/shared test
terraform -chdir=stacks/environment init -backend=false -lockfile=readonly
TF_WORKSPACE=dev terraform -chdir=stacks/environment test
```

1. Copia [common.auto.tfvars.example](environments/common.auto.tfvars.example) en `environments/common.auto.tfvars`. Personaliza nombres, repositorio, carpeta de la web, región e imagen. Autoriza el repositorio en DigitalOcean.
2. Sigue la [guía de despliegue](docs/wiki/Despliegue-con-Terraform.md) para revisar el registro compartido y preparar Dev. **La primera fase del entorno ya crea recursos facturables.** Protege el estado de Terraform antes de usarlo.
3. Conecta [Doppler](docs/wiki/Seguridad.md) para entregar los secretos de ejecución y publica tu imagen. Copia el [ejemplo de activación](environments/dev.auto.tfvars.example) o el de [aplicación propia](environments/workload.tfvars.example) en `environments/dev.auto.tfvars`. Cambia la etiqueta y revisa el plan con el archivo local.
4. Comprueba la URL y las sondas antes de promover la imagen al espacio de trabajo independiente de Prod.

## Sustituir la aplicación

Este ejemplo mantiene un consumidor y una migración previa, expone la API en el puerto 9000 y desactiva la tarea posterior. El [archivo completo](environments/workload.tfvars.example) también personaliza la compilación web y la sonda del worker.

```hcl
workload = {
  api_prefix        = "/v1"
  api_port          = 9000
  readiness_path    = "/v1/status/ready"
  liveness_path     = "/v1/status/live"
  monitoring_path   = "/v1/status/ready"
  migration_enabled = true
  worker_enabled    = true
  job_enabled       = false
  commands = {
    api     = "/app/orders serve"
    worker  = "/app/orders consume"
    migrate = "/app/orders migrate"
  }
}
```

El [stack compartido](stacks/shared) gestiona el [registro](modules/registry). El [stack de entorno](stacks/environment) combina [red](modules/network), [almacenamiento](modules/storage), [aplicación](modules/workload) y [supervisión](modules/monitoring). Consulta la [referencia](environments/README.es.md) para reutilizar un registro, cambiar tamaños y revisar las reglas de acceso.

[Ver arquitectura en SVG](site/assets/architecture.svg) · Abre `site/index.html` para comparar Dev y Prod, consultar los módulos y descargar cada vista.

```mermaid
flowchart LR
  Browser --> Route[HTTPS / App Platform]
  GitHub --> Web[Static site]
  Route -->|/| Web
  Route -->|/api| API
  DOCR[Shared registry] -.-> API
  DOCR -.-> Worker
  DOCR -.-> Jobs[Pre / post deploy]
  Doppler --> App[Runtime secrets]
  App -.-> API
  App -.-> Worker
  App -.-> Jobs
  subgraph VPC
    PG[(PostgreSQL)]
    KV[(Valkey)]
  end
  API --> PG
  API --> KV
  Worker --> PG
  Jobs --> PG
  Worker --> Files[Private Space]
  API --> Files
  Jobs --> Files
  Uptime -.->|HTTPS| Route
```

## Utilidades opcionales y aplicación de prueba

El repositorio incluye una CLI para Python 3.9 o posterior. `./harbor init` genera los valores locales y `./harbor check infra` comprueba Terraform. Con las credenciales y el backend configurados puedes ejecutar `./harbor plan dev` y `./harbor apply dev`. Para aplicar se exige el plan revisado hace menos de una hora y confirmación interactiva. `./harbor drift dev` devuelve 2 si hay diferencias y `./harbor verify dev` prueba las rutas desplegadas.

[Marea](apps/marea/README.es.md) permite comprobar la infraestructura con datos ficticios. Ejecuta `./harbor demo` con Node 24 y npm, abre [localhost](http://127.0.0.1:8080) y solicita un CSV. La web que presenta Goliat Harbor es independiente. Abre `site/index.html` o empaquétala con `./harbor site`.

[Operación](docs/wiki/Operacion.md) · [Automatización](docs/wiki/Automatizacion.md) · [Contribuciones](CONTRIBUTING.es.md) · [Seguridad](SECURITY.md) · [Daniel J. Saldaña](https://danieljsaldana.dev/)

Licencia [PolyForm Noncommercial 1.0.0](LICENSE). Consulta las [condiciones](LICENSING.md) y el [aviso de autoría](NOTICE).
