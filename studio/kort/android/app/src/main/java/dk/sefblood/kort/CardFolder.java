package dk.sefblood.kort;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.SecureRandom;
import org.json.*;

/** A KORT card in the phone. The owner points at its folder once; Android remembers it. Written to only when he takes a dump off or adds one. */
final class CardFolder {
    private final ContentResolver cr;
    CardFolder(Context c) { cr = c.getContentResolver(); }

    private Uri child(Uri tree, String parent, String name) {
        try (Cursor c = cr.query(DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent), new String[]{Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME}, null, null, null)) {
            while (c != null && c.moveToNext()) if (name.equalsIgnoreCase(c.getString(1))) return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0));
        } catch (Exception e) { /* the card is out */ }
        return null;
    }

    private byte[] read(Uri u, int most) throws Exception {
        try (InputStream in = cr.openInputStream(u)) {
            ByteArrayOutputStream o = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            for (int n; (n = in.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > most) throw new Exception("large"); }
            return o.toByteArray();
        }
    }

    /** The first remembered card that is in now; null when there is none. */
    JSONObject card() {
        for (UriPermission p : cr.getPersistedUriPermissions()) {
            JSONObject c = card(p.getUri());
            if (c != null) return c;
        }
        return null;
    }

    JSONObject card(Uri tree) {
        try {
            String top = DocumentsContract.getTreeDocumentId(tree); // "1A2B-3C4D:" or "1A2B-3C4D:KORT"
            Uri k = child(tree, top, "KORT");
            String dir = k == null ? top : DocumentsContract.getDocumentId(k);
            Uri j = child(tree, dir, "card.json");
            if (j == null) return null;
            JSONObject c = new JSONObject(new String(read(j, 32 << 20), "UTF-8"));
            if (c.optInt("kort") != 1 || !c.optString("id").matches("[0-9a-f]{16}") || c.optJSONArray("games") == null || c.getJSONArray("games").length() == 0) return null;
            Uri pic = child(tree, dir, "cover.png");
            if (pic != null) try { c.put("png", Covers.picture(read(pic, 8 << 20))); } catch (Exception e) { /* without a cover then */ }
            String[] id = dir.split(":", 2);
            c.put("at", (id[0].equals("primary") ? "/storage/emulated/0" : "/storage/" + id[0]) + "/" + (id.length > 1 ? id[1] : ""));
            return c;
        } catch (Exception e) {
            return null;
        }
    }

    interface Step { void at(long done, long total, String now); }

    private Uri tree() {
        for (UriPermission p : cr.getPersistedUriPermissions()) if (p.isWritePermission() && card(p.getUri()) != null) return p.getUri();
        return null;
    }
    private static String dir(Uri tree, CardFolder f) { String top = DocumentsContract.getTreeDocumentId(tree); Uri k = f.child(tree, top, "KORT"); return k == null ? top : DocumentsContract.getDocumentId(k); }
    private Uri make(Uri tree, String parent, String mime, String name) throws Exception {
        Uri u = DocumentsContract.createDocument(cr, DocumentsContract.buildDocumentUriUsingTree(tree, parent), mime, name);
        if (u == null) throw new Exception("write");
        return u;
    }

    /** card.json again, with a copy of the old one next to it until the new one reads back right. */
    private void write(Uri tree, String dir, JSONObject c) throws Exception {
        c.put("mac", "").put("by", "phone"); // only the computer can sign; it asks once, and then the card is its own again
        Uri j = child(tree, dir, "card.json"), b = child(tree, dir, "card.before.json");
        byte[] was = read(j, 32 << 20), now = c.toString(1).getBytes("UTF-8");
        if (b == null) b = make(tree, dir, "application/json", "card.before.json");
        try (OutputStream o = cr.openOutputStream(b, "wt")) { o.write(was); }
        try (OutputStream o = cr.openOutputStream(j, "wt")) { o.write(now); }
        if (!java.util.Arrays.equals(now, read(j, 32 << 20))) {
            try (OutputStream o = cr.openOutputStream(j, "wt")) { o.write(was); }
            throw new Exception("write");
        }
        DocumentsContract.deleteDocument(cr, b);
    }

    private JSONObject raw(Uri tree, String dir) throws Exception { return new JSONObject(new String(read(child(tree, dir, "card.json"), 32 << 20), "UTF-8")); }

    /** One game off the card. Its saves and everything else stay. */
    String off(int n, String folder, String title) throws Exception {
        Uri t = tree();
        if (t == null) return card() == null ? "gone" : "lock";
        String dir = dir(t, this);
        JSONObject c = raw(t, dir);
        JSONArray g = c.getJSONArray("games");
        if (g.length() < 2 || n < 0 || n >= g.length() || !g.getJSONObject(n).optString("title").equals(title) || !g.getJSONObject(n).optString("dir").equals(folder) || g.getJSONObject(n).optString("kind").equals("lib")) return "other";
        g.remove(n);
        write(t, dir, c); // first the card forgets it, then it goes
        if (folder.matches("g[0-9a-f]{16}")) {
            Uri games = child(t, dir, "games"), d = games == null ? null : child(t, DocumentsContract.getDocumentId(games), folder);
            if (d != null && !DocumentsContract.deleteDocument(cr, d)) return "write";
        }
        return "ok";
    }

    /** Dumps from the phone onto the card. Each is read back before the card knows about it. */
    String add(JSONArray list, java.util.Map<String, Uri> files, Step step) throws Exception {
        Uri t = tree();
        if (t == null) return card() == null ? "gone" : "lock";
        String dir = dir(t, this);
        Uri games = child(t, dir, "games");
        if (games == null) games = make(t, dir, Document.MIME_TYPE_DIR, "games");
        long total = 0, done = 0;
        for (int i = 0; i < list.length(); i++) { JSONArray p = list.getJSONObject(i).getJSONArray("parts"); for (int k = 0; k < p.length(); k++) total += p.getJSONObject(k).optLong("size"); }
        java.util.List<Uri> fresh = new java.util.ArrayList<>();
        JSONArray entries = new JSONArray();
        try {
            for (int i = 0; i < list.length(); i++) {
                JSONObject g = list.getJSONObject(i);
                if (Consoles.of(g.optString("sys")) == null) return "other";
                byte[] r = new byte[8];
                new SecureRandom().nextBytes(r);
                StringBuilder id = new StringBuilder("g");
                for (byte x : r) id.append(String.format("%02x", x));
                Uri d = make(t, DocumentsContract.getDocumentId(games), Document.MIME_TYPE_DIR, id.toString());
                fresh.add(d);
                JSONArray p = g.getJSONArray("parts");
                long size = 0;
                for (int k = 0; k < p.length(); k++) {
                    String name = p.getJSONObject(k).getString("name");
                    Uri from = files.get(p.getJSONObject(k).getString("id")), to = make(t, DocumentsContract.getDocumentId(d), "application/octet-stream", name);
                    java.security.MessageDigest a = java.security.MessageDigest.getInstance("SHA-256"), b = java.security.MessageDigest.getInstance("SHA-256");
                    byte[] buf = new byte[1 << 18];
                    long said = 0;
                    try (InputStream in = cr.openInputStream(from); OutputStream o = cr.openOutputStream(to, "w")) {
                        for (int n; (n = in.read(buf)) > 0; ) { o.write(buf, 0, n); a.update(buf, 0, n); size += n; done += n; if (done - said > 1 << 20) { said = done; step.at(done, total, g.optString("title")); } }
                    }
                    try (InputStream in = cr.openInputStream(to)) { for (int n; (n = in.read(buf)) > 0; ) b.update(buf, 0, n); }
                    if (!java.util.Arrays.equals(a.digest(), b.digest()) || child(t, DocumentsContract.getDocumentId(d), name) == null) throw new Exception("write"); // also when Android gave it another name
                }
                entries.put(new JSONObject().put("kind", "rom").put("store", "rom").put("title", g.getString("title")).put("sys", g.getString("sys")).put("dir", id.toString()).put("file", g.getString("file")).put("size", size));
            }
            JSONObject c = raw(t, dir);
            for (int i = 0; i < entries.length(); i++) c.getJSONArray("games").put(entries.get(i));
            write(t, dir, c);
            return "ok";
        } catch (Exception e) {
            for (Uri u : fresh) try { DocumentsContract.deleteDocument(cr, u); } catch (Exception x) { /* the card is out */ }
            return card() == null ? "gone" : "write";
        }
    }

    /** Where a dump on the card is, as RetroArch needs it. The card can't point anywhere outside its own folder. */
    static String dump(JSONObject card, int n) {
        JSONObject g = card.optJSONArray("games").optJSONObject(n);
        if (g == null || !"rom".equals(g.optString("kind")) || Consoles.of(g.optString("sys")) == null || !g.optString("dir").matches("g[0-9a-f]{16}")) return null;
        String f = g.optString("file");
        if (f.isEmpty() || f.startsWith("/") || f.contains("\\") || f.contains(":") || f.contains("\0")) return null;
        for (String x : f.split("/")) if (x.equals("..")) return null;
        return new File(card.optString("at"), "games/" + g.optString("dir") + "/" + f).getPath();
    }
}
