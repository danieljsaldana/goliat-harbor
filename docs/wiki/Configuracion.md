# Adaptar la plantilla con tfvars

[Home](Home.md) · [English](Configuration.md)

El objeto `common` identifica la instalación. En `environments/common.auto.tfvars` indica tu repositorio y nombres únicos. Este ejemplo sirve de punto de partida para un servicio de pedidos.

```hcl
common = {
  name          = "quay-742"
  region        = "fra1"
  registry_name = "quay-742-images"
  repository    = "example-team/orders"
  source_dir    = "apps/portal"
  image_name    = "orders"
}
```

El objeto `environment` contiene la rama, la red, los tamaños y nodos de las bases y las réplicas de la API. Dev y Prod tienen archivos independientes. Los valores iniciales son `10.42.0.0/20` y `10.43.0.0/20` y la rama main. Elige rangos libres en tu equipo y protege la rama de la web. Al reasignar un objeto sustituyes el anterior entero. Consulta los tamaños en `environments/dev.tfvars` y `environments/prod.tfvars`. El módulo `modules/storage` fija PostgreSQL 18 y Valkey 8.

La [guía de ejemplos](https://github.com/danieljsaldana/goliat-harbor/blob/main/environments/README.es.md) compara el primer arranque, Marea, una web con API, un servicio de pedidos y un catálogo con cola. En el primer arranque se aprovisionan los servicios de datos. Para activar una aplicación elige un único perfil y sustituye la etiqueta de imagen.

Después de [crear el entorno](Despliegue-con-Terraform.md), adapta `environments/workload.tfvars.example` como `environments/dev.auto.tfvars`. Compila en `build/public`, expone la API en el puerto 9000 con prefijo `/v1`, configura una sonda del worker en el 9100, conserva la migración y desactiva la tarea posterior. Cambia `commands` según tu imagen. Puedes activar cada componente por separado.

| Variable | Función |
| --- | --- |
| `worker_enabled`, `worker_probe_enabled` | Ejecutar el consumidor y supervisar su puerto HTTP |
| `migration_enabled`, `job_enabled` | Ejecutar la migración previa o la tarea posterior |
| `readiness_path`, `liveness_path` | Verificar disponibilidad y estado del proceso |
| `monitoring_path`, `uptime_enabled` | Comprobar una ruta pública por HTTPS |
| `alert_emails` | Indicar destinatarios para una caída sostenida |

## Registro existente

Identifica al responsable del registro antes de planificar. Impórtalo en el stack compartido solo si quieres que esta instalación lo gestione. La dirección es `module.registry.digitalocean_container_registries.this`. Revisa un plan inmediatamente después de importar. Para un registro que ya gestiona otro equipo, omite el stack compartido, configura `registry_name` en los entornos y utiliza la pipeline de imágenes existente. Si el equipo tiene varios registros, indica `multiple_registries = true` para seleccionar uno explícitamente.

[Especificación de App Platform](https://docs.digitalocean.com/products/app-platform/reference/app-spec/) · [Sondas](https://docs.digitalocean.com/products/app-platform/how-to/manage-health-checks/)
