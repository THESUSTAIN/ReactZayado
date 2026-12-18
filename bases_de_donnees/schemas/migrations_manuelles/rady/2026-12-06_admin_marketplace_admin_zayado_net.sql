-- ════════════════════════════════════════════════════════════════════════════════════════════════
-- Données — Rôle ADMIN Marketplace pour admin@zayado.net (demande du 2026-12-06)
-- Base cible : MariaDB / MySQL (Hostinger, production). Prérequis : 2026-12-05_marketplace_identite_verification_email.sql
--
-- Le rôle ADMIN Marketplace ne vaut que pour un administrateur central Zayado (users.role = 'admin'
-- ou adresse listée dans ADMIN_EMAILS). Vérifier d'abord avec la requête 1 :
--   - 0 ligne  → le compte n'existe pas encore en production : le créer (inscription), puis rejouer ce fichier ;
--   - role ≠ 'admin' et adresse absente de ADMIN_EMAILS → le rôle sera enregistré mais restera sans effet.
-- Rejouable sans risque : crée le profil Marketplace s'il manque, sinon active seulement le rôle.
-- L'attribution est inscrite au journal de la Marketplace (Admin › Marketplace › journal).
-- ════════════════════════════════════════════════════════════════════════════════════════════════

SET NAMES utf8mb4;

-- 1. Vérification du compte
SELECT id, email, role FROM users WHERE email = 'admin@zayado.net';

-- 2. Attribution du rôle
INSERT INTO marketplace_profils
    (user_id, client_actif, client_depuis, vendeur_statut, `admin`, admin_accorde_par, admin_accorde_le, origine, cree_le, maj_le)
SELECT u.id, 1, UTC_TIMESTAMP(), 'aucun', 1, u.id, UTC_TIMESTAMP(), 'admin', UTC_TIMESTAMP(), UTC_TIMESTAMP()
FROM users u
WHERE u.email = 'admin@zayado.net'
ON DUPLICATE KEY UPDATE
    `admin` = 1,
    admin_accorde_par = IF(marketplace_profils.`admin` = 1, marketplace_profils.admin_accorde_par, VALUES(admin_accorde_par)),
    admin_accorde_le  = IF(marketplace_profils.`admin` = 1, marketplace_profils.admin_accorde_le, VALUES(admin_accorde_le)),
    maj_le = UTC_TIMESTAMP();

-- 3. Trace au journal de la Marketplace
INSERT INTO marketplace_journal (id, auteur_id, action, cible_id, detail, cree_le)
SELECT UUID(), u.id, 'admin.accorde', u.id, 'admin@zayado.net — attribution par SQL manuel (Hostinger)', UTC_TIMESTAMP()
FROM users u
WHERE u.email = 'admin@zayado.net';

-- 4. Contrôle : doit afficher admin = 1
SELECT u.email, u.role, p.`admin`, p.admin_accorde_le
FROM users u JOIN marketplace_profils p ON p.user_id = u.id
WHERE u.email = 'admin@zayado.net';
