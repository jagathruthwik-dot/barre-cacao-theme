# Barre Cacao · Shopify theme

The live theme for [barrecacao.in](https://barrecacao.in) (Shopify store `qjx9hn-qh`), built on Dawn 16 with custom `bc-` sections.

- `sections/bc-ring.liquid`: homepage ring of bars and the 100% entry screen
- `sections/bc-flavour.liquid`: flavour pages and the Hazelnut hero, with the scroll story (`assets/bc-story.js`)
- `assets/bc-motion.js` and `assets/bc-motion.css`: site-wide motion (page transitions, fly-to-bag, reveals, menus, photo zoom)
- `assets/ik-*.js` and `assets/ik-kit.css`: Interaction Kit (Add to cart button, stepper, free-shipping meter, toasts)

## Working on it

```bash
shopify theme dev --store qjx9hn-qh.myshopify.com
```

Publish to the live theme:

```bash
shopify theme push --store qjx9hn-qh.myshopify.com --theme 143306162263 --allow-live --nodelete
```

Changes made in the Shopify theme editor are saved in `config/settings_data.json` and `templates/*.json`. Pull them before pushing so they aren't overwritten:

```bash
shopify theme pull --store qjx9hn-qh.myshopify.com --theme 143306162263 --only 'config/*' --only 'templates/*'
```
