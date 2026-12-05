-- Schéma canonique Zayado (MySQL 8) — généré depuis les modèles de l'app.
-- Import dans une base VIDE = base propre et à jour, sans colonnes d'ancien projet.
SET FOREIGN_KEY_CHECKS=0;

CREATE TABLE IF NOT EXISTS abonnements (
	user_id VARCHAR(36) NOT NULL, 
	plan VARCHAR(20) NOT NULL, 
	cycle VARCHAR(10) NOT NULL, 
	fondateur BOOL NOT NULL, 
	fin DATETIME, 
	essai_le DATETIME, 
	updated_at DATETIME NOT NULL, 
	mollie_customer_id VARCHAR(64), 
	mollie_subscription_id VARCHAR(64), 
	montant_ttc VARCHAR(20), 
	resilie BOOL NOT NULL, 
	rappel_le DATETIME, 
	plan_suivant VARCHAR(20), 
	prestataire VARCHAR(20), 
	stripe_customer_id VARCHAR(64), 
	stripe_subscription_id VARCHAR(64), 
	PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS acces_equipe (
	email VARCHAR(255) NOT NULL, 
	plan VARCHAR(20) NOT NULL, 
	motif VARCHAR(20) NOT NULL, 
	note VARCHAR(255), 
	statut VARCHAR(20) NOT NULL, 
	user_id VARCHAR(36), 
	invite_par VARCHAR(255), 
	created_at DATETIME NOT NULL, 
	active_le DATETIME, 
	PRIMARY KEY (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS accueil_choix (
	id VARCHAR(36) NOT NULL, 
	choix VARCHAR(20) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS actu_envois (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	origine VARCHAR(10) NOT NULL, 
	canal VARCHAR(10) NOT NULL, 
	ok BOOL NOT NULL, 
	detail TEXT NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS admin_actions (
	id VARCHAR(36) NOT NULL, 
	admin_email VARCHAR(255), 
	action VARCHAR(120) NOT NULL, 
	cible VARCHAR(255), 
	details TEXT, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agent_missions (
	id VARCHAR(36) NOT NULL, 
	agent_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	objectif TEXT NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	etapes JSON NOT NULL, 
	livrables JSON NOT NULL, 
	rapport TEXT NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agents_business (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	nom_marque VARCHAR(120) NOT NULL, 
	couleur VARCHAR(9) NOT NULL, 
	message_accueil VARCHAR(500) NOT NULL, 
	ton VARCHAR(30) NOT NULL, 
	connaissances TEXT NOT NULL, 
	contact_humain VARCHAR(255) NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agents_perso (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	nom VARCHAR(80) NOT NULL, 
	description VARCHAR(200) NOT NULL, 
	icone VARCHAR(30) NOT NULL, 
	modele VARCHAR(30), 
	instructions TEXT NOT NULL, 
	competences JSON NOT NULL, 
	connaissances TEXT NOT NULL, 
	ton VARCHAR(20) NOT NULL, 
	contexte BOOL NOT NULL, 
	mission TEXT NOT NULL, 
	frequence VARCHAR(12) NOT NULL, 
	heure VARCHAR(5) NOT NULL, 
	derniere_mission DATETIME, 
	chatbot_id VARCHAR(36), 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS agents_perso_messages (
	id VARCHAR(36) NOT NULL, 
	agent_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	`role` VARCHAR(10) NOT NULL, 
	texte TEXT NOT NULL, 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS app_logs (
	id VARCHAR(36) NOT NULL, 
	level VARCHAR(10) NOT NULL, 
	feature VARCHAR(30) NOT NULL, 
	action VARCHAR(100), 
	user_id VARCHAR(36), 
	user_email VARCHAR(255), 
	message TEXT NOT NULL, 
	details TEXT, 
	ip_address VARCHAR(64), 
	duration_ms INTEGER, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS auth_transferts (
	code_hash VARCHAR(64) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	espace VARCHAR(20) NOT NULL, 
	origine VARCHAR(255) NOT NULL, 
	expire_ts BIGINT NOT NULL, 
	utilise_ts BIGINT, 
	cree_ts BIGINT NOT NULL, 
	PRIMARY KEY (code_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS balance_wheel_data (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	pillars JSON NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS carrousel_medias (
	id VARCHAR(36) NOT NULL, 
	storage_path VARCHAR(300) NOT NULL, 
	filename VARCHAR(250) NOT NULL, 
	content_type VARCHAR(80) NOT NULL, 
	size INTEGER NOT NULL, 
	is_deleted BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cession_dossiers (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	sens VARCHAR(8) NOT NULL, 
	nom VARCHAR(160) NOT NULL, 
	secteur VARCHAR(20) NOT NULL, 
	ville VARCHAR(120) NOT NULL, 
	prix_affiche FLOAT, 
	prix_final FLOAT, 
	ca FLOAT, 
	ebe FLOAT, 
	resultat FLOAT, 
	ebe_previsionnel FLOAT, 
	apport FLOAT, 
	emprunt FLOAT, 
	taux FLOAT, 
	duree_mois INTEGER, 
	date_reprise VARCHAR(10), 
	notes TEXT NOT NULL, 
	etapes_faites JSON NOT NULL, 
	documents JSON NOT NULL, 
	analyse_ia TEXT NOT NULL, 
	org_id VARCHAR(36), 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cession_suivi (
	id VARCHAR(36) NOT NULL, 
	dossier_id VARCHAR(36) NOT NULL, 
	mois VARCHAR(7) NOT NULL, 
	ca FLOAT NOT NULL, 
	charges FLOAT NOT NULL, 
	tresorerie FLOAT, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS chatbot_publications (
	agent_business_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	jeton VARCHAR(48) NOT NULL, 
	actif BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (agent_business_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS commerce_orders (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	email VARCHAR(255) NOT NULL, 
	kind VARCHAR(30) NOT NULL, 
	title VARCHAR(255) NOT NULL, 
	amount VARCHAR(20) NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	mollie_payment_id VARCHAR(120), 
	prestataire VARCHAR(20), 
	paiement_externe_id VARCHAR(120), 
	access_url TEXT, 
	metadata_json JSON NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (mollie_payment_id), 
	UNIQUE (paiement_externe_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS conseil_resultats (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	idee_id VARCHAR(36) NOT NULL, 
	mois VARCHAR(7) NOT NULL, 
	resultat JSON NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS copilote_decisions (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(300) NOT NULL, 
	note TEXT, 
	statut VARCHAR(20) NOT NULL, 
	canal VARCHAR(20), 
	origine VARCHAR(40) NOT NULL, 
	created_at DATETIME NOT NULL, 
	decided_at DATETIME, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS demandes_collaborateur (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	message TEXT NOT NULL, 
	contact VARCHAR(255) NOT NULL, 
	canal VARCHAR(50) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	created_at DATETIME NOT NULL, 
	reponse TEXT, 
	maj_le DATETIME, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS diagnostics (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	scores JSON NOT NULL, 
	reponses JSON NOT NULL, 
	global_score INTEGER NOT NULL, 
	spirituel BOOL NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS emails_ia_brouillons (
	id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36) NOT NULL, 
	sujet VARCHAR(250) NOT NULL, 
	html TEXT NOT NULL, 
	texte TEXT, 
	intention TEXT, 
	analyse TEXT, 
	destinataires TEXT NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	resultat TEXT, 
	apercu_envoye INTEGER NOT NULL, 
	cree_le DATETIME NOT NULL, 
	envoye_le DATETIME, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_absences (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36) NOT NULL, 
	type VARCHAR(14) NOT NULL, 
	debut VARCHAR(10) NOT NULL, 
	fin VARCHAR(10) NOT NULL, 
	motif VARCHAR(300) NOT NULL, 
	statut VARCHAR(10) NOT NULL, 
	decide_par VARCHAR(36), 
	commentaire VARCHAR(300) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_chronos (
	membre_id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	debut DATETIME NOT NULL, 
	projet VARCHAR(120) NOT NULL, 
	dossier VARCHAR(60), 
	ticket VARCHAR(60), 
	referent VARCHAR(120), 
	libelle VARCHAR(120), 
	PRIMARY KEY (membre_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_commentaires (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	cible_type VARCHAR(10) NOT NULL, 
	cible_id VARCHAR(36) NOT NULL, 
	auteur_id VARCHAR(36) NOT NULL, 
	texte VARCHAR(600) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_contrats (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(160) NOT NULL, 
	type VARCHAR(40) NOT NULL, 
	debut VARCHAR(10), 
	fin VARCHAR(10), 
	detail TEXT NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_fiches (
	membre_id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	adresse VARCHAR(255) NOT NULL, 
	code_postal VARCHAR(12) NOT NULL, 
	ville VARCHAR(120) NOT NULL, 
	tel_perso VARCHAR(30) NOT NULL, 
	email_perso VARCHAR(255) NOT NULL, 
	urgence_nom VARCHAR(120) NOT NULL, 
	urgence_tel VARCHAR(30) NOT NULL, 
	partage_tel BOOL NOT NULL, 
	partage_email BOOL NOT NULL, 
	tel_pro VARCHAR(30) NOT NULL, 
	email_pro VARCHAR(255) NOT NULL, 
	lien_drive VARCHAR(1000) NOT NULL, 
	maj_le DATETIME NOT NULL, 
	perso_email VARCHAR(255), 
	perso_user_id VARCHAR(36), 
	perso_jeton VARCHAR(64), 
	notif_perso BOOL, 
	PRIMARY KEY (membre_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_journal (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	acteur_id VARCHAR(36) NOT NULL, 
	action VARCHAR(40) NOT NULL, 
	cible_id VARCHAR(36), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_membres (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	email VARCHAR(255), 
	nom VARCHAR(120) NOT NULL, 
	`role` VARCHAR(20) NOT NULL, 
	statut VARCHAR(10) NOT NULL, 
	poste VARCHAR(120) NOT NULL, 
	type_contrat VARCHAR(20) NOT NULL, 
	token VARCHAR(64), 
	token_expire DATETIME, 
	secu_chiffre TEXT, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_pieces (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(160) NOT NULL, 
	statut VARCHAR(10) NOT NULL, 
	reference VARCHAR(500) NOT NULL, 
	consigne VARCHAR(400), 
	commentaire VARCHAR(300), 
	type_id VARCHAR(36), 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_planning (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36), 
	titre VARCHAR(160) NOT NULL, 
	debut VARCHAR(10) NOT NULL, 
	fin VARCHAR(10), 
	note VARCHAR(400) NOT NULL, 
	creneau VARCHAR(12), 
	auteur_id VARCHAR(36), 
	statut VARCHAR(10), 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_presence (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36) NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	statut VARCHAR(14) NOT NULL, 
	note VARCHAR(200) NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_reglages (
	org_id VARCHAR(36) NOT NULL, 
	secu_actif BOOL NOT NULL, 
	nom_affiche VARCHAR(120), 
	logo TEXT, 
	couleur VARCHAR(9), 
	drive_fournisseur VARCHAR(12), 
	drive_url VARCHAR(1000), 
	consignes TEXT, 
	cp_par_mois FLOAT, 
	partage_radar BOOL, 
	installation JSON, 
	PRIMARY KEY (org_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_remunerations (
	membre_id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	mode VARCHAR(14) NOT NULL, 
	taux FLOAT NOT NULL, 
	heures_jour FLOAT NOT NULL, 
	cp_initial FLOAT NOT NULL, 
	cp_depuis VARCHAR(10), 
	ecole_jours VARCHAR(20) NOT NULL, 
	ecole_payee BOOL NOT NULL, 
	PRIMARY KEY (membre_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_suivi_temps (
	membre_id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	mode VARCHAR(10) NOT NULL, 
	PRIMARY KEY (membre_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_temps (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36) NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	heures FLOAT NOT NULL, 
	projet VARCHAR(120) NOT NULL, 
	note VARCHAR(300) NOT NULL, 
	dossier VARCHAR(60), 
	ticket VARCHAR(60), 
	referent VARCHAR(120), 
	libelle VARCHAR(120), 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_types_pieces (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(160) NOT NULL, 
	consigne VARCHAR(400) NOT NULL, 
	par_defaut BOOL NOT NULL, 
	ordre INTEGER NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ent_versements (
	id VARCHAR(36) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	membre_id VARCHAR(36) NOT NULL, 
	mois VARCHAR(7) NOT NULL, 
	montant FLOAT NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS equipe_commentaires (
	id VARCHAR(36) NOT NULL, 
	idee_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	texte TEXT NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS equipe_idees_partagees (
	id VARCHAR(36) NOT NULL, 
	idee_id VARCHAR(36) NOT NULL, 
	auteur_id VARCHAR(36) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS equipe_idees_prises (
	id VARCHAR(36) NOT NULL, 
	idee_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	action_id VARCHAR(36), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_equipe_prise UNIQUE (idee_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS equipe_membres (
	id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_equipe_owner_email UNIQUE (owner_id, email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS fichiers (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	chemin VARCHAR(300) NOT NULL, 
	nom_original VARCHAR(255) NOT NULL, 
	content_type VARCHAR(100) NOT NULL, 
	taille INTEGER NOT NULL, 
	supprime BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS foi_etat (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cle VARCHAR(60) NOT NULL, 
	valeur JSON, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_foi_etat UNIQUE (user_id, cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS foi_posts (
	id VARCHAR(36) NOT NULL, 
	espace VARCHAR(10) NOT NULL, 
	categorie VARCHAR(20), 
	user_id VARCHAR(36) NOT NULL, 
	auteur VARCHAR(80) NOT NULL, 
	texte TEXT NOT NULL, 
	soutiens INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS foi_reponses (
	id VARCHAR(36) NOT NULL, 
	post_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	auteur VARCHAR(80) NOT NULL, 
	texte TEXT NOT NULL, 
	genre VARCHAR(20) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS foi_signalements (
	id VARCHAR(36) NOT NULL, 
	post_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	motif VARCHAR(20) NOT NULL, 
	commentaire VARCHAR(500), 
	statut VARCHAR(10) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_foi_signalement UNIQUE (post_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS foi_soutiens (
	id VARCHAR(36) NOT NULL, 
	post_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_foi_soutien UNIQUE (post_id, user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ia_cache (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cle VARCHAR(60) NOT NULL, 
	empreinte VARCHAR(40) NOT NULL, 
	data JSON NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_ia_cache_user_cle UNIQUE (user_id, cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS idees (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(400) NOT NULL, 
	description TEXT, 
	statut VARCHAR(10) NOT NULL, 
	impact INTEGER NOT NULL, 
	effort INTEGER NOT NULL, 
	objectif_id VARCHAR(36), 
	source VARCHAR(20) NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	vers_type VARCHAR(10), 
	vers_id VARCHAR(36), 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
	PRIMARY KEY (ticket_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
	PRIMARY KEY (etat_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
	CONSTRAINT uq_identite_fournisseur_sujet UNIQUE (fournisseur, sujet)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS incoming_newsletters (
	id VARCHAR(36) NOT NULL, 
	sender_email VARCHAR(255) NOT NULL, 
	sender_name VARCHAR(255), 
	subject VARCHAR(500), 
	received_to VARCHAR(255), 
	html_body TEXT, 
	text_body TEXT, 
	raw_headers TEXT, 
	received_at DATETIME NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	error TEXT, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS journal_articles (
	id VARCHAR(36) NOT NULL, 
	type VARCHAR(20) NOT NULL, 
	titre VARCHAR(200) NOT NULL, 
	titre_seo VARCHAR(120), 
	meta_description VARCHAR(320), 
	extrait TEXT, 
	handle VARCHAR(100), 
	html TEXT, 
	mot_cle VARCHAR(120), 
	categorie VARCHAR(20), 
	statut VARCHAR(20) NOT NULL, 
	shopify_id VARCHAR(120), 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS journal_reglages (
	cle VARCHAR(60) NOT NULL, 
	valeur VARCHAR(255) NOT NULL, 
	PRIMARY KEY (cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS leads (
	id VARCHAR(36) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	source VARCHAR(100) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS login_tokens (
	id VARCHAR(36) NOT NULL, 
	token VARCHAR(64) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	expires_at DATETIME NOT NULL, 
	used BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS marketplace_journal (
	id VARCHAR(36) NOT NULL, 
	auteur_id VARCHAR(36) NOT NULL, 
	action VARCHAR(40) NOT NULL, 
	cible_id VARCHAR(36), 
	detail TEXT, 
	cree_le DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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

CREATE TABLE IF NOT EXISTS marque_params (
	id VARCHAR(20) NOT NULL, 
	nom_marque VARCHAR(80) NOT NULL, 
	logo_app_url VARCHAR(500) NOT NULL, 
	logo_email_url VARCHAR(500) NOT NULL, 
	email_pied VARCHAR(300) NOT NULL, 
	site_pied VARCHAR(300) NOT NULL, 
	nom_expediteur VARCHAR(80) NOT NULL, 
	contact_email VARCHAR(200) NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS membres_entreprise (
	email VARCHAR(255) NOT NULL, 
	org_id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36) NOT NULL, 
	modules JSON NOT NULL, 
	perso_offert BOOL NOT NULL, 
	ajoute_par VARCHAR(255), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mindset_entrees (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	ref VARCHAR(80) NOT NULL, 
	titre VARCHAR(200) NOT NULL, 
	reponses JSON NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mindset_lettres (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	texte TEXT NOT NULL, 
	ouvre_le VARCHAR(10) NOT NULL, 
	lue_le VARCHAR(10), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS mindset_parcours (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	parcours_id VARCHAR(40) NOT NULL, 
	jours_faits JSON NOT NULL, 
	derniere_date VARCHAR(10), 
	demarre_le VARCHAR(10) NOT NULL, 
	termine_le VARCHAR(10), 
	PRIMARY KEY (id), 
	CONSTRAINT uq_mindset_parcours UNIQUE (user_id, parcours_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS notifications_inbox (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	kind VARCHAR(20) NOT NULL, 
	titre VARCHAR(160) NOT NULL, 
	corps TEXT NOT NULL, 
	url VARCHAR(300) NOT NULL, 
	cle VARCHAR(80), 
	lu BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS organisations (
	id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36) NOT NULL, 
	nom VARCHAR(255) NOT NULL, 
	pays VARCHAR(40) NOT NULL, 
	pays_label VARCHAR(80), 
	siren VARCHAR(9), 
	siret VARCHAR(14), 
	naf VARCHAR(10), 
	details JSON, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS paiements_config (
	prestataire VARCHAR(20) NOT NULL, 
	cles_chiffrees TEXT, 
	mode VARCHAR(20) NOT NULL, 
	test_ok BOOL, 
	test_message VARCHAR(255) NOT NULL, 
	test_mode VARCHAR(20) NOT NULL, 
	test_empreinte VARCHAR(16) NOT NULL, 
	test_ts BIGINT NOT NULL, 
	maj_ts BIGINT NOT NULL, 
	maj_par VARCHAR(36) NOT NULL, 
	PRIMARY KEY (prestataire)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS paiements_selection (
	id INTEGER NOT NULL AUTO_INCREMENT, 
	prestataire VARCHAR(20) NOT NULL, 
	version INTEGER NOT NULL, 
	maj_ts BIGINT NOT NULL, 
	maj_par VARCHAR(36) NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS prix_reglages (
	cle VARCHAR(120) NOT NULL, 
	valeur FLOAT NOT NULL, 
	texte TEXT, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS processus_data (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	items JSON NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS promo_codes (
	id VARCHAR(36) NOT NULL, 
	code VARCHAR(50) NOT NULL, 
	type VARCHAR(20) NOT NULL, 
	value INTEGER NOT NULL, 
	max_uses INTEGER NOT NULL, 
	current_uses INTEGER NOT NULL, 
	active BOOL NOT NULL, 
	expires_at DATETIME, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS push_subscriptions (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	endpoint TEXT NOT NULL, 
	p256dh TEXT NOT NULL, 
	auth TEXT NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (endpoint)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS radar_prospects (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	apollo_id VARCHAR(64) NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	prenom VARCHAR(120) NOT NULL, 
	nom VARCHAR(160) NOT NULL, 
	titre VARCHAR(255) NOT NULL, 
	entreprise VARCHAR(255) NOT NULL, 
	domaine VARCHAR(255), 
	linkedin VARCHAR(500), 
	email VARCHAR(255), 
	ville VARCHAR(160), 
	message TEXT NOT NULL, 
	enrichi VARCHAR(5) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	`role` VARCHAR(20), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_prospect_user_apollo UNIQUE (user_id, apollo_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS radar_signaux (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cle VARCHAR(80) NOT NULL, 
	data JSON NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_signal_user_cle UNIQUE (user_id, cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rappels (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	texte TEXT NOT NULL, 
	a DATETIME NOT NULL, 
	canal VARCHAR(20) NOT NULL, 
	envoye BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS relances_envoyees (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	type VARCHAR(20) NOT NULL, 
	canal VARCHAR(20) NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reprise_rdv (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	creneau VARCHAR(40) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	simulation_id VARCHAR(36) NOT NULL, 
	commande_id VARCHAR(36) NOT NULL, 
	reponses JSON NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS reprise_simulations (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	board_cle VARCHAR(40) NOT NULL, 
	entree JSON NOT NULL, 
	resultat JSON NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS revues_hebdo (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	semaine VARCHAR(10) NOT NULL, 
	reponses JSON NOT NULL, 
	synthese TEXT, 
	energie_moyenne INTEGER, 
	langue VARCHAR(2) NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS rituels_faits (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	jour VARCHAR(10) NOT NULL, 
	rituel VARCHAR(10) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_rituel_jour UNIQUE (user_id, jour, rituel)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS roadmap_public (
	id VARCHAR(36) NOT NULL, 
	quarter VARCHAR(20) NOT NULL, 
	title VARCHAR(200) NOT NULL, 
	`desc` TEXT NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	visible BOOL NOT NULL, 
	position INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS saved_articles (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(400) NOT NULL, 
	lien TEXT, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions_comptes (
	user_id VARCHAR(36) NOT NULL, 
	version INTEGER NOT NULL, 
	maj_ts BIGINT NOT NULL, 
	PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS shopify_orders (
	id VARCHAR(36) NOT NULL, 
	shopify_order_id VARCHAR(40) NOT NULL, 
	vendor_user_id VARCHAR(36) NOT NULL, 
	boutique VARCHAR(160) NOT NULL, 
	shop VARCHAR(255) NOT NULL, 
	name VARCHAR(40) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	client VARCHAR(255) NOT NULL, 
	montant VARCHAR(20) NOT NULL, 
	currency VARCHAR(3) NOT NULL, 
	financial_status VARCHAR(30) NOT NULL, 
	fulfillment_status VARCHAR(30) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	lignes JSON NOT NULL, 
	suivi JSON NOT NULL, 
	passee_le DATETIME, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_shopify_order_vendor UNIQUE (shopify_order_id, vendor_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS site_contents (
	cle VARCHAR(60) NOT NULL, 
	valeur JSON NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sso_codes (
	id VARCHAR(36) NOT NULL, 
	code_hash VARCHAR(64) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	client_id VARCHAR(60) NOT NULL, 
	redirect_uri VARCHAR(500) NOT NULL, 
	expire_le DATETIME NOT NULL, 
	utilise BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS temoignages (
	id VARCHAR(36) NOT NULL, 
	jeton VARCHAR(64) NOT NULL, 
	user_id VARCHAR(36), 
	email VARCHAR(255), 
	prenom VARCHAR(80), 
	telephone VARCHAR(40), 
	contexte VARCHAR(300), 
	canal VARCHAR(20) NOT NULL, 
	motif VARCHAR(60), 
	statut VARCHAR(20) NOT NULL, 
	texte TEXT, 
	nom_affiche VARCHAR(80), 
	activite VARCHAR(120), 
	accord_publication BOOL NOT NULL, 
	accord_nom BOOL NOT NULL, 
	demande_le DATETIME NOT NULL, 
	recu_le DATETIME, 
	shopify_id VARCHAR(120), 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS tunnel_prospects (
	id VARCHAR(36) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	prenom VARCHAR(120) NOT NULL, 
	reponses JSON NOT NULL, 
	source VARCHAR(60) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS user_connections (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	provider VARCHAR(30) NOT NULL, 
	label VARCHAR(120), 
	status VARCHAR(20) NOT NULL, 
	phone_number VARCHAR(30), 
	credentials_enc TEXT, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	revoked_at DATETIME, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS users (
	id VARCHAR(36) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	`role` VARCHAR(20) NOT NULL, 
	programme VARCHAR(20) NOT NULL, 
	programme_demande VARCHAR(20), 
	code_parrainage VARCHAR(20), 
	solde_commission FLOAT NOT NULL, 
	mois_offerts_dus INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	derniere_connexion DATETIME, 
	bloque BOOL, 
	bloque_le DATETIME, 
	bloque_motif VARCHAR(255), 
	PRIMARY KEY (id), 
	UNIQUE (code_parrainage)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendeur_commissions_ventes (
	order_id VARCHAR(36) NOT NULL, 
	taux VARCHAR(10) NOT NULL, 
	fige_le DATETIME NOT NULL, 
	PRIMARY KEY (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendeur_parametres (
	cle VARCHAR(120) NOT NULL, 
	valeur JSON NOT NULL, 
	PRIMARY KEY (cle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendeur_reversements (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	montant VARCHAR(20) NOT NULL, 
	iban_masque VARCHAR(40) NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	note TEXT NOT NULL, 
	demande_le DATETIME NOT NULL, 
	traite_le DATETIME, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendeur_suivis (
	order_id VARCHAR(36) NOT NULL, 
	vendor_user_id VARCHAR(36) NOT NULL, 
	etape VARCHAR(20) NOT NULL, 
	transporteur VARCHAR(80) NOT NULL, 
	numero VARCHAR(120) NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendor_images (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	mime VARCHAR(40) NOT NULL, 
	data BLOB(16777216) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendor_products (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(255) NOT NULL, 
	description TEXT NOT NULL, 
	prix VARCHAR(20) NOT NULL, 
	stock INTEGER, 
	sku VARCHAR(80), 
	categorie VARCHAR(120), 
	images JSON NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	vendeur VARCHAR(120) NOT NULL, 
	motif_refus TEXT NOT NULL, 
	shopify_id VARCHAR(120) NOT NULL, 
	shopify_handle VARCHAR(255), 
	created_at DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	soumis_le DATETIME, 
	publie_le DATETIME, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vendor_profiles (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	data JSON NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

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
	PRIMARY KEY (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_balance (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	pro INTEGER NOT NULL, 
	perso INTEGER NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_board_collabs (
	id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36) NOT NULL, 
	board VARCHAR(40) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	`role` VARCHAR(20) NOT NULL, 
	invite_par VARCHAR(36), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_collab_board_email UNIQUE (owner_id, board, email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_board_data (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cards JSON NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_board_spaces (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	cle VARCHAR(40) NOT NULL, 
	nom VARCHAR(80) NOT NULL, 
	emoji VARCHAR(8) NOT NULL, 
	cards JSON NOT NULL, 
	ordre INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_chat_messages (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	`role` VARCHAR(12) NOT NULL, 
	contenu TEXT NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_checkins (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	date VARCHAR(10) NOT NULL, 
	energie INTEGER NOT NULL, 
	stress INTEGER NOT NULL, 
	sommeil INTEGER NOT NULL, 
	charge INTEGER NOT NULL, 
	mood VARCHAR(30), 
	clarte INTEGER, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_comments (
	id VARCHAR(36) NOT NULL, 
	token VARCHAR(64) NOT NULL, 
	auteur VARCHAR(80) NOT NULL, 
	texte TEXT NOT NULL, 
	lu BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_images (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	prompt TEXT NOT NULL, 
	mime VARCHAR(40) NOT NULL, 
	data BLOB(16777216) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_objectifs (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(300) NOT NULL, 
	echeance VARCHAR(10), 
	progression INTEGER NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_pouls_business (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	ca_mensuel INTEGER NOT NULL, 
	ca_objectif INTEGER NOT NULL, 
	factures_en_attente INTEGER NOT NULL, 
	tresorerie INTEGER NOT NULL, 
	source VARCHAR(20) NOT NULL, 
	updated_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_profiles (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	prenom VARCHAR(100), 
	texte_vision TEXT, 
	pourquoi TEXT, 
	valeurs JSON NOT NULL, 
	heure_checkin VARCHAR(5) NOT NULL, 
	plan VARCHAR(20) NOT NULL, 
	notifications BOOL NOT NULL, 
	fuseau VARCHAR(64) NOT NULL, 
	email VARCHAR(200), 
	onboarded BOOL NOT NULL, 
	contexte_metier JSON NOT NULL, 
	objectif_3ans VARCHAR(300), 
	echeance_3ans VARCHAR(10), 
	debut_3ans VARCHAR(10), 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_roadmap_items (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	quarter VARCHAR(2) NOT NULL, 
	titre VARCHAR(300) NOT NULL, 
	done BOOL NOT NULL, 
	ordre INTEGER NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_shares (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	board VARCHAR(40) NOT NULL, 
	token VARCHAR(64) NOT NULL, 
	hide_finances BOOL NOT NULL, 
	hide_energie BOOL NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_vision_share_board UNIQUE (user_id, board)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_taches (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	titre VARCHAR(300) NOT NULL, 
	duree_min INTEGER NOT NULL, 
	progression INTEGER NOT NULL, 
	icon VARCHAR(30) NOT NULL, 
	micro BOOL NOT NULL, 
	statut VARCHAR(20) NOT NULL, 
	objectif_id VARCHAR(36), 
	created_at DATETIME NOT NULL, 
	idee_id VARCHAR(36), 
	origine VARCHAR(30), 
	origine_detail VARCHAR(200), 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_victoires (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	texte VARCHAR(500) NOT NULL, 
	detail TEXT, 
	date VARCHAR(10) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS vision_weekly_mails (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	semaine VARCHAR(10) NOT NULL, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_vision_weekly_mail UNIQUE (user_id, semaine)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS prepared_newsletters (
	id VARCHAR(36) NOT NULL, 
	incoming_id VARCHAR(36) NOT NULL, 
	source_subject VARCHAR(500), 
	source_sender VARCHAR(255), 
	rewritten_subject VARCHAR(500), 
	rewritten_html TEXT, 
	rewritten_text TEXT, 
	summary TEXT, 
	status VARCHAR(30) NOT NULL, 
	brevo_draft_id VARCHAR(100), 
	reviewed_by VARCHAR(36), 
	reviewed_at DATETIME, 
	cree_le DATETIME NOT NULL, 
	maj_le DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(incoming_id) REFERENCES incoming_newsletters (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS referrals (
	id VARCHAR(36) NOT NULL, 
	referrer_id VARCHAR(36) NOT NULL, 
	referred_email VARCHAR(255) NOT NULL, 
	referred_id VARCHAR(36), 
	statut VARCHAR(20) NOT NULL, 
	recompense_type VARCHAR(20) NOT NULL, 
	recompense_valeur FLOAT NOT NULL, 
	bonus_credits INTEGER, 
	created_at DATETIME NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(referrer_id) REFERENCES users (id) ON DELETE CASCADE, 
	FOREIGN KEY(referred_id) REFERENCES users (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

SET FOREIGN_KEY_CHECKS=1;