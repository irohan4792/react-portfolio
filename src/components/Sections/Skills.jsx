import React from 'react';
import { motion } from 'framer-motion';
import { usePortfolio } from '../../context/usePortfolio';

const PieChart = ({ percent, label }) => (
    <div className="col-md-3 col-sm-6 col-xs-12 text-center">
        <div style={{ marginBottom: '20px' }}>
            <div style={{
                position: 'relative',
                display: 'inline-flex',
                width: '160px',
                height: '160px',
                borderRadius: '50%',
                background: `conic-gradient(#FF9000 ${percent}%, #f5f5f5 0)`
            }}>
                <div style={{
                    position: 'absolute',
                    top: '4px',
                    left: '4px',
                    right: '4px',
                    bottom: '4px',
                    background: '#fff',
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'column'
                }}>
                    <strong style={{ display: 'block', color: '#000', marginBottom: '5px' }}>{label}</strong>
                    <span style={{ color: '#888' }}>{percent}%</span>
                </div>
            </div>
        </div>
    </div>
);

const ProgressBar = ({ label, percent, className = "progress-bar-1" }) => (
    <div className="progress-wrap">
        <h3><span className="name-left">{label}</span><span className="value-right">{percent}%</span></h3>
        <div className="progress">
            <div className={`progress-bar ${className} progress-bar-striped active`} role="progressbar"
                aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100" style={{ width: `${percent}%` }}>
            </div>
        </div>
    </div>
);

const Skills = () => {
    const { portfolio } = usePortfolio();
    const { pie, bar } = portfolio.skills;
    const leftBars = bar.filter((item) => item.columnGroup !== 2);
    const rightBars = bar.filter((item) => item.columnGroup === 2);

    return (
        <div id="fh5co-skills" className="animate-box">
            <div className="container">
                <div className="row">
                    <div className="col-md-8 col-md-offset-2 text-center fh5co-heading">
                        <motion.h2
                            initial={{ opacity: 0, y: 20 }}
                            whileInView={{ opacity: 1, y: 0 }}
                            viewport={{ once: true }}
                        >
                            Skills
                        </motion.h2>
                    </div>
                </div>
                <div className="row row-pb-md">
                    {pie.map((skill) => (
                        <PieChart
                            key={skill.id || skill.name}
                            percent={skill.percent}
                            label={skill.name}
                        />
                    ))}
                </div>
                <div className="row">
                    <div className="col-md-6">
                        {leftBars.map((skill) => (
                            <ProgressBar
                                key={skill.id || skill.name}
                                label={skill.name}
                                percent={skill.percent}
                                className={skill.barClass || 'progress-bar-1'}
                            />
                        ))}
                    </div>
                    <div className="col-md-6">
                        {rightBars.map((skill) => (
                            <ProgressBar
                                key={skill.id || skill.name}
                                label={skill.name}
                                percent={skill.percent}
                                className={skill.barClass || 'progress-bar-1'}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Skills;
