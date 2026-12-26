// Version autonome : installation sur l'écran d'accueil et fonctionnement hors ligne
window.CARNET_VERSION = "26 déc. 2026 (46b9)";
if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
