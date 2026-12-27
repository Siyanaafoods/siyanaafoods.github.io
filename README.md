# Siyanaa Foods website

Static site, no build step. Upload everything in this folder to the repository root; two places publish it by themselves after every upload to `main`:

- Cloudflare (Workers & Pages › `siyanaafoods`): https://siyanaafoods.siyanaamilktoffees.workers.dev. The own domain gets connected here.
- GitHub Pages: https://siyanaafoods.github.io (the old address).

`wrangler.jsonc`, `.assetsignore` and `_headers` are for Cloudflare: project name and folder, files that must not be published, and the security rules and keeping times sent with every file.

When the own domain is connected, change the address in `og:url` and `og:image` in `index.html` and send visitors of the old address to the new one.

| Page | What it is |
|---|---|
| `index.html` | The website: Home, Story, Order (cart + WhatsApp), FAQ, Contact. |
| `admin.html` | Owner page: prices, discounts, bulk discount, products, home photos, banner, delivery note, reviews. Not linked from the site. |

## Ordering
Customers add items to the cart, fill in name / phone / address, and press **Send order on WhatsApp**. WhatsApp opens with the full order (order number, items, discounts, total, details) ready to send to **+94 76 312 2685**. The number can be changed in admin.

## Admin (Firebase)
Until `js/firebase-config.js` is filled in, the site shows the default product (Milk Toffees, Rs 250) from `js/store.js`, and `admin.html` shows the setup steps:

1. console.firebase.google.com › create a project.
2. Firestore Database › create (production mode).
3. Authentication › enable Email/Password › add the owner's account.
4. Firestore › Rules › paste `firestore.rules` with the owner's User UID in it › Publish.
5. Project settings › add a Web app › copy the config into `js/firebase-config.js`.
6. Authentication › Settings › Authorized domains › add the `github.io` domain.
7. Open `admin.html`, sign in, press **Save** once to publish the default product.

The Firebase web config is not a secret; the Firestore rules are what stop other people editing. Product photos uploaded in admin are shrunk and stored in Firestore (no paid Storage plan needed).

## Security
- Only the owner's login can change anything (`firestore.rules`). New sign-ups are switched off in Firebase.
- Each page lists the scripts, photos and services it may use (the `Content-Security-Policy` line). After changing an inline `<script>` in `index.html`, run `python csp.py`, or the browser will block it. A new outside service (analytics, chat, maps) must be added to `csp.py` first.
- `admin.html` signs out by itself after 12 hours without use and does not open inside other pages.

## Preview locally
The site uses JavaScript modules, so open it through a local server, not by double-clicking:

```
python -m http.server 8781
```
then visit http://localhost:8781.

## Assets
- `assets/milk-toffee-packet.webp`: packet photo with a clear background. Used on the home and order pages, and for any product without its own photo. `js/packet.js` makes it sway.
- `assets/field.webp`, `assets/field-tall.webp`: the cows behind the landing page (the tall one is for phones). To change the photo, replace both.
- `assets/toffee-closeup.jpg`, `assets/toffee1.webp`, `assets/toffee2.webp`: reference toffee photos and cut-outs. Replace with the shop's own photos.
- The phone number for calls and the address are typed in `index.html`. The WhatsApp number comes from admin.

After changing any CSS or JS file, change the `?v=` number everywhere it appears (`index.html`, `admin.html` and the `import` lines in `js/`) so visitors get the new files together.

`assets/share.jpg` is the picture shown when the link is shared on WhatsApp or Facebook.
