# Mantenimiento y publicación

[Home](Home.md) · [English](Automation.md)

| Workflow | Comportamiento |
| --- | --- |
| Validate product | Comprueba los dos stacks, la CLI, la web, la aplicación y los contenedores. El artefacto `terraform-template` incluye el ZIP independiente y la suma SHA-256. |
| Security | Audita paquetes, valida workflows con actionlint y busca secretos con Gitleaks. CodeQL se ejecuta en repositorios públicos o con `ENABLE_CODEQL=true` si está disponible. |
| Product website | Empaqueta la vista previa privada `harbor-website`. Requiere Pages con Actions y `ENABLE_GITHUB_PAGES=true`. Solo el proyecto original de Harbor admite además publicar `dist/` desde un repositorio privado. La web es pública. El código, los paquetes y la wiki conservan sus permisos de GitHub. Con el repositorio privado, la cifra de estrellas se actualiza al compilar. Con el repositorio público se añade una compilación diaria y la web oficial consulta el contador en GitHub. |
| Synchronize wiki | Publica `docs/wiki` desde main. Al crear un repositorio nuevo, guarda la primera página y configura `SYNC_WIKI=true`. Edita las páginas gestionadas en el repositorio. |
| Prepare draft release | Permite verificar `VERSION` y generar un borrador con código, web, Terraform y sumas de comprobación. |

Dependabot revisa semanalmente npm, el proveedor, Docker, Compose y Actions. Revisa ambos archivos de bloqueo. Cuando actualices el proveedor, ejecuta `terraform providers lock` en cada stack para las plataformas admitidas y repite las pruebas.

Las PR firmadas por Dependabot se fusionan automáticamente en `main` si solo incluyen parches o versiones menores y tanto Validate product como Security pasan en el mismo commit. Si falta `update-type`, una tarea de lectura compara las dos revisiones de `package-lock.json`. Las versiones mayores, los cambios ambiguos y las PR con commits adicionales requieren revisión manual. Usa `no-automerge` para bloquear una PR o asigna `false` a la variable de repositorio `DEPENDABOT_AUTO_MERGE` para pausar las fusiones automáticas.

El operador inicia los cambios en la nube. Las pull requests funcionan sin acceso a Doppler ni a DigitalOcean. Al crear tu plantilla adapta los enlaces, la autoría y las sondas y conserva los avisos de licencia.
