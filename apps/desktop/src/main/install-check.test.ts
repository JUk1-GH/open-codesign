import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { maybeAbortIfRunningFromDmg } from './install-check';

const electronRuntime = vi.hoisted(() => ({
  app: {
    isPackaged: false,
    quit: vi.fn(),
  },
  dialog: {
    showMessageBox: vi.fn(async () => ({ response: 1 })),
  },
  shell: {
    openPath: vi.fn(),
  },
}));

const logger = vi.hoisted(() => ({
  warn: vi.fn(),
}));

vi.mock('./electron-runtime', () => electronRuntime);
vi.mock('./logger', () => ({
  getLogger: () => logger,
}));

const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
const originalExecPath = Object.getOwnPropertyDescriptor(process, 'execPath');

function setProcessRuntime(platform: NodeJS.Platform, execPath: string): void {
  Object.defineProperty(process, 'platform', {
    configurable: true,
    value: platform,
  });
  Object.defineProperty(process, 'execPath', {
    configurable: true,
    value: execPath,
  });
}

describe('maybeAbortIfRunningFromDmg', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    electronRuntime.app.isPackaged = false;
    setProcessRuntime('darwin', '/Volumes/SSD/open-codesign/node_modules/electron/dist/Electron');
  });

  afterEach(() => {
    if (originalPlatform) Object.defineProperty(process, 'platform', originalPlatform);
    if (originalExecPath) Object.defineProperty(process, 'execPath', originalExecPath);
  });

  it('does not block unpackaged dev builds running from /Volumes workspaces', async () => {
    const aborted = await maybeAbortIfRunningFromDmg();

    expect(aborted).toBe(false);
    expect(electronRuntime.dialog.showMessageBox).not.toHaveBeenCalled();
    expect(logger.warn).not.toHaveBeenCalled();
  });

  it('still warns for packaged apps launched from a DMG mount', async () => {
    electronRuntime.app.isPackaged = true;

    const aborted = await maybeAbortIfRunningFromDmg();

    expect(aborted).toBe(false);
    expect(electronRuntime.dialog.showMessageBox).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith('boot.blocked', {
      reason: 'running_from_dmg',
      execPath: '/Volumes/SSD/open-codesign/node_modules/electron/dist/Electron',
    });
  });
});
