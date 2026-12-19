package com.mahmoudqutb.mrjoker;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

public class WebViewActivity extends Activity {

    static final String DEFAULT_CLOUD_URL = "https://mahmoud-qutb-systems.vercel.app/command-center";
    static final String DEFAULT_LOCAL_URL = "http://192.168.1.100:3000/command-center"; // Will be auto-detected or user-configured
    static final String FALLBACK_URL = "https://mahmoud-qutb-systems.vercel.app/?joker=1";
    static final String PREFS_NAME = JokerAuth.PLAIN_PREFS;
    static final String PREF_SERVER_URL = JokerAuth.PREF_SERVER_URL;
    private static final int REQ_RECORD_AUDIO = 77;
    // JOKER_ADMIN_TOKEN is NOT hardcoded — user must enter it in Settings. Stored encrypted (Android Keystore).
    // It is exchanged once for a scoped session token via POST <configured laptop>/api/joker-session.
    // API requests carry only x-joker-session and ONLY to the configured laptop origin (never cloud/other origins).

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout errorLayout;
    private SharedPreferences prefs;
    private boolean triedFallback = false;
    private volatile String currentPageUrl = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#111317"));

        webView = new WebView(this);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        progressBar = new ProgressBar(this, null, android.R.style.Widget_Material_ProgressBar_Horizontal);
        FrameLayout.LayoutParams progressParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 6);
        progressParams.gravity = Gravity.TOP;
        root.addView(progressBar, progressParams);

        TextView serverBtn = new TextView(this);
        serverBtn.setText("⚙ السيرفر");
        serverBtn.setTextColor(Color.WHITE);
        serverBtn.setTextSize(13);
        serverBtn.setTypeface(Typeface.DEFAULT_BOLD);
        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#262930"));
        btnBg.setCornerRadius(28);
        serverBtn.setBackground(btnBg);
        serverBtn.setPadding(36, 18, 36, 18);
        serverBtn.setOnClickListener(v -> showServerDialog());
        FrameLayout.LayoutParams serverParams = new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        serverParams.gravity = Gravity.TOP | Gravity.END;
        serverParams.topMargin = 24;
        serverParams.rightMargin = 24;
        root.addView(serverBtn, serverParams);

        errorLayout = buildErrorLayout();
        errorLayout.setVisibility(View.GONE);
        root.addView(errorLayout, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        setContentView(root);
        setupWebView();

        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
        }

        loadStartUrl();
    }

    private LinearLayout buildErrorLayout() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#111317"));
        layout.setPadding(48, 48, 48, 48);

        TextView title = new TextView(this);
        title.setText("⚠️ تعذر فتح مركز القيادة");
        title.setTextColor(Color.parseColor("#e2e8f0"));
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        TextView hint = new TextView(this);
        hint.setText("اتأكد إن الإنترنت شغال على الموبايل، وبعدين دوس إعادة المحاولة.\nولو لسه مش راضي يفتح، غيّر السيرفر من زرار «السيرفر» فوق.");
        hint.setTextColor(Color.parseColor("#94a3b8"));
        hint.setTextSize(14);
        hint.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams hintParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        hintParams.topMargin = 24;
        layout.addView(hint, hintParams);

        Button retry = new Button(this);
        retry.setText("إعادة المحاولة");
        retry.setTextColor(Color.WHITE);
        retry.setBackgroundColor(Color.parseColor("#3b82f6"));
        retry.setPadding(48, 20, 48, 20);
        LinearLayout.LayoutParams retryParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        retryParams.topMargin = 40;
        retry.setOnClickListener(v -> {
            errorLayout.setVisibility(View.GONE);
            webView.setVisibility(View.VISIBLE);
            triedFallback = false;
            loadStartUrl();
        });
        layout.addView(retry, retryParams);
        return layout;
    }

    private void setupWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setTextZoom(100);

        // Native auth bridge: the page can ask for a scoped LAN session token.
        // It returns "" unless the currently loaded page is the configured laptop origin.
        webView.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public String getSessionToken() {
                String pageUrl = currentPageUrl;
                if (!JokerAuth.isConfiguredLaptopOrigin(WebViewActivity.this, pageUrl)) return "";
                return JokerAuth.getSessionToken(WebViewActivity.this, pageUrl);
            }
        }, "MrJokerAndroid");

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
                currentPageUrl = url == null ? "" : url;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                currentPageUrl = url == null ? "" : url;
                errorLayout.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    handleLoadFailure();
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request != null && request.isForMainFrame() && errorResponse != null
                        && errorResponse.getStatusCode() >= 400) {
                    handleLoadFailure();
                }
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                progressBar.setProgress(newProgress);
                progressBar.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(request.getResources());
                } else {
                    requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
                    request.deny();
                }
            }
        });
    }

    private void handleLoadFailure() {
        String current = webView.getUrl();
        String start = getStartUrl();
        if (!triedFallback && current != null && !current.equals(FALLBACK_URL) && !start.equals(FALLBACK_URL)) {
            triedFallback = true;
            Toast.makeText(this, "الصفحة دي مش متاحة على السحابة، هفتحلك صفحة مستر جوكر الرئيسية", Toast.LENGTH_LONG).show();
            webView.loadUrl(FALLBACK_URL);
        } else {
            webView.setVisibility(View.GONE);
            errorLayout.setVisibility(View.VISIBLE);
        }
    }

    static String getStartUrl(SharedPreferences prefs) {
        String saved = prefs.getString(PREF_SERVER_URL, "");
        if (saved != null && !saved.trim().isEmpty()) {
            return saved.trim();
        }
        // Default to local LAN URL for full features, fallback to cloud
        return DEFAULT_LOCAL_URL;
    }

    private String getStartUrl() {
        return getStartUrl(prefs);
    }

    private void loadStartUrl() {
        triedFallback = false;
        webView.loadUrl(getStartUrl());
    }

    private void showServerDialog() {
        LinearLayout dialogLayout = new LinearLayout(this);
        dialogLayout.setOrientation(LinearLayout.VERTICAL);
        dialogLayout.setPadding(48, 24, 48, 24);
        dialogLayout.setGravity(Gravity.CENTER);

        TextView urlLabel = new TextView(this);
        urlLabel.setText("عنوان السيرفر (مثال: http://192.168.1.100:3000/command-center)");
        urlLabel.setTextColor(Color.parseColor("#e2e8f0"));
        urlLabel.setTextSize(14);
        dialogLayout.addView(urlLabel);

        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.x.x:3000/command-center");
        input.setText(getStartUrl());
        input.setSelectAllOnFocus(true);
        LinearLayout.LayoutParams inputParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        inputParams.topMargin = 12;
        inputParams.bottomMargin = 24;
        dialogLayout.addView(input, inputParams);

        TextView tokenLabel = new TextView(this);
        tokenLabel.setText("JOKER_ADMIN_TOKEN (يتحفظ مشفّراً على الجهاز — يُستخدم مرة واحدة لفتح جلسة LAN ولا يُرسل مع كل طلب)");
        tokenLabel.setTextColor(Color.parseColor("#e2e8f0"));
        tokenLabel.setTextSize(14);
        dialogLayout.addView(tokenLabel);

        final EditText tokenInput = new EditText(this);
        tokenInput.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        tokenInput.setHint(JokerAuth.hasAdminToken(this)
                ? "محفوظ مشفّراً — اكتب توكن جديد للتغيير"
                : "أدخل التوكن هنا — لا يوجد افتراضي");
        tokenInput.setSelectAllOnFocus(true);
        LinearLayout.LayoutParams tokenParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        tokenParams.topMargin = 12;
        dialogLayout.addView(tokenInput, tokenParams);

        new AlertDialog.Builder(this)
                .setTitle("سيرفر مستر جوكر")
                .setMessage("العنوان المحلي (LAN) يفتح مركز القيادة بكل المميزات والتنفيذ الفعلي. السحابي للعرض فقط.")
                .setView(dialogLayout)
                .setPositiveButton("حفظ وفتح", (dialog, which) -> {
                    String url = input.getText().toString().trim();
                    String token = tokenInput.getText().toString().trim();
                    if (url.isEmpty()) url = DEFAULT_LOCAL_URL;
                    if (!url.startsWith("http://") && !url.startsWith("https://")) url = "http://" + url;
                    String oldUrl = getStartUrl();
                    prefs.edit().putString(PREF_SERVER_URL, url).apply();
                    if (!token.isEmpty()) {
                        if (!JokerAuth.setAdminToken(this, token)) {
                            Toast.makeText(this, "تعذر تشفير التوكن على الجهاز — لم يتم حفظه", Toast.LENGTH_LONG).show();
                        }
                    }
                    if (!url.equals(oldUrl)) {
                        JokerAuth.invalidateSession(this);
                    }
                    triedFallback = false;
                    errorLayout.setVisibility(View.GONE);
                    webView.setVisibility(View.VISIBLE);
                    webView.loadUrl(url);
                })
                .setNeutralButton("السحابي الافتراضي", (dialog, which) -> {
                    prefs.edit().putString(PREF_SERVER_URL, DEFAULT_CLOUD_URL).apply();
                    JokerAuth.invalidateSession(this);
                    triedFallback = false;
                    webView.loadUrl(DEFAULT_CLOUD_URL);
                })
                .setNegativeButton("إلغاء", null)
                .show();
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
