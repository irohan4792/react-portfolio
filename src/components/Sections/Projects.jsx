import React from 'react';
import { motion } from 'framer-motion';
import { usePortfolio } from '../../context/usePortfolio';

const ProjectCard = ({ title, date, desc, image, link, label = "Visit" }) => (
    <div className="col-md-4 col-sm-6">
        <motion.div
            className="fh5co-blog"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
        >
            <a href={link} target="_blank" rel="noreferrer" className="blog-bg"
                style={{ backgroundImage: `url(${image})`, backgroundSize: '100%' }}></a>
            <div className="blog-text">
                <span className="posted_on">{date}</span>
                <h3><a href={link} target="_blank" rel="noreferrer">{title}</a></h3>
                <p>{desc}</p>
                <ul className="stuff">
                    <li><a href={link} target="_blank" rel="noreferrer">{label}<i className="icon-arrow-right22"></i></a></li>
                </ul>
            </div>
        </motion.div>
    </div>
);

const Projects = () => {
    const { portfolio } = usePortfolio();
    const { profile, projects } = portfolio;

    return (
        <>
            <div id="fh5co-blog" className="center">
                <div className="container">
                    <div className="row">
                        <div className="col-md-8 col-md-offset-2 text-center fh5co-heading">
                            <motion.div
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                            >
                                <h2>{profile.projectsHeading}</h2>
                                <p>{profile.projectsSubtitle}</p>
                            </motion.div>
                        </div>
                    </div>
                    <div className="row">
                        {projects.featured.map((project) => (
                            <ProjectCard
                                key={project.id || project.title}
                                title={project.title}
                                date={project.dateLabel}
                                desc={project.description}
                                image={project.imageUrl}
                                link={project.linkUrl}
                                label={project.ctaLabel || 'Visit'}
                            />
                        ))}
                    </div>
                </div>
            </div>

            <div id="fh5co-blog">
                <div className="container">
                    <div className="row">
                        <div className="col-md-8 col-md-offset-2 text-center fh5co-heading">
                            <motion.div
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                            >
                                <h2>{profile.youtubeHeading}</h2>
                                <p>{profile.youtubeSubtitle}</p>
                            </motion.div>
                        </div>
                    </div>
                    <div className="row">
                        {projects.youtube.map((video) => (
                            <ProjectCard
                                key={video.id || video.title}
                                title={video.title}
                                date={video.dateLabel}
                                desc={video.description}
                                image={video.imageUrl}
                                link={video.linkUrl}
                                label={video.ctaLabel || 'Visit'}
                            />
                        ))}
                    </div>
                </div>
            </div>
        </>
    );
};

export default Projects;
