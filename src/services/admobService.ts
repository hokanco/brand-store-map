import { Capacitor } from '@capacitor/core';
import {
  AdMob,
  BannerAdPosition,
  BannerAdSize,
  type BannerAdOptions,
} from '@capacitor-community/admob';

// Google 公式のテスト用バナー広告ID（開発・動作確認時はアカウント保護のためこちらを使用）
const ANDROID_TEST_BANNER_AD_UNIT_ID = 'ca-app-pub-3940256099942544/6300978111';

// 本番用 AdMob バナー広告ユニットID（スクリーンショットより登録。公開前にAdMob画面で桁の一致をご確認ください）
export const ANDROID_PROD_BANNER_AD_UNIT_ID =
  'ca-app-pub-1995064943037526/7869439939';

// アプリ起動ごとの重複初期化を防ぐ
let initialized = false;

/**
 * ネイティブアプリ（Android/iOS）上でのみ AdMob を初期化し、画面下部にバナー広告を表示する。
 * Web / GitHub Pages (PWA) 上では何もしない安全なノーオペレーションになる。
 */
export async function initAndShowBannerAd(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  try {
    const useTestAds =
      import.meta.env.DEV || import.meta.env.VITE_ADMOB_TEST_ADS === 'true';

    if (!initialized) {
      await AdMob.initialize({
        initializeForTesting: useTestAds,
      });
      initialized = true;
    }

    const options: BannerAdOptions = {
      adId: useTestAds
        ? ANDROID_TEST_BANNER_AD_UNIT_ID
        : ANDROID_PROD_BANNER_AD_UNIT_ID,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: useTestAds,
    };

    await AdMob.showBanner(options);
  } catch (err) {
    console.warn('[AdMob] バナー広告の初期化・表示に失敗しました:', err);
  }
}

/**
 * バナー広告を非表示・破棄する（Web環境では何もしない）。
 */
export async function removeBannerAd(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await AdMob.removeBanner();
  } catch {
    // ignore cleanup errors
  }
}
