-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Offre Marketplace : catégories, services, boutiques multiples, clients, messagerie
-- Date : 2026-12-06 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu :
--   6 tables NOUVELLES
--     marketplace_categories       catégories administrées (parent facultatif, type produit / service / tous)
--     marketplace_boutiques        0 à N boutiques par vendeur (la boutique d'avant devient la « principale »)
--     marketplace_clients_notes    notes privées et étiquettes du vendeur sur ses clients
--     marketplace_options_vendeur  options payantes par vendeur (« chat » = messagerie directe)
--     marketplace_conversations    conversations client ↔ boutique
--     marketplace_messages         messages
--   6 colonnes AJOUTÉES (toutes NULL autorisé : les lignes existantes gardent leur sens d'avant)
--     vendor_products.type_offre, categorie_id, boutique_id, service
--     marketplace_lignes.boutique_id, type_offre
--   Données : les 9 catégories par défaut (les 5 rayons historiques + 4 catégories de services), puis
--   rattachement des fiches existantes à la catégorie de même nom que leur rayon texte.
--
-- Aucune table ni colonne existante n'est supprimée ou renommée, aucune donnée supprimée.
-- Boutiques : rien à créer ici. Tant qu'un vendeur n'a pas de ligne dans marketplace_boutiques, la vitrine utilise
-- sa boutique d'avant (nom de boutique du profil) avec le MÊME slug ; elle est enregistrée automatiquement, toujours
-- avec ce slug, à sa première visite de l'onglet Boutiques ou à sa prochaine fiche.
--
-- Rejouable : CREATE TABLE IF NOT EXISTS, ADD COLUMN IF NOT EXISTS (MariaDB 10.0.2+), INSERT IGNORE.
-- (Le serveur ajoute aussi lui-même les colonnes manquantes au démarrage ; ce fichier rend l'opération explicite.)
--
-- Avant : faire une sauvegarde (phpMyAdmin › Exporter, ou mysqldump).
-- Après : SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = DATABASE()
--           AND table_name IN ('marketplace_categories', 'marketplace_boutiques', 'marketplace_clients_notes',
--                              'marketplace_options_vendeur', 'marketplace_conversations', 'marketplace_messages');
--         → 6
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- ── marketplace_categories
CREATE TABLE IF NOT EXISTS marketplace_categories (
	id VARCHAR(36) NOT NULL, 
	slug VARCHAR(140) NOT NULL, 
	nom VARCHAR(120) NOT NULL, 
	parent_id VARCHAR(36), 
	type VARCHAR(20) NOT NULL, 
	description TEXT NOT NULL, 
	ordre INTEGER NOT NULL, 
	actif BOOL NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE KEY ix_marketplace_categories_slug (slug), 
	KEY ix_marketplace_categories_parent_id (parent_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_boutiques
CREATE TABLE IF NOT EXISTS marketplace_boutiques (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	nom VARCHAR(160) NOT NULL, 
	slug VARCHAR(180) NOT NULL, 
	description TEXT NOT NULL, 
	email_contact VARCHAR(255) NOT NULL, 
	telephone VARCHAR(40) NOT NULL, 
	site VARCHAR(255) NOT NULL, 
	logo VARCHAR(500) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	principale BOOL NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE KEY ix_marketplace_boutiques_slug (slug), 
	KEY ix_marketplace_boutiques_vendeur_id (vendeur_id), 
	KEY ix_marketplace_boutiques_statut (statut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_clients_notes
CREATE TABLE IF NOT EXISTS marketplace_clients_notes (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	client_id VARCHAR(36) NOT NULL, 
	note TEXT NOT NULL, 
	etiquettes JSON NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_mp_client_note UNIQUE (vendeur_id, client_id), 
	KEY ix_marketplace_clients_notes_vendeur_id (vendeur_id), 
	KEY ix_marketplace_clients_notes_client_id (client_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_options_vendeur
CREATE TABLE IF NOT EXISTS marketplace_options_vendeur (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	`option` VARCHAR(40) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	jusqu_au DATETIME, 
	motif VARCHAR(500) NOT NULL, 
	demande_le DATETIME, 
	decide_par VARCHAR(36), 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_mp_option_vendeur UNIQUE (vendeur_id, `option`), 
	KEY ix_marketplace_options_vendeur_vendeur_id (vendeur_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_conversations
CREATE TABLE IF NOT EXISTS marketplace_conversations (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	client_id VARCHAR(36) NOT NULL, 
	boutique_id VARCHAR(80) NOT NULL, 
	produit_id VARCHAR(36), 
	sujet VARCHAR(255) NOT NULL, 
	dernier_extrait VARCHAR(200) NOT NULL, 
	non_lus_vendeur INTEGER NOT NULL, 
	non_lus_client INTEGER NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_conversations_maj_le (maj_le), 
	KEY ix_marketplace_conversations_boutique_id (boutique_id), 
	KEY ix_marketplace_conversations_client_id (client_id), 
	KEY ix_marketplace_conversations_vendeur_id (vendeur_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_messages
CREATE TABLE IF NOT EXISTS marketplace_messages (
	id VARCHAR(36) NOT NULL, 
	conversation_id VARCHAR(36) NOT NULL, 
	auteur_id VARCHAR(36) NOT NULL, 
	`role` VARCHAR(10) NOT NULL, 
	texte TEXT NOT NULL, 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_messages_auteur_id (auteur_id), 
	KEY ix_marketplace_messages_conversation_id (conversation_id), 
	KEY ix_marketplace_messages_cree_le (cree_le)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Colonnes ajoutées
ALTER TABLE vendor_products ADD COLUMN IF NOT EXISTS type_offre VARCHAR(20) NULL;
ALTER TABLE vendor_products ADD COLUMN IF NOT EXISTS categorie_id VARCHAR(36) NULL;
ALTER TABLE vendor_products ADD COLUMN IF NOT EXISTS boutique_id VARCHAR(36) NULL;
ALTER TABLE vendor_products ADD COLUMN IF NOT EXISTS service JSON NULL;
ALTER TABLE vendor_products ADD INDEX IF NOT EXISTS ix_vendor_products_categorie_id (categorie_id);
ALTER TABLE vendor_products ADD INDEX IF NOT EXISTS ix_vendor_products_boutique_id (boutique_id);
ALTER TABLE marketplace_lignes ADD COLUMN IF NOT EXISTS boutique_id VARCHAR(80) NULL;
ALTER TABLE marketplace_lignes ADD COLUMN IF NOT EXISTS type_offre VARCHAR(20) NULL;
ALTER TABLE marketplace_lignes ADD INDEX IF NOT EXISTS ix_marketplace_lignes_boutique_id (boutique_id);

-- ── Catégories par défaut (ignorées si un slug existe déjà)
INSERT IGNORE INTO marketplace_categories (id, slug, nom, parent_id, type, description, ordre, actif, cree_le, maj_le) VALUES
  (UUID(), 'corps',          'Corps',          NULL, 'produit', '', 0, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'ame',            'Âme',            NULL, 'produit', '', 1, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'rituel',         'Rituel',         NULL, 'produit', '', 2, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'organisation',   'Organisation',   NULL, 'produit', '', 3, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'pack',           'Pack',           NULL, 'produit', '', 4, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'accompagnement', 'Accompagnement', NULL, 'service', '', 5, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'formation',      'Formation',      NULL, 'service', '', 6, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'conseil',        'Conseil',        NULL, 'service', '', 7, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()),
  (UUID(), 'bien-etre',      'Bien-être',      NULL, 'service', '', 8, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP());

-- ── Fiches existantes rattachées à la catégorie de même nom que leur rayon (le texte « categorie » est conservé)
UPDATE vendor_products p
  JOIN marketplace_categories c ON c.nom = p.categorie
   SET p.categorie_id = c.id
 WHERE p.categorie_id IS NULL AND p.categorie IS NOT NULL AND p.categorie <> '';

-- ── Contrôle
SELECT (SELECT COUNT(*) FROM marketplace_categories) AS categories,
       (SELECT COUNT(*) FROM vendor_products WHERE categorie_id IS NOT NULL) AS fiches_rattachees,
       (SELECT COUNT(*) FROM vendor_products WHERE categorie IS NOT NULL AND categorie <> '' AND categorie_id IS NULL) AS fiches_sans_categorie;
