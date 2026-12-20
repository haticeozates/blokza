import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  DoorClosed,
  DoorOpen,
  Download,
  ExternalLink,
  Gem,
  Globe,
  Music,
  Palette,
  Settings,
  Shapes,
  ShieldCheck,
  Trash2,
  Vibrate,
  VibrateOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { AuthStatusTone } from '../hooks/useCloudAuth';
import type { AuthUserSummary } from '../utils/firebase';
import { t, type Language } from '../utils/i18n';
import { getAvailableThemes, getThemeLabel, type Theme } from '../utils/theme';
import type { BlockStyle } from '../utils/visualPrefs';
import { Modal } from './Modal';

/** Props accepted by `SettingsModal`. */
export interface SettingsModalProps {
  /** Active UI locale. */
  lang: Language;
  /** Updates the UI locale. */
  onChangeLang: (lang: Language) => void;
  /** Active visual theme. */
  theme: Theme;
  /** Updates the active visual theme. */
  onChangeTheme: (theme: Theme) => void;
  /** Cumulative placed blocks used to determine unlocked themes. */
  blocksPlaced: number;
  /** Whether audio effects are enabled. */
  isSoundEnabled: boolean;
  /** Toggles audio effects. */
  onToggleSound: () => void;
  /** Whether looping background music is enabled. */
  isMusicEnabled: boolean;
  /** Toggles background music playback. */
  onToggleMusic: () => void;
  /** Master sound volume in `[0, 1]`. */
  soundVolume: number;
  /** Updates master sound volume in `[0, 1]`. */
  onChangeVolume: (volume: number) => void;
  /** Whether vibration haptics are enabled. */
  isHapticsEnabled: boolean;
  /** Toggles vibration haptics. */
  onToggleHaptics: () => void;
  /** Active visual block surface style (`'classic'` or `'crystal'`). */
  blockStyle?: BlockStyle;
  /** Updates the visual block surface style. */
  onChangeBlockStyle?: (style: BlockStyle) => void;
  /** Whether colorblind-friendly symbol overlays are enabled. */
  symbolMode?: boolean;
  /** Toggles colorblind-friendly symbol overlays. */
  onToggleSymbolMode?: () => void;
  /** Whether a PWA install prompt is currently available. */
  canInstallPwa?: boolean;
  /** Whether the app is already running as an installed PWA. */
  isPwaInstalled?: boolean;
  /** Triggers the browser's native PWA install prompt. */
  onInstallPwa?: () => void;
  /** Currently signed-in Firebase user, or `null` for guests. */
  user: AuthUserSummary | null;
  /** Whether an auth or deletion action is running. */
  isAuthBusy: boolean;
  /** Optional auth/account status banner message. */
  authStatusMessage: string | null;
  /** Tone for `authStatusMessage`. */
  authStatusTone: AuthStatusTone;
  /** Initiates Google Sign-In. */
  onSignIn: () => void;
  /** Signs out the current user. */
  onSignOut: () => void;
  /** Permanently deletes the signed-in user's cloud progress and account. */
  onDeleteAccountData: () => Promise<boolean>;
  /** Closes the settings modal. */
  onClose: () => void;
}

/**
 * Unified accessible settings modal managing theme, language, audio/volume,
 * haptics, Google account sign-in/out, 2-step self-service account deletion,
 * and legal/privacy documentation links.
 */
