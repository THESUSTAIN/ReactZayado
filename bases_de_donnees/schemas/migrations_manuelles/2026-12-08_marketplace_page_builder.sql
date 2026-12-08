-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Marketplace : Page Builder visuel (/page-builder, module indépendant de Pages)
-- Date : 2026-12-08 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu :
--   2 tables NOUVELLES (documents JSON versionnés, aucune table par widget ni par section)
--     builder_documents   une mise en page par clé : page:{id cms_pages}, vitrine:{accueil…}, site, template:{id},
--                         modele:{id} — brouillon et version publiée séparés, révision (conflits), verrou doux
--     builder_versions    historique : sauvegardes, sauvegardes automatiques, publications (jamais supprimées),
--                         restaurations
--
-- Aucune table existante n'est modifiée (cms_pages reste celle de la rubrique Pages) ; rien n'est supprimé.
-- Rejouable (IF NOT EXISTS). À passer APRÈS 2026-12-07_marketplace_cms_adresses_seo.sql.
-- Avant : sauvegarde (phpMyAdmin › Exporter).
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- ── builder_documents
CREATE TABLE IF NOT EXISTS builder_documents (
	id VARCHAR(36) NOT NULL,
	cle VARCHAR(80) NOT NULL,
	type VARCHAR(20) NOT NULL,
	page_id VARCHAR(36),
	template_id VARCHAR(80),
	nom VARCHAR(160) NOT NULL,
	brouillon JSON NOT NULL,
	publie JSON,
	statut VARCHAR(20) NOT NULL,
	revision INTEGER NOT NULL,
	verrou_par VARCHAR(36),
	verrou_le DATETIME,
	cree_le DATETIME NOT NULL,
	maj_le DATETIME NOT NULL,
	maj_par VARCHAR(36),
	publie_le DATETIME,
	publie_par VARCHAR(36),
	PRIMARY KEY (id),
	UNIQUE KEY ix_builder_documents_cle (cle),
	KEY ix_builder_documents_type (type),
	KEY ix_builder_documents_page_id (page_id),
	KEY ix_builder_documents_statut (statut)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── builder_versions
CREATE TABLE IF NOT EXISTS builder_versions (
	id VARCHAR(36) NOT NULL,
	document_id VARCHAR(36) NOT NULL,
	numero INTEGER NOT NULL,
	type VARCHAR(20) NOT NULL,
	donnees JSON NOT NULL,
	note VARCHAR(160) NOT NULL,
	auteur_id VARCHAR(36),
	cree_le DATETIME NOT NULL,
	PRIMARY KEY (id),
	KEY ix_builder_versions_document_id (document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
