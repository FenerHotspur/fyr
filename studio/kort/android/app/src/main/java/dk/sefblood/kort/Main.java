package dk.sefblood.kort;

import android.app.Activity;
import android.content.*;
import android.net.Uri;
import android.os.*;
import android.os.storage.*;
import android.util.Base64;
import android.view.*;
import android.webkit.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.concurrent.*;
import org.json.*;

/** KORT on the phone: the same page as on Windows, with the few things a page can't do itself. */
public class Main extends Activity {
    static final String HOME = "https://kort.local/";
    private static final int CARD = 1, PDF = 2, PHOTO = 3, FILES = 4;
    private WebView web;
    private final ExecutorService work = Executors.newFixedThreadPool(4);
    private CardFolder folder;
    private volatile JSONObject card;
    private byte[] pdf;
    private final java.util.Map<String, Uri> chosen = new ConcurrentHashMap<>();
    private String waiting;
    private ValueCallback<Uri[]> photo;
    private boolean ready;
    private String link;

    private final BroadcastReceiver media = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) { look(); }
    };

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        folder = new CardFolder(this);
        web = new WebView(this);
        web.setBackgroundColor(0xFF090D12);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & 2) != 0);
        web.addJavascriptInterface(new Bridge(), "KortApp");
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { // the page is the only thing there is; nothing else ever loads
                String u = r.getUrl().toString();
                if (u.startsWith("data:") || u.startsWith("blob:")) return null;
                if (u.equals(HOME)) try { return new WebResourceResponse("text/html", "utf-8", getAssets().open("index.html")); } catch (IOException e) { /* below */ }
                return new WebResourceResponse("text/plain", "utf-8", 403, "No", null, new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }
            @Override public void onPageFinished(WebView v, String u) { ready = true; deliver(); look(); }
            @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (photo != null) photo.onReceiveValue(null);
                photo = cb;
                try { startActivityForResult(new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*"), PHOTO); } catch (ActivityNotFoundException e) { photo = null; return false; }
                return true;
            }
        });
        take(getIntent());
        web.loadUrl(HOME);
        IntentFilter f = new IntentFilter(Intent.ACTION_MEDIA_MOUNTED);
        for (String a : new String[]{Intent.ACTION_MEDIA_EJECT, Intent.ACTION_MEDIA_UNMOUNTED, Intent.ACTION_MEDIA_REMOVED, Intent.ACTION_MEDIA_BAD_REMOVAL}) f.addAction(a);
        f.addDataScheme("file");
        registerReceiver(media, f);
    }

    @Override protected void onDestroy() { unregisterReceiver(media); work.shutdownNow(); web.destroy(); super.onDestroy(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); if (ready) look(); }
    @Override protected void onPause() { web.onPause(); super.onPause(); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); deliver(); }

    /** kort://shelf/<data>: the shelf of the computer, handed over by the page that the QR code opens. */
    private void take(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u != null && "kort".equals(u.getScheme()) && u.getLastPathSegment() != null && u.getLastPathSegment().matches("[A-Za-z0-9_-]{4,4000}")) link = u.getLastPathSegment();
    }
    private void deliver() { if (ready && link != null) { js("KORT.shelf(" + JSONObject.quote(link) + ")"); link = null; } }

    private void js(String s) { runOnUiThread(() -> { if (!isDestroyed()) web.evaluateJavascript("window.KORT&&" + s, null); }); }
    private void answer(String id, Object o) { js("KORT.answer(" + JSONObject.quote(id) + "," + (o == null ? "null" : o instanceof String ? JSONObject.quote((String) o) : o.toString()).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") + ")"); }

    private void look() {
        work.execute(() -> {
            JSONObject c = folder.card();
            card = c;
            js("KORT.card(" + (c == null ? "null" : c.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")) + ")");
        });
    }

    private File art(String id) { return new File(getFilesDir(), "art-" + id.replaceAll("[^0-9a-z]", "") + ".txt"); }

    private final class Bridge {
        @JavascriptInterface public void call(String id, String what, String json) {
            work.execute(() -> {
                Object r = null;
                try {
                    JSONObject q = new JSONObject(json);
                    switch (what) {
                        case "find": r = Covers.find(q); break;
                        case "art": { // pictures are too large for the page's own memory
                            File f = art(q.getString("id"));
                            if (q.has("data")) { Files.write(f.toPath(), q.getString("data").getBytes(StandardCharsets.US_ASCII)); r = "ok"; }
                            else r = f.exists() ? new String(Files.readAllBytes(f.toPath()), StandardCharsets.US_ASCII) : "";
                            break;
                        }
                        case "drop": art(q.getString("id")).delete(); r = "ok"; break;
                        case "pdf": pdf = Base64.decode(q.getString("data"), Base64.DEFAULT); waiting = id; runOnUiThread(() -> ask(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/pdf").putExtra(Intent.EXTRA_TITLE, "KORT.pdf"), PDF)); return;
                        case "pick": waiting = id; runOnUiThread(() -> ask(chooser(), CARD)); return;
                        case "files": waiting = id; runOnUiThread(() -> ask(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true), FILES)); return;
                        case "off": r = folder.off(q.getInt("n"), q.getString("dir"), q.getString("title")); look(); break;
                        case "add": r = folder.add(q.getJSONArray("games"), chosen, (d, t, now) -> js("KORT.busy(" + d + "," + t + "," + JSONObject.quote(now) + ")")); chosen.clear(); look(); break;
                        case "play": r = play(q.getInt("n")); break;
                    }
                } catch (Exception e) { /* null says it */ }
                answer(id, r);
            });
        }
        @JavascriptInterface public void leave() { runOnUiThread(() -> moveTaskToBack(true)); }
    }

    private void ask(Intent i, int code) { try { startActivityForResult(i, code); } catch (ActivityNotFoundException e) { answer(waiting, "none"); } }

    /** Opens the file window on the card itself, when there is one in. */
    private Intent chooser() {
        if (Build.VERSION.SDK_INT >= 29) for (StorageVolume v : getSystemService(StorageManager.class).getStorageVolumes()) if (v.isRemovable() && Environment.MEDIA_MOUNTED.equals(v.getState())) return v.createOpenDocumentTreeIntent();
        return new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
    }

    /** RetroArch has no official way in; this is the one that other launchers use too. */
    private String play(int n) throws Exception {
        JSONObject c = folder.card();
        if (c == null) return "gone";
        String rom = CardFolder.dump(c, n);
        if (rom == null) return "pc";
        String core = Consoles.of(c.getJSONArray("games").getJSONObject(n).getString("sys"))[2];
        for (String p : new String[]{"com.retroarch.aarch64", "com.retroarch", "com.retroarch.ra32"}) {
            try { getPackageManager().getPackageInfo(p, 0); } catch (Exception e) { continue; }
            Intent i = new Intent(Intent.ACTION_MAIN).setComponent(new ComponentName(p, "com.retroarch.browser.retroactivity.RetroActivityFuture")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            String out = "/storage/emulated/0/Android/data/" + p + "/files";
            i.putExtra("ROM", rom).putExtra("LIBRETRO", "/data/data/" + p + "/cores/" + core + "_libretro_android.so").putExtra("CONFIGFILE", out + "/retroarch.cfg").putExtra("DATADIR", "/data/data/" + p).putExtra("APK", getPackageManager().getApplicationInfo(p, 0).sourceDir).putExtra("SDCARD", "/storage/emulated/0").putExtra("EXTERNAL", out).putExtra("IME", "com.android.inputmethod.latin/.LatinIME");
            try { startActivity(i); return "ok"; } catch (Exception e) { return "failed"; }
        }
        return "retroarch";
    }

    @Override protected void onActivityResult(int code, int result, Intent i) {
        Uri u = result == RESULT_OK && i != null ? i.getData() : null;
        if (code == PHOTO) { if (photo != null) photo.onReceiveValue(u == null ? null : new Uri[]{u}); photo = null; return; }
        final String id = waiting;
        if (id == null) return;
        waiting = null;
        if (code == FILES) {
            final ClipData c = result == RESULT_OK && i != null ? i.getClipData() : null;
            final java.util.List<Uri> l = new java.util.ArrayList<>();
            if (c != null) for (int k = 0; k < c.getItemCount(); k++) l.add(c.getItemAt(k).getUri()); else if (u != null) l.add(u);
            work.execute(() -> {
                JSONArray out = new JSONArray();
                chosen.clear();
                for (Uri x : l) try (android.database.Cursor q = getContentResolver().query(x, new String[]{android.provider.OpenableColumns.DISPLAY_NAME, android.provider.OpenableColumns.SIZE}, null, null, null)) {
                    if (q == null || !q.moveToFirst()) continue;
                    String k = String.valueOf(out.length());
                    chosen.put(k, x);
                    out.put(new JSONObject().put("id", k).put("name", q.getString(0).replaceAll("[\\\\/:*?\"<>|]", "_")).put("size", q.getLong(1)));
                } catch (Exception e) { /* not readable: left out */ }
                answer(id, out);
            });
            return;
        }
        if (u == null) { answer(id, "none"); return; }
        work.execute(() -> {
            if (code == PDF) {
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(pdf); answer(id, "ok"); } catch (Exception e) { answer(id, "failed"); }
                pdf = null;
            } else {
                JSONObject c = folder.card(u);
                if (c == null) { answer(id, "nocard"); return; }
                getContentResolver().takePersistableUriPermission(u, i.getFlags() & (Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION));
                answer(id, "ok");
                look();
            }
        });
    }

    @Override public boolean onKeyDown(int k, KeyEvent e) {
        if (k != KeyEvent.KEYCODE_BACK) return super.onKeyDown(k, e);
        if (ready) js("KORT.back()"); else finish();
        return true;
    }
}
