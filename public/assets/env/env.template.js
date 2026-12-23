// Configuración en tiempo de ejecución. generate-env.sh reemplaza los ${ENV_...} con envsubst
// a partir del configMap (/opt/config/application.properties) y escribe env.js.
// Agregar aquí las variables por ambiente cuando la app las necesite, p. ej.:
//   window['env'].MFT_FILES_HOST = '${ENV_MFT_FILES_HOST}';
(function (window) {
  window['env'] = window['env'] || {};
})(this);
