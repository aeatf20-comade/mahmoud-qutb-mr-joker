package com.mahmoudqutb.mrjoker;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

public class MainActivity extends Activity {

    private static final String CLOUD_BASE = "https://mahmoud-qutb-systems.vercel.app";
    private static final int REQ_RECORD_AUDIO = 77;

    private String getAdminToken() {
        SharedPreferences prefs = getSharedPreferences(WebViewActivity.PREFS_NAME, MODE_PRIVATE);
        String saved = prefs.getString(WebViewActivity.PREF_ADMIN_TOKEN, "");
        return (saved != null && !saved.trim().isEmpty()) ? saved.trim() : "";
    }

    private LinearLayout messagesContainer;
    private ScrollView scrollView;
    private EditText inputEdit;
    private TextView soundBtn;
    private boolean soundOn = true;
    private final ArrayList<String[]> history = new ArrayList<>();
    private MediaPlayer mediaPlayer;
    private SpeechRecognizer speechRecognizer;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(WebViewActivity.PREFS_NAME, MODE_PRIVATE);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#111317"));
        setContentView(root);

        root.addView(buildHeader());
        root.addView(buildChipsRow());

        scrollView = new ScrollView(this);
        messagesContainer = new LinearLayout(this);
        messagesContainer.setOrientation(LinearLayout.VERTICAL);
        messagesContainer.setPadding(dp(40), dp(48), dp(40), dp(48));
        scrollView.addView(messagesContainer);
        LinearLayout.LayoutParams scrollParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f);
        root.addView(scrollView, scrollParams);

        root.addView(buildInputRow());

        addBubble("أهلاً يا محمود، أنا مستر جوكر معاك جوه التطبيق على طول. اكتبلي أو دوس المايك وقولي عايز نعمل إيه النهاردة؟", false);
        speakText("أهلاً يا بشمهندس محمود، أنا مستر جوكر معاك على طول من موبايلك. قولي هنبني إيه النهاردة؟");
    }

    // ---------- UI builders ----------

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable roundedBg(String colorHex, int radiusDp) {
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor(colorHex));
        bg.setCornerRadius(dp(radiusDp));
        return bg;
    }

    private View buildHeader() {
        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);
        header.setBackgroundColor(Color.parseColor("#16181d"));
        header.setPadding(dp(36), dp(30), dp(36), dp(30));

        ImageView avatar = new ImageView(this);
        try {
            avatar.setImageResource(R.drawable.mr_joker_avatar);
        } catch (Exception ignored) {
        }
        avatar.setScaleType(ImageView.ScaleType.CENTER_CROP);
        LinearLayout.LayoutParams avatarParams = new LinearLayout.LayoutParams(dp(132), dp(132));
        avatar.setBackground(roundedBg("#262930", 36));
        avatar.setClipToOutline(true);
        header.addView(avatar, avatarParams);

        LinearLayout titleBox = new LinearLayout(this);
        titleBox.setOrientation(LinearLayout.VERTICAL);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        titleParams.leftMargin = dp(32);

        TextView title = new TextView(this);
        title.setText("مستر جوكر");
        title.setTextColor(Color.parseColor("#e2e8f0"));
        title.setTextSize(19);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        titleBox.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Mahmoud Qutb Systems • متصل ●");
        subtitle.setTextColor(Color.parseColor("#4ade80"));
        subtitle.setTextSize(12);
        titleBox.addView(subtitle);
        header.addView(titleBox, titleParams);

        soundBtn = new TextView(this);
        soundBtn.setText("🔊");
        soundBtn.setTextSize(18);
        soundBtn.setGravity(Gravity.CENTER);
        soundBtn.setPadding(dp(28), dp(14), dp(28), dp(14));
        soundBtn.setBackground(roundedBg("#1c1f26", 24));
        soundBtn.setOnClickListener(v -> {
            soundOn = !soundOn;
            soundBtn.setText(soundOn ? "🔊" : "🔇");
            if (!soundOn) stopSpeaking();
            Toast.makeText(this, soundOn ? "الصوت شغال" : "الصوت مقفول — هتشوف الردود مكتوبة بس", Toast.LENGTH_SHORT).show();
        });
        header.addView(soundBtn);

        Button centerBtn = new Button(this);
        centerBtn.setText("مركز القيادة");
        centerBtn.setTextColor(Color.WHITE);
        centerBtn.setTextSize(13);
        centerBtn.setBackground(roundedBg("#3b82f6", 24));
        centerBtn.setPadding(dp(36), dp(8), dp(36), dp(8));
        LinearLayout.LayoutParams centerParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        centerParams.leftMargin = dp(20);
        centerBtn.setOnClickListener(v -> startActivity(new Intent(this, WebViewActivity.class)));
        header.addView(centerBtn, centerParams);

        return header;
    }

    private View buildChipsRow() {
        HorizontalScrollView scroller = new HorizontalScrollView(this);
        scroller.setBackgroundColor(Color.parseColor("#111317"));
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(dp(32), dp(20), dp(32), dp(20));
        String[] chips = {
                "🧮 احسب نقطة تعادل",
                "🧬 آخر التحديثات عندك إيه؟",
                "👋 إزيك يا جوكر؟",
                "📊 اعملّي ملخص النظام"
        };
        String[] messages = {
                "احسب نقطة التعادل لو المصاريف الثابتة 5000 وسعر البيع 150 وتكلفة القطعة 100",
                "آخر التحديثات عندك إيه؟ وعملت إيه في نفسك؟",
                "إزيك يا جوكر؟",
                "اعملي ملخص سريع عن المنظومة والحالة دلوقتي"
        };
        for (int i = 0; i < chips.length; i++) {
            final String msg = messages[i];
            TextView chip = new TextView(this);
            chip.setText(chips[i]);
            chip.setTextColor(Color.parseColor("#cbd5e1"));
            chip.setTextSize(13);
            chip.setPadding(dp(36), dp(16), dp(36), dp(16));
            chip.setBackground(roundedBg("#16181d", 28));
            LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
            params.leftMargin = dp(18);
            chip.setLayoutParams(params);
            chip.setOnClickListener(v -> sendUserText(msg));
            row.addView(chip);
        }
        scroller.addView(row);
        return scroller;
    }

    private View buildInputRow() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setBackgroundColor(Color.parseColor("#16181d"));
        row.setPadding(dp(28), dp(22), dp(28), dp(22));

        inputEdit = new EditText(this);
        inputEdit.setHint("اكتب أمرك هنا…");
        inputEdit.setHintTextColor(Color.parseColor("#64748b"));
        inputEdit.setTextColor(Color.parseColor("#e2e8f0"));
        inputEdit.setTextSize(15);
        inputEdit.setMinLines(1);
        inputEdit.setMaxLines(4);
        inputEdit.setBackground(roundedBg("#111317", 28));
        inputEdit.setPadding(dp(40), dp(28), dp(40), dp(28));
        LinearLayout.LayoutParams inputParams = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        inputEdit.setLayoutParams(inputParams);
        inputEdit.setOnEditorActionListener((v, actionId, event) -> {
            boolean enter = actionId == EditorInfo.IME_ACTION_SEND
                    || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER && event.getAction() == KeyEvent.ACTION_DOWN);
            if (enter) {
                sendCurrentInput();
                return true;
            }
            return false;
        });
        row.addView(inputEdit);

        TextView micBtn = new TextView(this);
        micBtn.setText("🎙️");
        micBtn.setTextSize(19);
        micBtn.setGravity(Gravity.CENTER);
        micBtn.setBackground(roundedBg("#1c1f26", 28));
        LinearLayout.LayoutParams micParams = new LinearLayout.LayoutParams(dp(132), dp(132));
        micParams.leftMargin = dp(18);
        micBtn.setLayoutParams(micParams);
        micBtn.setOnClickListener(v -> startListening());
        row.addView(micBtn);

        Button sendBtn = new Button(this);
        sendBtn.setText("إرسال ↑");
        sendBtn.setTextColor(Color.WHITE);
        sendBtn.setTextSize(14);
        sendBtn.setTypeface(Typeface.DEFAULT_BOLD);
        sendBtn.setBackground(roundedBg("#3b82f6", 28));
        LinearLayout.LayoutParams sendParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        sendParams.leftMargin = dp(18);
        sendBtn.setLayoutParams(sendParams);
        sendBtn.setOnClickListener(v -> sendCurrentInput());
        row.addView(sendBtn);

        return row;
    }

    private TextView addBubble(String text, boolean isUser) {
        TextView bubble = new TextView(this);
        bubble.setText(text);
        bubble.setTextSize(15);
        bubble.setLineSpacing(0, 1.25f);
        bubble.setPadding(dp(40), dp(28), dp(40), dp(28));
        if (isUser) {
            bubble.setTextColor(Color.parseColor("#f1f5f9"));
            bubble.setBackground(roundedBg("#1d2432", 36));
        } else {
            bubble.setTextColor(Color.parseColor("#e2e8f0"));
            bubble.setBackground(roundedBg("#16181d", 36));
        }
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.gravity = isUser ? Gravity.RIGHT : Gravity.LEFT;
        params.topMargin = dp(18);
        params.bottomMargin = dp(18);
        int maxWidth = (int) (getResources().getDisplayMetrics().widthPixels * 0.82f);
        bubble.setMaxWidth(maxWidth);
        messagesContainer.addView(bubble, params);
        scrollToBottom();
        return bubble;
    }

    private void scrollToBottom() {
        scrollView.post(() -> scrollView.fullScroll(ScrollView.FOCUS_DOWN));
    }

    // ---------- Networking ----------

    private String getApiBase() {
        try {
            String saved = prefs.getString(WebViewActivity.PREF_SERVER_URL, "");
            if (saved != null && saved.startsWith("http")) {
                Uri uri = Uri.parse(saved);
                String host = uri.getHost();
                int port = uri.getPort();
                if (host != null) {
                    String scheme = "https".equals(uri.getScheme()) ? "https" : "http";
                    return scheme + "://" + host + (port > 0 ? ":" + port : "");
                }
            }
        } catch (Exception ignored) {
        }
        return CLOUD_BASE;
    }

    private void sendCurrentInput() {
        String text = inputEdit.getText() == null ? "" : inputEdit.getText().toString().trim();
        if (text.isEmpty()) return;
        inputEdit.setText("");
        sendUserText(text);
    }

    private void sendUserText(final String text) {
        stopSpeaking();
        addBubble(text, true);
        history.add(new String[]{"user", text});
        trimHistory();
        final TextView typing = addBubble("مستر جوكر بيكتب…", false);

        new Thread(() -> {
            String replyText = null;
            String detailsText = null;
            try {
                JSONObject payload = new JSONObject();
                payload.put("message", text);
                JSONObject ctx = new JSONObject();
                ctx.put("page", "command-center");
                ctx.put("source", "android-app");
                payload.put("screenContext", ctx);
                JSONArray hist = new JSONArray();
                for (String[] h : history) {
                    JSONObject item = new JSONObject();
                    item.put("role", h[0]);
                    item.put("text", h[1]);
                    hist.put(item);
                }
                payload.put("history", hist);

                String body = httpPostJson(getApiBase() + "/api/joker-brain", payload.toString());
                JSONObject resp = new JSONObject(body);
                replyText = resp.optString("reply", "").trim();
                detailsText = resp.optString("details", "").trim();
                if (replyText.isEmpty()) {
                    replyText = resp.optString("error", "");
                }
            } catch (Exception e) {
                replyText = null;
            }

            final String finalReply = replyText;
            final String finalDetails = detailsText;
            runOnUiThread(() -> {
                messagesContainer.removeView(typing);
                if (finalReply == null || finalReply.isEmpty()) {
                    addBubble("النت مش شغال كويس يا هندسة أو السيرفر مش متاح دلوقتي. جرّب تاني كمان ثانية.", false);
                    return;
                }
                String shown = finalReply;
                if (finalDetails != null && !finalDetails.isEmpty()) {
                    shown = finalReply + "\n\n" + finalDetails;
                }
                addBubble(shown, false);
                history.add(new String[]{"model", finalReply});
                trimHistory();
                speakText(finalReply);
            });
        }).start();
    }

    private void trimHistory() {
        while (history.size() > 8) history.remove(0);
    }

    private String httpPostJson(String urlStr, String json) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(urlStr).openConnection();
        conn.setRequestMethod("POST");
        conn.setRequestProperty("Content-Type", "application/json");
        // Add admin token for local server requests (user-configured only)
        String adminToken = getAdminToken();
        if (!adminToken.isEmpty() && urlStr.startsWith("http://") && (urlStr.contains("192.168.") || urlStr.contains("10.0.") || urlStr.contains("172.16.") || urlStr.contains("localhost") || urlStr.contains("127.0.0.1"))) {
            conn.setRequestProperty("x-joker-token", adminToken);
            conn.setRequestProperty("x-joker-secret", adminToken);
        }
        conn.setConnectTimeout(20000);
        conn.setReadTimeout(45000);
        conn.setDoOutput(true);
        try (OutputStream os = conn.getOutputStream()) {
            os.write(json.getBytes(StandardCharsets.UTF_8));
        }
        InputStream is = conn.getResponseCode() >= 400 ? conn.getErrorStream() : conn.getInputStream();
        String body = readAll(is);
        if (conn.getResponseCode() >= 400) {
            throw new Exception("HTTP " + conn.getResponseCode() + " " + body);
        }
        return body;
    }

    private String readAll(InputStream is) throws Exception {
        if (is == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        while ((n = is.read(buffer)) != -1) {
            out.write(buffer, 0, n);
        }
        is.close();
        return out.toString("UTF-8");
    }

    // ---------- Voice out (Egyptian TTS) ----------

    private void speakText(final String text) {
        if (!soundOn || text == null || text.trim().isEmpty()) return;
        stopSpeaking();
        new Thread(() -> {
            try {
                JSONObject payload = new JSONObject();
                payload.put("text", text);
                String voiceUrl = getApiBase() + "/api/joker-voice";
                HttpURLConnection conn = (HttpURLConnection) new URL(voiceUrl).openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Content-Type", "application/json");
                // Add admin token for local server requests (user-configured only)
                String adminToken = getAdminToken();
                if (!adminToken.isEmpty() && voiceUrl.startsWith("http://") && (voiceUrl.contains("192.168.") || voiceUrl.contains("10.0.") || voiceUrl.contains("172.16.") || voiceUrl.contains("localhost") || voiceUrl.contains("127.0.0.1"))) {
                    conn.setRequestProperty("x-joker-token", adminToken);
                    conn.setRequestProperty("x-joker-secret", adminToken);
                }
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(30000);
                conn.setDoOutput(true);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload.toString().getBytes(StandardCharsets.UTF_8));
                }
                if (conn.getResponseCode() != 200) return;
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (InputStream is = conn.getInputStream()) {
                    byte[] buffer = new byte[8192];
                    int n;
                    while ((n = is.read(buffer)) != -1) out.write(buffer, 0, n);
                }
                byte[] audio = out.toByteArray();
                if (audio.length < 1000) return;
                File file = new File(getCacheDir(), "joker-voice-response.audio");
                try (FileOutputStream fos = new FileOutputStream(file)) {
                    fos.write(audio);
                }
                runOnUiThread(() -> playFile(file));
            } catch (Exception ignored) {
                // صوت فشل؟ الرد النصي كفاية
            }
        }).start();
    }

    private void playFile(File file) {
        try {
            stopSpeaking();
            mediaPlayer = new MediaPlayer();
            mediaPlayer.setDataSource(file.getAbsolutePath());
            mediaPlayer.setOnCompletionListener(mp -> {
                try { mp.release(); } catch (Exception ignored) {}
                if (mediaPlayer == mp) mediaPlayer = null;
            });
            mediaPlayer.prepare();
            mediaPlayer.start();
        } catch (Exception ignored) {
            stopSpeaking();
        }
    }

    private void stopSpeaking() {
        try {
            if (mediaPlayer != null) {
                mediaPlayer.stop();
                mediaPlayer.release();
            }
        } catch (Exception ignored) {
        }
        mediaPlayer = null;
    }

    // ---------- Voice in (mic) ----------

    private void startListening() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, REQ_RECORD_AUDIO);
            Toast.makeText(this, "اديني إذن المايك الأول وبعدين دوس المايك تاني", Toast.LENGTH_LONG).show();
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            Toast.makeText(this, "التعرف الصوتي مش متاح على الموبايل ده — اكتبلي أحسن", Toast.LENGTH_LONG).show();
            return;
        }
        stopSpeaking();
        if (speechRecognizer != null) {
            try { speechRecognizer.destroy(); } catch (Exception ignored) {}
        }
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this);
        speechRecognizer.setRecognitionListener(new RecognitionListener() {
            @Override public void onReadyForSpeech(Bundle params) { runOnUiThread(() -> Toast.makeText(MainActivity.this, "🎙️ بسمعك… اتكلم", Toast.LENGTH_SHORT).show()); }
            @Override public void onBeginningOfSpeech() {}
            @Override public void onRmsChanged(float rmsdB) {}
            @Override public void onBufferReceived(byte[] buffer) {}
            @Override public void onEndOfSpeech() {}
            @Override public void onError(int error) {}
            @Override public void onResults(Bundle results) {
                ArrayList<String> matches = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                if (matches != null && !matches.isEmpty()) {
                    String heard = matches.get(0).trim();
                    if (!heard.isEmpty()) sendUserText(heard);
                }
            }
            @Override public void onPartialResults(Bundle partialResults) {}
            @Override public void onEvent(int eventType, Bundle params) {}
        });

        Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "ar-EG");
        intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "اتكلم مع مستر جوكر");
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
        try {
            speechRecognizer.startListening(intent);
        } catch (Exception e) {
            Toast.makeText(this, "المايك مش شغال دلوقتي — اكتبلي أحسن", Toast.LENGTH_LONG).show();
        }
    }

    // ---------- Lifecycle ----------

    @Override
    protected void onPause() {
        super.onPause();
        stopSpeaking();
        if (speechRecognizer != null) {
            try { speechRecognizer.cancel(); } catch (Exception ignored) {}
        }
    }

    @Override
    protected void onDestroy() {
        stopSpeaking();
        if (speechRecognizer != null) {
            try { speechRecognizer.destroy(); } catch (Exception ignored) {}
            speechRecognizer = null;
        }
        super.onDestroy();
    }
}
