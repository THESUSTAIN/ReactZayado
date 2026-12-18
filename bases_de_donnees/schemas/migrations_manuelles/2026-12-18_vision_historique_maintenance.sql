-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Corrections de l'audit du 10/12/2026 : versions des tableaux Vision et mode maintenance
-- Date : 2026-12-18 · Base cible : MariaDB (Hostinger, production)
--
-- Contenu : 2 tables NOUVELLES. Aucune table existante n'est modifiée, aucune donnée supprimée ni modifiée.
--   vision_board_historique   versions précédentes de chaque tableau Vision (gardées avant toute suppression de
--                             cartes, 30 par tableau) : un tableau écrasé par erreur se restaure
--   maintenance_applications  mode maintenance de Marketplace, Zayado App et Zayado Entreprise (Admin › Paramètres)
--
-- Tables vides = comportement actuel : aucune version gardée pour l'instant, aucune application en maintenance.
--
-- Rejouable sans risque (IF NOT EXISTS). Le serveur crée aussi ces tables seul au démarrage (create_all) si l'utilisateur
-- de la base a le droit CREATE ; ce fichier sert si ce droit manque.
--
-- Avant : faire une sauvegarde (phpMyAdmin › Exporter, ou mysqldump).
-- Après : SELECT COUNT(*) FROM information_schema.tables
--         WHERE table_schema = DATABASE() AND table_name IN ('vision_board_historique', 'maintenance_applications');
--         → 2
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- ── vision_board_historique
CREATE TABLE IF NOT EXISTS vision_board_historique (
	id VARCHAR(36) NOT NULL, 
	board_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cle VARCHAR(40) NOT NULL, 
	cards JSON NOT NULL, 
	nb INTEGER NOT NULL, 
	raison VARCHAR(40) NOT NULL, 
	auteur_id VARCHAR(36) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE INDEX IF NOT EXISTS ix_vision_board_historique_board_id ON vision_board_historique (board_id);
CREATE INDEX IF NOT EXISTS ix_vision_board_historique_created_at ON vision_board_historique (created_at);
CREATE INDEX IF NOT EXISTS ix_vision_board_historique_user_id ON vision_board_historique (user_id);

-- ── maintenance_applications
CREATE TABLE IF NOT EXISTS maintenance_applications (
	application VARCHAR(20) NOT NULL, 
	active BOOL NOT NULL, 
	message TEXT, 
	maj_par VARCHAR(36), 
	maj_le DATETIME, 
	PRIMARY KEY (application)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


