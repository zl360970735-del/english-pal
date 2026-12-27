package com.englishpal.app;

import android.app.Activity;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;

import java.util.Locale;

/**
 * EnglishPal 的 WebView 外壳：
 * 加载打包在 assets 里的完整 Web App（离线可用，无需网络）。
 * 通过原生 TextToSpeech 桥接提供朗读能力（WebView 不支持浏览器 speechSynthesis）。
 */
public class MainActivity extends Activity implements TextToSpeech.OnInitListener {

    private WebView web;
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 原生 TTS（安卓系统语音引擎）
        tts = new TextToSpeech(this.getApplicationContext(), this);

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);            // localStorage
        s.setAllowFileAccess(true);
        s.setAllowFileAccessFromFileURLs(true);  // file:// 下读取 assets 数据
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);

        // JS 桥接：window.AndroidTTS.speak(text, rate)
        web.addJavascriptInterface(new TtsBridge(), "AndroidTTS");

        web.setWebChromeClient(new WebChromeClient());
        web.setBackgroundColor(0xFFF7F9F8);
        web.loadUrl("file:///android_asset/index.html");
        setContentView(web);
    }

    /** 暴露给 JS 的 TTS 桥接对象 */
    private class TtsBridge {
        @JavascriptInterface
        public void speak(final String text, final float rate) {
            if (tts == null || !ttsReady) return;
            try {
                tts.setSpeechRate(rate);
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "ep-utt");
            } catch (Exception e) { /* ignore */ }
        }

        @JavascriptInterface
        public void stop() {
            if (tts != null) { try { tts.stop(); } catch (Exception e) {} }
        }

        @JavascriptInterface
        public boolean isReady() { return ttsReady; }
    }

    @Override
    public void onInit(int status) {
        if (status == TextToSpeech.SUCCESS) {
            int r = tts.setLanguage(Locale.US);
            ttsReady = (r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED);
            if (!ttsReady) {
                // 美式不可用时退回默认语言
                int r2 = tts.setLanguage(Locale.getDefault());
                ttsReady = (r2 == TextToSpeech.LANG_AVAILABLE);
            }
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            if (web != null && web.canGoBack()) {
                web.goBack();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override
    protected void onDestroy() {
        if (tts != null) { try { tts.stop(); tts.shutdown(); } catch (Exception e) {} }
        if (web != null) web.destroy();
        super.onDestroy();
    }
}