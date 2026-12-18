# Doppler y seguridad

[Home](Home.md) · [English](Security.md)

## Credenciales de infraestructura

Separa las credenciales de infraestructura de los secretos de aplicación en proyectos distintos de Doppler. Crea configuraciones independientes por entorno. Terraform necesita `DIGITALOCEAN_TOKEN` con permisos para los recursos gestionados y una pareja `SPACES_ACCESS_KEY_ID` y `SPACES_SECRET_ACCESS_KEY` para administrar buckets. Entrega a cada stack solo las credenciales necesarias. Puedes inyectarlas en un proceso mediante la [CLI de Doppler](https://docs.doppler.com/docs/cli).

```sh
doppler run --project harbor-infra --config dev -- ./harbor plan dev
```

Cambia el nombre del proyecto y la configuración. Con Terraform directo, añade el mismo prefijo a cada comando que necesite credenciales. Revisa los planes en una terminal privada. El [estado y los planes](https://developer.hashicorp.com/terraform/language/state/sensitive-data) pueden contener contraseñas aunque las salidas las oculten. Exclúyelos del código, los registros y los artefactos de CI. Restringe el acceso al backend y prueba la restauración.

## Credenciales de aplicación

Una vez creado el entorno, prepara un usuario específico de base de datos y unas claves de objetos limitadas a esa aplicación. Configura los hosts privados, los puertos y las credenciales. Codifica los caracteres reservados de la contraseña en las URL. Añade la autoridad certificadora cuando sea necesaria para verificar TLS.

| Doppler | Dev / Prod |
| --- | --- |
| `DATABASE_URL` | `postgresql://…` |
| `DATABASE_CA_CERT` | PEM |
| `VALKEY_URL` | `rediss://…` |
| `VALKEY_CA_CERT` | PEM |
| `SPACES_ACCESS_KEY_ID` | S3 |
| `SPACES_SECRET_ACCESS_KEY` | S3 |

1. Limita la clave de la aplicación a leer, escribir y borrar informes en su bucket. Conserva aparte la pareja de administración.
2. Desde la [integración de Doppler con DigitalOcean](https://docs.doppler.com/docs/digitalocean-app-platform), vincula la configuración de ejecución con la aplicación correcta. Guardar inicia una sincronización y un despliegue. Espera a que termine antes de cambiar la especificación con Terraform.
3. Revisa la visibilidad de las variables. Doppler gestiona las variables de aplicación y Terraform ignora los cambios en esa colección. Varios componentes pueden recibir los mismos secretos. Revisa el código y los procesos de compilación y evita incluir secretos en la web. Terraform asigna `SPACES_BUCKET` y `SPACES_REGION` por componente.
4. Rota las credenciales una a una. Comprueba las sondas y una descarga antes de revocar la clave anterior. Deja `MAREA_COMPOSE` sin configurar en la nube.

Para restringir aún más las bases, declara las direcciones privadas de salida de la aplicación en `app_egress_ips`. Vuelve a comprobarlas cuando cambie la red.
