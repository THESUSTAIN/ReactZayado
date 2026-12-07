-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Marketplace : CMS de l'espace administrateur (/espace-admin)
-- Date : 2026-12-07 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu :
--   8 tables NOUVELLES
--     cms_bannieres              bannières par emplacement (accueil, promotions, rayons, blog), période d'affichage
--     cms_categories_articles    catégories du blog
--     cms_articles               articles du blog (brouillon, publié, archivé)
--     cms_pages                  pages de contenu et pages système (créées d'office au premier affichage)
--     cms_versions               historique restaurable des articles et des pages (30 dernières versions)
--     marketplace_attributs      attributs réutilisables (Couleur, Taille…) et leurs valeurs
--     marketplace_fiches_cms     attributs, mise en avant et prix barré d'une fiche produit / service
--     marketplace_variantes      variantes d'une fiche (attributs, prix, stock, image)
--
-- Aucune table existante n'est modifiée ; rien n'est supprimé ni renommé. Rejouable (IF NOT EXISTS).
-- À passer APRÈS 2026-12-06_marketplace_rendez_vous.sql.
-- Avant : sauvegarde (phpMyAdmin › Exporter).
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- ── cms_bannieres
CREATE TABLE IF NOT EXISTS cms_bannieres (
	id VARCHAR(36) NOT NULL, 
	emplacement VARCHAR(30) NOT NULL, 
	titre VARCHAR(160) NOT NULL, 
	sous_titre VARCHAR(255) NOT NULL, 
	texte_bouton VARCHAR(60) NOT NULL, 
	lien VARCHAR(500) NOT NULL, 
	image VARCHAR(500) NOT NULL, 
	image_mobile VARCHAR(500) NOT NULL, 
	ordre INTEGER NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	debut DATETIME, 
	fin DATETIME, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	maj_par VARCHAR(36), 
	PRIMARY KEY (id), 
	KEY ix_cms_bannieres_emplacement (emplacement), 
	KEY ix_cms_bannieres_statut (statut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── cms_categories_articles
CREATE TABLE IF NOT EXISTS cms_categories_articles (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(140) NOT NULL, 
	nom VARCHAR(120) NOT NULL, 
	resume VARCHAR(500) NOT NULL, 
	image VARCHAR(500) NOT NULL, 
	ordre INTEGER NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE KEY ix_cms_categories_articles_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── cms_articles
CREATE TABLE IF NOT EXISTS cms_articles (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(200) NOT NULL, 
	titre VARCHAR(255) NOT NULL, 
	resume TEXT NOT NULL, 
	contenu TEXT NOT NULL, 
	image VARCHAR(500) NOT NULL, 
	auteur VARCHAR(120) NOT NULL, 
	tags VARCHAR(255) NOT NULL, 
	categorie_ids JSON NOT NULL, 
	seo_titre VARCHAR(255) NOT NULL, 
	seo_description VARCHAR(500) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	publie_le DATETIME, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	maj_par VARCHAR(36), 
	PRIMARY KEY (id), 
	KEY ix_cms_articles_publie_le (publie_le), 
	UNIQUE KEY ix_cms_articles_slug (slug), 
	KEY ix_cms_articles_statut (statut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── cms_pages
CREATE TABLE IF NOT EXISTS cms_pages (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(180) NOT NULL, 
	titre VARCHAR(255) NOT NULL, 
	contenu TEXT NOT NULL, 
	seo_titre VARCHAR(255) NOT NULL, 
	seo_description VARCHAR(500) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	systeme BOOL NOT NULL, 
	editable BOOL NOT NULL, 
	publie_le DATETIME, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	maj_par VARCHAR(36), 
	PRIMARY KEY (id), 
	UNIQUE KEY ix_cms_pages_slug (slug), 
	KEY ix_cms_pages_statut (statut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── cms_versions
CREATE TABLE IF NOT EXISTS cms_versions (
	id VARCHAR(36) NOT NULL, 
	type VARCHAR(20) NOT NULL, 
	cible_id VARCHAR(36) NOT NULL, 
	numero INTEGER NOT NULL, 
	donnees JSON NOT NULL, 
	note VARCHAR(120) NOT NULL, 
	auteur_id VARCHAR(36), 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_cms_versions_cible_id (cible_id), 
	KEY ix_cms_versions_type (type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_attributs
CREATE TABLE IF NOT EXISTS marketplace_attributs (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(100) NOT NULL, 
	nom VARCHAR(80) NOT NULL, 
	valeurs JSON NOT NULL, 
	ordre INTEGER NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE KEY ix_marketplace_attributs_slug (slug)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_fiches_cms
CREATE TABLE IF NOT EXISTS marketplace_fiches_cms (
	produit_id VARCHAR(36) NOT NULL, 
	attributs JSON NOT NULL, 
	mis_en_avant BOOL NOT NULL, 
	prix_barre VARCHAR(20), 
	maj_le DATETIME NOT NULL, 
	maj_par VARCHAR(36), 
	PRIMARY KEY (produit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_variantes
CREATE TABLE IF NOT EXISTS marketplace_variantes (
	id VARCHAR(36) NOT NULL, 
	produit_id VARCHAR(36) NOT NULL, 
	nom VARCHAR(160) NOT NULL, 
	attributs JSON NOT NULL, 
	sku VARCHAR(80) NOT NULL, 
	prix VARCHAR(20), 
	prix_barre VARCHAR(20), 
	stock INTEGER, 
	image VARCHAR(500) NOT NULL, 
	actif BOOL NOT NULL, 
	ordre INTEGER NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_variantes_produit_id (produit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
