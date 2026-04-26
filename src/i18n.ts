/**
 * Patterns regex bilingues pour gerer l'i18n chaotique d'Asten Retail.
 *
 * Sur Asten, certains textes sont en francais, d'autres en anglais, melanges
 * sur la meme page (ex: modal "Ajout produits" avec bouton "Add all page" a
 * cote d'un bouton "Ajouter la selection"). Donc on ne peut PAS se fier a
 * une langue stable, il faut toujours matcher les deux.
 *
 * Tous les patterns sont case-insensitive (`/i`) et anchored (`^...$`) quand
 * c'est possible, pour eviter les faux positifs.
 */

export const i18n = {
  // ---- Page de login ----
  identifier: /^(identifier|identifiant|user(name)?|nom d'utilisateur)$/i,
  password: /^(password|mot de passe)$/i,
  enter: /^(enter|entrer|connexion|connecter|se connecter|sign in|log in)$/i,

  // ---- Page Print Labels (Imprimer etiquettes) ----
  // Le bouton qui ouvre le modal de recherche.
  // IMPORTANT : sur Asten le terme peut etre "produits" OU "articles" OU "items"
  // selon la langue de session. Aussi, l'aria-label peut etre court ("ajout articles")
  // alors que le texte visible est plus long ("Ajouter articles" / "Add products").
  // Pattern : (ajout|add) ... (produit|article|item)s
  addProducts: /^\s*(ajout(er)?|add)\b.*?\b(produits?|articles?|items?)\s*$/i,

  // ---- Selecteurs ng-click stables backend Asten ----
  // Identifiants internes du dev Asten, beaucoup plus durables que le texte
  // visible (qui change selon la langue ou peut etre vide en HTML statique).

  // Bouton "Ajouter articles" sur la page Print Labels
  addProductsNgClick: 'add_products',

  // Bouton loupe de recherche dans le modal (parentheses vides EXACTES,
  // sinon on matche aussi les liens de pagination "search_filter(page=p.page)")
  searchFilterNgClick: 'search_filter()',

  // Bouton blanc "Add all page" / "Ajouter toute la page" du modal
  // (selectionne tous les items de la page courante puis les ajoute)
  addAllPageNgClick: 'select_all_items',

  // Bouton rouge "Ajouter la selection" / "Add selection" du modal
  // (ajoute uniquement les items coches manuellement)
  addSelectionNgClick: 'add_selected_items',

  // ---- Modal "Ajout produits" / "Add products" / "Ajout articles" ----
  // Le titre du modal (sert a confirmer qu'il s'est bien ouvert)
  modalTitle: /(ajout(er)?|add)\b.*?\b(produits?|articles?|items?)/i,

  // Bouton blanc qui ajoute tous les resultats de la page courante
  // (notre methode preferee : pour un EAN unique, il n'y a qu'1 ligne donc pareil que cocher)
  addAllPage: /(add\s+(all\s+)?(the\s+)?page|ajouter\s+(toute\s+)?(la\s+)?page)/i,

  // Bouton rouge qui ajoute uniquement les lignes cochees
  addSelection: /(add\s+(the\s+)?selection|ajouter\s+(la\s+)?s[eé]lection)/i,

  // Indicateur "aucun resultat" dans le tableau
  noResult: /(no result|aucun r[eé]sultat|aucun produit|no products?|no items?)/i,
} as const
