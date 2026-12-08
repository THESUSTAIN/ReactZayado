'use client';
import React from 'react';
import Providers from '~/redux/provider';
import PageLoader from '~/components/elements/common/PageLoader';
import MobileNavigation from '~/components/shared/navigation/MobileNavigation';
import { FloatButton } from 'antd';

export default function Template({ children }) {
    return (
        <Providers>
            {children}
            <PageLoader />
            <MobileNavigation />
            <FloatButton.BackTop>
                <button className="ps-btn--backtop">
                    <i className="icon-arrow-up" />
                </button>
            </FloatButton.BackTop>
        </Providers>
    );
}
