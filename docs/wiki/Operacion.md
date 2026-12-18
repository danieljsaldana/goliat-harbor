# Publicación de imágenes y operación

[Home](Home.md) · [English](Operations.md)

## Construir una vez

Parte de un checkout limpio con el registro compartido ya creado. Autentica doctl con una identidad específica. La CLI opcional ofrece `./harbor image dev --context apps/marea` con `DIGITALOCEAN_TOKEN` y usa el directorio del commit. Para tu propia pipeline puedes obtener [credenciales temporales de registro](https://docs.digitalocean.com/reference/doctl/reference/registries/docker-config/) y guardarlas en una carpeta temporal. Sustituye el contexto por la carpeta de tu Dockerfile. El paquete independiente de Terraform admite tu repositorio y tu pipeline.

```sh
# Bash
set -euo pipefail
umask 077
AUTH="$(mktemp -d)"
trap 'rm -f "$AUTH/config.json"; rmdir "$AUTH" 2>/dev/null || true' EXIT
REGISTRY=$(terraform -chdir=stacks/shared output -raw registry_name)
IMAGE=$(terraform -chdir=stacks/shared output -raw image_repository)
TAG="sha-$(git rev-parse --short=12 HEAD)"
doctl registries docker-config "$REGISTRY" --read-write --expiry-seconds=900 > "$AUTH/config.json"
docker --config "$AUTH" build --platform linux/amd64 -t "$IMAGE:$TAG" apps/marea
docker --config "$AUTH" push "$IMAGE:$TAG"
printf '%s\n' "$IMAGE:$TAG"
```

Anota el digest y la etiqueta. Evita sobrescribir etiquetas y promueve la misma imagen probada a Prod. Revisa por separado la rama de la web. Activa la versión con la [guía de Terraform](Despliegue-con-Terraform.md).

## Verificación y diagnóstico

- Comprueba la URL de la aplicación y las sondas. `/healthz` indica que el proceso sigue vivo y `/api/readyz` que puede atender peticiones. Si una sonda devuelve la web, revisa el prefijo de enrutamiento.
- Si se bloquea el despliegue antes de cambiar de versión, revisa los registros de la migración, los permisos del usuario, la red privada y los certificados. Reintenta después de resolver el error.
- Si los CSV siguen en cola, comprueba el worker, los bloqueos y la clave del Space. Verifica la caché por separado y prueba una descarga completa.
- Para revertir, planifica la etiqueta anterior junto a una rama estática compatible. Conserva la activación. Las migraciones deben admitir ambas versiones o contar con un procedimiento de recuperación.

## Costes y retirada

Consulta los [precios de DigitalOcean](https://www.digitalocean.com/pricing) antes de aplicar. Contempla dos bases por entorno, instancias, tareas, almacenamiento, transferencia y registro. La fase provisional ya crea recursos facturables. Antes de retirar un entorno crea copias, prueba su restauración y revisa la propiedad de cada recurso. La protección `prevent_destroy` requiere conservar las definiciones. Evita retirar el módulo para saltártela. No hay un borrado automático.
