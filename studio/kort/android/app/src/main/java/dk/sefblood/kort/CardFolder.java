package dk.sefblood.kort;

import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import org.json.*;

/** A KORT card in the phone. Only read, never written. The owner points at the card once; Android remembers it. */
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
            JSONObject c = new JSONObject(new String(read(j, 512 << 10), "UTF-8"));
            if (c.optInt("kort") != 1 || !c.optString("id").matches("[0-9a-f]{16}") || c.optJSONArray("games") == null || c.getJSONArray("games").length() == 0 || c.getJSONArray("games").length() > 200) return null;
            Uri pic = child(tree, dir, "cover.png");
            if (pic != null) try { c.put("png", Covers.picture(read(pic, 8 << 20))); } catch (Exception e) { /* without a cover then */ }
            String[] id = dir.split(":", 2);
            c.put("at", (id[0].equals("primary") ? "/storage/emulated/0" : "/storage/" + id[0]) + "/" + (id.length > 1 ? id[1] : ""));
            return c;
        } catch (Exception e) {
            return null;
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
