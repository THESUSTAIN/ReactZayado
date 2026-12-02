'use client';
import { useEffect } from 'react';
import { Provider, useDispatch } from 'react-redux';
import { CookiesProvider } from 'react-cookie';
import { ConfigProvider } from 'antd';
import frFR from 'antd/locale/fr_FR';
import { store } from '~/redux/store';
import { compteCharge } from '~/redux/features/userSlide';
import { moi } from '~/zayado/compte';

/** Relit la session au chargement : le jeton seul ne prouve rien (expiré, compte suspendu). */
function Session() {
    const dispatch = useDispatch();
    useEffect(() => {
        let actif = true;
        moi().then((c) => actif && dispatch(compteCharge(c)));
        return () => {
            actif = false;
        };
    }, [dispatch]);
    return null;
}

export default function Providers({ children }) {
    return (
        <CookiesProvider>
            <Provider store={store}>
                <ConfigProvider locale={frFR} theme={{ token: { colorPrimary: '#294174', fontFamily: 'inherit' } }}>
                    <Session />
                    {children}
                </ConfigProvider>
            </Provider>
        </CookiesProvider>
    );
}
