# Arquitectura

[Home](Home.md) · [English](Architecture.md)

La unidad de despliegue es el stack de entorno. Reutiliza el mismo código con espacios de trabajo distintos para Dev y Prod. Solo el registro pertenece al stack compartido. En este ejemplo ambos entornos están en un mismo equipo de DigitalOcean.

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

| Módulo | Responsabilidad |
| --- | --- |
| `registry` | Registro del equipo y destino de las imágenes |
| `network` | Proyecto, red IPv4 privada y correspondencia con la región de App Platform |
| `storage` | PostgreSQL, Valkey, reglas de acceso y un Space privado |
| `workload` | Enrutamiento, web, API, worker, sondas y dos tareas de despliegue |
| `monitoring` | Comprobación HTTPS externa y aviso de caída opcionales |

La API está expuesta por HTTPS. Los contenedores acceden a las bases de datos mediante la VPC. Sus reglas aceptan inicialmente el rango del entorno. Para acceder al Space privado hace falta una petición S3 autenticada.

Los procesos de una versión comparten la etiqueta de imagen. El componente estático se compila desde una rama de GitHub. Promueve la web y la imagen por separado y comprueba su compatibilidad. App Platform ejecuta la migración antes de desplegar y la tarea de mantenimiento al terminar. El worker de Marea también caduca informes cada hora. Puedes adaptar los comandos, las rutas y los procesos activos desde Terraform.

[Configurar tu aplicación](Configuracion.md) · [VPC de DigitalOcean](https://docs.digitalocean.com/products/app-platform/how-to/enable-vpc/) · [Tareas de despliegue](https://docs.digitalocean.com/products/app-platform/how-to/manage-jobs/)
