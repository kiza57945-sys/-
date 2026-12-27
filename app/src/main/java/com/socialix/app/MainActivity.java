package com.socialix.app;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.IntentFilter;
import android.os.Build;
import android.os.Environment;
import android.view.View;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import java.io.IOException;

/** Shows the bundled app; its files are served from assets under a private https origin. */
public class MainActivity extends Activity {
    private static final String HOST = "app.socialix.local";
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenDone;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF040A1C);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String name = u.getLastPathSegment() == null ? "index.html" : u.getLastPathSegment();
                String type = name.endsWith(".js") ? "application/javascript" : name.endsWith(".css") ? "text/css"
                        : name.endsWith(".png") ? "image/png" : "text/html";
                try {
                    return new WebResourceResponse(type, "utf-8", getAssets().open(name));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", null);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                // links to our GitHub releases open in the phone's browser
                Uri u = r.getUrl();
                if ("github.com".equals(u.getHost()) && String.valueOf(u.getPath()).startsWith("/kiza57945-sys/-/releases/download/")) update(u);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback cb) {
                fullscreen = view;
                fullscreenDone = cb;
                setContentView(view);
            }

            @Override
            public void onHideCustomView() {
                fullscreen = null;
                setContentView(web);
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(p.getAcceptTypes().length > 0 && p.getAcceptTypes()[0].startsWith("video") ? "video/*" : "image/*");
                try {
                    startActivityForResult(i, 1);
                } catch (Exception e) {
                    picking = null;
                    return false;
                }
                return true;
            }
        });
        IntentFilter done = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(installer, done, Context.RECEIVER_EXPORTED);
        else registerReceiver(installer, done);
        setContentView(web);
        int build = 0;
        try { build = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception ignored) { }
        web.loadUrl("https://" + HOST + "/index.html?build=" + build);
    }

    private long updateId = -1;

    /** Downloads the new APK; Android then asks the user to confirm the install. */
    private void update(Uri apk) {
        if (updateId != -1) return;
        DownloadManager.Request q = new DownloadManager.Request(apk)
                .setTitle("Socialix")
                .setMimeType("application/vnd.android.package-archive")
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(this, Environment.DIRECTORY_DOWNLOADS, "Socialix-" + System.currentTimeMillis() + ".apk");
        updateId = ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).enqueue(q);
    }

    private final BroadcastReceiver installer = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) {
            if (updateId == -1 || i.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -2) != updateId) return;
            Uri file = ((DownloadManager) getSystemService(DOWNLOAD_SERVICE)).getUriForDownloadedFile(updateId);
            updateId = -1;
            if (file == null) return;
            startActivity(new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(file, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK));
        }
    };

    @Override
    protected void onDestroy() {
        unregisterReceiver(installer);
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req != 1 || picking == null) return;
        picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
        picking = null;
    }

    @Override
    public void onBackPressed() {
        if (fullscreen != null) {
            fullscreenDone.onCustomViewHidden();
            return;
        }
        web.evaluateJavascript("window.onBack ? window.onBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
}
