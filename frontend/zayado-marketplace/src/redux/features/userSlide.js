import { createSlice } from '@reduxjs/toolkit';

// verifie : la session a été relue auprès de l'API (évite d'afficher « Se connecter » une fraction de seconde).
const initialState = {
    isLoggedIn: false,
    verifie: false,
    email: null,
    emailVerifie: true, // adresse confirmée (inscription par mot de passe : lien envoyé par e-mail)
    // Profils Marketplace et permissions calculés par le serveur (GET /api/marketplace/moi).
    profils: { client: false, vendeur: 'aucun', admin: false, admin_central: false },
    permissions: [],
    vendeur: {},
    boutique: {},
    tableauxDeBord: [], // profils activés et leur tableau de bord (bascule CLIENT / VENDEUR / ADMIN)
};

export const user = createSlice({
    name: 'user',
    initialState,
    reducers: {
        reset: () => ({ ...initialState, verifie: true }),
        userChangeIsLoggedIn: (state, action) => ({ ...state, isLoggedIn: Boolean(action.payload) }),
        compteCharge: (state, action) => ({
            ...state,
            verifie: true,
            isLoggedIn: Boolean(action.payload),
            email: action.payload?.email || null,
            emailVerifie: action.payload?.emailVerifie !== false,
            profils: action.payload?.profils || initialState.profils,
            permissions: action.payload?.permissions || [],
            vendeur: action.payload?.vendeur || {},
            boutique: action.payload?.boutique || {},
            tableauxDeBord: action.payload?.tableauxDeBord || [],
        }),
    },
});

export const { reset, userChangeIsLoggedIn, compteCharge } = user.actions;

export default user.reducer;
