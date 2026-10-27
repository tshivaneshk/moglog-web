import React from 'react';
import { AppSettings, LibraryLayoutMode, ThemeMode } from '../types/models';
import { ChevronLeft, Grid, LayoutList, Sparkles, SunMoon } from 'lucide-react';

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
    <div className="ios-page" style={{ paddingBottom: '32px' }}>
      {/* Top Navigation Bar with Back Button */}
      <div className="ios-nav-bar" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button
          className="ios-press"
          onClick={onBack}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            color: 'var(--accent)',
            fontSize: 16,
            fontWeight: 500,
            cursor: 'pointer'
          }}
        >
          <ChevronLeft size={22} />
          <span>Settings</span>
        </button>
        <span style={{ fontSize: 17, fontWeight: 700 }}>Appearance</span>
        <div style={{ width: 68 }} />
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {/* Theme Section */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Color Theme</div>
          <div className="ios-grouped-card" style={{ padding: '16px' }}>
            <div style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 10 }}>
              Choose your interface color scheme
            </div>
            <div className="ios-segmented" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
              {(['SYSTEM', 'DARK', 'LIGHT'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  className={`ios-segment-btn ios-press ${settings.themeMode === mode ? 'active' : ''}`}
                  onClick={() => {
                    onUpdateSettings({ themeMode: mode });
                    onShowToast(`Theme set to ${mode.toLowerCase()}`);
                  }}
                >
                  {mode === 'SYSTEM' ? 'System' : mode === 'DARK' ? 'Dark' : 'Light'}
                </button>
              ))}
            </div>
          </div>
          <div className="ios-grouped-footer">
            System automatically synchronizes with your OS dark or light appearance settings.
          </div>
        </section>

        {/* Dynamic Poster Accent Tint */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Dynamic Colors</div>
          <div className="ios-grouped-card">
            <div className="ios-grouped-row">
              <div className="ios-row-icon" style={{ background: 'var(--accent)' }}>
                <Sparkles size={17} />
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 15, fontWeight: 500 }}>Dynamic Poster Accent Tint</div>
                <div style={{ fontSize: 12, color: 'var(--label-secondary)', marginTop: 2 }}>
                  Dynamically extracts the dominant palette from show posters to tint hero backgrounds, steppers, and badges
                </div>
              </div>
              <div
                className={`ios-switch ${settings.dynamicPosterAccentEnabled ? 'checked' : ''}`}
                onClick={() => {
                  const next = !settings.dynamicPosterAccentEnabled;
                  onUpdateSettings({ dynamicPosterAccentEnabled: next });
                  onShowToast(next ? 'Dynamic accent tint enabled' : 'Default accent restored');
                }}
              >
                <div className="ios-switch-thumb" />
              </div>
            </div>
          </div>
        </section>

        {/* Layout & Grid Density Section */}
        <section className="ios-grouped-section">
          <div className="ios-grouped-header">Library Layout & Density</div>
          <div className="ios-grouped-card">
            <div style={{ padding: '14px 16px', borderBottom: '0.5px solid var(--separator)' }}>
              <div style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 8 }}>
                Default Library View
              </div>
              <div className="ios-segmented" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                <button
                  className={`ios-segment-btn ios-press ${settings.layoutMode === 'GRID' ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ layoutMode: 'GRID' })}
                >
                  <Grid size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Poster Grid
                </button>
                <button
                  className={`ios-segment-btn ios-press ${settings.layoutMode === 'LIST' ? 'active' : ''}`}
                  onClick={() => onUpdateSettings({ layoutMode: 'LIST' })}
                >
                  <LayoutList size={15} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Compact List
                </button>
              </div>
            </div>

            <div style={{ padding: '14px 16px' }}>
              <div style={{ fontSize: 13, color: 'var(--label-secondary)', marginBottom: 8 }}>
                Grid Column Density
              </div>
              <div className="ios-segmented" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                {[2, 3, 4].map((cols) => (
                  <button
                    key={cols}
                    className={`ios-segment-btn ios-press ${settings.gridColumns === cols ? 'active' : ''}`}
                    onClick={() => onUpdateSettings({ gridColumns: cols })}
                  >
                    {cols} Columns
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
