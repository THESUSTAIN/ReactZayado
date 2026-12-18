-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Fournisseur d'e-mails global (Admin › Configuration des SSO › Fournisseur d'e-mails)
-- Date : 2026-12-06 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu : 1 table NOUVELLE. Aucune table existante n'est modifiée, aucune donnée supprimée.
--   email_config  ligne « selection » : fournisseur et mode (SMTP / API) choisis ;
--                 une ligne par fournisseur : identifiants (secrets chiffrés avec FERNET_KEY si USER_BD_EMAIL_KEYS=true)
--
-- Table vide = comportement actuel inchangé : envoi « automatique » (Brevo par BREVO_API_KEY, puis relais Emergent).
-- Les adresses de retour SSO éditables (même livraison) n'ont besoin d'aucune migration : elles sont rangées
-- dans les colonnes existantes de sso_methodes.
--
-- Rejouable sans risque (CREATE TABLE IF NOT EXISTS). Équivaut à la commande de pré-déploiement
-- « python -m bases_de_donnees.migrer », qui crée exactement cette table à partir du code.
--
-- Avant : faire une sauvegarde (phpMyAdmin › Exporter, ou mysqldump).
-- Après : SELECT COUNT(*) FROM information_schema.tables
--         WHERE table_schema = DATABASE() AND table_name = 'email_config';
--         → 1
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- ── email_config
CREATE TABLE IF NOT EXISTS email_config (
	cle VARCHAR(30) NOT NULL, 
	champs_publics TEXT, 
	secrets_chiffres TEXT, 
	maj_ts BIGINT NOT NULL, 
	maj_par VARCHAR(36) NOT NULL, 
	PRIMARY KEY (cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
