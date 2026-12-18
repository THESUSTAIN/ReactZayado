-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Zayado Marketplace intégrée à l'identité Zayado + vérification d'e-mail
-- Date : 2026-12-05 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu : 7 tables, toutes NOUVELLES. Aucune table existante n'est modifiée, aucune donnée supprimée.
--   marketplace_lignes   lignes de commande Marketplace (commit « ajout marketplace » — déjà présente si ce
--                        commit a été déployé : IF NOT EXISTS la laisse intacte)
--   marketplace_profils  profils CLIENT / VENDEUR / ADMIN Marketplace (n'altère jamais users.role)
--   marketplace_journal  journal des décisions vendeurs et des droits ADMIN Marketplace
--   identites_externes   identités Google / Facebook rattachées à un compte Zayado
--   identite_oauth_etats connexions Google / Facebook en cours (state, PKCE, nonce ; usage unique)
--   identite_en_attente  étape restante d'une connexion Google / Facebook (création ou liaison)
--   verifications_email  vérification de l'adresse e-mail des inscriptions par mot de passe
--
-- Rejouable sans risque (CREATE TABLE IF NOT EXISTS). Équivaut à la commande de pré-déploiement
-- « python -m bases_de_donnees.migrer », qui crée exactement ces tables à partir du code.
--
-- Avant : faire une sauvegarde (phpMyAdmin › Exporter, ou mysqldump).
-- Après : SELECT COUNT(*) FROM information_schema.tables
--         WHERE table_schema = DATABASE() AND table_name IN ('marketplace_lignes','marketplace_profils',
--         'marketplace_journal','identites_externes','identite_oauth_etats','identite_en_attente','verifications_email');
--         → 7
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- ── marketplace_lignes
CREATE TABLE IF NOT EXISTS marketplace_lignes (
	id VARCHAR(36) NOT NULL, 
	commande_id VARCHAR(36) NOT NULL, 
	acheteur_id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	produit_id VARCHAR(36) NOT NULL, 
	boutique VARCHAR(160) NOT NULL, 
	boutique_slug VARCHAR(180) NOT NULL, 
	titre VARCHAR(255) NOT NULL, 
	image TEXT NOT NULL, 
	prix_unitaire VARCHAR(20) NOT NULL, 
	quantite INTEGER NOT NULL, 
	total VARCHAR(20) NOT NULL, 
	frais_port VARCHAR(20) NOT NULL, 
	commission_taux VARCHAR(10), 
	statut VARCHAR(20) NOT NULL, 
	transporteur VARCHAR(80) NOT NULL, 
	numero_suivi VARCHAR(120) NOT NULL, 
	rupture INTEGER NOT NULL, 
	cree_le DATETIME NOT NULL, 
	payee_le DATETIME, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_lignes_acheteur_id (acheteur_id), 
	KEY ix_marketplace_lignes_commande_id (commande_id), 
	KEY ix_marketplace_lignes_produit_id (produit_id), 
	KEY ix_marketplace_lignes_statut (statut), 
	KEY ix_marketplace_lignes_vendeur_id (vendeur_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_profils
CREATE TABLE IF NOT EXISTS marketplace_profils (
	user_id VARCHAR(36) NOT NULL, 
	client_actif BOOL NOT NULL, 
	client_depuis DATETIME, 
	vendeur_statut VARCHAR(20) NOT NULL, 
	vendeur_demande_le DATETIME, 
	vendeur_decide_le DATETIME, 
	vendeur_decide_par VARCHAR(36), 
	vendeur_motif VARCHAR(500), 
	`admin` BOOL NOT NULL, 
	admin_accorde_par VARCHAR(36), 
	admin_accorde_le DATETIME, 
	origine VARCHAR(30), 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_journal
CREATE TABLE IF NOT EXISTS marketplace_journal (
	id VARCHAR(36) NOT NULL, 
	auteur_id VARCHAR(36) NOT NULL, 
	action VARCHAR(40) NOT NULL, 
	cible_id VARCHAR(36), 
	detail TEXT, 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_journal_auteur_id (auteur_id), 
	KEY ix_marketplace_journal_cible_id (cible_id), 
	KEY ix_marketplace_journal_cree_le (cree_le)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── identites_externes
CREATE TABLE IF NOT EXISTS identites_externes (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	fournisseur VARCHAR(20) NOT NULL, 
	sujet VARCHAR(255) NOT NULL, 
	email VARCHAR(255), 
	consentement_ts BIGINT, 
	cree_ts BIGINT NOT NULL, 
	utilise_ts BIGINT, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_identite_fournisseur_sujet UNIQUE (fournisseur, sujet), 
	KEY ix_identites_externes_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── identite_oauth_etats
CREATE TABLE IF NOT EXISTS identite_oauth_etats (
	etat_hash VARCHAR(64) NOT NULL, 
	fournisseur VARCHAR(20) NOT NULL, 
	code_verifier VARCHAR(128) NOT NULL, 
	nonce VARCHAR(64) NOT NULL, 
	navigateur_hash VARCHAR(64) NOT NULL, 
	espace VARCHAR(20) NOT NULL, 
	suite VARCHAR(500) NOT NULL, 
	profil VARCHAR(20) NOT NULL, 
	consentement BOOL NOT NULL, 
	expire_ts BIGINT NOT NULL, 
	utilise_ts BIGINT, 
	cree_ts BIGINT NOT NULL, 
	PRIMARY KEY (etat_hash), 
	KEY ix_identite_oauth_etats_expire_ts (expire_ts)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── identite_en_attente
CREATE TABLE IF NOT EXISTS identite_en_attente (
	ticket_hash VARCHAR(64) NOT NULL, 
	nature VARCHAR(20) NOT NULL, 
	fournisseur VARCHAR(20) NOT NULL, 
	sujet VARCHAR(255) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	prenom VARCHAR(80), 
	navigateur_hash VARCHAR(64) NOT NULL, 
	espace VARCHAR(20) NOT NULL, 
	suite VARCHAR(500) NOT NULL, 
	profil VARCHAR(20) NOT NULL, 
	expire_ts BIGINT NOT NULL, 
	utilise_ts BIGINT, 
	cree_ts BIGINT NOT NULL, 
	PRIMARY KEY (ticket_hash), 
	KEY ix_identite_en_attente_expire_ts (expire_ts)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── verifications_email
CREATE TABLE IF NOT EXISTS verifications_email (
	user_id VARCHAR(36) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	verifie_le DATETIME, 
	methode VARCHAR(20), 
	jeton_hash VARCHAR(64), 
	jeton_expire DATETIME, 
	envoye_le DATETIME, 
	espace VARCHAR(20) NOT NULL, 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (user_id), 
	KEY ix_verifications_email_jeton_hash (jeton_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

