import React from 'react';
import { usePortfolio } from '../../context/usePortfolio';

const Footer = () => {
    const { portfolio } = usePortfolio();

    return (
        <div id="fh5co-footer">
            <div className="container">
                <div className="row">
                    <div className="col-md-12">
                        <p>&copy; {portfolio.profile.footerText}<br /></p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Footer;
