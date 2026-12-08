# Templates Martfury — sources d'origine (lecture seule)

Copie **non modifiée** des pages et composants du thème Martfury React (`martfury_react`, dossier
`templete/martfury_react_package`) qui servent de référence aux templates du Page Builder.

- `app/` : pages d'origine (accueils, listes de produits, fiches produit, blog, articles, boutiques, pages du site).
- `components/partials/` et `components/shared/` : sections, en-têtes et pieds de page d'origine.

Ce dossier n'est **pas compilé** par Next.js (hors de `src/`) : il sert de référence et de source de reprise.

## Quatre états distincts

| État | Où | Modifié par |
| --- | --- | --- |
| Template original | ce dossier + `src/page-builder/templates/index.js` (définition JSON) | le code seulement |
| Configuration personnalisée d'un template | document `template:{id}` (table `builder_documents`) | Page Builder › Templates › Personnaliser |
| Page associée (brouillon) | document `page:{id}` ou `vitrine:{…}` (`template_id` retenu) | Page Builder |
| Version publiée | colonne `publie` du même document + table `builder_versions` | Page Builder › Publier |

## Correspondance

| Template du Page Builder | Original Martfury |
| --- | --- |
| Marketplace Full Width | `app/page.jsx` (home-default) |
| Marketplace V1 à V4 | `app/home/market-place`, `market-place-2`, `-3`, `-4` |
| Auto Parts, Technology, Electronic, Furniture | `app/home/auto-part`, `technology`, `electronic`, `furniture` |
| Shop Default, Categories, Sidebar, Without Banner, Carousel | `app/shop`, `shop-categories`, `shop-sidebar`, `shop-sidebar-without-banner`, `shop-carousel` |
| Fiche Default, Extended, Full Content, Boxed, Sidebar | `app/product/[pid]`, `extended`, `full-content`, `boxed`, `sidebar` |
| Store List | `app/stores` |
| Blog Grid, Small Thumb, Left / Right Sidebar | `app/blog`, `blog-small-thumbnail`, `blog-left-sidebar`, `blog-right-sidebar` |
| Single Blog 1 à 3 | `app/post/default`, `detail-2`, `detail-3` |
| À propos, Contact, FAQ, 404, Devenir vendeur | `app/page/about-us`, `contact-us`, `faqs`, `page-404`, `app/vendor/become-a-vendor` |
| En-têtes et pieds de page | `components/shared/headers`, `components/shared/footers` |

Les textes de démonstration de Martfury (« Welcome to Martfury », fausses marques, faux avis…) ne sont **pas**
repris : les widgets lisent les vraies fiches, rayons, boutiques, bannières et articles de la Marketplace.