export const SettingsModal: React.FC<SettingsModalProps> = ({
  lang,
  onChangeLang,
  theme,
  onChangeTheme,
  blocksPlaced,
  isSoundEnabled,
  onToggleSound,
  isMusicEnabled,
  onToggleMusic,
  soundVolume,
  onChangeVolume,
  isHapticsEnabled,
  onToggleHaptics,
  blockStyle = 'classic',
  onChangeBlockStyle,
  symbolMode = false,
  onToggleSymbolMode,
  canInstallPwa = false,
  isPwaInstalled = false,
  onInstallPwa,
  user,
  isAuthBusy,
  authStatusMessage,
  authStatusTone,
  onSignIn,
  onSignOut,
  onDeleteAccountData,
  onClose,
}) => {
  const copy = t[lang];
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const availableThemes = getAvailableThemes(blocksPlaced);
  const currentThemeIndex = Math.max(0, availableThemes.indexOf(theme));

  const cycleTheme = (direction: -1 | 1) => {
    const nextIndex = (currentThemeIndex + direction + availableThemes.length) % availableThemes.length;
    onChangeTheme(availableThemes[nextIndex]);
  };

  const volumePercent = Math.round(Math.min(1, Math.max(0, soundVolume)) * 100);

  const handleConfirmDelete = async () => {
    const deleted = await onDeleteAccountData();
    if (deleted) {
      setConfirmingDelete(false);
    }
  };

  return (
    <Modal
      title={
        <>
          <Settings size={22} aria-hidden="true" />
          <span>{copy.settings}</span>
        </>
      }
      closeLabel={copy.closeLabel}
      onClose={onClose}
      actions={
        <button type="button" className="btn-primary" onClick={onClose}>
          {copy.saveAndClose}
        </button>
      }
    >
      {authStatusMessage ? (
        <div
          className={`status-banner ${authStatusTone === 'error' ? 'status-banner--error' : 'status-banner--info'}`}
          role="status"
        >
          <span>{authStatusMessage}</span>
        </div>
      ) : null}

      <div className="settings-list">
        {/* Theme switcher */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              <Palette size={18} aria-hidden="true" />
              <span>{copy.themeSelection}</span>
            </span>
          </div>
          <div className="theme-switcher">
            <button
              type="button"
              className="theme-arrow-btn"
              aria-label={copy.prevTheme}
              onClick={() => cycleTheme(-1)}
            >
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
            <span className="theme-name">{getThemeLabel(theme, lang)}</span>
            <button
              type="button"
              className="theme-arrow-btn"
              aria-label={copy.nextTheme}
              onClick={() => cycleTheme(1)}
            >
              <ChevronRight size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Block style toggle */}
        {onChangeBlockStyle ? (
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">
                <Gem size={18} aria-hidden="true" />
                <span>{copy.blockStyle}</span>
              </span>
            </div>
            <div className="settings-row-control">
              <button
                type="button"
                className={`toggle-btn ${blockStyle === 'classic' ? 'is-active' : ''}`}
                aria-pressed={blockStyle === 'classic'}
                onClick={() => onChangeBlockStyle('classic')}
              >
                {copy.blockStyleClassic}
              </button>
              <button
                type="button"
                className={`toggle-btn ${blockStyle === 'crystal' ? 'is-active' : ''}`}
                aria-pressed={blockStyle === 'crystal'}
                onClick={() => onChangeBlockStyle('crystal')}
              >
                {copy.blockStyleCrystal}
              </button>
            </div>
          </div>
        ) : null}

        {/* Symbol mode (colorblind accessibility) */}
        {onToggleSymbolMode ? (
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">
                <Shapes size={18} aria-hidden="true" />
                <span>{copy.symbolMode}</span>
              </span>
              <span className="settings-row-desc">
                {symbolMode ? copy.symbolModeOn : copy.symbolModeOff}
              </span>
            </div>
            <div className="settings-row-control">
              <button
                type="button"
                className={`toggle-btn ${symbolMode ? 'is-active' : ''}`}
                aria-label={copy.symbolMode}
                aria-pressed={symbolMode}
                onClick={onToggleSymbolMode}
              >
                <Shapes size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        {/* Language toggle */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              <Globe size={18} aria-hidden="true" />
              <span>{copy.language}</span>
            </span>
          </div>
          <div className="settings-row-control">
            <button
              type="button"
              className={`toggle-btn ${lang === 'tr' ? 'is-active' : ''}`}
              aria-pressed={lang === 'tr'}
              onClick={() => onChangeLang('tr')}
            >
              TR
            </button>
            <button
              type="button"
              className={`toggle-btn ${lang === 'en' ? 'is-active' : ''}`}
              aria-pressed={lang === 'en'}
              onClick={() => onChangeLang('en')}
            >
              EN
            </button>
          </div>
        </div>

        {/* Sound toggle */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              {isSoundEnabled ? (
                <Volume2 size={18} aria-hidden="true" />
              ) : (
                <VolumeX size={18} aria-hidden="true" />
              )}
              <span>{copy.sound}</span>
            </span>
            <span className="settings-row-desc">
              {isSoundEnabled ? copy.soundOn : copy.soundOff}
            </span>
          </div>
          <div className="settings-row-control">
            <button
              type="button"
              className={`toggle-btn ${isSoundEnabled ? 'is-active' : ''}`}
              aria-label={copy.sound}
              aria-pressed={isSoundEnabled}
              onClick={onToggleSound}
            >
              {isSoundEnabled ? (
                <Volume2 size={18} aria-hidden="true" />
              ) : (
                <VolumeX size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Music toggle */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              <Music size={18} aria-hidden="true" />
              <span>{copy.music}</span>
            </span>
            <span className="settings-row-desc">
              {isMusicEnabled && isSoundEnabled ? copy.musicOn : copy.musicOff}
            </span>
          </div>
          <div className="settings-row-control">
            <button
              type="button"
              className={`toggle-btn ${isMusicEnabled && isSoundEnabled ? 'is-active' : ''}`}
              aria-label={copy.music}
              aria-pressed={isMusicEnabled}
              disabled={!isSoundEnabled}
              onClick={onToggleMusic}
            >
              <Music size={18} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Volume slider */}
        <div className="settings-row">
          <div className="settings-row-info">
            <label htmlFor="settings-volume-slider" className="settings-row-title">
              {copy.volumeLabel}
            </label>
            <span className="settings-row-desc">{volumePercent}%</span>
          </div>
          <div className="settings-row-control">
            <input
              id="settings-volume-slider"
              type="range"
              min={0}
              max={100}
              value={volumePercent}
              disabled={!isSoundEnabled}
              aria-label={copy.volumeLabel}
              className="volume-slider"
              onChange={(event) => onChangeVolume(Number(event.target.value) / 100)}
            />
          </div>
        </div>

        {/* Haptics toggle */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              {isHapticsEnabled ? (
                <Vibrate size={18} aria-hidden="true" />
              ) : (
                <VibrateOff size={18} aria-hidden="true" />
              )}
              <span>{copy.haptics}</span>
            </span>
            <span className="settings-row-desc">
              {isHapticsEnabled ? copy.hapticsOn : copy.hapticsOff}
            </span>
          </div>
          <div className="settings-row-control">
            <button
              type="button"
              className={`toggle-btn ${isHapticsEnabled ? 'is-active' : ''}`}
              aria-label={copy.haptics}
              aria-pressed={isHapticsEnabled}
              onClick={onToggleHaptics}
            >
              {isHapticsEnabled ? (
                <Vibrate size={18} aria-hidden="true" />
              ) : (
                <VibrateOff size={18} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Google Account */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              {user ? (
                <DoorOpen size={18} aria-hidden="true" />
              ) : (
                <DoorClosed size={18} aria-hidden="true" />
              )}
              <span>{user ? copy.authSignedInAs : copy.authSignIn}</span>
            </span>
            {user?.email || user?.displayName ? (
              <span className="settings-row-desc">{user.email ?? user.displayName}</span>
            ) : null}
          </div>
          <div className="settings-row-control">
            {user ? (
              <button
                type="button"
                className="action-pill-btn"
                disabled={isAuthBusy}
                onClick={onSignOut}
              >
                {copy.authSignOut}
              </button>
            ) : (
              <button
                type="button"
                className="action-pill-btn"
                disabled={isAuthBusy}
                onClick={onSignIn}
              >
                {isAuthBusy ? copy.authSigningIn : copy.authSignIn}
              </button>
            )}
          </div>
        </div>

        {/* Self-service 2-step Account Deletion (when signed in) */}
        {user ? (
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">
                <Trash2 size={18} aria-hidden="true" />
                <span>{copy.deleteAccount}</span>
              </span>
              <span className="settings-row-desc">
                {confirmingDelete ? copy.deleteAccountConfirm : copy.deleteAccountDesc}
              </span>
            </div>
            <div className="settings-row-control">
              {confirmingDelete ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={isAuthBusy}
                    onClick={() => setConfirmingDelete(false)}
                  >
                    {copy.cancel}
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={isAuthBusy}
                    onClick={() => void handleConfirmDelete()}
                  >
                    {copy.confirm}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn-danger"
                  disabled={isAuthBusy}
                  onClick={() => setConfirmingDelete(true)}
                >
                  {copy.deleteAccount}
                </button>
              )}
            </div>
          </div>
        ) : null}

        {/* PWA Install button (visible only when installable and not already installed) */}
        {canInstallPwa && !isPwaInstalled && onInstallPwa ? (
          <div className="settings-row">
            <div className="settings-row-info">
              <span className="settings-row-title">
                <Download size={18} aria-hidden="true" />
                <span>{copy.installApp}</span>
              </span>
              <span className="settings-row-desc">{copy.installAppDesc}</span>
            </div>
            <div className="settings-row-control">
              <button type="button" className="action-pill-btn" onClick={onInstallPwa}>
                <Download size={15} aria-hidden="true" />
                <span>{copy.installApp}</span>
              </button>
            </div>
          </div>
        ) : null}

        {/* Privacy & Account Deletion Links */}
        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              <ShieldCheck size={18} aria-hidden="true" />
              <span>{copy.privacy}</span>
            </span>
          </div>
          <div className="settings-row-control">
            <a
              href="/privacy.html"
              target="_blank"
              rel="noopener noreferrer"
              className="action-pill-btn"
            >
              <span>{copy.privacyPolicy}</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="settings-row">
          <div className="settings-row-info">
            <span className="settings-row-title">
              <Trash2 size={18} aria-hidden="true" />
              <span>{copy.deleteAccount}</span>
            </span>
          </div>
          <div className="settings-row-control">
            <a
              href="/account-deletion.html"
              target="_blank"
              rel="noopener noreferrer"
              className="action-pill-btn"
            >
              <span>{copy.deleteAccountPage}</span>
              <ExternalLink size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default SettingsModal;
