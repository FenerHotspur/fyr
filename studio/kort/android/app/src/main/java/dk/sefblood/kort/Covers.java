package dk.sefblood.kort;

import android.util.Base64;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.*;
import org.json.*;

/** Finds the cover of a game, like find.go does on Windows: asks Steam, or the libretro archive for dumps, only with the name of the game. */
final class Covers {
    private static final Set<String> HOSTS = new HashSet<>(Arrays.asList("api.steampowered.com", "store.steampowered.com", "shared.akamai.steamstatic.com", "cdn.cloudflare.steamstatic.com", "thumbnails.libretro.com"));
    private static final Pattern EXTRA = Pattern.compile("(?i)[®™©]|\\b(goty|game of the year|definitive|complete|deluxe|gold|ultimate|enhanced|remastered|anniversary|edition)\\b");
    private static final Map<String, List<String>> lists = new ConcurrentHashMap<>();

    static byte[] get(String address, int most) {
        HttpURLConnection c = null;
        try {
            URL u = new URL(address);
            if (!u.getProtocol().equals("https") || !HOSTS.contains(u.getHost()) || u.getPort() != -1 || u.getUserInfo() != null) return null;
            c = (HttpURLConnection) u.openConnection();
            c.setInstanceFollowRedirects(false); // none of these addresses needs one
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            c.setRequestProperty("User-Agent", "KORT/0.8.0");
            if (c.getResponseCode() != 200) return null;
            try (InputStream in = c.getInputStream()) {
                ByteArrayOutputStream o = new ByteArrayOutputStream();
                byte[] b = new byte[32768];
                for (int n; (n = in.read(b)) > 0; ) { o.write(b, 0, n); if (o.size() > most) return null; }
                return o.toByteArray();
            }
        } catch (Exception e) {
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    static String plain(String s) { return s.toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+", ""); }
    static String enc(String s) throws Exception { return URLEncoder.encode(s, "UTF-8").replace("+", "%20"); }

    static String picture(byte[] b) {
        if (b == null || b.length < 2000) return null;
        String t = b[0] == (byte) 0xFF && b[1] == (byte) 0xD8 ? "jpeg" : b[0] == (byte) 0x89 && b[1] == 'P' ? "png" : b[0] == 'R' && b[8] == 'W' ? "webp" : null;
        return t == null ? null : "data:image/" + t + ";base64," + Base64.encodeToString(b, Base64.NO_WRAP);
    }

    private static List<String> steam(String title) throws Exception {
        List<String> same = new ArrayList<>(), near = new ArrayList<>();
        String t = EXTRA.matcher(title).replaceAll(" ").trim(), want = plain(t);
        byte[] b = get("https://store.steampowered.com/api/storesearch/?l=english&cc=US&term=" + enc(t), 8 << 20);
        if (b == null) return same;
        JSONArray l = new JSONObject(new String(b, "UTF-8")).optJSONArray("items");
        for (int i = 0; l != null && i < l.length(); i++) {
            JSONObject o = l.getJSONObject(i);
            String n = plain(EXTRA.matcher(o.optString("name")).replaceAll(" ")), id = String.valueOf(o.optLong("id"));
            if (n.equals(want)) same.add(id);
            else if (want.length() > 4 && n.length() > 4 && (n.startsWith(want) || want.startsWith(n))) near.add(id);
        }
        same.addAll(near);
        return same.subList(0, Math.min(2, same.size()));
    }

    private static List<String> steamPictures(String id) throws Exception {
        List<String> out = new ArrayList<>();
        String in = "{\"ids\":[{\"appid\":" + id + "}],\"context\":{\"language\":\"english\",\"country_code\":\"US\"},\"data_request\":{\"include_assets\":true}}";
        byte[] b = get("https://api.steampowered.com/IStoreBrowseService/GetItems/v1/?input_json=" + enc(in), 8 << 20);
        try {
            JSONObject a = new JSONObject(new String(b, "UTF-8")).getJSONObject("response").getJSONArray("store_items").getJSONObject(0).getJSONObject("assets");
            String n = a.optString("library_capsule_2x", a.optString("library_capsule"));
            if (!n.isEmpty()) out.add("https://shared.akamai.steamstatic.com/store_item_assets/" + a.getString("asset_url_format").replace("${FILENAME}", n));
        } catch (Exception e) { /* older games have only the fixed address */ }
        out.add("https://cdn.cloudflare.steamstatic.com/steam/apps/" + id + "/library_600x900_2x.jpg");
        return out;
    }

    private static List<String> dumps(String sys, String file, String title) throws Exception {
        List<String> out = new ArrayList<>();
        String[] c = Consoles.of(sys);
        if (c == null || c[3].isEmpty()) return out;
        String base = "https://thumbnails.libretro.com/" + enc(c[3]) + "/Named_Boxarts/", n = file.replaceAll("\\.[^.]*$", "");
        if (!n.isEmpty()) out.add(base + enc(n.replaceAll("[&*/:`<>?\\\\|\"]", "_")) + ".png");
        List<String> all = lists.get(sys);
        if (all == null) {
            all = new ArrayList<>();
            byte[] b = get(base, 24 << 20);
            if (b != null) {
                Matcher m = Pattern.compile("href=\"([^\"?/][^\"]*\\.png)\"").matcher(new String(b, "UTF-8"));
                while (m.find()) all.add(URLDecoder.decode(m.group(1).replace("+", "%2B"), "UTF-8").replace("&amp;", "&"));
                lists.put(sys, all);
            }
        }
        String want = plain(title), best[] = new String[4], where[] = {"Europe", "World", "USA"};
        for (String x : all) {
            String t = x.replaceAll("\\.png$", "").replaceAll("[(\\[][^)\\]]*[)\\]]", "").trim();
            int i = t.lastIndexOf(", The");
            if (i > 0) t = "The " + t.substring(0, i) + t.substring(i + 5);
            if (!plain(t).equals(want)) continue;
            int r = 3;
            for (int k = 0; k < 3; k++) if (x.contains(where[k]) && !x.contains("Beta") && !x.contains("Proto")) { r = k; break; }
            if (best[r] == null) best[r] = x;
        }
        for (String x : best) if (x != null) out.add(base + enc(x));
        return out;
    }

    static JSONArray find(JSONObject q) {
        JSONArray out = new JSONArray();
        Set<String> seen = new HashSet<>();
        try {
            String store = q.optString("store"), title = q.optString("title");
            if (title.trim().isEmpty() || title.length() > 200) return out;
            if (store.equals("rom")) {
                for (String u : dumps(q.optString("sys"), q.optString("file"), title)) { String p = picture(get(u, 8 << 20)); if (p != null && seen.add(p) && out.length() < 3) out.put(p); }
                return out;
            }
            List<String> ids = store.equals("steam") && q.optString("ref").matches("[1-9][0-9]{0,9}") ? Collections.singletonList(q.optString("ref")) : steam(title);
            for (String id : ids) for (String u : steamPictures(id)) { String p = picture(get(u, 8 << 20)); if (p != null) { if (seen.add(p)) out.put(p); break; } }
        } catch (Exception e) { /* no cover is no disaster */ }
        return out;
    }
}
