import React from 'react';
import { motion } from 'framer-motion';
import { usePortfolio } from '../../context/usePortfolio';

const SpotifyPlayer = () => {
    const { portfolio } = usePortfolio();
    const { profile } = portfolio;

    return (
        <div id="fh5co-spotify" className="spotify-section">
            {/* Background elements for Spotify section */}
            <div style={{ position: 'absolute', top: '-10%', left: '-10%', width: '40%', height: '60%', background: 'radial-gradient(circle, rgba(30,215,96,0.1) 0%, rgba(0,0,0,0) 70%)', filter: 'blur(40px)', zIndex: 0 }} />
            <div style={{ position: 'absolute', bottom: '-20%', right: '-10%', width: '50%', height: '80%', background: 'radial-gradient(circle, rgba(255,138,0,0.08) 0%, rgba(0,0,0,0) 70%)', filter: 'blur(50px)', zIndex: 0 }} />

            <div className="container" style={{ position: 'relative', zIndex: 1 }}>
                <div className="text-center spotify-header">
                    <motion.h2
                        className="spotify-title"
                        initial={{ opacity: 0, y: 20 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true }}
                    >
                        {profile.spotifyHeading}
                    </motion.h2>
                    <motion.p
                        className="spotify-subtitle"
                        initial={{ opacity: 0 }}
                        whileInView={{ opacity: 1 }}
                        viewport={{ once: true }}
                        transition={{ delay: 0.2 }}
                    >
                        {profile.spotifySubtitle}
                    </motion.p>
                </div>
                <div className="spotify-card-wrap">
                    <div className="spotify-card">
                        <div className="spotify-iframe-box">
                            <iframe
                                className="spotify-iframe"
                                src={profile.spotifyEmbedUrl}
                                title="Spotify Playlist"
                                width="100%"
                                height="352"
                                frameBorder="0"
                                allowFullScreen=""
                                allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                                loading="lazy"
                            ></iframe>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default SpotifyPlayer;
