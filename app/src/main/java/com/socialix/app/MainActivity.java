package com.socialix.app;

import android.app.Activity;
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
                if ("github.com".equals(r.getUrl().getHost())) startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl()));
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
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
        int build = 0;
        try { build = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception ignored) { }
        web.loadUrl("https://" + HOST + "/index.html?build=" + build);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req != 1 || picking == null) return;
        picking.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
        picking = null;
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.onBack ? window.onBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
    }
}
