-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Marketplace : prise de rendez-vous pour les services
-- Date : 2026-12-06 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu :
--   3 tables NOUVELLES
--     marketplace_disponibilites   plages hebdomadaires du vendeur (jour 0-6, HH:MM-HH:MM)
--     marketplace_absences         absences / congés du vendeur
--     marketplace_rendez_vous      rendez-vous (en_attente 30 min jusqu'au paiement, confirme, annule, realise)
--   1 colonne AJOUTÉE (NULL autorisé) : marketplace_lignes.rendez_vous_id
--
-- Rien n'est supprimé ni renommé. Rejouable (IF NOT EXISTS). À passer APRÈS 2026-12-06_marketplace_offre.sql.
-- Avant : sauvegarde (phpMyAdmin › Exporter).
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- ── marketplace_disponibilites
CREATE TABLE IF NOT EXISTS marketplace_disponibilites (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	jour INTEGER NOT NULL, 
	debut VARCHAR(5) NOT NULL, 
	fin VARCHAR(5) NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_disponibilites_vendeur_id (vendeur_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_absences
CREATE TABLE IF NOT EXISTS marketplace_absences (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	debut DATETIME NOT NULL, 
	fin DATETIME NOT NULL, 
	motif VARCHAR(200) NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_absences_vendeur_id (vendeur_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── marketplace_rendez_vous
CREATE TABLE IF NOT EXISTS marketplace_rendez_vous (
	id VARCHAR(36) NOT NULL, 
	vendeur_id VARCHAR(36) NOT NULL, 
	client_id VARCHAR(36) NOT NULL, 
	produit_id VARCHAR(36) NOT NULL, 
	boutique VARCHAR(160) NOT NULL, 
	titre VARCHAR(255) NOT NULL, 
	modalite VARCHAR(20) NOT NULL, 
	debut DATETIME NOT NULL, 
	fin DATETIME NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	expire_le DATETIME, 
	commande_id VARCHAR(36), 
	note_client TEXT NOT NULL, 
	motif_annulation VARCHAR(500) NOT NULL, 
	annule_par VARCHAR(10) NOT NULL, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	KEY ix_marketplace_rendez_vous_vendeur_id (vendeur_id), 
	KEY ix_marketplace_rendez_vous_statut (statut), 
	KEY ix_marketplace_rendez_vous_client_id (client_id), 
	KEY ix_marketplace_rendez_vous_debut (debut), 
	KEY ix_marketplace_rendez_vous_commande_id (commande_id), 
	KEY ix_marketplace_rendez_vous_produit_id (produit_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ── marketplace_lignes : lien vers le rendez-vous réservé
ALTER TABLE marketplace_lignes ADD COLUMN IF NOT EXISTS rendez_vous_id VARCHAR(36) NULL;
CREATE INDEX IF NOT EXISTS ix_marketplace_lignes_rendez_vous_id ON marketplace_lignes (rendez_vous_id);

-- Vérification : doit renvoyer 3
SELECT COUNT(*) AS tables_rdv FROM information_schema.tables WHERE table_schema = DATABASE()
  AND table_name IN ('marketplace_disponibilites', 'marketplace_absences', 'marketplace_rendez_vous');
