# Mantenimiento y publicación

[Home](Home.md) · [English](Automation.md)

| Workflow | Comportamiento |
| --- | --- |
| Validate product | Comprueba los dos stacks, la CLI, la web, la aplicación y los contenedores. El artefacto `terraform-template` incluye el ZIP independiente y la suma SHA-256. |
| Security | Audita paquetes, valida workflows con actionlint y busca secretos con Gitleaks. CodeQL se ejecuta en repositorios públicos o con `ENABLE_CODEQL=true` si está disponible. |
| Product website | Empaqueta la vista previa privada `harbor-website`. Para publicar hacen falta un repositorio público, Pages configurado con Actions y `ENABLE_GITHUB_PAGES=true`. Cada compilación de Harbor incluye la cifra de estrellas y la fecha de consulta para verla sin conexión. La web pública se regenera a diario y consulta GitHub al volver del enlace para dar una estrella. |
| Synchronize wiki | Publica `docs/wiki` desde main. Al crear un repositorio nuevo, guarda la primera página y configura `SYNC_WIKI=true`. Edita las páginas gestionadas en el repositorio. |
| Prepare draft release | Permite verificar `VERSION` y generar un borrador con código, web, Terraform y sumas de comprobación. |

Dependabot revisa semanalmente npm, el proveedor, Docker, Compose y Actions. Revisa ambos archivos de bloqueo. Cuando actualices el proveedor, ejecuta `terraform providers lock` en cada stack para las plataformas admitidas y repite las pruebas. La fusión opcional exige `MERGE_DEPENDABOT=true`, la etiqueta `approved-update` antes de validar, una propuesta de Dependabot y los resultados de validación y seguridad del mismo commit.

El operador inicia los cambios en la nube. Las pull requests funcionan sin acceso a Doppler ni a DigitalOcean. Al crear tu plantilla adapta los enlaces, la autoría y las sondas y conserva los avisos de licencia.
