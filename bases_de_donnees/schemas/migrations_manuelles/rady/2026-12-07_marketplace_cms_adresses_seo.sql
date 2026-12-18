-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Migration manuelle — Marketplace : adresses libres des pages et articles, bloc Référencement SEO / GEO
-- Date : 2026-12-07 · Base cible : MariaDB / MySQL (Hostinger, production)
--
-- Contenu :
--   1 table NOUVELLE
--     cms_redirections   ancienne adresse d'une page ou d'un article → son adresse actuelle (redirection 301)
--   5 colonnes AJOUTÉES à cms_pages et à cms_articles (bloc « Référencement SEO / GEO » de l'éditeur)
--     seo_mots_cles      mots-clés (meta keywords et schema.org)
--     seo_image          image de partage (Open Graph, X/Twitter)
--     seo_indexer        1 = indexable par les moteurs ; 0 = noindex
--     geo_resume         résumé « en bref » citable par les moteurs IA, affiché en tête de page
--     geo_faq            questions-réponses (JSON) affichées en bas de page et publiées en FAQPage (JSON-LD)
--   Liens internes des contenus : « (/page/x) » et « (/blog/x) » deviennent « (/x) » (pages et articles sont servis
--   à la racine de la vitrine ; les anciennes adresses /page/… et /blog/… redirigent aussi côté vitrine).
--
-- Rien n'est supprimé ni renommé. Rejouable : chaque colonne n'est ajoutée que si elle manque
-- (information_schema, compatible MySQL 8 et MariaDB), la table avec IF NOT EXISTS, les liens déjà convertis
-- ne changent plus.
-- À passer APRÈS 2026-12-07_marketplace_cms.sql (et après 2026-12-07_marketplace_cms_contenus_shopify.sql
-- si vous l'importez).
-- Avant : sauvegarde (phpMyAdmin › Exporter).
-- ════════════════════════════════════════════════════════════════════════════════════════════════

-- ── cms_redirections
CREATE TABLE IF NOT EXISTS cms_redirections (
	id VARCHAR(36) NOT NULL, 
	source VARCHAR(200) NOT NULL, 
	cible_type VARCHAR(20) NOT NULL, 
	cible_id VARCHAR(36) NOT NULL, 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE KEY ix_cms_redirections_source (source), 
	KEY ix_cms_redirections_cible_id (cible_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── cms_pages : colonnes SEO / GEO
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_pages ADD COLUMN seo_mots_cles VARCHAR(255) NOT NULL DEFAULT ''''', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_pages' AND column_name = 'seo_mots_cles');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_pages ADD COLUMN seo_image VARCHAR(500) NOT NULL DEFAULT ''''', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_pages' AND column_name = 'seo_image');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_pages ADD COLUMN seo_indexer BOOL NOT NULL DEFAULT 1', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_pages' AND column_name = 'seo_indexer');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_pages ADD COLUMN geo_resume TEXT NULL', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_pages' AND column_name = 'geo_resume');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_pages ADD COLUMN geo_faq JSON NULL', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_pages' AND column_name = 'geo_faq');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;

-- ── cms_articles : colonnes SEO / GEO
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_articles ADD COLUMN seo_mots_cles VARCHAR(255) NOT NULL DEFAULT ''''', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_articles' AND column_name = 'seo_mots_cles');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_articles ADD COLUMN seo_image VARCHAR(500) NOT NULL DEFAULT ''''', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_articles' AND column_name = 'seo_image');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_articles ADD COLUMN seo_indexer BOOL NOT NULL DEFAULT 1', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_articles' AND column_name = 'seo_indexer');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_articles ADD COLUMN geo_resume TEXT NULL', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_articles' AND column_name = 'geo_resume');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;
SET @q = (SELECT IF(COUNT(*) = 0, 'ALTER TABLE cms_articles ADD COLUMN geo_faq JSON NULL', 'SELECT 1') FROM information_schema.columns
          WHERE table_schema = DATABASE() AND table_name = 'cms_articles' AND column_name = 'geo_faq');
PREPARE etape FROM @q; EXECUTE etape; DEALLOCATE PREPARE etape;

-- ── Liens internes vers les nouvelles adresses (racine de la vitrine)
UPDATE cms_pages SET contenu = REPLACE(REPLACE(contenu, '](/page/', ']('), '](/blog/', '](/')
  WHERE contenu LIKE '%](/page/%' OR contenu LIKE '%](/blog/%';
UPDATE cms_articles SET contenu = REPLACE(REPLACE(contenu, '](/page/', ']('), '](/blog/', '](/')
  WHERE contenu LIKE '%](/page/%' OR contenu LIKE '%](/blog/%';

-- Après : SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE()
--           AND table_name IN ('cms_pages', 'cms_articles') AND column_name IN
--           ('seo_mots_cles', 'seo_image', 'seo_indexer', 'geo_resume', 'geo_faq');   → 10
