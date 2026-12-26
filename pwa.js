// Version autonome : installation sur l'écran d'accueil et fonctionnement hors ligne
window.CARNET_VERSION = "26 déc. 2026 (2ae1)";
if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
