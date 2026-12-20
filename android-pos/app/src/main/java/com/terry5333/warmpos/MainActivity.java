package com.terry5333.warmpos;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Bundle;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import org.json.JSONArray;
import org.json.JSONObject;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private WebView web;
    private String home;
    private final ExecutorService printing = Executors.newSingleThreadExecutor();

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        home = getPreferences(MODE_PRIVATE).getString("url", "https://pos.terry0215.com/pos");
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        Button settings = new Button(this);
        settings.setText("POS 網址設定");
        settings.setOnClickListener(v -> editUrl());
        root.addView(settings, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.addJavascriptInterface(new PrinterBridge(), "WarmPOSPrinter");
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("https".equals(uri.getScheme()) && Uri.parse(home).getHost().equalsIgnoreCase(uri.getHost())) return false;
                if ("https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (Exception ignored) { }
                }
                return true;
            }
        });
        root.addView(web, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        setContentView(root);
        web.loadUrl(home);
    }

    private void editUrl() {
        EditText input = new EditText(this);
        input.setSingleLine(true); input.setText(home);
        new AlertDialog.Builder(this).setTitle("門市 POS 網址").setView(input)
            .setNegativeButton("取消", null).setPositiveButton("儲存", (dialog, which) -> {
                String value = input.getText().toString().trim();
                Uri uri = Uri.parse(value);
                if (!"https".equals(uri.getScheme()) || uri.getHost() == null) return;
                home = value;
                getPreferences(MODE_PRIVATE).edit().putString("url", home).apply();
                web.loadUrl(home);
            }).show();
    }

    private class PrinterBridge {
        @JavascriptInterface public void print(String payload) {
            printing.execute(() -> {
                String id = "";
                String error = "";
                try {
                    JSONObject data = new JSONObject(payload);
                    id = data.getString("id");
                    String ip = data.getString("ip");
                    int port = data.optInt("port", 9100);
                    if (!ip.matches("[0-9]{1,3}(\\.[0-9]{1,3}){3}") || port < 1 || port > 65535) throw new Exception("IP 或連接埠格式錯誤");
                    byte[] receipt = renderReceipt(data);
                    try (Socket socket = new Socket()) {
                        socket.connect(new InetSocketAddress(ip, port), 5000);
                        socket.getOutputStream().write(receipt);
                        socket.getOutputStream().flush();
                    }
                } catch (Exception e) { error = "無法列印，請確認出單機 IP、連接埠與 Wi-Fi"; }
                final String resultId = id, resultError = error;
                runOnUiThread(() -> {
                    JSONObject result = new JSONObject();
                    try { result.put("id", resultId); result.put("error", resultError); } catch (Exception ignored) { }
                    web.evaluateJavascript("window.dispatchEvent(new CustomEvent('warmpos-print-result',{detail:" + result.toString() + "}))", null);
                });
            });
        }
    }

    // Rasterize text so Traditional Chinese prints without relying on printer code pages.
    private byte[] renderReceipt(JSONObject data) throws Exception {
        StringBuilder text = new StringBuilder(data.optString("storeName", "門市"));
        text.append("\n廚房出單\n");
        JSONObject order = data.optJSONObject("order");
        if (order == null) text.append("IP 出單機測試\n");
        else {
            text.append("單號 #").append(order.optString("orderNumber")).append("\n");
            text.append("dine-in".equals(order.optString("type")) ? "內用 " + order.optString("tableNo") : "外帶").append("\n");
            text.append("----------------\n");
            JSONArray items = order.optJSONArray("items");
            if (items != null) for (int i = 0; i < items.length(); i++) {
                JSONObject item = items.getJSONObject(i);
                text.append(item.optString("productName")).append(" x").append(item.optInt("quantity")).append("\n");
                JSONArray mods = item.optJSONArray("selectedModifiers");
                if (mods != null) for (int j = 0; j < mods.length(); j++) text.append("  ").append(mods.getJSONObject(j).optString("optionName")).append("\n");
                if (item.has("note")) text.append("  ").append(item.optString("note")).append("\n");
            }
            text.append("----------------\n合計 NT$").append(order.optInt("total")).append("\n");
        }
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG); paint.setColor(Color.BLACK); paint.setTextSize(24);
        java.util.ArrayList<String> lines = new java.util.ArrayList<>();
        for (String line : text.toString().split("\n")) {
            if (line.isEmpty()) { lines.add(""); continue; }
            StringBuilder current = new StringBuilder();
            for (int i = 0; i < line.length(); i++) {
                String next = current.toString() + line.charAt(i);
                if (paint.measureText(next) > 360 && current.length() > 0) { lines.add(current.toString()); current.setLength(0); }
                current.append(line.charAt(i));
            }
            lines.add(current.toString());
        }
        int width = 384, height = Math.min(16000, lines.size() * 34 + 48);
        Bitmap bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(bitmap); canvas.drawColor(Color.WHITE);
        for (int i = 0; i < lines.size(); i++) canvas.drawText(lines.get(i), 12, 28 + i * 34, paint);
        java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
        out.write(new byte[]{0x1b, 0x40, 0x1d, 0x76, 0x30, 0x00, 48, 0, (byte)(height & 255), (byte)(height >> 8)});
        for (int y = 0; y < height; y++) for (int x = 0; x < width; x += 8) {
            int b = 0;
            for (int k = 0; k < 8; k++) if (Color.red(bitmap.getPixel(x + k, y)) < 128) b |= 1 << (7 - k);
            out.write(b);
        }
        bitmap.recycle();
        out.write(new byte[]{0x1b, 0x64, 0x03, 0x1d, 0x56, 0x41, 0x03});
        return out.toByteArray();
    }

    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
    @Override protected void onDestroy() { printing.shutdown(); web.destroy(); super.onDestroy(); }
}
