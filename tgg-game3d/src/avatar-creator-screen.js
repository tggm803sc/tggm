// Avatar Creator Screen for TGG World
// Integrates the next-gen avatar creator into the game flow

import { AvatarCreator } from './avatar-creator.js';
import { AvatarCreatorUI } from './avatar-creator-ui.js';
import { loadPlayerProfile, savePlayerProfile, updateAvatarFromCreator } from './player-profile.js';

export class AvatarCreatorScreen {
  constructor(options = {}) {
    this.container = options.container || document.getElementById('scene');
    this.onComplete = options.onComplete || (() => {});
    this.onCancel = options.onCancel || (() => {});

    this.avatarCreator = null;
    this.avatarUI = null;
    this.isOpen = false;
    this.existingProfile = null;
  }

  async open(existingProfile = null) {
    if (this.isOpen) return;

    this.existingProfile = existingProfile;
    this.isOpen = true;

    // Create overlay container
    this.overlay = document.createElement('div');
    this.overlay.id = 'avatar-creator-screen';
    this.overlay.style.cssText = `
      position: fixed;
      top: 0; left: 0; right: 0; bottom: 0;
      background: #04060a;
      z-index: 10000;
      display: flex;
      flex-direction: column;
    `;
    document.body.appendChild(this.overlay);

    // Initialize avatar creator
    this.avatarCreator = new AvatarCreator({
      container: this.overlay,
      width: window.innerWidth,
      height: window.innerHeight,
      onReady: (creator) => {
        this.initUI();
      },
      onError: (error) => {
        console.error('Avatar creator error:', error);
        this.showError('Failed to initialize avatar creator');
      },
    });

    // Load existing avatar data if available
    if (existingProfile?.avatarData) {
      // Wait for creator to be ready, then apply data
      const checkReady = setInterval(() => {
        if (this.avatarCreator && !this.avatarCreator.isLoading) {
          clearInterval(checkReady);
          this.avatarCreator.setAvatarData(existingProfile.avatarData);
        }
      }, 100);
    }
  }

  initUI() {
    this.avatarUI = new AvatarCreatorUI({
      container: this.overlay,
      avatarCreator: this.avatarCreator,
      onSave: (avatarData) => this.handleSave(avatarData),
      onCancel: () => this.handleCancel(),
      onRandomize: () => this.avatarCreator.randomize(),
    });

    this.avatarUI.open(this.existingProfile?.avatarData);
  }

  async handleSave(avatarData) {
    try {
      // Save to localStorage
      const result = updateAvatarFromCreator(window.localStorage, avatarData);

      if (result.status === 'saved') {
        this.showToast('Character saved successfully!');
        this.onComplete(result.profile);
      } else {
        throw new Error('Failed to save character');
      }
    } catch (error) {
      console.error('Save error:', error);
      this.showError('Failed to save character. Please try again.');
    }
  }

  handleCancel() {
    this.onCancel();
    this.close();
  }

  close() {
    if (!this.isOpen) return;

    this.isOpen = false;

    if (this.avatarUI) {
      this.avatarUI.dispose();
      this.avatarUI = null;
    }

    if (this.avatarCreator) {
      this.avatarCreator.dispose();
      this.avatarCreator = null;
    }

    if (this.overlay) {
      this.overlay.remove();
      this.overlay = null;
    }
  }

  showError(message) {
    const toast = this.createToast(message, '#ff8a8a');
    setTimeout(() => toast.remove(), 4000);
  }

  showToast(message, color = '#c7ff00') {
    this.createToast(message, color);
  }

  createToast(message, color) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      bottom: 100px; left: 50%; transform: translateX(-50%);
      padding: 14px 28px; border-radius: 10px;
      background: rgba(9,13,18,.95); border: 1px solid ${color};
      color: ${color}; font-size: 14px; font-weight: 500;
      z-index: 10001; opacity: 0; transition: opacity .3s ease;
      box-shadow: 0 4px 24px rgba(0,0,0,.5);
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => { toast.style.opacity = '1'; });
    setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
    return toast;
  }
}

// Factory function
export function createAvatarCreatorScreen(options) {
  return new AvatarCreatorScreen(options);
}

// Integration helper for main.js
export async function openAvatarCreator(existingProfile = null) {
  return new Promise((resolve, reject) => {
    const screen = new AvatarCreatorScreen({
      onComplete: (profile) => {
        screen.close();
        resolve(profile);
      },
      onCancel: () => {
        screen.close();
        resolve(null);
      },
    });
    screen.open(existingProfile);
  });
}