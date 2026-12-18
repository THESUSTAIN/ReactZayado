-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — E-mails par application (Admin › Paramètres › E-mails)
-- Date : 2026-12-06 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu : 4 tables NOUVELLES. Aucune table existante n'est modifiée, aucune donnée supprimée.
--   email_app_parametres   paramètres d'expédition propres à Marketplace / Zayado App
--                          (nom et adresse d'expédition, réponse, langue, durée du lien magique, logo)
--   email_modeles          templates de chaque application (brouillon courant), unique par (application, cle, langue)
--   email_modele_versions  versions publiées (historique, restauration)
--   email_journal          journal des envois (application, type, destinataire, fournisseur, statut,
--                          identifiant du message, erreur) — jamais de secret ni de jeton
--
-- Tables vides = comportement actuel inchangé : textes d'origine des e-mails, lien magique valable 15 minutes.
-- À appliquer APRÈS 2026-12-06_fournisseur_emails.sql (table email_config).
--
-- Rejouable sans risque (CREATE TABLE IF NOT EXISTS). Équivaut à la commande de pré-déploiement
-- « python -m bases_de_donnees.migrer », qui crée exactement ces tables à partir du code.
--
-- Avant : faire une sauvegarde (phpMyAdmin › Exporter, ou mysqldump).
-- Après : SELECT COUNT(*) FROM information_schema.tables
--         WHERE table_schema = DATABASE()
--           AND table_name IN ('email_app_parametres', 'email_modeles', 'email_modele_versions', 'email_journal');
--         → 4
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- ── email_app_parametres
CREATE TABLE IF NOT EXISTS email_app_parametres (
	application VARCHAR(20) NOT NULL, 
	expediteur_nom VARCHAR(120), 
	expediteur_email VARCHAR(255), 
	repondre_a VARCHAR(255), 
	langue_defaut VARCHAR(8) NOT NULL, 
	lien_magique_minutes INTEGER NOT NULL, 
	logo_url VARCHAR(500), 
	maj_ts BIGINT, 
	maj_par VARCHAR(36), 
	PRIMARY KEY (application)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── email_modeles
CREATE TABLE IF NOT EXISTS email_modeles (
	id VARCHAR(36) NOT NULL, 
	application VARCHAR(20) NOT NULL, 
	cle VARCHAR(60) NOT NULL, 
	langue VARCHAR(8) NOT NULL, 
	nom VARCHAR(120) NOT NULL, 
	sujet VARCHAR(255) NOT NULL, 
	html MEDIUMTEXT NOT NULL, 
	texte MEDIUMTEXT NOT NULL, 
	editeur VARCHAR(10) NOT NULL, 
	envelopper BOOL NOT NULL, 
	version_publiee INTEGER NOT NULL, 
	cree_ts BIGINT, 
	maj_ts BIGINT, 
	maj_par VARCHAR(36), 
	PRIMARY KEY (id), 
	CONSTRAINT uq_email_modele_app_cle_langue UNIQUE (application, cle, langue), 
	KEY ix_email_modeles_application (application)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── email_modele_versions
CREATE TABLE IF NOT EXISTS email_modele_versions (
	id VARCHAR(36) NOT NULL, 
	modele_id VARCHAR(36) NOT NULL, 
	application VARCHAR(20) NOT NULL, 
	numero INTEGER NOT NULL, 
	sujet VARCHAR(255) NOT NULL, 
	html MEDIUMTEXT NOT NULL, 
	texte MEDIUMTEXT NOT NULL, 
	envelopper BOOL NOT NULL, 
	note VARCHAR(255), 
	publie_ts BIGINT, 
	publie_par VARCHAR(36), 
	PRIMARY KEY (id), 
	KEY ix_email_modele_versions_application (application), 
	KEY ix_email_modele_versions_modele_id (modele_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── email_journal
CREATE TABLE IF NOT EXISTS email_journal (
	id VARCHAR(36) NOT NULL, 
	ts BIGINT NOT NULL, 
	application VARCHAR(20) NOT NULL, 
	type_email VARCHAR(60) NOT NULL, 
	destinataire VARCHAR(255) NOT NULL, 
	fournisseur VARCHAR(120), 
	statut VARCHAR(10) NOT NULL, 
	message_id VARCHAR(255), 
	erreur VARCHAR(500), 
	PRIMARY KEY (id), 
	KEY ix_email_journal_application (application), 
	KEY ix_email_journal_ts (ts)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
