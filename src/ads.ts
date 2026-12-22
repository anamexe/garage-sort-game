import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  AdmobConsentStatus,
  RewardAdPluginEvents,
} from '@capacitor-community/admob';
const MY_TEST_DEVICES: string[] = [];

// Paste your live Android Ad Unit IDs from AdMob here
const AD_UNIT_IDS = {
  interstitial: 'ca-app-pub-7953121138899276/6796059667',
  rewarded: 'ca-app-pub-7953121138899276/1887398241',
};

let ready: Promise<boolean> | null = null;

/** Requests consent and initializes AdMob once per session on Android. */
export function initAds(): Promise<boolean> {
  ready ??= (async () => {
    if (Capacitor.getPlatform() !== 'android') return false;

    // Consent check. A failure here must not stop the ads, so it is separate.
    try {
      let consent = await AdMob.requestConsentInfo();
      if (!consent.canRequestAds && consent.isConsentFormAvailable) {
        consent = await AdMob.showConsentForm();
      }
      if (!consent.canRequestAds && consent.status !== 'NOT_REQUIRED') return false; // player refused
    } catch (error) {
      console.warn('Consent check failed, continuing without it', error);
    }

    try {
      await AdMob.initialize({
        testingDevices: MY_TEST_DEVICES,
        initializeForTesting: MY_TEST_DEVICES.length > 0,
      });
      return true;
    } catch (error) {
      console.error('Ads unavailable', error);
      return false;
    }
  })();
  return ready;
}

/** Shows a full-screen interstitial ad at a natural game break. */
export async function showInterstitial(): Promise<void> {
  if (!(await initAds())) return;

  try {
    await AdMob.prepareInterstitial({
      adId: AD_UNIT_IDS.interstitial,
    });
    await AdMob.showInterstitial();
  } catch (error) {
    console.error('Interstitial ad error', error);
  }
}

/** Resolves true only when the player finishes watching and earns the reward. */
export async function showRewarded(): Promise<boolean> {
  if (!(await initAds())) return false;

  return new Promise<boolean>((resolve) => {
    let earned = false;
    let settled = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];

    const cleanupAndResolve = async (value: boolean) => {
      if (settled) return;
      settled = true;
      await Promise.allSettled(handles.map((h) => h.remove()));
      resolve(value);
    };

    void (async () => {
      try {
        const rewardHandle = await AdMob.addListener(
          RewardAdPluginEvents.Rewarded,
          () => {
            earned = true;
          }
        );
        handles.push(rewardHandle);

        const dismissHandle = await AdMob.addListener(
          RewardAdPluginEvents.Dismissed,
          () => {
            void cleanupAndResolve(earned);
          }
        );
        handles.push(dismissHandle);

        const failShowHandle = await AdMob.addListener(
          RewardAdPluginEvents.FailedToShow,
          (err) => {
            console.error('Rewarded ad failed to show', err);
            void cleanupAndResolve(false);
          }
        );
        handles.push(failShowHandle);

        await AdMob.prepareRewardVideoAd({
          adId: AD_UNIT_IDS.rewarded,
        });
        await AdMob.showRewardVideoAd();
      } catch (error) {
        console.error('Rewarded ad error', error);
        void cleanupAndResolve(false);
      }
    })();
  });
}