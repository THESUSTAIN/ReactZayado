-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Configuration des SSO (Admin › Paramètres › Configuration des SSO)
-- Date : 2026-12-06 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu : 1 table NOUVELLE. Aucune table existante n'est modifiée, aucune donnée supprimée.
--   sso_methodes  activation de chaque méthode de connexion par application (Marketplace, Zayado App)
--                 et, si USER_BD_SSO_KEYS=true, identifiants chiffrés avec FERNET_KEY
--
-- Table vide = comportement actuel inchangé : toutes les méthodes restent activées et les identifiants
-- sont lus dans les variables d'environnement.
--
-- Rejouable sans risque (CREATE TABLE IF NOT EXISTS). Équivaut à la commande de pré-déploiement
-- « python -m bases_de_donnees.migrer », qui crée exactement cette table à partir du code.
--
-- Avant : faire une sauvegarde (phpMyAdmin › Exporter, ou mysqldump).
-- Après : SELECT COUNT(*) FROM information_schema.tables
--         WHERE table_schema = DATABASE() AND table_name = 'sso_methodes';
--         → 1
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- ── sso_methodes
CREATE TABLE IF NOT EXISTS sso_methodes (
	methode VARCHAR(20) NOT NULL, 
	actif_app BOOL NOT NULL, 
	actif_marketplace BOOL NOT NULL, 
	champs_publics TEXT, 
	secrets_chiffres TEXT, 
	maj_ts BIGINT NOT NULL, 
	maj_par VARCHAR(36) NOT NULL, 
	PRIMARY KEY (methode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
