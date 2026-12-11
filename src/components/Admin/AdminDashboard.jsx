import React, { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { usePortfolio } from '../../context/usePortfolio';
import './admin.css';

const SESSION_KEY = 'portfolio_admin_token';

const SECTIONS = [
  { id: 'profile', label: 'Profile & Settings' },
  { id: 'about', label: 'About Me' },
  { id: 'socials', label: 'Social Links' },
  { id: 'resume', label: 'Resume Timeline' },
  { id: 'skills', label: 'Skills' },
  { id: 'projects', label: 'Projects & YouTube' },
  { id: 'music', label: 'Piano Playlist' },
];

const SOCIAL_ICON_OPTIONS = [
  'icon-youtube2',
  'icon-linkedin2',
  'icon-instagram2',
  'icon-facebook2',
  'icon-github',
  'icon-twitter2',
  'icon-globe',
];

const BAR_CLASS_OPTIONS = [
  'progress-bar-1',
  'progress-bar-2',
  'progress-bar-3',
  'progress-bar-4',
  'progress-bar-5',
];

function cloneData(data) {
  return JSON.parse(JSON.stringify(data));
}

function moveArrayItem(list, index, direction) {
  const nextIndex = index + direction;
  if (nextIndex < 0 || nextIndex >= list.length) return list;
  const copy = [...list];
  const [moved] = copy.splice(index, 1);
  copy.splice(nextIndex, 0, moved);
  return copy;
}

const AdminDashboard = () => {
  const { portfolio, isLiveData, setPortfolioData } = usePortfolio();

  const [token, setToken] = useState(() =>
    typeof window !== 'undefined' ? window.sessionStorage.getItem(SESSION_KEY) || '' : ''
  );
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authError, setAuthError] = useState('');
  const [isVerifying, setIsVerifying] = useState(false);

  const [activeSection, setActiveSection] = useState('profile');
  const [draft, setDraft] = useState(() => cloneData(portfolio));
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // If a session token exists on load, verify it and pull latest DB state
  useEffect(() => {
    if (!token) return;
    let cancelled = false;

    fetch('/api/portfolio', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error('Session expired');
        }
        const getRes = await fetch('/api/portfolio');
        const fresh = getRes.ok ? await getRes.json() : null;
        if (!cancelled) {
          setIsAuthenticated(true);
          if (fresh?.profile) {
            setDraft(cloneData(fresh));
            setPortfolioData(fresh, true);
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          window.sessionStorage.removeItem(SESSION_KEY);
          setToken('');
          setIsAuthenticated(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, setPortfolioData]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setIsVerifying(true);

    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${passwordInput}`,
        },
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(body.error || 'Authentication failed.');
        return;
      }

      window.sessionStorage.setItem(SESSION_KEY, passwordInput);
      setToken(passwordInput);
      setPasswordInput('');
      setIsAuthenticated(true);

      const getRes = await fetch('/api/portfolio');
      if (getRes.ok) {
        const fresh = await getRes.json();
        setDraft(cloneData(fresh));
        setPortfolioData(fresh, true);
        setIsDirty(false);
      }
      toast.success('Unlocked Portfolio Studio');
    } catch {
      setAuthError('Network error while connecting to backend API.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleLogout = () => {
    window.sessionStorage.removeItem(SESSION_KEY);
    setToken('');
    setIsAuthenticated(false);
    setPasswordInput('');
  };

  const updateDraft = (updater) => {
    setDraft((prev) => updater(prev));
    setIsDirty(true);
  };

  const updateProfileField = (field, value) => {
    updateDraft((prev) => ({
      ...prev,
      profile: { ...prev.profile, [field]: value },
    }));
  };

  const handleDiscard = () => {
    setDraft(cloneData(portfolio));
    setIsDirty(false);
    toast('Reverted unsaved changes');
  };

  const handleSave = async () => {
    setIsSaving(true);
    const loadingId = toast.loading('Saving changes to Neon DB...');

    try {
      const res = await fetch('/api/portfolio', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(draft),
      });

      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 401) {
          handleLogout();
        }
        toast.error(result.error || 'Failed to save changes.', { id: loadingId });
        return;
      }

      if (result.data) {
        setDraft(cloneData(result.data));
        setPortfolioData(result.data, true);
      }
      setIsDirty(false);
      toast.success('Saved! Live portfolio updated.', { id: loadingId });
    } catch {
      toast.error('Network error while saving changes.', { id: loadingId });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="admin-shell">
        <div className="admin-login-wrap">
          <div className="admin-login-card">
            <span className="admin-login-badge">Portfolio Studio</span>
            <h1>Admin Sign In</h1>
            <p>
              Enter your <code>ADMIN_PASSWORD</code> to edit your Neon database-driven portfolio.
            </p>
            {authError && <div className="admin-error-box">{authError}</div>}
            <form onSubmit={handleLogin}>
              <div className="admin-field">
                <label htmlFor="admin-password">Admin Password</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    className="admin-input"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Enter admin password"
                    required
                    autoFocus
                  />
                  <button
                    type="button"
                    className="admin-btn"
                    onClick={() => setShowPassword((prev) => !prev)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '18px' }}>
                <button
                  type="submit"
                  className="admin-btn admin-btn-primary"
                  style={{ flex: 1 }}
                  disabled={isVerifying}
                >
                  {isVerifying ? 'Verifying...' : 'Unlock Studio'}
                </button>
                <a href="/" className="admin-btn">
                  Back to Site
                </a>
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell">
      <header className="admin-topbar">
        <div className="admin-brand">
          <h1>Portfolio Studio</h1>
          <span className={`admin-pill ${isLiveData ? 'admin-pill-live' : 'admin-pill-warn'}`}>
            {isLiveData ? 'Connected to Neon DB' : 'Using Fallback Data'}
          </span>
          {isDirty && <span className="admin-pill admin-pill-warn">Unsaved changes</span>}
        </div>

        <div className="admin-actions">
          <a href="/" target="_blank" rel="noreferrer" className="admin-btn">
            View Live Site
          </a>
          <button
            type="button"
            className="admin-btn"
            onClick={handleDiscard}
            disabled={!isDirty || isSaving}
          >
            Discard
          </button>
          <button
            type="button"
            className="admin-btn admin-btn-primary"
            onClick={handleSave}
            disabled={isSaving}
          >
            {isSaving ? 'Saving...' : 'Save Changes'}
          </button>
          <button type="button" className="admin-btn admin-btn-danger" onClick={handleLogout}>
            Lock
          </button>
        </div>
      </header>

      <div className="admin-layout">
        <nav className="admin-nav" aria-label="Portfolio sections">
          {SECTIONS.map((sec) => (
            <button
              key={sec.id}
              type="button"
              className={`admin-nav-btn ${activeSection === sec.id ? 'active' : ''}`}
              onClick={() => setActiveSection(sec.id)}
            >
              {sec.label}
            </button>
          ))}
        </nav>

        <main className="admin-content">
          {activeSection === 'profile' && (
            <>
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <h2>Hero & Footer</h2>
                    <p>Controls your main header, title, hero background image, and footer text.</p>
                  </div>
                </div>
                <div className="admin-grid-2">
                  <div className="admin-field">
                    <label>Full Name</label>
                    <input
                      className="admin-input"
                      value={draft.profile.fullName}
                      onChange={(e) => updateProfileField('fullName', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Headline / Tagline</label>
                    <input
                      className="admin-input"
                      value={draft.profile.headline}
                      onChange={(e) => updateProfileField('headline', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Hero Background Image URL</label>
                    <input
                      className="admin-input"
                      value={draft.profile.heroImage}
                      onChange={(e) => updateProfileField('heroImage', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Footer Text</label>
                    <input
                      className="admin-input"
                      value={draft.profile.footerText}
                      onChange={(e) => updateProfileField('footerText', e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <h2>Spotify & Contact CTA</h2>
                    <p>Spotify playlist embed and resume download links in the contact section.</p>
                  </div>
                </div>
                <div className="admin-grid-2">
                  <div className="admin-field">
                    <label>Spotify Heading</label>
                    <input
                      className="admin-input"
                      value={draft.profile.spotifyHeading}
                      onChange={(e) => updateProfileField('spotifyHeading', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Spotify Subtitle</label>
                    <input
                      className="admin-input"
                      value={draft.profile.spotifySubtitle}
                      onChange={(e) => updateProfileField('spotifySubtitle', e.target.value)}
                    />
                  </div>
                </div>
                <div className="admin-field">
                  <label>Spotify Embed URL</label>
                  <input
                    className="admin-input"
                    value={draft.profile.spotifyEmbedUrl}
                    onChange={(e) => updateProfileField('spotifyEmbedUrl', e.target.value)}
                  />
                </div>
                <div className="admin-grid-2">
                  <div className="admin-field">
                    <label>Contact CTA Heading</label>
                    <input
                      className="admin-input"
                      value={draft.profile.contactCtaHeading}
                      onChange={(e) => updateProfileField('contactCtaHeading', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Contact Side Image URL</label>
                    <input
                      className="admin-input"
                      value={draft.profile.contactImage}
                      onChange={(e) => updateProfileField('contactImage', e.target.value)}
                    />
                  </div>
                </div>
                <div className="admin-field">
                  <label>Contact CTA Subtitle</label>
                  <input
                    className="admin-input"
                    value={draft.profile.contactCtaSubtitle}
                    onChange={(e) => updateProfileField('contactCtaSubtitle', e.target.value)}
                  />
                </div>
                <div className="admin-grid-2">
                  <div className="admin-field">
                    <label>Technical Resume URL / Path</label>
                    <input
                      className="admin-input"
                      value={draft.profile.techResumeUrl}
                      onChange={(e) => updateProfileField('techResumeUrl', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Non-Technical Resume URL / Path</label>
                    <input
                      className="admin-input"
                      value={draft.profile.uxResumeUrl}
                      onChange={(e) => updateProfileField('uxResumeUrl', e.target.value)}
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {activeSection === 'about' && (
            <div className="admin-card">
              <div className="admin-card-header">
                <div>
                  <h2>About Me Section</h2>
                  <p>Wrap words in **double asterisks** to make them bold (for example: **S&amp;P Global**).</p>
                </div>
                <button
                  type="button"
                  className="admin-btn admin-btn-primary admin-btn-sm"
                  onClick={() =>
                    updateProfileField('aboutParagraphs', [...draft.profile.aboutParagraphs, ''])
                  }
                >
                  + Add Paragraph
                </button>
              </div>

              <div className="admin-grid-2" style={{ marginBottom: '16px' }}>
                <div className="admin-field">
                  <label>Section Title</label>
                  <input
                    className="admin-input"
                    value={draft.profile.aboutTitle}
                    onChange={(e) => updateProfileField('aboutTitle', e.target.value)}
                  />
                </div>
                <div className="admin-field">
                  <label>Greeting Heading</label>
                  <input
                    className="admin-input"
                    value={draft.profile.aboutHeading}
                    onChange={(e) => updateProfileField('aboutHeading', e.target.value)}
                  />
                </div>
              </div>

              <div className="admin-field" style={{ marginBottom: '18px' }}>
                <label>Profile Photo URL</label>
                <input
                  className="admin-input"
                  value={draft.profile.aboutImage}
                  onChange={(e) => updateProfileField('aboutImage', e.target.value)}
                />
              </div>

              {draft.profile.aboutParagraphs.map((para, idx) => (
                <div className="admin-item-box" key={idx}>
                  <div className="admin-item-head">
                    <span className="admin-item-title">Paragraph {idx + 1}</span>
                    <div className="admin-item-controls">
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        disabled={idx === 0}
                        onClick={() =>
                          updateProfileField(
                            'aboutParagraphs',
                            moveArrayItem(draft.profile.aboutParagraphs, idx, -1)
                          )
                        }
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        disabled={idx === draft.profile.aboutParagraphs.length - 1}
                        onClick={() =>
                          updateProfileField(
                            'aboutParagraphs',
                            moveArrayItem(draft.profile.aboutParagraphs, idx, 1)
                          )
                        }
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-danger admin-btn-sm"
                        onClick={() =>
                          updateProfileField(
                            'aboutParagraphs',
                            draft.profile.aboutParagraphs.filter((_, i) => i !== idx)
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                  <textarea
                    className="admin-textarea"
                    value={para}
                    onChange={(e) => {
                      const next = [...draft.profile.aboutParagraphs];
                      next[idx] = e.target.value;
                      updateProfileField('aboutParagraphs', next);
                    }}
                  />
                </div>
              ))}
            </div>
          )}

          {activeSection === 'socials' && (
            <div className="admin-card">
              <div className="admin-card-header">
                <div>
                  <h2>Social Links</h2>
                  <p>Displayed in your hero banner.</p>
                </div>
                <button
                  type="button"
                  className="admin-btn admin-btn-primary admin-btn-sm"
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      socialLinks: [
                        ...prev.socialLinks,
                        { platform: 'github', url: 'https://github.com/', iconClass: 'icon-github' },
                      ],
                    }))
                  }
                >
                  + Add Social
                </button>
              </div>

              {draft.socialLinks.map((link, idx) => (
                <div className="admin-item-box" key={idx}>
                  <div className="admin-item-head">
                    <span className="admin-item-title">{link.platform || `Link ${idx + 1}`}</span>
                    <div className="admin-item-controls">
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            socialLinks: moveArrayItem(prev.socialLinks, idx, -1),
                          }))
                        }
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        disabled={idx === draft.socialLinks.length - 1}
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            socialLinks: moveArrayItem(prev.socialLinks, idx, 1),
                          }))
                        }
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-danger admin-btn-sm"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            socialLinks: prev.socialLinks.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="admin-grid-2">
                    <div className="admin-field">
                      <label>Platform Name</label>
                      <input
                        className="admin-input"
                        value={link.platform}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            socialLinks: prev.socialLinks.map((item, i) =>
                              i === idx ? { ...item, platform: val } : item
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="admin-field">
                      <label>Icon Class</label>
                      <select
                        className="admin-select"
                        value={
                          SOCIAL_ICON_OPTIONS.includes(link.iconClass) ? link.iconClass : 'custom'
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val === 'custom') return;
                          updateDraft((prev) => ({
                            ...prev,
                            socialLinks: prev.socialLinks.map((item, i) =>
                              i === idx ? { ...item, iconClass: val } : item
                            ),
                          }));
                        }}
                      >
                        {SOCIAL_ICON_OPTIONS.map((icon) => (
                          <option key={icon} value={icon}>
                            {icon}
                          </option>
                        ))}
                        {!SOCIAL_ICON_OPTIONS.includes(link.iconClass) && (
                          <option value="custom">{link.iconClass}</option>
                        )}
                      </select>
                    </div>
                  </div>
                  <div className="admin-field">
                    <label>Profile URL</label>
                    <input
                      className="admin-input"
                      value={link.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          socialLinks: prev.socialLinks.map((item, i) =>
                            i === idx ? { ...item, url: val } : item
                          ),
                        }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeSection === 'resume' && (
            <>
              <ResumeEditorCard
                title="Education"
                subtitle="School and college timeline entries."
                items={draft.resumeItems.education}
                defaultIcon="icon-graduation-cap"
                onChange={(nextItems) =>
                  updateDraft((prev) => ({
                    ...prev,
                    resumeItems: { ...prev.resumeItems, education: nextItems },
                  }))
                }
              />
              <ResumeEditorCard
                title="Roles & Experience"
                subtitle="Internships, jobs, and leadership roles."
                items={draft.resumeItems.experience}
                defaultIcon="icon-suitcase"
                onChange={(nextItems) =>
                  updateDraft((prev) => ({
                    ...prev,
                    resumeItems: { ...prev.resumeItems, experience: nextItems },
                  }))
                }
              />
            </>
          )}

          {activeSection === 'skills' && (
            <>
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <h2>Circular Pie Skills</h2>
                    <p>Main technical skills shown as percentage rings.</p>
                  </div>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary admin-btn-sm"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        skills: {
                          ...prev.skills,
                          pie: [
                            ...prev.skills.pie,
                            { name: 'New Skill', percent: 85, displayType: 'pie', columnGroup: 1 },
                          ],
                        },
                      }))
                    }
                  >
                    + Add Pie Skill
                  </button>
                </div>

                {draft.skills.pie.map((skill, idx) => (
                  <div className="admin-item-box" key={idx}>
                    <div className="admin-item-head">
                      <span className="admin-item-title">
                        {skill.name || 'Skill'} ({skill.percent}%)
                      </span>
                      <div className="admin-item-controls">
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          disabled={idx === 0}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              skills: { ...prev.skills, pie: moveArrayItem(prev.skills.pie, idx, -1) },
                            }))
                          }
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          disabled={idx === draft.skills.pie.length - 1}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              skills: { ...prev.skills, pie: moveArrayItem(prev.skills.pie, idx, 1) },
                            }))
                          }
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-danger admin-btn-sm"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                pie: prev.skills.pie.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="admin-grid-2">
                      <div className="admin-field">
                        <label>Skill Name</label>
                        <input
                          className="admin-input"
                          value={skill.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                pie: prev.skills.pie.map((item, i) =>
                                  i === idx ? { ...item, name: val } : item
                                ),
                              },
                            }));
                          }}
                        />
                      </div>
                      <div className="admin-field">
                        <label>Proficiency ({skill.percent}%)</label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={skill.percent}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                pie: prev.skills.pie.map((item, i) =>
                                  i === idx ? { ...item, percent: val } : item
                                ),
                              },
                            }));
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <h2>Progress Bar Skills</h2>
                    <p>Secondary skills shown in two columns below the rings.</p>
                  </div>
                  <button
                    type="button"
                    className="admin-btn admin-btn-primary admin-btn-sm"
                    onClick={() =>
                      updateDraft((prev) => ({
                        ...prev,
                        skills: {
                          ...prev.skills,
                          bar: [
                            ...prev.skills.bar,
                            {
                              name: 'New Skill',
                              percent: 85,
                              displayType: 'bar',
                              barClass: 'progress-bar-1',
                              columnGroup: 1,
                            },
                          ],
                        },
                      }))
                    }
                  >
                    + Add Bar Skill
                  </button>
                </div>

                {draft.skills.bar.map((skill, idx) => (
                  <div className="admin-item-box" key={idx}>
                    <div className="admin-item-head">
                      <span className="admin-item-title">
                        {skill.name || 'Skill'} ({skill.percent}%)
                      </span>
                      <div className="admin-item-controls">
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          disabled={idx === 0}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              skills: { ...prev.skills, bar: moveArrayItem(prev.skills.bar, idx, -1) },
                            }))
                          }
                        >
                          Up
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-sm"
                          disabled={idx === draft.skills.bar.length - 1}
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              skills: { ...prev.skills, bar: moveArrayItem(prev.skills.bar, idx, 1) },
                            }))
                          }
                        >
                          Down
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn-danger admin-btn-sm"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                bar: prev.skills.bar.filter((_, i) => i !== idx),
                              },
                            }))
                          }
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                    <div className="admin-grid-2">
                      <div className="admin-field">
                        <label>Skill Name</label>
                        <input
                          className="admin-input"
                          value={skill.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                bar: prev.skills.bar.map((item, i) =>
                                  i === idx ? { ...item, name: val } : item
                                ),
                              },
                            }));
                          }}
                        />
                      </div>
                      <div className="admin-field">
                        <label>Proficiency ({skill.percent}%)</label>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={skill.percent}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                bar: prev.skills.bar.map((item, i) =>
                                  i === idx ? { ...item, percent: val } : item
                                ),
                              },
                            }));
                          }}
                        />
                      </div>
                      <div className="admin-field">
                        <label>Column</label>
                        <select
                          className="admin-select"
                          value={skill.columnGroup}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                bar: prev.skills.bar.map((item, i) =>
                                  i === idx ? { ...item, columnGroup: val } : item
                                ),
                              },
                            }));
                          }}
                        >
                          <option value={1}>Left Column</option>
                          <option value={2}>Right Column</option>
                        </select>
                      </div>
                      <div className="admin-field">
                        <label>Bar Color Style</label>
                        <select
                          className="admin-select"
                          value={skill.barClass || 'progress-bar-1'}
                          onChange={(e) => {
                            const val = e.target.value;
                            updateDraft((prev) => ({
                              ...prev,
                              skills: {
                                ...prev.skills,
                                bar: prev.skills.bar.map((item, i) =>
                                  i === idx ? { ...item, barClass: val } : item
                                ),
                              },
                            }));
                          }}
                        >
                          {BAR_CLASS_OPTIONS.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {activeSection === 'projects' && (
            <>
              <div className="admin-card">
                <div className="admin-card-header">
                  <div>
                    <h2>Section Headings</h2>
                    <p>Headings displayed above your Projects and YouTube grids.</p>
                  </div>
                </div>
                <div className="admin-grid-2">
                  <div className="admin-field">
                    <label>Projects Heading</label>
                    <input
                      className="admin-input"
                      value={draft.profile.projectsHeading}
                      onChange={(e) => updateProfileField('projectsHeading', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>YouTube Heading</label>
                    <input
                      className="admin-input"
                      value={draft.profile.youtubeHeading}
                      onChange={(e) => updateProfileField('youtubeHeading', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>Projects Subtitle</label>
                    <input
                      className="admin-input"
                      value={draft.profile.projectsSubtitle}
                      onChange={(e) => updateProfileField('projectsSubtitle', e.target.value)}
                    />
                  </div>
                  <div className="admin-field">
                    <label>YouTube Subtitle</label>
                    <input
                      className="admin-input"
                      value={draft.profile.youtubeSubtitle}
                      onChange={(e) => updateProfileField('youtubeSubtitle', e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <ProjectsEditorCard
                title="Featured Projects"
                subtitle="Deployed web apps and engineering projects."
                items={draft.projects.featured}
                category="project"
                onChange={(nextItems) =>
                  updateDraft((prev) => ({
                    ...prev,
                    projects: { ...prev.projects, featured: nextItems },
                  }))
                }
              />

              <ProjectsEditorCard
                title="YouTube Posts"
                subtitle="Piano covers and tutorials."
                items={draft.projects.youtube}
                category="youtube"
                onChange={(nextItems) =>
                  updateDraft((prev) => ({
                    ...prev,
                    projects: { ...prev.projects, youtube: nextItems },
                  }))
                }
              />
            </>
          )}

          {activeSection === 'music' && (
            <div className="admin-card">
              <div className="admin-card-header">
                <div>
                  <h2>Piano Playlist Tracks</h2>
                  <p>Songs loaded into your floating music player.</p>
                </div>
                <button
                  type="button"
                  className="admin-btn admin-btn-primary admin-btn-sm"
                  onClick={() =>
                    updateDraft((prev) => ({
                      ...prev,
                      playlistTracks: [
                        ...prev.playlistTracks,
                        {
                          title: 'New Track',
                          artist: prev.profile.fullName || 'Rohan Sharma',
                          src: 'https://',
                        },
                      ],
                    }))
                  }
                >
                  + Add Track
                </button>
              </div>

              {draft.playlistTracks.map((track, idx) => (
                <div className="admin-item-box" key={idx}>
                  <div className="admin-item-head">
                    <span className="admin-item-title">{track.title || `Track ${idx + 1}`}</span>
                    <div className="admin-item-controls">
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        disabled={idx === 0}
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            playlistTracks: moveArrayItem(prev.playlistTracks, idx, -1),
                          }))
                        }
                      >
                        Up
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-sm"
                        disabled={idx === draft.playlistTracks.length - 1}
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            playlistTracks: moveArrayItem(prev.playlistTracks, idx, 1),
                          }))
                        }
                      >
                        Down
                      </button>
                      <button
                        type="button"
                        className="admin-btn admin-btn-danger admin-btn-sm"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            playlistTracks: prev.playlistTracks.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="admin-grid-2">
                    <div className="admin-field">
                      <label>Song Title</label>
                      <input
                        className="admin-input"
                        value={track.title}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            playlistTracks: prev.playlistTracks.map((item, i) =>
                              i === idx ? { ...item, title: val } : item
                            ),
                          }));
                        }}
                      />
                    </div>
                    <div className="admin-field">
                      <label>Artist</label>
                      <input
                        className="admin-input"
                        value={track.artist}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateDraft((prev) => ({
                            ...prev,
                            playlistTracks: prev.playlistTracks.map((item, i) =>
                              i === idx ? { ...item, artist: val } : item
                            ),
                          }));
                        }}
                      />
                    </div>
                  </div>
                  <div className="admin-field">
                    <label>Audio File URL (.wav / .mp3)</label>
                    <input
                      className="admin-input"
                      value={track.src}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateDraft((prev) => ({
                          ...prev,
                          playlistTracks: prev.playlistTracks.map((item, i) =>
                            i === idx ? { ...item, src: val } : item
                          ),
                        }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

function ResumeEditorCard({ title, subtitle, items, defaultIcon, onChange }) {
  return (
    <div className="admin-card">
      <div className="admin-card-header">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button
          type="button"
          className="admin-btn admin-btn-primary admin-btn-sm"
          onClick={() =>
            onChange([
              ...items,
              {
                title: 'New Entry',
                organizationPeriod: '2026 - Present',
                iconClass: defaultIcon,
                inverted: items.length % 2 === 0,
              },
            ])
          }
        >
          + Add Entry
        </button>
      </div>

      {items.map((item, idx) => (
        <div className="admin-item-box" key={idx}>
          <div className="admin-item-head">
            <span className="admin-item-title">{item.title || `Entry ${idx + 1}`}</span>
            <div className="admin-item-controls">
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                disabled={idx === 0}
                onClick={() => onChange(moveArrayItem(items, idx, -1))}
              >
                Up
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                disabled={idx === items.length - 1}
                onClick={() => onChange(moveArrayItem(items, idx, 1))}
              >
                Down
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-danger admin-btn-sm"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
              >
                Delete
              </button>
            </div>
          </div>
          <div className="admin-grid-2">
            <div className="admin-field">
              <label>Title / Role / Degree</label>
              <input
                className="admin-input"
                value={item.title}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, title: val } : el)));
                }}
              />
            </div>
            <div className="admin-field">
              <label>Organization &amp; Dates</label>
              <input
                className="admin-input"
                value={item.organizationPeriod}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(
                    items.map((el, i) =>
                      i === idx ? { ...el, organizationPeriod: val } : el
                    )
                  );
                }}
              />
            </div>
          </div>
          <label className="admin-checkbox-row">
            <input
              type="checkbox"
              checked={Boolean(item.inverted)}
              onChange={(e) => {
                const checked = e.target.checked;
                onChange(items.map((el, i) => (i === idx ? { ...el, inverted: checked } : el)));
              }}
            />
            Place on right side of timeline (inverted)
          </label>
        </div>
      ))}
    </div>
  );
}

function ProjectsEditorCard({ title, subtitle, items, category, onChange }) {
  return (
    <div className="admin-card">
      <div className="admin-card-header">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <button
          type="button"
          className="admin-btn admin-btn-primary admin-btn-sm"
          onClick={() =>
            onChange([
              ...items,
              {
                category,
                title: 'New Item',
                dateLabel: 'December, 2026',
                description: '',
                imageUrl: '/images/portfolio-1.png',
                linkUrl: 'https://',
                ctaLabel: 'Visit',
              },
            ])
          }
        >
          + Add Item
        </button>
      </div>

      {items.map((item, idx) => (
        <div className="admin-item-box" key={idx}>
          <div className="admin-item-head">
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {item.imageUrl && (
                <img src={item.imageUrl} alt={item.title} className="admin-thumb" />
              )}
              <span className="admin-item-title">{item.title || `Item ${idx + 1}`}</span>
            </div>
            <div className="admin-item-controls">
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                disabled={idx === 0}
                onClick={() => onChange(moveArrayItem(items, idx, -1))}
              >
                Up
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-sm"
                disabled={idx === items.length - 1}
                onClick={() => onChange(moveArrayItem(items, idx, 1))}
              >
                Down
              </button>
              <button
                type="button"
                className="admin-btn admin-btn-danger admin-btn-sm"
                onClick={() => onChange(items.filter((_, i) => i !== idx))}
              >
                Delete
              </button>
            </div>
          </div>

          <div className="admin-grid-2">
            <div className="admin-field">
              <label>Title</label>
              <input
                className="admin-input"
                value={item.title}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, title: val } : el)));
                }}
              />
            </div>
            <div className="admin-field">
              <label>Date Label</label>
              <input
                className="admin-input"
                value={item.dateLabel}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, dateLabel: val } : el)));
                }}
              />
            </div>
            <div className="admin-field">
              <label>Image URL / Path</label>
              <input
                className="admin-input"
                value={item.imageUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, imageUrl: val } : el)));
                }}
              />
            </div>
            <div className="admin-field">
              <label>Destination Link URL</label>
              <input
                className="admin-input"
                value={item.linkUrl}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, linkUrl: val } : el)));
                }}
              />
            </div>
          </div>

          <div className="admin-grid-2">
            <div className="admin-field">
              <label>Description</label>
              <textarea
                className="admin-textarea"
                value={item.description}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, description: val } : el)));
                }}
              />
            </div>
            <div className="admin-field">
              <label>Button Label</label>
              <input
                className="admin-input"
                value={item.ctaLabel || 'Visit'}
                onChange={(e) => {
                  const val = e.target.value;
                  onChange(items.map((el, i) => (i === idx ? { ...el, ctaLabel: val } : el)));
                }}
              />
              <span className="admin-hint">Shown on the bottom-left link of the card.</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export default AdminDashboard;
