package com.socialix.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Shows the app from a private https origin. Files come from the APK, or from a newer
 * update pack downloaded from our GitHub releases.
 */
public class MainActivity extends Activity {
    private static final String HOST = "app.socialix.local";
    private static final String RELEASES = "https://github.com/kiza57945-sys/-/releases";
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private View fullscreen;
    private WebChromeClient.CustomViewCallback fullscreenDone;
    private SharedPreferences prefs;
    private int apk = 0;
    private volatile File pack; // null: use the files inside the APK

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        try { apk = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception ignored) { }
        prefs = getSharedPreferences("update", MODE_PRIVATE);
        int code = prefs.getInt("code", 0);
        // a pack that twice failed to start the app is dropped
        if (code > apk && prefs.getInt("tries", 0) < 2) {
            pack = new File(getFilesDir(), "web-" + code);
            prefs.edit().putInt("tries", prefs.getInt("tries", 0) + 1).apply();
        }

        web = new WebView(this);
        web.setBackgroundColor(0xFF18191A);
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
                    File dir = pack;
                    InputStream in = dir != null && new File(dir, name).isFile()
                            ? new FileInputStream(new File(dir, name)) : getAssets().open(name);
                    return new WebResourceResponse(type, "utf-8", in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", null);
                }
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                // the update is good only if the app's scripts actually run
                v.evaluateJavascript("typeof go === 'function' && typeof devStrip === 'function'", ok -> {
                    if ("true".equals(ok)) prefs.edit().putInt("tries", 0).apply();
                });
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                if (HOST.equals(r.getUrl().getHost())) return false;
                if ("github.com".equals(r.getUrl().getHost())) startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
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
                String[] accept = p.getAcceptTypes();
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE)
                        .setType(accept.length > 0 && accept[0].startsWith("video") ? "video/*" : "image/*");
                try {
                    startActivityForResult(i, 1);
                } catch (Exception e) {
                    picking = null;
                    return false;
                }
                return true;
            }
        });
        setContentView(web);
        load(0);
        new Thread(this::checkUpdate).start();
    }

    private void load(int needApk) {
        web.loadUrl("https://" + HOST + "/index.html?build=" + apk + "&need=" + needApk);
    }

    private byte[] fetch(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
        try (InputStream in = c.getInputStream()) {
            return readAll(in);
        }
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[16384];
        for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
        return out.toByteArray();
    }

    private void checkUpdate() {
        try {
            JSONObject info = new JSONObject(new String(fetch(RELEASES + "/latest/download/update.json"), "UTF-8"));
            int code = info.getInt("code");
            // native changes still need a new APK
            if (info.getInt("min_apk") > apk) {
                runOnUiThread(() -> load(code));
                return;
            }
            if (code <= Math.max(apk, prefs.getInt("code", 0))) return;
            byte[] zip = fetch(RELEASES + "/download/v" + code + "/update.zip");
            StringBuilder sha = new StringBuilder();
            for (byte b : MessageDigest.getInstance("SHA-256").digest(zip)) sha.append(String.format("%02x", b));
            if (!sha.toString().equals(info.getString("sha256"))) return;
            File dir = new File(getFilesDir(), "web-" + code);
            dir.mkdirs();
            try (ZipInputStream z = new ZipInputStream(new ByteArrayInputStream(zip))) {
                for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                    String name = e.getName();
                    if (e.isDirectory() || name.contains("/") || name.startsWith(".")) continue;
                    try (OutputStream out = new FileOutputStream(new File(dir, name))) {
                        out.write(readAll(z));
                    }
                }
            }
            prefs.edit().putInt("code", code).putInt("tries", 1).apply();
            runOnUiThread(() -> {
                pack = dir;
                web.clearCache(true);
                load(0);
            });
        } catch (Exception ignored) {
            // offline or no release yet: keep what we have
        }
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
