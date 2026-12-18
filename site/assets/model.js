// Static data shared by the browser and the offline contract tests.
(() => {
  const component = (icon, title, kind, description, contract, source = 'modules/workload') =>
    ({ icon, title, kind, description, contract, source });

  const app = {
    start: 1,
    links: [[0, 1], [1, 3], [1, 4], [1, 5], [2, 4], [2, 5]],
    nodes: [
      component('web', ['Web estática', 'Static site'], ['App Platform · Web', 'App Platform · Website'], [
        'El módulo toma el repositorio y el directorio de origen de common. Cada entorno elige una rama. Configura el comando de compilación para generar los archivos estáticos de tu aplicación.',
        'The module reads the repository and source directory from common. Each environment selects a branch. Configure the build command to generate your own static files.'
      ], 'static_site · source_dir'),
      component('api', ['API', 'API'], ['App Platform · Servicio', 'App Platform · Service'], [
        'El servicio recibe las solicitudes de /api por el puerto 8080. Ajusta el tamaño y las réplicas por entorno. La plantilla incluye reglas de entrada y dos sondas HTTP.',
        'The service receives /api requests on port 8080. Set the size and instance count per environment. The template includes ingress rules and two HTTP probes.'
      ], 'environment.api_size\nenvironment.api_instances'),
      component('worker', ['Worker', 'Worker'], ['Proceso en segundo plano', 'Background process'], [
        'Un contenedor sin ruta de entrada ejecuta el proceso en segundo plano. Comparte la imagen de la API con su propio comando y tamaño de instancia.',
        'A container without an ingress route runs background work. It shares the API image and has its own command and instance size.'
      ], 'environment.worker_size'),
      component('cache', ['Valkey', 'Valkey'], ['Caché gestionada', 'Managed cache'], [
        'Crea un clúster de Valkey en la VPC del entorno. Usa las reglas de acceso para limitar las conexiones y Doppler para entregar la URL a tu aplicación.',
        'Create a Valkey cluster in the environment VPC. Restrict connections through firewall rules and deliver the connection URL through Doppler.'
      ], 'environment.valkey_size\nenvironment.valkey_nodes', 'modules/storage'),
      component('db', ['PostgreSQL', 'PostgreSQL'], ['Datos gestionados', 'Managed data'], [
        'Cada entorno dispone de su propio clúster PostgreSQL. Revisa las fuentes de tráfico permitidas y elige una capacidad adecuada antes de activar tus servicios.',
        'Each environment gets its own PostgreSQL cluster. Review trusted sources and choose capacity before activating your services.'
      ], 'environment.postgres_size\nenvironment.postgres_nodes', 'modules/storage'),
      component('bucket', ['Spaces', 'Spaces'], ['Almacenamiento privado', 'Private storage'], [
        'La plantilla crea un bucket privado por entorno y protege el recurso frente a una eliminación accidental desde Terraform. Configura una clave de aplicación con acceso al bucket correspondiente.',
        'The template creates a private bucket per environment and guards against accidental Terraform deletion. Set up an application key scoped to that bucket.'
      ], 'digitalocean_spaces_bucket', 'modules/storage')
    ]
  };

  const release = {
    start: 0,
    links: [[0, 1], [1, 2], [3, 1], [3, 2], [2, 4], [2, 5]],
    nodes: [
      component('box', ['Registry', 'Registry'], ['Recurso compartido', 'Shared resource'], [
        'Dev y Prod pueden usar imágenes del mismo registro DOCR. Cada entorno selecciona una etiqueta y reutiliza esa imagen para la API, el worker y los dos trabajos.',
        'Dev and Prod can pull from the same DOCR registry. Each environment selects a tag and reuses that image for the API, worker and both jobs.'
      ], 'common.registry_name', 'modules/registry'),
      component('migrate', ['Migración', 'Migration'], ['Antes del despliegue', 'Before deployment'], [
        'Un trabajo ejecuta las migraciones antes de activar la nueva versión. Configura un comando que pueda repetirse y comprueba los registros si falla.',
        'A job runs migrations before a new release goes live. Supply a repeatable command and review the logs if it fails.'
      ], 'PRE_DEPLOY'),
      component('web', ['App Platform', 'App Platform'], ['Ejecución', 'Runtime'], [
        'La web se compila desde el repositorio. La API y el worker parten de la misma imagen con comandos distintos. Solo la API y la web reciben peticiones del navegador.',
        'The website builds from the repository. The API and worker start from one image with different commands. Only the API and website receive browser requests.'
      ], 'digitalocean_app'),
      component('key', ['Doppler', 'Doppler'], ['Credenciales', 'Credentials'], [
        'Empieza con la página temporal. Sincroniza las credenciales del entorno a nivel de aplicación mediante Doppler y comprueba la conexión antes de activar tu aplicación.',
        'Start with the temporary page. Use Doppler to sync environment credentials at the app level and check the connection before activating your app.'
      ], 'Doppler · App Platform', 'stacks/environment'),
      component('clock', ['Tarea', 'Job'], ['Tras el despliegue', 'After deployment'], [
        'Configura un trabajo para ejecutar tareas de mantenimiento después de cada despliegue. Para tareas periódicas puedes usar un temporizador en el worker.',
        'Configure a maintenance job after each deployment. For periodic tasks, you can implement a timer in the worker.'
      ], 'POST_DEPLOY'),
      component('pulse', ['Sondas', 'Probes'], ['Disponibilidad', 'Availability'], [
        'La sonda de salud comprueba que el proceso responde. La de disponibilidad verifica que la API pueda atender consultas. Activa Uptime para probar la ruta desde el exterior.',
        'The health probe checks that the process responds. Readiness checks whether the API can serve requests. Enable Uptime to test the route from the outside.'
      ], 'GET /healthz\nGET /readyz', 'modules/monitoring')
    ]
  };

  // Match the root variable contract and reject interpolation or path syntax.
  const regions = ['fra1', 'ams3', 'nyc1', 'sfo3', 'sgp1'];
  function tfvars(name, region, repository) {
    if (!/^[a-z][a-z0-9-]{1,18}[a-z0-9]$/.test(name) ||
        !regions.includes(region) ||
        !/^[a-zA-Z0-9-]+\/[a-zA-Z0-9_.-]+$/.test(repository) ||
        /\/(?:\.|\.\.)$/.test(repository)) return null;
    return [
      'common = {',
      '  name          = "' + name + '"',
      '  region        = "' + region + '"',
      '  image_name    = "service"',
      '  source_dir    = "apps/web"',
      '  registry_name = "' + name + '-registry"',
      '  repository    = "' + repository + '"',
      '}'
    ].join('\n');
  }

  const setup = {
    config: {
      label: 'environments/common.auto.tfvars',
      hint: [
        'Adapta source_dir e image_name a tu código, elige nombres únicos y guarda el bloque en este archivo. Protege el estado de Terraform y configura las credenciales por separado.',
        'Set source_dir and image_name for your code, choose unique names and save this block to the file shown. Secure Terraform state and supply credentials separately.'
      ]
    },
    shared: {
      label: 'stacks/shared',
      command: [
        'terraform -chdir=stacks/shared init -lockfile=readonly',
        'terraform -chdir=stacks/shared workspace select default',
        'terraform -chdir=stacks/shared plan \\',
        '  -var-file=../../environments/common.tfvars \\',
        '  -var-file=../../environments/common.auto.tfvars \\',
        '  -out=shared.tfplan',
        'terraform -chdir=stacks/shared show shared.tfplan'
      ].join('\n'),
      hint: [
        'Desde la raíz, revisa el plan del registro compartido. La guía explica cómo aplicarlo. Crear recursos puede generar costes.',
        'Run from the root and review the shared registry plan. See the guide for the apply steps. Provisioning resources can incur charges.'
      ]
    },
    dev: {
      label: 'stacks/environment',
      command: [
        'terraform -chdir=stacks/environment init -lockfile=readonly',
        'terraform -chdir=stacks/environment workspace select -or-create dev',
        'terraform -chdir=stacks/environment plan \\',
        '  -var-file=../../environments/common.tfvars \\',
        '  -var-file=../../environments/common.auto.tfvars \\',
        '  -var-file=../../environments/dev.tfvars \\',
        '  -out=dev.tfplan',
        'terraform -chdir=stacks/environment show dev.tfplan'
      ].join('\n'),
      hint: [
        'Solo para la instalación inicial de Dev. Empieza con la web temporal y los servicios de datos. Sigue la guía para sincronizar Doppler y activar la imagen con tus ajustes.',
        'For the first Dev setup only. Start with the temporary site and data services. Follow the guide to sync Doppler and activate the image with your overrides.'
      ]
    }
  };

  const stages = [
    {
      text: [
        'Elige el informe de junio para ver la actividad de cuatro atraques. La API recibirá el mes y creará una solicitud en la cola.',
        'Request the June report to see activity across four berths. The API will receive the month and enqueue the request.'
      ],
      command: 'POST /api/reports\n{"month":"2026-06"}',
      action: ['Solicitar informe', 'Request report']
    },
    {
      text: [
        'PostgreSQL ya tiene la solicitud. Ejecuta el paso del worker para generar el CSV, guardarlo en Spaces y marcarlo como disponible.',
        'PostgreSQL has the request. Run the worker step to generate the CSV, save it in Spaces and mark it as ready.'
      ],
      command: '202 · {"month":"2026-06","status":"queued"}',
      action: ['Procesar solicitud', 'Process request']
    },
    {
      text: [
        'La API ya puede entregar el informe y guardar en Valkey una copia para próximas descargas.',
        'The API can now serve the report and cache a copy in Valkey for future downloads.'
      ],
      command: 'GET /api/reports/2026-06.csv'
    }
  ];

  const rows = [['A1', 36, 8200], ['A2', 27, 6400], ['B1', 32, 5900], ['B2', 19, 4300]];
  const csv = ['month,berth,calls,tonnes', ...rows.map(row => '2026-06,' + row.join(',')), ''].join('\r\n');
  globalThis.harbor = { maps: { app, release }, setup, tfvars, regions, stages, rows, csv };
})();
