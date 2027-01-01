// Clipia Marketplace — service worker
// Version du SW : À INCRÉMENTER À CHAQUE PUBLICATION (voir PUBLICATION.md).
// Stratégie : network-first pour les pages HTML (le contenu frais gagne toujours),
// stale-while-revalidate pour les assets statiques (icônes, manifest, images).
// Mise à jour automatique : skipWaiting + clients.claim — le nouveau SW prend
// le contrôle dès son installation, sans attendre la fermeture de l'app, et la
// page se recharge proprement une fois (script dans index.html).
const VERSION = 'mk-v3';
const CACHE = 'clipia-marketplace-' + VERSION;
const CORE = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(CORE).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Stripe, Supabase, images externes : réseau direct

  // Pages HTML : network-first, le contenu publié le plus récent gagne toujours.
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    e.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // Assets statiques : stale-while-revalidate (rapide + se rafraîchit en fond).
  e.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => hit);
      return hit || network;
    })
  );
});
