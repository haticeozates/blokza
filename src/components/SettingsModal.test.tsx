import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsModal, type SettingsModalProps } from './SettingsModal';

afterEach(() => {
  cleanup();
});

const buildProps = (overrides: Partial<SettingsModalProps> = {}): SettingsModalProps => ({
  lang: 'en',
  onChangeLang: vi.fn(),
  theme: 'space',
  onChangeTheme: vi.fn(),
  blocksPlaced: 120,
  isSoundEnabled: true,
  onToggleSound: vi.fn(),
  isMusicEnabled: true,
  onToggleMusic: vi.fn(),
  soundVolume: 0.8,
  onChangeVolume: vi.fn(),
  isHapticsEnabled: true,
  onToggleHaptics: vi.fn(),
  user: { uid: 'u-1', displayName: 'Hatice', email: 'hatice@example.com' },
  isAuthBusy: false,
  authStatusMessage: null,
  authStatusTone: 'info',
  onSignIn: vi.fn(),
  onSignOut: vi.fn(),
  onDeleteAccountData: vi.fn().mockResolvedValue(true),
  onClose: vi.fn(),
  ...overrides,
});

describe('SettingsModal', () => {
  it('controls volume slider, music toggle, theme switching, language toggle, and secure privacy links', () => {
    const onChangeVolume = vi.fn();
    const onToggleMusic = vi.fn();
    const onChangeTheme = vi.fn();
    const onChangeLang = vi.fn();
    render(
      <SettingsModal
        {...buildProps({ onChangeVolume, onToggleMusic, onChangeTheme, onChangeLang })}
      />,
    );

    const slider = screen.getByRole('slider', { name: 'Volume' });
    fireEvent.change(slider, { target: { value: '50' } });
    expect(onChangeVolume).toHaveBeenCalledWith(0.5);

    fireEvent.click(screen.getByRole('button', { name: 'Music' }));
    expect(onToggleMusic).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Next theme' }));
    expect(onChangeTheme).toHaveBeenCalledWith('wood');

    fireEvent.click(screen.getByRole('button', { name: 'TR' }));
    expect(onChangeLang).toHaveBeenCalledWith('tr');

    const privacyLink = screen.getByRole('link', { name: /Open privacy policy/i });
    expect(privacyLink).toHaveAttribute('href', '/privacy.html');
    expect(privacyLink).toHaveAttribute('rel', 'noopener noreferrer');

    const deletionLink = screen.getByRole('link', { name: /Open account deletion guide/i });
    expect(deletionLink).toHaveAttribute('href', '/account-deletion.html');
    expect(deletionLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('requires inline 2-step confirmation before deleting account data', async () => {
    const onDeleteAccountData = vi.fn().mockResolvedValue(true);
    render(<SettingsModal {...buildProps({ onDeleteAccountData })} />);

    fireEvent.click(screen.getByRole('button', { name: 'Delete Account Data' }));
    expect(onDeleteAccountData).not.toHaveBeenCalled();

    const confirmBtn = screen.getByRole('button', { name: 'Confirm' });
    fireEvent.click(confirmBtn);
    await waitFor(() => {
      expect(onDeleteAccountData).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('button', { name: 'Confirm' })).not.toBeInTheDocument();
    });
  });

  it('controls Block Style, Symbol Mode, and conditional PWA Install button', () => {
    const onChangeBlockStyle = vi.fn();
    const onToggleSymbolMode = vi.fn();
    const onInstallPwa = vi.fn();
    const { rerender } = render(
      <SettingsModal
        {...buildProps({
          lang: 'en',
          blockStyle: 'classic',
          onChangeBlockStyle,
          symbolMode: false,
          onToggleSymbolMode,
          canInstallPwa: true,
          isPwaInstalled: false,
          onInstallPwa,
        })}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Crystal' }));
    expect(onChangeBlockStyle).toHaveBeenCalledWith('crystal');

    fireEvent.click(screen.getByRole('button', { name: 'Symbol Mode' }));
    expect(onToggleSymbolMode).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Install App' }));
    expect(onInstallPwa).toHaveBeenCalledTimes(1);

    rerender(
      <SettingsModal
        {...buildProps({
          lang: 'en',
          canInstallPwa: false,
          isPwaInstalled: true,
          onInstallPwa,
        })}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Install App' })).not.toBeInTheDocument();
  });
});
