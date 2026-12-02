import { createSlice } from '@reduxjs/toolkit';

// verifie : la session a été relue auprès de l'API (évite d'afficher « Se connecter » une fraction de seconde).
const initialState = {
    isLoggedIn: false,
    verifie: false,
    email: null,
    role: null,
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
            role: action.payload?.role || null,
        }),
    },
});

export const { reset, userChangeIsLoggedIn, compteCharge } = user.actions;

export default user.reducer;
