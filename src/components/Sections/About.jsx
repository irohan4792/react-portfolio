import React from 'react';
import { motion } from 'framer-motion';
import { usePortfolio } from '../../context/usePortfolio';

function renderFormattedParagraph(text) {
    const parts = String(text).split(/(\*\*.*?\*\*)/g);
    return parts.map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
            return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
}

const About = () => {
    const { portfolio } = usePortfolio();
    const { profile } = portfolio;

    return (
        <div id="fh5co-about" className="animate-box">
            <div className="container">
                <div className="row">
                    <div className="col-md-8 col-md-offset-2 text-center fh5co-heading">
                        <motion.h2
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5 }}
                        >
                            <strong>{profile.aboutTitle}</strong>
                        </motion.h2>
                    </div>
                </div>
                <div className="about-layout">
                    <div className="about-photo-col">
                        <div className="about-photo-frame">
                            <img
                                src={profile.aboutImage}
                                alt={profile.fullName}
                                className="about-photo-img"
                            />
                        </div>
                    </div>
                    <div className="about-text-col">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                            transition={{ duration: 0.5, delay: 0.2 }}
                        >
                            <h2>{profile.aboutHeading}</h2>
                            {profile.aboutParagraphs.map((paragraph, index) => (
                                <p key={index}>{renderFormattedParagraph(paragraph)}</p>
                            ))}
                        </motion.div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default About;
