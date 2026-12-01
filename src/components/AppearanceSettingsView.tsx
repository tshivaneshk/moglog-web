import React from 'react';
import { AppSettings, ThemeMode } from '../types/models';
import { ChevronLeft, Grid, LayoutList, SunMoon } from 'lucide-react';

interface AppearanceSettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onBack: () => void;
  onShowToast: (msg: string) => void;
}

export const AppearanceSettingsView: React.FC<AppearanceSettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onBack,
  onShowToast
}) => {
  return (
    <div className="ios-page settings-view">
      <header className="ios-header">
        <div className="ios-header-content">
          <div className="ios-header-top">
            <button
              type="button"
              className="ios-circle-btn ios-press"
              onClick={onBack}
              aria-label="Back to Settings"
            >
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <span className="ios-inline-title">Appearance</span>
            <span style={{ width: 40 }} />
          </div>
        </div>
      </header>

      <div className="settings-container">
        {/* Theme Section */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Color Palette</div>
          <div className="ios-grouped-card" style={{ padding: 16 }}>
            <div style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 10 }}>
              Switch between projection booth dark, warm archival paper, or system preference
            </div>
            <div
              className="ios-segmented"
              role="group"
              aria-label="Color theme"
              style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}
            >
              {(['SYSTEM', 'DARK', 'LIGHT'] as ThemeMode[]).map((mode) => {
                const active = settings.themeMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={active}
                    className={`ios-segment-btn ios-press ${active ? 'active' : ''}`}
                    onClick={() => {
                      onUpdateSettings({ themeMode: mode });
                      onShowToast(`Theme set to ${mode.toLowerCase()}`);
                    }}
                  >
                    {mode === 'SYSTEM' ? 'System' : mode === 'DARK' ? 'Booth Dark' : 'Paper Light'}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="ios-grouped-footer">
            System follows your operating system light or dark appearance automatically.
          </div>
        </section>

        {/* Dynamic Poster Accent Tint */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Screening Atmosphere</div>
          <div className="ios-grouped-card">
            <div className="ios-grouped-row">
              <div className="ios-row-icon" aria-hidden="true">
                <SunMoon size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Poster Backdrop Atmosphere</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)', marginTop: 2 }}>
                  Allow blurred poster artwork to cast subtle ambient light behind hero banners
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Poster backdrop atmosphere"
                aria-checked={Boolean(settings.dynamicPosterAccentEnabled)}
                className={`ios-switch ${settings.dynamicPosterAccentEnabled ? 'on' : ''}`}
                onClick={() => {
                  const next = !settings.dynamicPosterAccentEnabled;
                  onUpdateSettings({ dynamicPosterAccentEnabled: next });
                  onShowToast(next ? 'Backdrop atmosphere enabled' : 'Backdrop atmosphere muted');
                }}
              >
                <span className="ios-switch-thumb" />
              </button>
            </div>
          </div>
        </section>

        {/* Layout & Grid Density Section */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Library Layout</div>
          <div className="ios-grouped-card" style={{ padding: 16 }}>
            <div style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 10 }}>
              Default Library View
            </div>
            <div
              className="ios-segmented"
              role="group"
              aria-label="Default library view"
              style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}
            >
              <button
                type="button"
                aria-pressed={settings.layoutMode === 'GRID'}
                className={`ios-segment-btn ios-press ${
                  settings.layoutMode === 'GRID' ? 'active' : ''
                }`}
                onClick={() => onUpdateSettings({ layoutMode: 'GRID' })}
              >
                <Grid size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                <span>Poster Grid</span>
              </button>
              <button
                type="button"
                aria-pressed={settings.layoutMode === 'LIST'}
                className={`ios-segment-btn ios-press ${
                  settings.layoutMode === 'LIST' ? 'active' : ''
                }`}
                onClick={() => onUpdateSettings({ layoutMode: 'LIST' })}
              >
                <LayoutList size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                <span>Index List</span>
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
